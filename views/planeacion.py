import json
import os
import sqlite3
from datetime import date
from urllib.parse import urlsplit

import streamlit as st

from modules.farm.workspace_export import build_workspace_snapshot

st.title("Planeación de escenarios")
st.write("Lleva una copia de la producción y los supuestos al espacio de planeación. "
         "Las capturas diarias y el reporte mensual se mantienen en esta bitácora.")
cutoff = st.date_input("Fecha de corte", value=date.today(), max_value=date.today())
try:
    snapshot = build_workspace_snapshot(cutoff)
except (ValueError, ArithmeticError, OSError, sqlite3.Error) as error:
    st.error(f"No se pudo preparar la copia. {error}")
    st.stop()

st.subheader("Producción registrada")
st.write(f"Del {snapshot['fromDate']} al {snapshot['asOf']}, hay "
         f"{len(snapshot['actuals'])} días con recolección de huevo o cosecha de Huertas. "
         "La copia contiene totales diarios de registros reales y excluye las filas de demostración.")
st.caption("Incluye huevo recolectado antes del rechazo y cosecha en kilogramos, sumada entre camas. "
           "El archivo omite nombres, notas y datos de clientes o inversionistas.")

with st.expander("Supuestos que se usarán en el escenario"):
    values = snapshot["assumptions"]
    st.write(f"Capacidad planeada de {values['hens']:,} gallinas y postura plena de {values['layRate']:.1f}%. "
             "La capacidad viene del plan de tres módulos.")
    st.write(f"Ingreso estimado por docena recolectada de MXN {values['eggPrice']:,.2f}. "
             "Combina los precios de suscripción y mayoreo según la mezcla planeada, "
             "y descuenta el rechazo previsto.")
    st.write(f"El gasto fijo toma la nómina planeada de MXN {values['monthlyOverhead']:,} al mes. "
             "La proyección inicial de Huertas es cero. Puedes cambiar estos supuestos en el planificador.")
    st.caption("El escenario simplifica el plan Becker 2.0. Usa precios y consumo de alimento propios "
               "para estimar costos. La rampa de postura, la mortalidad y los compromisos de Ronda 2 "
               "siguen en el plan y el reporte operativo.")

st.download_button(
    "Descargar copia para planeación",
    data=json.dumps(snapshot, ensure_ascii=False, allow_nan=False, indent=2),
    file_name=f"agren-planeacion-{snapshot['asOf']}.json",
    mime="application/json", type="primary",
)
st.subheader("Abrir el espacio de planeación")
st.write("Con el planificador local en ejecución, abre Operaciones e importa el archivo que descargaste. "
         "La importación se guarda en ese navegador.")
planner = urlsplit(os.environ.get("AGREN_PLANNER_URL") or "http://localhost:5173/")
st.link_button("Abrir planificador", planner._replace(fragment="operations").geturl())
