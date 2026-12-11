"""Operator capture for one project, driven by its setup (projects/<id>.json).

The setup names the modules, pens, zones, lines and cost concepts. The
operator records against those names, so each real figure lands in the same
categories as the plan the investor compares it with.
"""
from __future__ import annotations

import math
import sqlite3
from datetime import date, datetime

from modules.farm import db
from modules.projects import api as projects

LAYER_COSTS = ["Alimento", "Pollitas", "Sanidad y cama", "Empaque", "Mantenimiento y energía"]
BATCH_COSTS = ["Animales jóvenes", "Alimento", "Sacrificio y empaque"]
EVENTS = ("intake", "deaths", "feed", "sale")
FIELDS = {"module": "el módulo", "time": "la hora", "line": "la línea", "group": "el grupo", "product": "el producto",
          "unit": "la unidad", "title": "la tarea", "concept": "el concepto", "zone": "la zona", "notes": "las notas",
          "entered_by": "quién registra", "description": "la descripción", "report": "el reporte", "assigned_to": "el responsable"}


# ---------------------------------------------------------------- inputs

def _text(data, key, required=False, limit=200):
    value = data.get(key, "")
    if value is None:
        value = ""
    if not isinstance(value, str) or len(value) > limit:
        raise ValueError(f"Usa hasta {limit} caracteres en {FIELDS.get(key, key)}.")
    value = value.strip()
    if required and not value:
        raise ValueError(f"Escribe {FIELDS.get(key, key)}.")
    return value


def _day(data, key="date"):
    raw = data.get(key)
    try:
        day = date.fromisoformat(raw)
        if day.isoformat() != raw:
            raise ValueError
    except (TypeError, ValueError):
        raise ValueError("Escribe una fecha válida.") from None
    if day > date.today():
        raise ValueError("Los registros deben tener fecha de hoy o anterior.")
    return day


def _whole(data, key, label, required=True):
    value = data.get(key, None if required else 0)
    if type(value) is not int or not 0 <= value <= 10_000_000:
        raise ValueError(f"Escribe un número entero de {label}.")
    return value


def _amount(data, key, label, positive=False):
    value = data.get(key, 0)
    if type(value) not in (int, float) or not math.isfinite(value) or value < 0 or value > 1e9 or (positive and value <= 0):
        raise ValueError(f"Escribe un valor válido de {label}.")
    return float(value)


def _project(data):
    project_id = data.get("project", "valle-de-bravo")
    return project_id, projects._definition(project_id)


# ---------------------------------------------------------------- what the setup gives the operator

def _concepts(definition):
    out = {"shared": [item["item"] for item in definition.get("fixed_costs", [])]
           + [item["item"] for item in definition.get("capex", [])] + ["Otro"]}
    for line in definition["lines"]:
        base = {"layer_flock": LAYER_COSTS, "batch_growout": BATCH_COSTS}.get(line["template"])
        if base is None:
            base = ["Costos de " + p["name"] for p in line.get("products", [])] + ["Insumos"]
        extra = [item["item"] for item in line.get("direct_costs", []) + line.get("capex", [])]
        out[line["id"]] = list(dict.fromkeys(base + extra + ["Otro"]))
    return out


def setup_for(definition, day: date):
    modules, groups, products = [], [], []
    for line in definition["lines"]:
        if line["template"] == "layer_flock":
            for cohort in line.get("cohorts", []):
                modules.append({"line": line["id"], "line_name": line["name"], "module": cohort["label"],
                                "hens": cohort["hens"], "arrival": cohort["intake"],
                                "on_farm": cohort["intake"] <= day.isoformat()})
        elif line["template"] == "batch_growout":
            for group in line.get("groups", []):
                groups.append({"line": line["id"], "line_name": line["name"], "group": group["label"],
                               "units": group["units"], "first_intake": group["first_intake"],
                               "product": line.get("product", "")})
        else:
            for product in line.get("products", []):
                products.append({"line": line["id"], "line_name": line["name"], "product": product["name"],
                                 "unit": product.get("unit", "unit")})
            if not line.get("products"):
                products.append({"line": line["id"], "line_name": line["name"], "product": "", "unit": "kg"})
    return {
        "project": {"id": definition["id"], "name": definition["name"]},
        "lines": [{"id": line["id"], "name": line["name"], "template": line["template"]} for line in definition["lines"]],
        "modules": modules, "groups": groups, "products": products,
        "zones": [zone["name"] for zone in (definition.get("site") or {}).get("zones", []) if zone.get("name")],
        "concepts": _concepts(definition),
    }


def _rows(conn, sql, params):
    conn.row_factory = sqlite3.Row
    return [dict(row) for row in conn.execute(sql, params).fetchall()]


def operator_day(data):
    project_id, definition = _project(data)
    day = _day(data)
    setup = setup_for(definition, day)
    stamp = day.isoformat()
    with db.connect() as conn:
        conn.execute("BEGIN")
        collections = _rows(conn, """SELECT id,module,collected_at,eggs,rejected,entered_by,notes FROM egg_collections
                                     WHERE project=? AND substr(collected_at,1,10)=? ORDER BY collected_at,id""", (project_id, stamp))
        names = [m["module"] for m in setup["modules"]]
        flock_days = _rows(conn, f"""SELECT module,eggs_collected,eggs_rejected,deaths,feed_kg FROM daily_log
                                     WHERE log_date=? AND module IN ({','.join('?' * len(names)) or "''"})""", (stamp, *names))
        batches = _rows(conn, """SELECT id,line,grp,event,heads,kg,amount,entered_by,notes FROM batch_events
                                 WHERE project=? AND event_date=? ORDER BY id""", (project_id, stamp))
        harvests = _rows(conn, """SELECT id,line,product,quantity,unit,kg,zone,entered_by,notes FROM harvests
                                  WHERE project=? AND harvest_date=? ORDER BY id""", (project_id, stamp))
        tasks = _rows(conn, """SELECT id,title,zone,line,assigned_to,status,hours,report FROM farm_tasks
                               WHERE project=? AND task_date=? ORDER BY status='done',id""", (project_id, stamp))
        expenses = _rows(conn, """SELECT id,line,concept,kind,description,-amount AS amount FROM cash_movements
                                  WHERE project=? AND move_date=? AND amount<0 ORDER BY id""", (project_id, stamp))
    return {**setup, "date": stamp, "collections": collections, "flock_days": flock_days, "batches": batches,
            "harvests": harvests, "tasks": tasks, "expenses": expenses}


# ---------------------------------------------------------------- writes

def _module(definition, name, day):
    for line in definition["lines"]:
        for cohort in line.get("cohorts", []) if line["template"] == "layer_flock" else []:
            if cohort["label"] == name:
                if cohort["intake"] > day.isoformat():
                    raise ValueError(f"{name} llega el {cohort['intake']}.")
                return cohort
    raise ValueError("Elige un módulo de la configuración del proyecto.")


def _ensure_flock(conn, cohort):
    """The setup's module becomes a ledger flock the first time it is recorded."""
    row = conn.execute("SELECT hens_placed,placed_on FROM flocks WHERE module=?", (cohort["label"],)).fetchone()
    if row is None:
        conn.execute("INSERT INTO flocks(module,hens_placed,placed_on) VALUES(?,?,?)",
                     (cohort["label"], cohort["hens"], cohort["intake"]))
        return cohort["hens"]
    return row[0]


def _check_day(conn, module, hens, day, eggs, deaths):
    dead_before = conn.execute("SELECT COALESCE(SUM(deaths),0) FROM daily_log WHERE module=? AND log_date<?",
                               (module, day)).fetchone()[0]
    if eggs > (hens - dead_before) * 1.1:
        raise ValueError("Son más huevos de los que pueden poner en un día las gallinas vivas.")
    dead_total = conn.execute("SELECT COALESCE(SUM(deaths),0) FROM daily_log WHERE module=? AND log_date!=?",
                              (module, day)).fetchone()[0]
    if deaths + dead_total > hens:
        raise ValueError("Las muertes registradas superarían el tamaño de la parvada.")


def record_collection(data):
    project_id, definition = _project(data)
    day = _day(data)
    cohort = _module(definition, _text(data, "module", True, 80), day)
    clock = _text(data, "time", True, 5)
    try:
        datetime.strptime(clock, "%H:%M")
    except ValueError:
        raise ValueError("Escribe la hora como HH:MM.") from None
    eggs, rejected = _whole(data, "eggs", "huevos recolectados"), _whole(data, "rejected", "huevos rechazados", False)
    if rejected > eggs:
        raise ValueError("Los huevos rechazados superan los recolectados.")
    who, notes = _text(data, "entered_by", limit=80), _text(data, "notes", limit=500)
    stamp, module = day.isoformat(), cohort["label"]
    with db.connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        hens = _ensure_flock(conn, cohort)
        current = conn.execute("SELECT eggs_collected,eggs_rejected,deaths FROM daily_log WHERE module=? AND log_date=?",
                               (module, stamp)).fetchone() or (0, 0, 0)
        _check_day(conn, module, hens, stamp, current[0] + eggs, current[2])
        conn.execute("""INSERT INTO egg_collections(project,module,collected_at,eggs,rejected,entered_by,notes)
                        VALUES(?,?,?,?,?,?,?)""", (project_id, module, f"{stamp}T{clock}", eggs, rejected, who or None, notes or None))
        conn.execute("""INSERT INTO daily_log(log_date,module,eggs_collected,eggs_rejected,entered_by)
                        VALUES(?,?,?,?,?) ON CONFLICT(log_date,module) DO UPDATE SET
                        eggs_collected=eggs_collected+excluded.eggs_collected,
                        eggs_rejected=eggs_rejected+excluded.eggs_rejected, is_demo=0""",
                     (stamp, module, eggs, rejected, who or None))
    return {"module": module, "eggs_today": current[0] + eggs}


def record_flock_check(data):
    """Deaths and feed for a module, added to the day's totals."""
    _project_id, definition = _project(data)
    day = _day(data)
    cohort = _module(definition, _text(data, "module", True, 80), day)
    deaths, feed = _whole(data, "deaths", "muertes", False), _amount(data, "feed_kg", "peso del alimento")
    if not deaths and not feed:
        raise ValueError("Escribe muertes o alimento.")
    stamp, module = day.isoformat(), cohort["label"]
    with db.connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        hens = _ensure_flock(conn, cohort)
        current = conn.execute("SELECT eggs_collected,deaths FROM daily_log WHERE module=? AND log_date=?",
                               (module, stamp)).fetchone() or (0, 0)
        _check_day(conn, module, hens, stamp, current[0], current[1] + deaths)
        conn.execute("""INSERT INTO daily_log(log_date,module,eggs_collected,deaths,feed_kg,notes)
                        VALUES(?,?,0,?,?,?) ON CONFLICT(log_date,module) DO UPDATE SET
                        deaths=deaths+excluded.deaths, feed_kg=feed_kg+excluded.feed_kg,
                        notes=COALESCE(excluded.notes,notes), is_demo=0""",
                     (stamp, module, deaths, feed, _text(data, "notes", limit=500) or None))
    return {"module": module}


def record_batch_event(data):
    project_id, definition = _project(data)
    day = _day(data)
    line_id, group = _text(data, "line", True, 80), _text(data, "group", True, 80)
    line = next((l for l in definition["lines"] if l["id"] == line_id and l["template"] == "batch_growout"), None)
    if line is None or group not in [g["label"] for g in line.get("groups", [])]:
        raise ValueError("Elige un grupo de corrales de la configuración del proyecto.")
    event = data.get("event")
    if event not in EVENTS:
        raise ValueError("Elige entrada, muertes, alimento o venta.")
    heads = _whole(data, "heads", "cabezas", False)
    kg, amount = _amount(data, "kg", "peso"), _amount(data, "amount", "monto")
    if event in ("intake", "deaths", "sale") and not heads:
        raise ValueError("Escribe cuántos animales.")
    if event == "feed" and not kg:
        raise ValueError("Escribe el peso del alimento.")
    with db.connect() as conn:
        conn.execute("""INSERT INTO batch_events(project,line,grp,event_date,event,heads,kg,amount,entered_by,notes)
                        VALUES(?,?,?,?,?,?,?,?,?,?)""",
                     (project_id, line_id, group, day.isoformat(), event, heads, kg, amount,
                      _text(data, "entered_by", limit=80) or None, _text(data, "notes", limit=500) or None))
    return {"line": line_id, "group": group}


def record_harvest(data):
    project_id, definition = _project(data)
    day = _day(data)
    line_id = _text(data, "line", limit=80)
    if line_id and line_id not in [l["id"] for l in definition["lines"]]:
        raise ValueError("Elige una línea de la configuración del proyecto.")
    zone = _text(data, "zone", limit=80)
    zones = [z["name"] for z in (definition.get("site") or {}).get("zones", [])]
    if zone and zone not in zones:
        raise ValueError("Elige una zona de la configuración del proyecto.")
    quantity = _amount(data, "quantity", "cantidad", positive=True)
    with db.connect() as conn:
        conn.execute("""INSERT INTO harvests(project,line,product,harvest_date,quantity,unit,kg,zone,entered_by,notes)
                        VALUES(?,?,?,?,?,?,?,?,?,?)""",
                     (project_id, line_id or None, _text(data, "product", True, 100), day.isoformat(), quantity,
                      _text(data, "unit", True, 20), _amount(data, "kg", "peso"), zone or None,
                      _text(data, "entered_by", limit=80) or None, _text(data, "notes", limit=500) or None))
    return {"product": data["product"]}


def add_task(data):
    project_id, definition = _project(data)
    raw = data.get("date")
    try:
        day = date.fromisoformat(raw)
    except (TypeError, ValueError):
        raise ValueError("Escribe una fecha válida.") from None
    zone, line = _text(data, "zone", limit=80), _text(data, "line", limit=80)
    if zone and zone not in [z["name"] for z in (definition.get("site") or {}).get("zones", [])]:
        raise ValueError("Elige una zona de la configuración del proyecto.")
    if line and line not in [l["id"] for l in definition["lines"]]:
        raise ValueError("Elige una línea de la configuración del proyecto.")
    task_id = db.execute("""INSERT INTO farm_tasks(project,task_date,title,zone,line,assigned_to) VALUES(?,?,?,?,?,?)""",
                         (project_id, day.isoformat(), _text(data, "title", True, 160), zone or None, line or None,
                          _text(data, "assigned_to", limit=80) or None))
    return {"id": task_id}


def update_task(data):
    task_id = data.get("id")
    if type(task_id) is not int:
        raise ValueError("Elige una tarea.")
    status = data.get("status")
    if status not in ("planned", "done", "skipped"):
        raise ValueError("Elige pendiente, hecha u omitida.")
    hours = data.get("hours")
    if hours is not None and (type(hours) not in (int, float) or not math.isfinite(hours) or not 0 <= hours <= 24):
        raise ValueError("Escribe horas entre 0 y 24.")
    with db.connect() as conn:
        changed = conn.execute("""UPDATE farm_tasks SET status=?,hours=?,report=?,updated_at=CURRENT_TIMESTAMP
                                  WHERE id=? AND project=?""",
                               (status, hours, _text(data, "report", limit=1000) or None, task_id,
                                data.get("project", "valle-de-bravo"))).rowcount
    if not changed:
        raise ValueError("Esa tarea ya no existe.")
    return {"id": task_id}


def record_expense(data):
    project_id, definition = _project(data)
    day = _day(data)
    line = _text(data, "line", limit=80) or "shared"
    concepts = _concepts(definition)
    if line not in concepts:
        raise ValueError("Elige una línea de la configuración del proyecto.")
    concept = _text(data, "concept", True, 120)
    if concept not in concepts[line]:
        raise ValueError("Elige un concepto de esa línea.")
    kind = data.get("kind", "operating")
    if kind not in ("operating", "capex"):
        raise ValueError("Elige operación o inversión.")
    amount = _amount(data, "amount", "monto", positive=True)
    db.execute("""INSERT INTO cash_movements(move_date,kind,category,description,amount,project,line,concept)
                  VALUES(?,?,?,?,?,?,?,?)""",
               (day.isoformat(), "capex" if kind == "capex" else "operacion", concept,
                _text(data, "description", limit=300) or None, -amount, project_id,
                None if line == "shared" else line, concept))
    return {"concept": concept}


READS = {"operator_day": operator_day}
WRITES = {"record_collection": record_collection, "record_flock_check": record_flock_check,
          "record_batch_event": record_batch_event, "record_harvest": record_harvest,
          "add_task": add_task, "update_task": update_task, "record_expense": record_expense}
