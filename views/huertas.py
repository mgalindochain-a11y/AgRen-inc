from datetime import date

import streamlit as st

from modules.farm import db

st.title("Huertas")
st.caption("Un bloque de 24 camas (480 m²), ciclos cortos. Primera siembra planeada: febrero 2027. Sin ingresos en el plan.")

BEDS = [f"Cama {i:02d}" for i in range(1, 25)]
ACTIVITIES = ["Preparación de suelo", "Composta", "Siembra", "Riego", "Deshierbe", "Control de plagas", "Cosecha"]

with st.form("bed_log", clear_on_submit=True):
    c1, c2 = st.columns(2)
    log_date = c1.date_input("Fecha", value=date.today(), max_value=date.today())
    beds = c2.multiselect("Camas", BEDS)
    c1, c2, c3 = st.columns(3)
    activity = c1.selectbox("Actividad", ACTIVITIES)
    crop = c2.text_input("Cultivo")
    qty = c3.number_input("Cosecha (kg)", min_value=0.0, step=0.5, help="Solo para cosecha.")
    notes = st.text_input("Notas")
    if st.form_submit_button("Guardar", type="primary"):
        if not beds:
            st.error("Elige al menos una cama.")
        else:
            db.executemany(
                "INSERT INTO bed_log (log_date, bed, activity, crop, quantity_kg, notes) VALUES (?, ?, ?, ?, ?, ?)",
                [(log_date.isoformat(), b, activity, crop or None, qty / len(beds), notes or None) for b in beds],
            )
            st.success(f"{activity} registrada en {len(beds)} cama(s).")

log = db.read_df("SELECT log_date, bed, activity, crop, quantity_kg, notes FROM bed_log ORDER BY log_date DESC, bed")
if log.empty:
    st.caption("Sin actividad registrada todavía.")
else:
    last = log.groupby("bed").first().reindex(BEDS)
    st.subheader("Estado por cama (última actividad)")
    st.dataframe(last.reset_index().rename(columns={
        "bed": "Cama", "log_date": "Fecha", "activity": "Actividad", "crop": "Cultivo",
        "quantity_kg": "kg", "notes": "Notas"}), hide_index=True, width="stretch")
    st.subheader("Bitácora")
    st.dataframe(log.rename(columns={
        "log_date": "Fecha", "bed": "Cama", "activity": "Actividad", "crop": "Cultivo",
        "quantity_kg": "kg", "notes": "Notas"}), hide_index=True, width="stretch")
