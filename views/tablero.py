from datetime import date, timedelta

import pandas as pd
import streamlit as st

from core.standard_output import fmt_value
from modules.farm import metrics
from modules.farm.plan import HENS_PER_MODULE, MODULES_PLANNED, get_settings

st.title("Tablero: real vs. plan")

s = get_settings()
daily = metrics.production_daily(s)
if daily.empty:
    st.info("Sin registros de producción todavía. Empieza en *Registro diario*.")
    st.stop()

window = st.segmented_control("Periodo", ["7 días", "30 días", "Todo"], default="30 días")
end = pd.Timestamp(date.today())
start = {"7 días": end - timedelta(days=6), "30 días": end - timedelta(days=29)}.get(
    window or "30 días", daily["log_date"].min())
summary = metrics.production_summary(daily, start, end)
hens = metrics.current_hens()


def delta(actual, plan, unit, higher_is_better=True):
    if actual is None or plan is None:
        return None, "off"
    gap = actual - plan
    return (f"{gap * 100:+.1f} pts vs. plan" if unit == "%" else f"{gap:+,.0f} vs. plan",
            "normal" if higher_is_better else "inverse")


c = st.columns(4)
c[0].metric("Gallinas vivas", f"{int(hens['hens_alive'].sum()):,}",
            f"{len(hens)} de {MODULES_PLANNED} módulos", delta_color="off")
d, col = delta(summary["lay_rate"], summary["plan_lay_rate"], "%")
c[1].metric("Postura", fmt_value(summary["lay_rate"], "%"), d, delta_color=col)
d, col = delta(summary["sellable"], summary["plan_sellable"], "n")
c[2].metric("Huevo vendible", f"{summary['sellable']:,.0f}", d, delta_color=col)
d, col = delta(summary["mortality_annual"], float(s["plan_mortality_annual"]), "%", False)
c[3].metric("Mortalidad anualizada", fmt_value(summary["mortality_annual"], "%"), d, delta_color=col)

c = st.columns(4)
d, col = delta(summary["reject_rate"], float(s["plan_reject_rate"]), "%", False)
c[0].metric("Roto o rechazado", fmt_value(summary["reject_rate"], "%"), d, delta_color=col)
c[1].metric("Alimento por gallina", fmt_value(summary["feed_per_hen_g"], "n") + " g/día")
c[2].metric("Días con registro", f"{summary['days_logged']}")
full_capacity = MODULES_PLANNED * HENS_PER_MODULE * float(s["plan_lay_rate"]) * (1 - float(s["plan_reject_rate"])) * 30.4
c[3].metric("Meta mensual (3 módulos)", f"{full_capacity / 1000:,.1f} mil", help="Huevo vendible por mes con 900 gallinas en plena postura.")

st.divider()
period = daily[(daily["log_date"] >= start) & (daily["log_date"] <= end)]

left, right = st.columns(2)
with left:
    st.subheader("Huevo vendible por día")
    by_day = period.groupby("log_date")[["sellable", "plan_sellable"]].sum().rename(
        columns={"sellable": "Real", "plan_sellable": "Plan"})
    st.line_chart(by_day, color=["#c0812f", "#2f7653"], height=300)
with right:
    st.subheader("Postura por módulo")
    rate = period.pivot_table(index="log_date", columns="module", values="lay_rate", aggfunc="mean")
    sums = period.groupby("log_date")[["plan_eggs", "hens"]].sum()
    plan_rate = (sums["plan_eggs"] / sums["hens"]).rename("Plan")
    st.line_chart(rate.join(plan_rate) * 100, height=300, y_label="%")

st.subheader("Resumen semanal")
weekly = period.assign(Semana=period["log_date"].dt.to_period("W-SUN").dt.start_time).groupby("Semana").agg(
    Huevos=("eggs_collected", "sum"), Vendible=("sellable", "sum"), Plan=("plan_sellable", "sum"),
    Muertes=("deaths", "sum"), Alimento_kg=("feed_kg", "sum"),
    gallina_dias=("hens", "sum"), plan_eggs=("plan_eggs", "sum"))
weekly["Postura"] = weekly["Huevos"] / weekly["gallina_dias"]
weekly["Postura plan"] = weekly["plan_eggs"] / weekly["gallina_dias"]
weekly["Cumplimiento"] = weekly["Vendible"] / weekly["Plan"]
st.dataframe(
    weekly.drop(columns=["gallina_dias", "plan_eggs"]).sort_index(ascending=False).reset_index(),
    hide_index=True, width="stretch",
    column_config={
        "Semana": st.column_config.DateColumn(format="DD MMM YYYY"),
        "Plan": st.column_config.NumberColumn(format="%.0f"),
        "Postura": st.column_config.NumberColumn(format="percent"),
        "Postura plan": st.column_config.NumberColumn(format="percent"),
        "Cumplimiento": st.column_config.NumberColumn(format="percent"),
    },
)
st.caption("Plan: postura objetivo con subida lineal desde la llegada de cada lote, sobre las gallinas vivas de ese día.")
