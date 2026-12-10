from datetime import date, timedelta

import pandas as pd
import streamlit as st

from modules.farm import db, metrics

st.title("Registro diario")
st.caption("Una captura por módulo por día. Pensado para llenarse desde el celular en la granja.")

hens = metrics.current_hens()
if hens.empty:
    st.info("Aún no hay módulos de gallinas. Da de alta el primer lote en *Plan y ajustes*.")
    st.stop()

modules = hens["module"].tolist()

with st.form("daily_log", clear_on_submit=False):
    c1, c2 = st.columns(2)
    log_date = c1.date_input("Fecha", value=date.today(), max_value=date.today())
    module = c2.selectbox("Módulo", modules)
    c1, c2 = st.columns(2)
    eggs = c1.number_input("Huevos recolectados", min_value=0, step=1)
    rejected = c2.number_input("Rotos o rechazados", min_value=0, step=1)
    c1, c2 = st.columns(2)
    deaths = c1.number_input("Gallinas muertas", min_value=0, step=1)
    feed = c2.number_input("Alimento (kg)", min_value=0.0, step=0.5)
    entered_by = st.text_input("Capturó", key="entered_by")
    notes = st.text_area("Notas (salud, clima, rotación de potrero…)", height=80)
    submitted = st.form_submit_button("Guardar registro", type="primary", width="stretch")

if submitted:
    alive = int(hens.loc[hens["module"] == module, "hens_alive"].iloc[0])
    errors = []
    if rejected > eggs:
        errors.append("Los rotos no pueden ser más que los recolectados.")
    if eggs > alive * 1.1:
        errors.append(f"{eggs} huevos parece mucho para {alive} gallinas. Revisa la cifra.")
    if errors:
        for e in errors:
            st.error(e)
    else:
        existed = db.scalar("SELECT COUNT(*) FROM daily_log WHERE log_date = ? AND module = ?",
                            (log_date.isoformat(), module))
        db.execute(
            """
            INSERT INTO daily_log (log_date, module, eggs_collected, eggs_rejected, deaths, feed_kg, entered_by, notes)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT (log_date, module) DO UPDATE SET
                eggs_collected = excluded.eggs_collected, eggs_rejected = excluded.eggs_rejected,
                deaths = excluded.deaths, feed_kg = excluded.feed_kg,
                entered_by = excluded.entered_by, notes = excluded.notes, is_demo = 0
            """,
            (log_date.isoformat(), module, eggs, rejected, deaths, feed, entered_by or None, notes or None),
        )
        st.success(("Registro actualizado" if existed else "Registro guardado")
                   + f": {module}, {log_date:%d %b}, {eggs} huevos.")

# Missing days per module since placement
daily = metrics.production_daily()
yesterday = pd.Timestamp(date.today() - timedelta(days=1))
gaps = []
for _, f in hens.iterrows():
    placed = pd.Timestamp(f["placed_on"])
    expected = pd.date_range(max(placed, yesterday - timedelta(days=13)), yesterday, freq="D")
    logged = set(daily.loc[daily["module"] == f["module"], "log_date"]) if not daily.empty else set()
    missing = [d for d in expected if d not in logged]
    if missing:
        gaps.append(f"**{f['module']}**: " + ", ".join(d.strftime("%d %b") for d in missing))
if gaps:
    st.warning("Días sin registro (últimas 2 semanas):\n\n" + "\n\n".join(gaps))

st.subheader("Últimos 14 días")
if daily.empty:
    st.caption("Sin registros todavía.")
else:
    recent = daily[daily["log_date"] > yesterday - timedelta(days=14)].sort_values(
        ["log_date", "module"], ascending=[False, True])
    st.dataframe(
        recent[["log_date", "module", "hens", "eggs_collected", "eggs_rejected", "lay_rate",
                "plan_lay_rate", "deaths", "feed_kg"]].rename(columns={
            "log_date": "Fecha", "module": "Módulo", "hens": "Gallinas", "eggs_collected": "Huevos",
            "eggs_rejected": "Rotos", "lay_rate": "Postura", "plan_lay_rate": "Postura plan",
            "deaths": "Muertes", "feed_kg": "Alimento kg"}),
        hide_index=True, width="stretch",
        column_config={
            "Fecha": st.column_config.DateColumn(format="ddd DD MMM"),
            "Postura": st.column_config.NumberColumn(format="percent"),
            "Postura plan": st.column_config.NumberColumn(format="percent"),
        },
    )
