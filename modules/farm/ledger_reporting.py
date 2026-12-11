"""Native monthly reporting and operating-plan actions for the AgRen ledger."""
from __future__ import annotations

import math
import re
import sqlite3
from datetime import date, timedelta

from core.standard_output import to_markdown
from modules.farm import db, demo, plan
from modules.farm.report import build_monthly_report


def monthly_report(payload):
    period = payload.get("period", date.today().strftime("%Y-%m"))
    if not isinstance(period, str) or not re.fullmatch(r"\d{4}-(0[1-9]|1[0-2])", period):
        raise ValueError("Selecciona un mes para el reporte.")
    result = build_monthly_report(period)
    with db.connect() as conn:
        weeks = conn.execute(
            "SELECT week_start, hours FROM owner_hours WHERE substr(week_start,1,7) = ? ORDER BY week_start DESC",
            (period,),
        ).fetchall()
    return {"report": result.to_dict(), "markdown": to_markdown(result),
            "weeks": [{"date": day, "hours": count} for day, count in weeks]}


def record_owner_hours(payload):
    try:
        day = date.fromisoformat(payload["date"])
    except (KeyError, TypeError, ValueError):
        raise ValueError("Ingresa una fecha válida para la semana de trabajo.") from None
    hours = payload.get("hours")
    if type(hours) not in (int, float) or not math.isfinite(hours) or not 0 <= hours <= 168:
        raise ValueError("Las horas semanales del dueño deben estar entre 0 y 168.")
    monday = (day - timedelta(days=day.weekday())).isoformat()
    db.execute(
        """INSERT INTO owner_hours(week_start, hours) VALUES (?, ?)
           ON CONFLICT(week_start) DO UPDATE SET hours=excluded.hours, is_demo=0""", (monday, hours),
    )
    return {"week": monday}


def demo_counts():
    with db.connect() as conn:
        conn.execute("BEGIN")
        total = sum(conn.execute(f"SELECT COUNT(*) FROM {table} WHERE is_demo = 1").fetchone()[0]
                    for table in db.DATA_TABLES)
        protected = conn.execute("""
            SELECT (SELECT COUNT(*) FROM customers c WHERE c.is_demo=1 AND EXISTS
                (SELECT 1 FROM sales s WHERE s.customer_id=c.id AND s.is_demo=0))
              + (SELECT COUNT(*) FROM flocks f WHERE f.is_demo=1 AND EXISTS
                (SELECT 1 FROM daily_log d WHERE d.module=f.module AND d.is_demo=0))
        """).fetchone()[0]
    return {"total": total, "protected": protected}


def read_settings(_payload):
    return {"values": plan.get_settings(), "samples": demo_counts()}


def write_settings(payload):
    values = payload.get("values")
    if not isinstance(values, dict) or not values or values.keys() - plan.SETTINGS.keys():
        raise ValueError("Elige los campos del plan operativo que quieres guardar.")
    changed = {}
    for key, value in values.items():
        if type(value) not in (int, float) or not math.isfinite(value) or value < 0:
            raise ValueError("Los supuestos operativos deben ser números finitos no negativos.")
        if key in plan.PERCENT_KEYS and value > 1:
            raise ValueError("Los porcentajes deben estar entre 0 y 100%.")
        if key == "ronda2_closed" and value not in (0, 1):
            raise ValueError("Selecciona un estado válido para la ronda 2.")
        if isinstance(plan.SETTINGS[key][0], int):
            if value != int(value) or (key in ("ramp_weeks", "presale_months") and value < 1):
                raise ValueError("Las duraciones deben ser números enteros positivos.")
            value = int(value)
        changed[key] = value
    plan.save_settings(changed)
    return {"saved": list(changed)}


def change_demo(payload):
    action = payload.get("action")
    if payload.get("confirmed") is not True or action not in ("load", "clear"):
        raise ValueError("Confirma el cambio de los datos de ejemplo.")
    if action == "clear":
        demo.clear()
    else:
        try:
            demo.seed()
        except sqlite3.IntegrityError:
            raise ValueError("Las fechas o los nombres de parvada de ejemplo coinciden con registros existentes. Se canceló la carga de datos de ejemplo.") from None
    return demo_counts()


READS = {"report": monthly_report, "settings": read_settings}
WRITES = {"owner-hours": record_owner_hours, "plan-settings": write_settings, "demo-data": change_demo}
