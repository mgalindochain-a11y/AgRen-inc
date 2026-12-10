"""Agren farm module: entry point. Run with `streamlit run app.py`."""
from __future__ import annotations

import streamlit as st

from modules.farm import db, demo

st.set_page_config(page_title="Agren | Granja", page_icon="🥚", layout="wide")

db.init()
if demo.should_autoseed():
    # Brand-new database: load demo data so the prototype has something to show.
    demo.seed()

pages = {
    "Operación": [
        st.Page("views/registro.py", title="Registro diario", icon="📝", default=True),
        st.Page("views/tablero.py", title="Tablero vs. plan", icon="📊"),
        st.Page("views/huertas.py", title="Huertas", icon="🌱"),
    ],
    "Negocio": [
        st.Page("views/ventas.py", title="Clientes y ventas", icon="🧺"),
        st.Page("views/caja.py", title="Caja", icon="💵"),
        st.Page("views/reporte.py", title="Reporte mensual", icon="📄"),
        st.Page("views/planeacion.py", title="Planeación de escenarios", icon="📈"),
    ],
    "Configuración": [
        st.Page("views/ajustes.py", title="Plan y ajustes", icon="⚙️"),
    ],
}

with st.sidebar:
    st.markdown("## 🥚 Agren")
    st.caption("Módulo 1 · Granja · Huevo de pastoreo")

if db.has_demo_data():
    st.warning("Estás viendo **datos de demostración**. Bórralos en *Plan y ajustes* "
               "antes de capturar datos reales.", icon="🧪")

st.navigation(pages).run()
