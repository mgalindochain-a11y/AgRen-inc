"""Streamlit view of a MonthlyReport, shared by every business module."""
from __future__ import annotations

import json

import streamlit as st

from core.standard_output import MonthlyReport, fmt_value, to_markdown

STATUS_ICON = {"ok": "🟢", "alerta": "🔴", "sin datos": "⚪"}


def render_report(r: MonthlyReport) -> None:
    money = lambda v: fmt_value(v, "$")  # noqa: E731

    cols = st.columns(4)
    cols[0].metric("Ingresos", money(r.revenue))
    cols[1].metric("Costos de operación", money(r.operating_costs))
    cols[2].metric("Margen", money(r.margin))
    cols[3].metric("Caja al cierre", money(r.cash_end))
    cols = st.columns(4)
    cols[0].metric("Capex", money(r.capex))
    cols[1].metric("Fondeo recibido", money(r.funding_received))
    cols[2].metric("Pista de caja",
                   "Sin quema" if r.runway_months is None else f"{r.runway_months:,.1f} meses")
    cols[3].metric("Horas del dueño", fmt_value(r.owner_hours, "n"))

    st.subheader("KPIs de salud")
    _kpi_table(r.kpis + r.plan_vs_actual, r.currency)

    st.subheader("Compromisos")
    st.dataframe(
        [{"Compromiso": c.name, "Monto": money(c.amount), "Nota": c.note} for c in r.commitments],
        hide_index=True, width="stretch",
    )
    if r.notes:
        st.subheader("Notas")
        for n in r.notes:
            st.markdown(f"- {n}")

    left, right = st.columns(2)
    left.download_button("Descargar Markdown", to_markdown(r),
                         file_name=f"{r.business.lower()}-{r.period}.md", mime="text/markdown")
    right.download_button("Descargar JSON (formato común)", json.dumps(r.to_dict(), indent=2, ensure_ascii=False),
                          file_name=f"{r.business.lower()}-{r.period}.json", mime="application/json")


def _kpi_table(kpis, currency: str) -> None:
    st.dataframe(
        [
            {
                "": STATUS_ICON[k.status],
                "Indicador": k.name,
                "Real": fmt_value(k.actual, k.unit, currency),
                "Plan": fmt_value(k.plan, k.unit, currency),
                "Diferencia": (f"{k.gap * 100:+.1f} pts" if k.unit == "%" and k.gap is not None
                               else fmt_value(k.gap, k.unit, currency)),
            }
            for k in kpis
        ],
        hide_index=True, width="stretch",
    )
