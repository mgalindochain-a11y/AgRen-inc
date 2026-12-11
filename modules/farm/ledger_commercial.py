"""Native workspace actions for the existing customer, sales and cash ledger."""
from datetime import date
import math
import sqlite3

import pandas as pd

from modules.farm import db, metrics
from modules.farm.plan import get_settings, HENS_PER_MODULE, MODULES_PLANNED


CATEGORIES = {
    "operacion": ["Alimento", "Nómina", "Sanidad", "Empaque", "Entrega y combustible", "Servicios", "Otros"],
    "capex": ["Aves", "Gallinero móvil", "Cercas y potreros", "Vehículo", "Equipo", "Huertas", "Otros"],
    "fondeo": ["Ronda 1", "Ronda 2", "Aportación de socios"],
    "financiamiento": ["Ronda 2 Tramo A", "Pago de intereses", "Pago de capital", "Regalía"],
}


def _date(value, *, past_only=False):
    try:
        parsed = date.fromisoformat(value)
    except (ValueError, TypeError):
        raise ValueError("Elige una fecha válida.") from None
    if parsed.isoformat() != value or (past_only and parsed > date.today()):
        raise ValueError("Elige una fecha válida de la bitácora.")
    return value


def _number(value, label, *, whole=False, positive=False):
    if (type(value) not in (int, float) or not math.isfinite(value) or value < 0
            or value > 1_000_000_000 or (whole and value != int(value)) or (positive and value == 0)):
        raise ValueError(f"Ingresa un valor válido para {label}.")
    return int(value) if whole else value


def _flag(value, label):
    if type(value) is not bool:
        raise ValueError(f"Elige un valor válido para {label}.")
    return int(value)


def _text(value, label, *, required=False):
    if not isinstance(value, str) or len(value) > 1000 or (required and not value.strip()):
        raise ValueError(f"Ingresa un valor válido para {label}.")
    return value.strip()


def _choice(value, choices, label):
    if not isinstance(value, str) or value not in choices:
        raise ValueError(f"Elige un valor válido para {label}.")
    return value


def _rows(conn, sql, params=()):
    conn.row_factory = sqlite3.Row
    return [dict(row) for row in conn.execute(sql, params)]


def _pending(conn, day):
    return _rows(conn, """
        SELECT id, dozens_per_week, price_per_egg FROM customers c
        WHERE active = 1 AND kind = 'suscripcion' AND started_on <= ? AND dozens_per_week > 0
          AND NOT EXISTS (SELECT 1 FROM sales s WHERE s.customer_id = c.id
                          AND s.sale_date = ? AND s.channel = 'suscripcion')
        ORDER BY id
    """, (day, day))


def _delivery_totals(pending):
    return {
        "customers": len(pending),
        "eggs": sum(int(r["dozens_per_week"] * 12) for r in pending),
        "amount": round(sum(int(r["dozens_per_week"] * 12) * r["price_per_egg"] for r in pending), 2),
    }


def delivery_preview(payload):
    day = _date(payload.get("date", date.today().isoformat()), past_only=True)
    with db.connect() as conn:
        return _delivery_totals(_pending(conn, day))


def deliveries(payload):
    day = _date(payload.get("date"), past_only=True)
    paid = _flag(payload.get("paid"), "estado de pago")
    with db.connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        pending = _pending(conn, day)
        rows = []
        for r in pending:
            eggs = int(r["dozens_per_week"] * 12)
            rows.append((day, r["id"], eggs, round(eggs * r["price_per_egg"], 2), paid))
        conn.executemany("""
            INSERT INTO sales (sale_date, customer_id, channel, eggs, amount, paid)
            VALUES (?, ?, 'suscripcion', ?, ?, ?)
        """, rows)
        return _delivery_totals(pending)


def save_customer(payload):
    name = _text(payload.get("name"), "nombre del cliente", required=True)
    zone = _text(payload.get("zone", ""), "zona de entrega")
    dozens = _number(payload.get("dozens_per_week", 0), "cantidad semanal")
    if not math.isclose(dozens * 12, round(dozens * 12), abs_tol=1e-8, rel_tol=0):
        raise ValueError("La cantidad semanal debe ser un número entero de huevos.")
    price = _number(payload.get("price_per_egg"), "precio por huevo")
    active = _flag(payload.get("active", True), "estado del cliente")
    if payload.get("id") is None:
        kind = _choice(payload.get("kind"), ["suscripcion", "mayoreo"], "tipo de cliente")
        start = _date(payload.get("started_on"))
        customer_id = db.execute("""
            INSERT INTO customers (name, kind, zone, dozens_per_week, price_per_egg, started_on, active)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        """, (name, kind, zone or None, dozens, price, start, active))
    else:
        customer_id = _number(payload["id"], "cliente", whole=True, positive=True)
        with db.connect() as conn:
            updated = conn.execute("""
                UPDATE customers SET name=?, zone=?, dozens_per_week=?, price_per_egg=?, active=?
                WHERE id=?
            """, (name, zone or None, dozens, price, active, customer_id))
            if not updated.rowcount:
                raise ValueError("El cliente ya no existe.")
    return {"id": customer_id}


def record_sale(payload):
    day = _date(payload.get("date"), past_only=True)
    channel = _choice(payload.get("channel"), ["mayoreo", "suscripcion", "preventa"], "canal de venta")
    eggs = _number(payload.get("eggs"), "conteo de huevos", whole=True, positive=True)
    price = _number(payload.get("price_per_egg", 0), "precio por huevo")
    customer_id = payload.get("customer_id")
    paid = _flag(payload.get("paid", False), "estado de pago")
    notes = _text(payload.get("notes", ""), "nota de la venta")
    settings = get_settings()
    with db.connect() as conn:
        if customer_id is not None:
            customer_id = _number(customer_id, "cliente", whole=True, positive=True)
            customer = conn.execute("SELECT price_per_egg FROM customers WHERE id=?", (customer_id,)).fetchone()
            if customer is None:
                raise ValueError("El cliente ya no existe.")
            default_price = customer[0]
        else:
            default_price = settings["price_wholesale" if channel == "mayoreo" else "price_sub"]
        amount = round(eggs * (price or default_price), 2)
        sale_id = conn.execute("""
            INSERT INTO sales (sale_date, customer_id, channel, eggs, amount, paid, notes)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        """, (day, customer_id, channel, eggs, amount, paid if channel != "preventa" else 0, notes or None)).lastrowid
    return {"id": sale_id, "amount": amount}


def sales_data(payload):
    day = _date(payload.get("date", date.today().isoformat()), past_only=True)
    with db.connect() as conn:
        customers = _rows(conn, "SELECT * FROM customers ORDER BY active DESC, name COLLATE NOCASE, id")
        sales = _rows(conn, """
            SELECT s.*, c.name AS customer FROM sales s LEFT JOIN customers c ON c.id=s.customer_id
            ORDER BY s.sale_date DESC, s.id DESC
        """)
        today_deliveries = _delivery_totals(_pending(conn, day))
    settings = get_settings()
    active = [c for c in customers if c["kind"] == "suscripcion" and c["active"] and c["started_on"] <= day]
    committed = sum(c["dozens_per_week"] for c in active)
    target = (MODULES_PLANNED * HENS_PER_MODULE * settings["plan_lay_rate"] * (1 - settings["plan_reject_rate"])
              * 7 * settings["plan_sub_share"] / 12)
    typical = committed / len(active) if committed else 2
    delivered = sum(s["amount"] for s in sales if s["channel"] == "preventa" and s["sale_date"] <= day)
    months = {}
    for row in sales:
        period = row["sale_date"][:7]
        month = months.setdefault(period, {"period": period, "mayoreo": 0, "suscripcion": 0, "preventa": 0})
        month[row["channel"]] += row["amount"]
    return {
        "customers": customers, "sales": sales, "months": list(months.values()), "deliveries": today_deliveries,
        "subscribers": len(active), "committed": committed, "target": target,
        "needed": math.ceil(max(target - committed, 0) / typical),
        "presale": {"planned": settings["presale_total"], "delivered": delivered,
                    "monthly": settings["presale_total"] / settings["presale_months"] if settings["presale_months"] else None,
                    "closed": bool(settings["ronda2_closed"])},
        "prices": {"mayoreo": settings["price_wholesale"], "suscripcion": settings["price_sub"]},
    }


def cash_movement(payload):
    day = _date(payload.get("date"))
    kind = _choice(payload.get("kind"), CATEGORIES, "tipo de movimiento")
    category = _choice(payload.get("category"), CATEGORIES[kind], "categoría de caja")
    amount = _number(payload.get("amount"), "monto", positive=True)
    direction = _choice(payload.get("direction"), ["in", "out"], "dirección")
    description = _text(payload.get("description", ""), "descripción")
    signed = round(amount, 2) * (1 if direction == "in" else -1)
    if not signed:
        raise ValueError("Ingresa al menos un centavo.")
    move_id = db.execute("""
        INSERT INTO cash_movements (move_date, kind, category, description, amount) VALUES (?, ?, ?, ?, ?)
    """, (day, kind, category, description or None, signed))
    return {"id": move_id}


def cash_data(payload):
    day = _date(payload.get("date", date.today().isoformat()), past_only=True)
    period = day[:7]
    balance = metrics.cash_balance(pd.Timestamp(day))
    with db.connect() as conn:
        movements = _rows(conn, """
            SELECT move_date AS date, kind, category, description, amount, is_demo, id
            FROM cash_movements
            UNION ALL
            SELECT s.sale_date, 'sales', s.channel, c.name, s.amount, s.is_demo, s.id
            FROM sales s LEFT JOIN customers c ON c.id=s.customer_id
            WHERE s.paid=1 AND s.channel!='preventa'
            ORDER BY date DESC, id DESC
        """)
    monthly = {}
    for row in movements:
        key = row["date"][:7]
        totals = monthly.setdefault(key, {"period": key, "inflow": 0, "outflow": 0})
        if row["amount"] >= 0:
            totals["inflow"] += row["amount"]
        else:
            totals["outflow"] -= row["amount"]
    return {
        "balance": balance, "operatingCash": metrics.monthly_operating_cash(period),
        "runway": metrics.runway_months(period, balance), "categories": CATEGORIES,
        "months": list(monthly.values()), "movements": movements,
    }


READS = {"sales": sales_data, "delivery-preview": delivery_preview, "cash": cash_data}
WRITES = {"customer": save_customer, "sale": record_sale, "deliveries": deliveries, "cash-movement": cash_movement}
