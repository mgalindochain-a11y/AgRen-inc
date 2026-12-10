"""SQLite storage for the farm module.

One local file (data/agren.db by default, override with AGREN_DB).
Dates are stored as ISO strings (YYYY-MM-DD). Rows created by the demo
seeder carry is_demo = 1 so they can be removed without touching real data.
"""
from __future__ import annotations

import os
import sqlite3
from pathlib import Path
from typing import Any, Iterable, Optional

import pandas as pd

ROOT = Path(__file__).resolve().parents[2]


def db_path() -> Path:
    return Path(os.environ.get("AGREN_DB", ROOT / "data" / "agren.db"))


SCHEMA = """
CREATE TABLE IF NOT EXISTS settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

-- One row per hen module (300 hens each in the plan).
CREATE TABLE IF NOT EXISTS flocks (
    id          INTEGER PRIMARY KEY,
    module      TEXT NOT NULL UNIQUE,
    hens_placed INTEGER NOT NULL CHECK (hens_placed > 0),
    placed_on   TEXT NOT NULL,
    is_demo     INTEGER NOT NULL DEFAULT 0
);

-- Daily capture, one row per module per day.
CREATE TABLE IF NOT EXISTS daily_log (
    id             INTEGER PRIMARY KEY,
    log_date       TEXT NOT NULL,
    module         TEXT NOT NULL,
    eggs_collected INTEGER NOT NULL CHECK (eggs_collected >= 0),
    eggs_rejected  INTEGER NOT NULL DEFAULT 0 CHECK (eggs_rejected >= 0),
    deaths         INTEGER NOT NULL DEFAULT 0 CHECK (deaths >= 0),
    feed_kg        REAL    NOT NULL DEFAULT 0 CHECK (feed_kg >= 0),
    entered_by     TEXT,
    notes          TEXT,
    is_demo        INTEGER NOT NULL DEFAULT 0,
    created_at     TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (log_date, module)
);

-- Huertas bed activity.
CREATE TABLE IF NOT EXISTS bed_log (
    id          INTEGER PRIMARY KEY,
    log_date    TEXT NOT NULL,
    bed         TEXT NOT NULL,
    activity    TEXT NOT NULL,
    crop        TEXT,
    quantity_kg REAL NOT NULL DEFAULT 0,
    notes       TEXT,
    is_demo     INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS customers (
    id              INTEGER PRIMARY KEY,
    name            TEXT NOT NULL,
    kind            TEXT NOT NULL CHECK (kind IN ('suscripcion', 'mayoreo')),
    zone            TEXT,
    dozens_per_week REAL NOT NULL DEFAULT 0,
    price_per_egg   REAL NOT NULL,
    started_on      TEXT NOT NULL,
    active          INTEGER NOT NULL DEFAULT 1,
    is_demo         INTEGER NOT NULL DEFAULT 0
);

-- Egg sales and deliveries. 'preventa' rows are deliveries against the
-- Ronda 2 presale (Tramo B): revenue, but no new cash.
CREATE TABLE IF NOT EXISTS sales (
    id          INTEGER PRIMARY KEY,
    sale_date   TEXT NOT NULL,
    customer_id INTEGER REFERENCES customers (id),
    channel     TEXT NOT NULL CHECK (channel IN ('suscripcion', 'mayoreo', 'preventa')),
    eggs        INTEGER NOT NULL CHECK (eggs >= 0),
    amount      REAL NOT NULL CHECK (amount >= 0),
    paid        INTEGER NOT NULL DEFAULT 1,
    notes       TEXT,
    is_demo     INTEGER NOT NULL DEFAULT 0
);

-- Every cash movement that is not an egg sale. Positive = money in.
CREATE TABLE IF NOT EXISTS cash_movements (
    id          INTEGER PRIMARY KEY,
    move_date   TEXT NOT NULL,
    kind        TEXT NOT NULL CHECK (kind IN ('operacion', 'capex', 'fondeo', 'financiamiento')),
    category    TEXT NOT NULL,
    description TEXT,
    amount      REAL NOT NULL,
    is_demo     INTEGER NOT NULL DEFAULT 0
);

-- Weekly estimate of the owner's hours on this business.
CREATE TABLE IF NOT EXISTS owner_hours (
    week_start TEXT PRIMARY KEY,
    hours      REAL NOT NULL CHECK (hours >= 0),
    is_demo    INTEGER NOT NULL DEFAULT 0
);
"""

DATA_TABLES = ["flocks", "daily_log", "bed_log", "customers", "sales", "cash_movements", "owner_hours"]


def connect() -> sqlite3.Connection:
    path = db_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(path)
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def init() -> None:
    with connect() as conn:
        conn.executescript(SCHEMA)


def execute(sql: str, params: Iterable[Any] = ()) -> int:
    with connect() as conn:
        cur = conn.execute(sql, tuple(params))
        return cur.lastrowid


def executemany(sql: str, rows: Iterable[Iterable[Any]]) -> None:
    with connect() as conn:
        conn.executemany(sql, [tuple(r) for r in rows])


def read_df(sql: str, params: Iterable[Any] = ()) -> pd.DataFrame:
    with connect() as conn:
        return pd.read_sql_query(sql, conn, params=tuple(params))


def scalar(sql: str, params: Iterable[Any] = ()) -> Optional[Any]:
    with connect() as conn:
        row = conn.execute(sql, tuple(params)).fetchone()
        return row[0] if row else None


def is_empty() -> bool:
    return all(scalar(f"SELECT COUNT(*) FROM {t}") == 0 for t in DATA_TABLES)


def has_demo_data() -> bool:
    return any(scalar(f"SELECT COUNT(*) FROM {t} WHERE is_demo = 1") for t in DATA_TABLES)


def clear_demo_data(conn: Optional[sqlite3.Connection] = None) -> None:
    if conn is None:
        with connect() as transaction:
            clear_demo_data(transaction)
        return
    for table in ["sales", "daily_log", "bed_log", "cash_movements", "owner_hours"]:
        conn.execute(f"DELETE FROM {table} WHERE is_demo = 1")
    # A real sale or daily observation may reference a sample customer or flock.
    conn.execute("""DELETE FROM customers WHERE is_demo = 1 AND NOT EXISTS
                    (SELECT 1 FROM sales WHERE customer_id = customers.id)""")
    conn.execute("""DELETE FROM flocks WHERE is_demo = 1 AND NOT EXISTS
                    (SELECT 1 FROM daily_log WHERE module = flocks.module)""")
