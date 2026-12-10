from datetime import date, timedelta

import streamlit as st

from core.render import render_report
from modules.farm import db, metrics
from modules.farm.report import build_monthly_report

st.title("Reporte mensual")
st.caption("Formato común (shared core v1): el mismo reporte que darán albercas, tienda y marcas. "
           "Sirve para socios y para decidir dónde va la siguiente hora o peso.")

period = st.selectbox("Mes", metrics.available_periods())
render_report(build_monthly_report(period))

st.divider()
st.subheader("Horas del dueño en este negocio")
st.caption("Estimación rápida, una vez por semana. Dos minutos, sin software de tiempos.")
monday = date.today() - timedelta(days=date.today().weekday())
with st.form("owner_hours"):
    c1, c2 = st.columns(2)
    week = c1.date_input("Semana que empieza el lunes", value=monday)
    hours = c2.number_input("Horas", min_value=0.0, step=1.0)
    if st.form_submit_button("Guardar horas"):
        week_start = week - timedelta(days=week.weekday())
        db.execute(
            "INSERT INTO owner_hours (week_start, hours) VALUES (?, ?) "
            "ON CONFLICT (week_start) DO UPDATE SET hours = excluded.hours, is_demo = 0",
            (week_start.isoformat(), hours),
        )
        st.success(f"Semana del {week_start:%d %b}: {hours:g} horas.")
        st.rerun()
