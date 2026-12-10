from datetime import date

import pandas as pd
import streamlit as st

from modules.farm import db, metrics

st.title("Caja")
st.caption("Todo lo que entra o sale de la cuenta, excepto las ventas de huevo (esas vienen de *Clientes y ventas*).")

KINDS = {"operacion": "Operación", "capex": "Inversión (capex)", "fondeo": "Fondeo (capital)",
         "financiamiento": "Financiamiento (préstamos)"}
CATEGORIES = {
    "operacion": ["Alimento", "Nómina", "Sanidad", "Empaque", "Entrega y combustible", "Servicios", "Otros"],
    "capex": ["Aves", "Gallinero móvil", "Cercas y potreros", "Vehículo", "Equipo", "Huertas", "Otros"],
    "fondeo": ["Ronda 1", "Ronda 2", "Aportación de socios"],
    "financiamiento": ["Ronda 2 Tramo A", "Pago de intereses", "Pago de capital", "Regalía"],
}

today = pd.Timestamp(date.today())
balance = metrics.cash_balance(today)
period = today.strftime("%Y-%m")
runway = metrics.runway_months(period, balance)

c = st.columns(3)
c[0].metric("Saldo de caja hoy", f"${balance:,.0f}")
c[1].metric("Flujo operativo del mes", f"${metrics.monthly_operating_cash(period):,.0f}")
c[2].metric("Pista de caja", "Sin quema" if runway is None else f"{runway:,.1f} meses",
            help="Saldo ÷ quema operativa promedio de los últimos 3 meses.")
if runway is not None and runway < 3:
    st.error(f"Quedan unos {runway:,.1f} meses de caja a la quema actual.")

with st.expander("Registrar movimiento", expanded=False):
    kind = st.selectbox("Tipo", list(KINDS), format_func=KINDS.get)
    with st.form("cash", clear_on_submit=True):
        c1, c2 = st.columns(2)
        move_date = c1.date_input("Fecha", value=date.today())
        category = c2.selectbox("Categoría", CATEGORIES[kind])
        c1, c2 = st.columns(2)
        direction = c1.radio("Sentido", ["Sale", "Entra"], horizontal=True,
                             index=1 if kind in ("fondeo", "financiamiento") and category.startswith("Ronda") else 0)
        amount = c2.number_input("Monto", min_value=0.0, step=100.0)
        description = st.text_input("Descripción")
        if st.form_submit_button("Guardar", type="primary"):
            if not amount:
                st.error("El monto debe ser mayor a cero.")
            else:
                signed = amount if direction == "Entra" else -amount
                db.execute(
                    "INSERT INTO cash_movements (move_date, kind, category, description, amount) VALUES (?, ?, ?, ?, ?)",
                    (move_date.isoformat(), kind, category, description or None, signed),
                )
                st.success(f"Guardado: {category} {signed:+,.0f}.")
                st.rerun()

cash = metrics.cash_df()
sales = metrics.sales_df()
paid_sales = sales[(sales["paid"] == 1) & (sales["channel"] != "preventa")]
flows = pd.concat([
    cash.assign(Mes=cash["move_date"].dt.strftime("%Y-%m"), Tipo=cash["kind"].map(KINDS))[["Mes", "Tipo", "amount"]],
    paid_sales.assign(Mes=paid_sales["sale_date"].dt.strftime("%Y-%m"), Tipo="Ventas de huevo")[["Mes", "Tipo", "amount"]],
])
if not flows.empty:
    st.subheader("Flujo por mes")
    monthly = flows.pivot_table(index="Mes", columns="Tipo", values="amount", aggfunc="sum", fill_value=0)
    st.bar_chart(monthly, height=300, stack=True)
    balance_line = monthly.sum(axis=1).cumsum().rename("Saldo")
    st.line_chart(balance_line, height=200, color="#2f7653")

st.subheader("Movimientos")
st.dataframe(
    cash[["move_date", "kind", "category", "description", "amount"]].assign(kind=cash["kind"].map(KINDS)).rename(
        columns={"move_date": "Fecha", "kind": "Tipo", "category": "Categoría", "description": "Descripción",
                 "amount": "Monto"}),
    hide_index=True, width="stretch",
    column_config={"Fecha": st.column_config.DateColumn(format="DD MMM YYYY"),
                   "Monto": st.column_config.NumberColumn(format="$%.0f")},
)
