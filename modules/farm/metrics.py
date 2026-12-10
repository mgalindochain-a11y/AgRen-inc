"""Actual-vs-plan calculations for the farm module."""
from __future__ import annotations

from datetime import date
from typing import Dict, Optional

import pandas as pd

from modules.farm import db
from modules.farm.plan import get_settings

NON_LABOR_EXCLUDED = {"Nómina"}

DAILY_COLUMNS = ["log_date", "module", "eggs_collected", "eggs_rejected", "deaths", "feed_kg",
                 "hens", "sellable", "lay_rate", "plan_lay_rate", "plan_eggs", "plan_sellable"]


def flocks() -> pd.DataFrame:
    df = db.read_df("SELECT * FROM flocks ORDER BY placed_on, module")
    df["placed_on"] = pd.to_datetime(df["placed_on"])
    return df


def current_hens() -> pd.DataFrame:
    """Hens alive per module = placed minus all recorded deaths."""
    return db.read_df(
        """
        SELECT f.module, f.hens_placed, f.placed_on,
               f.hens_placed - COALESCE(SUM(d.deaths), 0) AS hens_alive
        FROM flocks f LEFT JOIN daily_log d ON d.module = f.module
        GROUP BY f.module ORDER BY f.placed_on, f.module
        """
    )


def production_daily(settings: Optional[Dict] = None) -> pd.DataFrame:
    """Daily log per module with hens alive and the plan for that day.

    Plan laying rate ramps linearly from 0 at placement to the target after
    `ramp_weeks`. Hens alive is placed minus deaths recorded on earlier days.
    """
    s = settings or get_settings()
    logs = db.read_df("SELECT * FROM daily_log")
    fl = flocks()
    if logs.empty or fl.empty:
        return pd.DataFrame(columns=DAILY_COLUMNS)

    logs["log_date"] = pd.to_datetime(logs["log_date"])
    logs = logs.merge(fl[["module", "hens_placed", "placed_on"]], on="module", how="inner")
    logs = logs.sort_values(["module", "log_date"]).reset_index(drop=True)
    logs["hens"] = logs["hens_placed"] - (logs.groupby("module")["deaths"].cumsum() - logs["deaths"])
    logs["sellable"] = logs["eggs_collected"] - logs["eggs_rejected"]
    logs["lay_rate"] = logs["eggs_collected"] / logs["hens"]
    age_days = (logs["log_date"] - logs["placed_on"]).dt.days
    ramp = (age_days / (float(s["ramp_weeks"]) * 7)).clip(lower=0, upper=1)
    logs["plan_lay_rate"] = float(s["plan_lay_rate"]) * ramp
    logs["plan_eggs"] = logs["hens"] * logs["plan_lay_rate"]
    logs["plan_sellable"] = logs["plan_eggs"] * (1 - float(s["plan_reject_rate"]))
    return logs


def _safe_div(a: float, b: float) -> Optional[float]:
    return a / b if b else None


def production_summary(daily: pd.DataFrame, start: pd.Timestamp, end: pd.Timestamp) -> Dict[str, Optional[float]]:
    d = daily[(daily["log_date"] >= start) & (daily["log_date"] <= end)] if not daily.empty else daily
    eggs = float(d["eggs_collected"].sum()) if not d.empty else 0.0
    hen_days = float(d["hens"].sum()) if not d.empty else 0.0
    deaths = float(d["deaths"].sum()) if not d.empty else 0.0
    return {
        "days_logged": int(d["log_date"].nunique()) if not d.empty else 0,
        "eggs": eggs,
        "rejected": float(d["eggs_rejected"].sum()) if not d.empty else 0.0,
        "sellable": float(d["sellable"].sum()) if not d.empty else 0.0,
        "plan_sellable": float(d["plan_sellable"].sum()) if not d.empty else 0.0,
        "lay_rate": _safe_div(eggs, hen_days),
        "plan_lay_rate": _safe_div(float(d["plan_eggs"].sum()), hen_days) if not d.empty else None,
        "reject_rate": _safe_div(float(d["eggs_rejected"].sum()) if not d.empty else 0.0, eggs),
        "mortality_annual": _safe_div(deaths, hen_days / 365) if hen_days else None,
        "deaths": deaths,
        "feed_kg": float(d["feed_kg"].sum()) if not d.empty else 0.0,
        "feed_per_hen_g": _safe_div(float(d["feed_kg"].sum()) * 1000, hen_days) if not d.empty else None,
    }


def sales_df() -> pd.DataFrame:
    df = db.read_df(
        """
        SELECT s.*, c.name AS customer
        FROM sales s LEFT JOIN customers c ON c.id = s.customer_id
        ORDER BY s.sale_date DESC, s.id DESC
        """
    )
    df["sale_date"] = pd.to_datetime(df["sale_date"])
    return df


def cash_df() -> pd.DataFrame:
    df = db.read_df("SELECT * FROM cash_movements ORDER BY move_date DESC, id DESC")
    df["move_date"] = pd.to_datetime(df["move_date"])
    return df


def cash_balance(as_of: pd.Timestamp) -> float:
    """Cash movements plus paid egg sales (presale deliveries bring no cash)."""
    cash = cash_df()
    sales = sales_df()
    moves = cash.loc[cash["move_date"] <= as_of, "amount"].sum() if not cash.empty else 0.0
    paid = sales[(sales["sale_date"] <= as_of) & (sales["paid"] == 1) & (sales["channel"] != "preventa")]
    return float(moves + paid["amount"].sum())


def month_bounds(period: str):
    start = pd.Timestamp(f"{period}-01")
    end = start + pd.offsets.MonthEnd(0)
    return start, end


def monthly_operating_cash(period: str) -> float:
    """Operating cash flow for a month: paid egg sales minus operating costs."""
    start, end = month_bounds(period)
    cash = cash_df()
    sales = sales_df()
    opex = cash[(cash["move_date"].between(start, end)) & (cash["kind"] == "operacion")]["amount"].sum()
    paid = sales[(sales["sale_date"].between(start, end)) & (sales["paid"] == 1) & (sales["channel"] != "preventa")]
    return float(paid["amount"].sum() + opex)


def runway_months(period: str, cash_end: float, lookback: int = 3) -> Optional[float]:
    """Months of cash left at the average operating burn of the last months.

    None means operations are not burning cash on average.
    """
    end = pd.Period(period, freq="M")
    flows = [monthly_operating_cash(str(end - i)) for i in range(lookback)]
    avg = sum(flows) / len(flows)
    if avg >= 0:
        return None
    return max(cash_end, 0) / -avg


def available_periods() -> list:
    dates = []
    for sql in ("SELECT MIN(log_date), MAX(log_date) FROM daily_log",
                "SELECT MIN(sale_date), MAX(sale_date) FROM sales",
                "SELECT MIN(move_date), MAX(move_date) FROM cash_movements"):
        with db.connect() as conn:
            dates.extend(v for v in conn.execute(sql).fetchone() if v)
    today = date.today().strftime("%Y-%m")
    if not dates:
        return [today]
    first = pd.Period(min(dates)[:7], freq="M")
    last = max(pd.Period(max(dates)[:7], freq="M"), pd.Period(today, freq="M"))
    return [str(p) for p in pd.period_range(first, last, freq="M")][::-1]
