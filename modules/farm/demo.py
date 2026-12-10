"""Illustrative demo data, dated relative to today. Every row has is_demo = 1.

Story: module 1 arrived ~5.5 weeks ago, module 2 ~10 days ago, module 3 not
yet. Laying runs slightly below plan, a few subscribers and two wholesale
buyers, Ronda 1 cash in, Ronda 2 not closed. Not real Agren data.
"""
from __future__ import annotations

import random
from datetime import date, timedelta

from modules.farm import db

FLAG = "demo_initialized"


def should_autoseed() -> bool:
    """Seed only on a brand-new database, never again after the user clears it."""
    return db.is_empty() and not db.scalar("SELECT COUNT(*) FROM settings WHERE key = ?", (FLAG,))


def seed(today: date = None) -> None:
    with db.connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        if any(conn.execute(f"SELECT 1 FROM {table} WHERE is_demo = 1 LIMIT 1").fetchone()
               for table in db.DATA_TABLES):
            return
        _seed(conn, today or date.today())


def _seed(conn, today: date) -> None:
    rng = random.Random(42)
    yesterday = today - timedelta(days=1)

    flocks = [("Módulo 1", 300, today - timedelta(days=38)), ("Módulo 2", 300, today - timedelta(days=10))]
    conn.executemany("INSERT INTO flocks (module, hens_placed, placed_on, is_demo) VALUES (?, ?, ?, 1)",
                   [(m, n, d.isoformat()) for m, n, d in flocks])

    logs, total_feed = [], 0.0
    for module, placed, placed_on in flocks:
        alive = placed
        d = placed_on
        while d <= yesterday:
            if rng.random() < 0.06:  # a missed day now and then
                d += timedelta(days=1)
                continue
            age = (d - placed_on).days
            lay = 0.72 * min(1.0, age / 42) * rng.uniform(0.86, 1.02)
            eggs = int(alive * lay)
            rejected = int(eggs * rng.uniform(0.03, 0.08))
            deaths = 1 if rng.random() < alive * 0.0004 else 0
            feed = round(alive * rng.uniform(0.11, 0.125), 1)
            total_feed += feed
            logs.append((d.isoformat(), module, eggs, rejected, deaths, feed, "Demo"))
            alive -= deaths
            d += timedelta(days=1)
    conn.executemany(
        "INSERT INTO daily_log (log_date, module, eggs_collected, eggs_rejected, deaths, feed_kg, entered_by, is_demo) "
        "VALUES (?, ?, ?, ?, ?, ?, ?, 1)", logs)

    first_sale = flocks[0][2] + timedelta(days=21)
    customers = []
    for i in range(1, 15):
        customers.append((f"Suscriptor {i:02d}", "suscripcion", rng.choice(["Centro", "Avándaro", "Colorines"]),
                          rng.choice([1, 2, 2]), 8.0, (first_sale + timedelta(days=rng.randint(0, 14))).isoformat()))
    customers += [("Mayorista A", "mayoreo", "Valle de Bravo", 15, 5.0, first_sale.isoformat()),
                  ("Restaurante B", "mayoreo", "Valle de Bravo", 10, 5.5, (first_sale + timedelta(days=7)).isoformat())]
    for c in customers:
        conn.execute("INSERT INTO customers (name, kind, zone, dozens_per_week, price_per_egg, started_on, is_demo) "
                   "VALUES (?, ?, ?, ?, ?, ?, 1)", c)
    rows = conn.execute("SELECT id, kind, dozens_per_week, price_per_egg, started_on FROM customers WHERE is_demo = 1").fetchall()

    sales = []
    d = first_sale
    while d <= yesterday:
        for customer_id, kind, dozens, price, started_on in rows:
            if started_on <= d.isoformat():
                eggs = int(dozens * 12)
                paid = 0 if (d > today - timedelta(days=7) and kind == "mayoreo") else 1
                sales.append((d.isoformat(), customer_id, kind, eggs, eggs * price, paid))
        d += timedelta(days=7)
    conn.executemany("INSERT INTO sales (sale_date, customer_id, channel, eggs, amount, paid, is_demo) "
                   "VALUES (?, ?, ?, ?, ?, ?, 1)", sales)

    m1 = flocks[0][2]
    cash = [
        (m1 - timedelta(days=45), "fondeo", "Ronda 1", "Aportación en efectivo", 450000),
        (m1 - timedelta(days=30), "capex", "Gallinero móvil", "Gallinero módulo 1", -85000),
        (m1 - timedelta(days=25), "capex", "Cercas y potreros", "Cerca eléctrica y potreros", -38000),
        (m1 - timedelta(days=2), "capex", "Aves", "300 pollitas módulo 1", -54000),
        (flocks[1][2] - timedelta(days=20), "capex", "Gallinero móvil", "Gallinero módulo 2", -85000),
        (flocks[1][2] - timedelta(days=1), "capex", "Aves", "300 pollitas módulo 2", -54000),
    ]
    d = m1
    while d <= yesterday:
        cash.append((d, "operacion", "Nómina", "Nómina quincenal", -12000))
        d += timedelta(days=14)
    d = m1
    while d <= yesterday:
        cash.append((d, "operacion", "Alimento", "Alimento semanal", -round(total_feed / max((yesterday - m1).days, 1) * 7 * 9.5)))
        d += timedelta(days=7)
    for month_start in {date(x.year, x.month, 1) for x in (m1, today)}:
        if month_start <= today:
            cash += [(max(month_start, m1), "operacion", "Empaque", "Cajas y etiquetas", -3500),
                     (max(month_start, m1), "operacion", "Sanidad", "Vacunas y vitaminas", -2500),
                     (max(month_start, m1), "operacion", "Entrega y combustible", "Rutas de entrega", -4000)]
    conn.executemany("INSERT INTO cash_movements (move_date, kind, category, description, amount, is_demo) "
                   "VALUES (?, ?, ?, ?, ?, 1)", [(d.isoformat(), k, c, desc, a) for d, k, c, desc, a in cash])

    monday = today - timedelta(days=today.weekday())
    conn.executemany("INSERT INTO owner_hours (week_start, hours, is_demo) VALUES (?, ?, 1)",
                   [((monday - timedelta(weeks=w)).isoformat(), rng.choice([6, 8, 10, 12, 14])) for w in range(1, 8)])

    conn.executemany(
        "INSERT INTO bed_log (log_date, bed, activity, crop, notes, is_demo) VALUES (?, ?, ?, ?, ?, 1)",
        [((today - timedelta(days=12)).isoformat(), f"Cama {i:02d}", "Preparación de suelo", None,
          "Preparación para siembra de febrero") for i in range(1, 9)]
        + [((today - timedelta(days=5)).isoformat(), f"Cama {i:02d}", "Composta", None, "Gallinaza compostada")
           for i in range(1, 5)],
    )
    conn.execute("INSERT OR REPLACE INTO settings (key, value) VALUES (?, 'true')", (FLAG,))


def clear() -> None:
    with db.connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        db.clear_demo_data(conn)
        conn.execute("INSERT OR REPLACE INTO settings (key, value) VALUES (?, 'true')", (FLAG,))
