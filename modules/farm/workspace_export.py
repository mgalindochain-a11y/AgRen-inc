"""Read-only, local handoff from the AgRen ledger to the scenario planner."""
from __future__ import annotations

import hashlib
import json
import math
import sqlite3
from contextlib import closing
from datetime import date, timedelta
from decimal import Decimal, ROUND_HALF_UP

from modules.farm import db, plan

SCHEMA = "agren.workspace-snapshot.v1"
WINDOW_DAYS = 90
PLAN_FIELDS = {
    "plan_lay_rate": "posture", "plan_reject_rate": "rejectRate",
    "plan_sub_share": "subscriptionShare", "price_sub": "subscriptionPerEgg",
    "price_wholesale": "wholesalePerEgg", "plan_cost_per_egg": "nonLaborPerSellableEgg",
    "payroll_monthly": "payrollMonthly",
}


def _plan_inputs(conn):
    placeholders = ", ".join("?" for _ in PLAN_FIELDS)
    rows = conn.execute(f"SELECT key, value FROM settings WHERE key IN ({placeholders})", tuple(PLAN_FIELDS))
    stored = {k: json.loads(v) for k, v in rows}
    inputs = {}
    for key, output in PLAN_FIELDS.items():
        value = stored.get(key, plan.SETTINGS[key][0])
        if (type(value) not in (int, float) or not math.isfinite(value) or value < 0
                or (key in plan.PERCENT_KEYS and value > 1)):
            raise ValueError(f"Revisa el supuesto «{plan.SETTINGS[key][1]}» en Plan y ajustes.")
        inputs[output] = value
    return inputs, sorted(stored)


def _planning_assumptions(inputs):
    vals = {k: Decimal(str(v)) for k, v in inputs.items()}
    share = vals["subscriptionShare"]
    blended = share * vals["subscriptionPerEgg"] + (1 - share) * vals["wholesalePerEgg"]
    price = (12 * blended * (1 - vals["rejectRate"])).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    payroll = vals["payrollMonthly"].quantize(Decimal("1"), rounding=ROUND_HALF_UP)
    if price > 10000 or payroll > 10000000:
        raise ValueError("El precio o la nómina superan los límites del planificador.")
    return {
        "hens": plan.MODULES_PLANNED * plan.HENS_PER_MODULE,
        "layRate": float((100 * vals["posture"]).quantize(Decimal("0.1"), rounding=ROUND_HALF_UP)),
        "eggPrice": float(price), "monthlyOverhead": int(payroll), "cropYieldKg": 0,
    }


def build_workspace_snapshot(as_of: date | None = None) -> dict:
    as_of = as_of or date.today()
    start = as_of - timedelta(days=WINDOW_DAYS - 1)
    dates = (start.isoformat(), as_of.isoformat())
    path = db.db_path().resolve()
    file_info = path.stat()
    # Identify this physical local ledger without including its path in the export.
    # A copy at another path or a replacement file is treated as a separate source.
    identity = f"{path}\0{file_info.st_dev}\0{file_info.st_ino}"
    source_id = "agren-ledger-" + hashlib.sha256(identity.encode()).hexdigest()[:16]
    actuals = {}
    with closing(sqlite3.connect(path.as_uri() + "?mode=ro", uri=True)) as conn:
        conn.execute("BEGIN")  # Settings and production must describe the same read snapshot.
        source_plan, saved_keys = _plan_inputs(conn)
        for field, query in [
            ("eggs", "SELECT log_date, SUM(eggs_collected) FROM daily_log "
                     "WHERE is_demo = 0 AND log_date BETWEEN ? AND ? GROUP BY log_date"),
            ("cropKg", "SELECT log_date, SUM(quantity_kg) FROM bed_log WHERE is_demo = 0 "
                       "AND log_date BETWEEN ? AND ? AND activity = 'Cosecha' GROUP BY log_date"),
        ]:
            for day, total in conn.execute(query, dates):
                if (date.fromisoformat(day).isoformat() != day or not math.isfinite(total)
                        or total < 0 or (field == "eggs" and not isinstance(total, int))):
                    raise ValueError("Hay un total o una fecha de producción inválida en la bitácora.")
                row = actuals.setdefault(day, {"date": day, "eggs": None, "cropKg": None})
                row[field] = total if field == "eggs" else round(total, 6)
    return {
        "schema": SCHEMA, "source": "agren-sqlite", "sourceId": source_id,
        "fromDate": dates[0], "asOf": dates[1], "currency": "MXN", "demoExcluded": True,
        "actuals": [actuals[key] for key in sorted(actuals)], "plan": source_plan,
        "savedPlanKeys": saved_keys, "assumptions": _planning_assumptions(source_plan),
    }
