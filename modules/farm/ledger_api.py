"""Local JSON request worker for the native farm workspace.

Node owns HTTP and starts this process on demand. Only named farm operations
cross the pipe; the SQLite store and model functions are shared with app.py.
"""
import json
import sqlite3
import sys
import traceback
from datetime import date, timedelta

from modules.farm import db, demo, ledger_commercial, ledger_production, ledger_reporting
from modules.farm.workspace_export import build_workspace_snapshot
from modules.farm import ledger_operator
from modules.projects import api as project_api


def overview_records(payload):
    end = date.fromisoformat(payload.get("date", date.today().isoformat()))
    start = end - timedelta(days=89)
    with db.connect() as conn:
        conn.row_factory = sqlite3.Row
        conn.execute("BEGIN")
        has_actuals = conn.execute(
            "SELECT EXISTS(SELECT 1 FROM daily_log WHERE is_demo=0) OR "
            "EXISTS(SELECT 1 FROM bed_log WHERE activity='Cosecha' AND is_demo=0)"
        ).fetchone()[0]
        has_examples = conn.execute(
            "SELECT EXISTS(SELECT 1 FROM daily_log WHERE is_demo=1) OR "
            "EXISTS(SELECT 1 FROM bed_log WHERE activity='Cosecha' AND is_demo=1)"
        ).fetchone()[0]
        show_demo = int(not has_actuals and has_examples)
        rows = conn.execute("""
            SELECT log_date AS date, 'eggs' AS kind, 'Huevos' AS product,
                   module AS location, eggs_collected AS quantity, 'huevos' AS unit
              FROM daily_log WHERE is_demo=? AND log_date BETWEEN ? AND ?
            UNION ALL
            SELECT log_date, 'crop', COALESCE(NULLIF(TRIM(crop), ''), 'Cosecha mixta'),
                   bed, SUM(quantity_kg), 'kg'
              FROM bed_log WHERE is_demo=? AND activity='Cosecha' AND log_date BETWEEN ? AND ?
             GROUP BY log_date, bed, COALESCE(NULLIF(TRIM(crop), ''), 'Cosecha mixta')
            ORDER BY date, kind, location, product
        """, (show_demo, start.isoformat(), end.isoformat()) * 2).fetchall()
    origin = "demo" if show_demo else "ledger"
    return {"fromDate": start.isoformat(), "asOf": end.isoformat(), "demo": bool(show_demo),
            "logs": [{**dict(row), "origin": origin} for row in rows]}


def snapshot(payload):
    cutoff = date.fromisoformat(payload.get("date", date.today().isoformat()))
    if cutoff > date.today():
        raise ValueError("Elige una fecha de corte de hoy o anterior.")
    return build_workspace_snapshot(cutoff)


READS = {"overview": overview_records, "snapshot": snapshot, "meta": lambda _: {"hasDemo": db.has_demo_data()},
         **ledger_production.READS, **ledger_commercial.READS, **ledger_reporting.READS, **project_api.READS, **ledger_operator.READS}
WRITES = {**ledger_production.WRITES, **ledger_commercial.WRITES, **ledger_reporting.WRITES,
          **project_api.WRITES, **ledger_operator.WRITES}


def dispatch(request):
    payload = request.get("payload", {})
    routes = {"read": READS, "write": WRITES}.get(request.get("operation"), {})
    action = routes.get(request.get("name"))
    if action is None:
        return {"status": 404, "error": "Operación de la granja desconocida."}
    if not isinstance(payload, dict):
        raise ValueError("Se esperaba un registro de la granja.")
    return {"status": 200, "data": action(payload)}


def main():
    db.init()
    if demo.should_autoseed():
        demo.seed()
    for line in sys.stdin:
        request_id = None
        try:
            req = json.loads(line)
            request_id = req["id"]
            result = dispatch(req)
            response = json.dumps({"id": request_id, **result}, allow_nan=False)
        except (ValueError, KeyError, TypeError, OverflowError) as exc:
            response = json.dumps({"id": request_id, "status": 400, "error": str(exc) or "Registro de la granja no válido."})
        except sqlite3.IntegrityError:
            response = json.dumps({"id": request_id, "status": 409, "error": "Este registro entra en conflicto con otro registro existente de la granja."})
        except Exception:
            traceback.print_exc(file=sys.stderr)
            response = json.dumps({"id": request_id, "status": 500, "error": "La bitácora no pudo completar esta operación."})
        print(response, flush=True)


if __name__ == "__main__":
    main()
