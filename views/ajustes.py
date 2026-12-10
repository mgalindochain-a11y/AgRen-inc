from datetime import date

import streamlit as st

from modules.farm import db, demo, metrics
from modules.farm.plan import HENS_PER_MODULE, PERCENT_KEYS, SETTINGS, get_settings, save_settings

st.title("Plan y ajustes")

st.subheader("Módulos de gallinas")
hens = metrics.current_hens()
if not hens.empty:
    st.dataframe(hens.rename(columns={"module": "Módulo", "hens_placed": "Gallinas recibidas",
                                      "placed_on": "Llegada", "hens_alive": "Vivas"}),
                 hide_index=True, width="stretch")
with st.form("flock", clear_on_submit=True):
    st.markdown("**Registrar llegada de un lote**")
    c1, c2, c3 = st.columns(3)
    module = c1.text_input("Módulo", value=f"Módulo {len(hens) + 1}")
    placed = c2.number_input("Gallinas recibidas", min_value=1, value=HENS_PER_MODULE)
    placed_on = c3.date_input("Fecha de llegada", value=date.today())
    if st.form_submit_button("Guardar lote"):
        if module.strip() in set(hens["module"]):
            st.error("Ese módulo ya existe.")
        else:
            db.execute("INSERT INTO flocks (module, hens_placed, placed_on) VALUES (?, ?, ?)",
                       (module.strip(), placed, placed_on.isoformat()))
            st.rerun()

st.divider()
st.subheader("Supuestos del plan")
st.caption("Valores del modelo de septiembre 2026 (Becker 2.0). Los porcentajes se capturan como fracción: 0.72 = 72%.")
current = get_settings()
with st.form("settings"):
    values = {}
    cols = st.columns(2)
    for i, (key, (default, label, help_text)) in enumerate(SETTINGS.items()):
        col = cols[i % 2]
        if isinstance(default, int) and not isinstance(default, bool):
            values[key] = int(col.number_input(label, value=int(current[key]), step=1, help=help_text or None))
        else:
            step = 0.01 if key in PERCENT_KEYS else 0.5 if default < 100 else 1000.0
            values[key] = float(col.number_input(label, value=float(current[key]), step=step,
                                                 format="%.3f" if key in PERCENT_KEYS else "%.2f",
                                                 help=help_text or None))
    if st.form_submit_button("Guardar supuestos", type="primary"):
        save_settings(values)
        st.success("Supuestos guardados.")

st.divider()
st.subheader("Datos de demostración")
if db.has_demo_data():
    st.write("Hay datos de demostración cargados. Al borrarlos se conserva todo lo que hayas capturado tú.")
    if st.button("Borrar datos de demostración", type="primary"):
        demo.clear()
        st.rerun()
else:
    st.write("No hay datos de demostración.")
    if st.button("Cargar datos de demostración"):
        demo.seed()
        st.rerun()
