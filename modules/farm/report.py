"""Builds the farm's MonthlyReport in the shared-core format."""
from __future__ import annotations

import pandas as pd

from core.standard_output import KPI, Commitment, MonthlyReport
from modules.farm import db, metrics
from modules.farm.plan import get_settings

BUSINESS = "Agren"
CURRENCY = "MXN"


def build_monthly_report(period: str) -> MonthlyReport:
    s = get_settings()
    start, end = metrics.month_bounds(period)
    notes = []

    daily = metrics.production_daily(s)
    prod = metrics.production_summary(daily, start, end)

    sales = metrics.sales_df()
    month_sales = sales[sales["sale_date"].between(start, end)]
    revenue = float(month_sales["amount"].sum())

    cash = metrics.cash_df()
    month_cash = cash[cash["move_date"].between(start, end)]
    opex_rows = month_cash[month_cash["kind"] == "operacion"]
    operating_costs = float(-opex_rows["amount"].sum())
    non_labor = float(-opex_rows[~opex_rows["category"].isin(metrics.NON_LABOR_EXCLUDED)]["amount"].sum())
    capex = float(-month_cash[month_cash["kind"] == "capex"]["amount"].sum())
    funding = float(month_cash[month_cash["kind"].isin(["fondeo", "financiamiento"])]["amount"].clip(lower=0).sum())

    cash_end = metrics.cash_balance(end)
    runway = metrics.runway_months(period, cash_end)

    # Health KPIs
    sub_eggs = float(month_sales.loc[month_sales["channel"] == "suscripcion", "eggs"].sum())
    whl_eggs = float(month_sales.loc[month_sales["channel"] == "mayoreo", "eggs"].sum())
    sub_share = sub_eggs / (sub_eggs + whl_eggs) if (sub_eggs + whl_eggs) else None
    cost_per_egg = non_labor / prod["sellable"] if prod["sellable"] else None

    kpis = [
        KPI("Postura (huevos por gallina por día)", prod["lay_rate"], prod["plan_lay_rate"], "%"),
        KPI("Participación de suscripción", sub_share, float(s["plan_sub_share"]), "%"),
        KPI("Costo no laboral por huevo", cost_per_egg, float(s["plan_cost_per_egg"]), "$",
            higher_is_better=False),
    ]
    plan_vs_actual = [
        KPI("Huevo vendible", prod["sellable"], prod["plan_sellable"], "n"),
        KPI("Mortalidad anualizada", prod["mortality_annual"], float(s["plan_mortality_annual"]), "%",
            higher_is_better=False),
        KPI("Huevo roto o rechazado", prod["reject_rate"], float(s["plan_reject_rate"]), "%",
            higher_is_better=False),
    ]

    # Commitments
    closed = bool(int(s["ronda2_closed"]))
    pending = "" if closed else "proyectado: Ronda 2 sin cerrar"
    delivered = float(sales.loc[(sales["channel"] == "preventa") & (sales["sale_date"] <= end), "amount"].sum())
    presale_total = float(s["presale_total"])
    contribution = revenue - non_labor
    loan_interest = float(s["loan_principal"]) * float(s["loan_rate_annual"]) / 12
    royalty = max(contribution, 0) * float(s["royalty_pct"])
    terms_note = "términos por confirmar" if not float(s["loan_principal"]) else ""
    commitments = [
        Commitment("Nómina mensual", float(s["payroll_monthly"])),
        Commitment("Tramo A: intereses del mes", loan_interest, "; ".join(x for x in (pending, terms_note) if x)),
        Commitment("Tramo A: regalía sobre margen de contribución", royalty,
                   "; ".join(x for x in (pending, terms_note) if x)),
        Commitment("Tramo B: preventa por entregar (en producto)", max(presale_total - delivered, 0),
                   pending or f"entrega esperada ${presale_total / float(s['presale_months']):,.0f} por mes"),
    ]

    hours = db.scalar(
        "SELECT SUM(hours) FROM owner_hours WHERE week_start BETWEEN ? AND ?",
        (start.date().isoformat(), end.date().isoformat()),
    )

    days_in_month = (min(end, pd.Timestamp.today().normalize()) - start).days + 1
    if prod["days_logged"] and prod["days_logged"] < days_in_month:
        notes.append(f"Registro diario incompleto: {prod['days_logged']} de {days_in_month} días con datos.")
    if not prod["days_logged"]:
        notes.append("Sin registro diario de producción este mes.")
    if runway is not None and runway < 3:
        notes.append(f"Caja para {runway:,.1f} meses a la quema actual.")
    if db.has_demo_data():
        notes.append("Incluye datos de demostración.")

    return MonthlyReport(
        business=BUSINESS, period=period, currency=CURRENCY,
        revenue=revenue, operating_costs=operating_costs, capex=capex, funding_received=funding,
        cash_end=cash_end, runway_months=runway,
        kpis=kpis, plan_vs_actual=plan_vs_actual, commitments=commitments,
        owner_hours=float(hours) if hours is not None else None, notes=notes,
    )
