"""Native flock, bed and production-plan operations on the farm ledger."""
from __future__ import annotations

import hashlib
import json
import math
import sqlite3
from datetime import date, timedelta

import pandas as pd

from modules.farm import db, metrics
from modules.farm.plan import HENS_PER_MODULE, MODULES_PLANNED, get_settings

BEDS = tuple(f"Cama {number:02d}" for number in range(1, 25))
ACTIVITIES = ("Preparación de suelo", "Composta", "Siembra", "Riego", "Deshierbe",
              "Control de plagas", "Cosecha")
ENTRY_FIELDS = ("eggs_collected", "eggs_rejected", "deaths", "feed_kg", "entered_by", "notes", "is_demo")
PAGE_SIZE = 12
FIELD_NAMES = {"module": "módulo", "entered_by": "registrado por", "notes": "notas", "crop": "cultivo"}


def _date(data, key):
    raw = data.get(key)
    try:
        parsed = date.fromisoformat(raw)
        if parsed.isoformat() != raw:
            raise ValueError
    except (TypeError, ValueError):
        raise ValueError("Ingresa una fecha válida.") from None
    return parsed


def _count(data, key, label, positive=False):
    value = data.get(key)
    if type(value) is not int or not (int(positive) <= value <= 100_000_000):
        raise ValueError(f"Ingresa un número entero válido para {label}.")
    return value


def _weight(data, key):
    value = data.get(key)
    if type(value) not in (int, float) or not math.isfinite(value) or not 0 <= value <= 100_000_000:
        raise ValueError("Ingresa un peso válido no negativo.")
    return value


def _text(data, key, required=False, limit=500):
    value = data.get(key, "")
    if not isinstance(value, str) or len(value) > limit:
        raise ValueError(f"Usa hasta {limit} caracteres en {FIELD_NAMES.get(key, key)}.")
    value = value.strip()
    if required and not value:
        raise ValueError(f"Ingresa un valor para {FIELD_NAMES.get(key, key)}.")
    return value


def _row(conn, module, day):
    return conn.execute(f"SELECT {', '.join(ENTRY_FIELDS)} FROM daily_log WHERE module=? AND log_date=?",
                        (module, day)).fetchone()


def _revision(row):
    return hashlib.sha256(json.dumps(tuple(row)).encode()).hexdigest() if row is not None else None


def read_entry(data):
    module = _text(data, "module", True, 80)
    day = _date(data, "log_date").isoformat()
    with db.connect() as conn:
        row = _row(conn, module, day)
    return {"entry": dict(zip(ENTRY_FIELDS, row)) if row is not None else None, "revision": _revision(row)}


def register_flock(data):
    module = _text(data, "module", True, 80)
    hens = _count(data, "hens_placed", "gallinas recibidas", positive=True)
    placed_on = _date(data, "placed_on").isoformat()
    try:
        db.execute("INSERT INTO flocks(module,hens_placed,placed_on) VALUES(?,?,?)", (module, hens, placed_on))
    except sqlite3.IntegrityError:
        raise ValueError("Ya existe una parvada con ese nombre de módulo.") from None
    return {"module": module}


def record_daily(data):
    module = _text(data, "module", True, 80)
    day = _date(data, "log_date")
    if day > date.today():
        raise ValueError("Los registros diarios deben tener fecha de hoy o anterior.")
    eggs = _count(data, "eggs_collected", "huevos recolectados")
    rejected = _count(data, "eggs_rejected", "huevos rechazados")
    deaths = _count(data, "deaths", "muertes")
    feed = _weight(data, "feed_kg")
    recorder = _text(data, "entered_by", limit=80)
    notes = _text(data, "notes")
    if rejected > eggs:
        raise ValueError("Los huevos rechazados superan los recolectados.")
    with db.connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        flock = conn.execute("SELECT hens_placed,placed_on FROM flocks WHERE module=?", (module,)).fetchone()
        if flock is None or day.isoformat() < flock[1]:
            raise ValueError("Selecciona una parvada que ya hubiera llegado en esta fecha.")
        before, other = conn.execute("""
            SELECT COALESCE(SUM(CASE WHEN log_date < ? THEN deaths END), 0),
                   COALESCE(SUM(CASE WHEN log_date != ? THEN deaths END), 0)
            FROM daily_log WHERE module=?
        """, (day.isoformat(), day.isoformat(), module)).fetchone()
        if eggs > (flock[0] - before) * 1.1:
            raise ValueError("El conteo de huevos supera el límite de recolección para las gallinas vivas en este día.")
        if deaths > flock[0] - other:
            raise ValueError("Las muertes registradas superarían el tamaño de la parvada.")
        previous = _row(conn, module, day.isoformat())
        if _revision(previous) != data.get("revision"):
            raise ValueError("El registro de este día cambió. Vuelve a abrirlo para revisar las cifras guardadas.")
        conn.execute("""
            INSERT INTO daily_log(module,log_date,eggs_collected,eggs_rejected,deaths,feed_kg,entered_by,notes)
            VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(log_date,module) DO UPDATE SET
              eggs_collected=excluded.eggs_collected, eggs_rejected=excluded.eggs_rejected,
              deaths=excluded.deaths, feed_kg=excluded.feed_kg, entered_by=excluded.entered_by,
              notes=excluded.notes, is_demo=0
        """, (module, day.isoformat(), eggs, rejected, deaths, feed, recorder or None, notes or None))
    return {"updated": previous is not None}


def flock_overview(_data):
    today = date.today()
    start = today - timedelta(days=14)
    flocks = metrics.current_hens().to_dict(orient="records")
    logs = db.read_df("""
        SELECT log_date,module,eggs_collected,eggs_rejected,deaths,feed_kg,entered_by,notes,is_demo
        FROM daily_log WHERE log_date BETWEEN ? AND ? ORDER BY log_date DESC,module
    """, (start.isoformat(), today.isoformat())).to_dict(orient="records")
    logged = {(row["module"], row["log_date"]) for row in logs}
    for flock in flocks:
        first = max(start, date.fromisoformat(flock["placed_on"]))
        days = [first + timedelta(days=offset) for offset in range((today - first).days)]
        flock["missing"] = [d.isoformat() for d in days if (flock["module"], d.isoformat()) not in logged]
    return {"flocks": flocks, "logs": logs}


def record_beds(data):
    day = _date(data, "log_date")
    if day > date.today():
        raise ValueError("La actividad en camas debe tener fecha de hoy o anterior.")
    beds = data.get("beds")
    if (not isinstance(beds, list) or not 1 <= len(beds) <= len(BEDS)
            or any(b not in BEDS for b in beds) or len(set(beds)) != len(beds)):
        raise ValueError("Selecciona una o más camas distintas del bloque de campo.")
    activity = data.get("activity")
    if activity not in ACTIVITIES:
        raise ValueError("Elige una actividad válida para las camas.")
    qty = _weight(data, "quantity_kg")
    if qty and activity != "Cosecha":
        raise ValueError("Registra el peso cosechado con una actividad de cosecha.")
    crop = _text(data, "crop", limit=100)
    notes = _text(data, "notes")
    db.executemany("INSERT INTO bed_log(log_date,bed,activity,crop,quantity_kg,notes) VALUES(?,?,?,?,?,?)",
                   [(day.isoformat(), bed, activity, crop or None, qty / len(beds), notes or None) for bed in beds])
    return {"beds": len(beds)}


def bed_overview(data):
    selected = data.get("bed") or ""
    if selected and selected not in BEDS:
        raise ValueError("Elige una cama válida.")
    offset = data.get("offset", 0)
    if type(offset) is not int or not 0 <= offset <= 2_000_000_000:
        raise ValueError("Elige una página válida.")
    where, params = (" WHERE bed=?", (selected,)) if selected else ("", ())
    with db.connect() as conn:
        conn.row_factory = sqlite3.Row
        conn.execute("BEGIN")
        latest = conn.execute("""
          SELECT bed,activity,crop,log_date FROM (
            SELECT bed,activity,crop,log_date,ROW_NUMBER() OVER(PARTITION BY bed ORDER BY log_date DESC,id DESC) rank
            FROM bed_log) WHERE rank=1 ORDER BY bed
        """).fetchall()
        history = conn.execute("SELECT log_date,bed,activity,crop,quantity_kg,notes,is_demo FROM bed_log"
                               + where + " ORDER BY log_date DESC,id DESC LIMIT ? OFFSET ?",
                               (*params, PAGE_SIZE, offset)).fetchall()
        total = conn.execute("SELECT COUNT(*) FROM bed_log" + where, params).fetchone()[0]
    return {"beds": BEDS, "activities": ACTIVITIES, "latest": [dict(row) for row in latest],
            "history": [dict(row) for row in history], "total": total, "limit": PAGE_SIZE}


def production_performance(data):
    window = data.get("window", "30")
    if window not in ("7", "30", "all"):
        raise ValueError("Elige 7 días, 30 días o todos los registros.")
    settings = get_settings()
    daily = metrics.production_daily(settings)
    end = pd.Timestamp(date.today())
    if window == "all":
        start = daily["log_date"].min() if not daily.empty else end
    else:
        start = pd.Timestamp(date.today() - timedelta(days=int(window) - 1))
    summary = metrics.production_summary(daily, start, end)
    period = daily[daily["log_date"].between(start, end)].copy() if not daily.empty else daily.copy()
    chart, weekly, modules = [], [], []
    if not period.empty:
        for day, rows in period.groupby("log_date"):
            chart.append({"date": day.date().isoformat(), "actual": int(rows["sellable"].sum()),
                          "plan": round(float(rows["plan_sellable"].sum()), 1)})
        for week, rows in period.groupby(period["log_date"].dt.to_period("W-SUN").dt.start_time, sort=False):
            weekly.append({"date": week.date().isoformat(), "eggs": int(rows["eggs_collected"].sum()),
                           "actual": int(rows["sellable"].sum()), "plan": round(float(rows["plan_sellable"].sum()), 1),
                           "deaths": int(rows["deaths"].sum()), "feed": round(float(rows["feed_kg"].sum()), 1)})
        weekly.sort(key=lambda row: row["date"], reverse=True)
        for module, rows in period.groupby("module"):
            totals = metrics.production_summary(rows, start, end)
            modules.append({"module": module, "lay_rate": totals["lay_rate"], "plan_lay_rate": totals["plan_lay_rate"],
                            "sellable": totals["sellable"], "days_logged": totals["days_logged"]})
    return {"summary": summary, "chart": chart, "weekly": weekly, "modules": modules,
            "target_reject": settings["plan_reject_rate"], "target_mortality": settings["plan_mortality_annual"],
            "monthly_capacity": MODULES_PLANNED * HENS_PER_MODULE * settings["plan_lay_rate"] * (1 - settings["plan_reject_rate"]) * 30.4}


READS = {"flocks": flock_overview, "daily_entry": read_entry, "beds": bed_overview, "performance": production_performance}
WRITES = {"register_flock": register_flock, "record_daily": record_daily, "record_beds": record_beds}
