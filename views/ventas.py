from datetime import date

import pandas as pd
import streamlit as st

from modules.farm import db, metrics
from modules.farm.plan import HENS_PER_MODULE, MODULES_PLANNED, get_settings

st.title("Clientes y ventas")
s = get_settings()

customers = db.read_df("SELECT * FROM customers ORDER BY kind DESC, name")
sales = metrics.sales_df()
active_subs = customers[(customers["kind"] == "suscripcion") & (customers["active"] == 1)]

# How many subscribers the plan needs at 3 full modules.
sellable_week = MODULES_PLANNED * HENS_PER_MODULE * float(s["plan_lay_rate"]) * (1 - float(s["plan_reject_rate"])) * 7
needed_dozens = sellable_week * float(s["plan_sub_share"]) / 12
committed_dozens = float(active_subs["dozens_per_week"].sum())
avg_dozens = active_subs["dozens_per_week"].mean() if not active_subs.empty else 2.0

c = st.columns(4)
c[0].metric("Suscriptores activos", len(active_subs))
c[1].metric("Docenas/sem. comprometidas", f"{committed_dozens:,.0f}")
c[2].metric("Docenas/sem. necesarias", f"{needed_dozens:,.0f}")
c[3].metric("Suscriptores faltantes", f"{max(needed_dozens - committed_dozens, 0) / avg_dozens:,.0f}",
            help=f"Para 3 módulos en plena postura, al promedio actual de {avg_dozens:.1f} docenas por suscriptor.")
st.progress(min(committed_dozens / needed_dozens, 1.0) if needed_dozens else 0.0,
            text=f"{committed_dozens / needed_dozens:.0%} de la demanda de suscripción que pide el plan")

tab_week, tab_sale, tab_customers, tab_presale, tab_list = st.tabs(
    ["Entrega semanal", "Registrar venta", "Clientes", "Preventa (Tramo B)", "Ventas"])

with tab_week:
    st.caption("Registra de una vez la entrega a todos los suscriptores activos, con su cantidad y precio.")
    with st.form("weekly_delivery"):
        d = st.date_input("Fecha de entrega", value=date.today(), max_value=date.today())
        already = set(sales.loc[(sales["sale_date"] == pd.Timestamp(d)) & (sales["channel"] == "suscripcion"),
                                "customer_id"].dropna().astype(int))
        pending = active_subs[~active_subs["id"].isin(already)]
        st.write(f"{len(pending)} suscriptores pendientes para esta fecha "
                 f"({pending['dozens_per_week'].sum():,.0f} docenas).")
        paid = st.checkbox("Ya pagado", value=True)
        if st.form_submit_button("Registrar entregas", type="primary", disabled=pending.empty):
            db.executemany(
                "INSERT INTO sales (sale_date, customer_id, channel, eggs, amount, paid) VALUES (?, ?, 'suscripcion', ?, ?, ?)",
                [(d.isoformat(), int(r.id), int(r.dozens_per_week * 12), r.dozens_per_week * 12 * r.price_per_egg,
                  int(paid)) for r in pending.itertuples()],
            )
            st.success(f"{len(pending)} entregas registradas.")
            st.rerun()

with tab_sale:
    with st.form("sale", clear_on_submit=True):
        c1, c2 = st.columns(2)
        sale_date = c1.date_input("Fecha", value=date.today(), max_value=date.today())
        channel = c2.selectbox("Canal", ["mayoreo", "suscripcion", "preventa"],
                               format_func={"mayoreo": "Mayoreo", "suscripcion": "Suscripción",
                                            "preventa": "Entrega de preventa"}.get)
        options = {None: "— sin cliente —"} | dict(zip(customers["id"], customers["name"]))
        customer_id = st.selectbox("Cliente", list(options), format_func=options.get)
        c1, c2 = st.columns(2)
        eggs = c1.number_input("Huevos", min_value=0, step=12)
        price = c2.number_input("Precio por huevo (0 = precio del cliente o del canal)", min_value=0.0, step=0.5)
        paid = st.checkbox("Pagado", value=True, help="Las entregas de preventa no generan caja.")
        notes = st.text_input("Notas")
        if st.form_submit_button("Guardar venta", type="primary"):
            if not price:
                if customer_id is not None:
                    price = float(customers.loc[customers["id"] == customer_id, "price_per_egg"].iloc[0])
                else:
                    price = float(s["price_wholesale"] if channel == "mayoreo" else s["price_sub"])
            db.execute(
                "INSERT INTO sales (sale_date, customer_id, channel, eggs, amount, paid, notes) VALUES (?, ?, ?, ?, ?, ?, ?)",
                (sale_date.isoformat(), None if customer_id is None else int(customer_id), channel, eggs,
                 eggs * price, int(paid and channel != "preventa"), notes or None),
            )
            st.success(f"Venta registrada: {eggs} huevos, ${eggs * price:,.0f}.")

with tab_customers:
    with st.expander("Agregar cliente"):
        with st.form("customer", clear_on_submit=True):
            c1, c2 = st.columns(2)
            name = c1.text_input("Nombre")
            kind = c2.selectbox("Tipo", ["suscripcion", "mayoreo"],
                                format_func={"suscripcion": "Suscripción", "mayoreo": "Mayoreo"}.get)
            c1, c2, c3 = st.columns(3)
            zone = c1.text_input("Zona de entrega")
            dozens = c2.number_input("Docenas por semana", min_value=0.0, value=2.0, step=0.5)
            price = c3.number_input("Precio por huevo", min_value=0.0, value=float(s["price_sub"]), step=0.5)
            started = st.date_input("Inicio", value=date.today())
            if st.form_submit_button("Guardar cliente", type="primary"):
                if not name.strip():
                    st.error("Falta el nombre.")
                else:
                    db.execute(
                        "INSERT INTO customers (name, kind, zone, dozens_per_week, price_per_egg, started_on) VALUES (?, ?, ?, ?, ?, ?)",
                        (name.strip(), kind, zone or None, dozens, price, started.isoformat()),
                    )
                    st.rerun()
    if customers.empty:
        st.caption("Sin clientes todavía.")
    else:
        edited = st.data_editor(
            customers[["id", "name", "kind", "zone", "dozens_per_week", "price_per_egg", "started_on", "active"]],
            hide_index=True, width="stretch", disabled=["id", "kind", "started_on"],
            column_config={
                "id": None, "name": "Nombre", "kind": "Tipo", "zone": "Zona",
                "dozens_per_week": st.column_config.NumberColumn("Docenas/sem", min_value=0),
                "price_per_egg": st.column_config.NumberColumn("Precio/huevo", format="$%.2f", min_value=0),
                "started_on": "Inicio", "active": st.column_config.CheckboxColumn("Activo"),
            },
            key="customers_editor",
        )
        if st.button("Guardar cambios de clientes"):
            db.executemany(
                "UPDATE customers SET name = ?, zone = ?, dozens_per_week = ?, price_per_egg = ?, active = ? WHERE id = ?",
                [(r.name, r.zone, r.dozens_per_week, r.price_per_egg, int(bool(r.active)), int(r.id))
                 for r in edited.itertuples()],
            )
            st.success("Clientes actualizados.")

with tab_presale:
    total = float(s["presale_total"])
    delivered = float(sales.loc[sales["channel"] == "preventa", "amount"].sum())
    closed = bool(int(s["ronda2_closed"]))
    if not closed:
        st.info("Ronda 2 aún no está cerrada en *Plan y ajustes*. Estas cifras son la proyección.")
    c = st.columns(3)
    c[0].metric("Preventa total", f"${total:,.0f}")
    c[1].metric("Entregado", f"${delivered:,.0f}")
    c[2].metric("Por entregar", f"${total - delivered:,.0f}")
    st.progress(min(delivered / total, 1.0) if total else 0.0)
    monthly = total / float(s["presale_months"])
    st.caption(f"Ritmo esperado: ${monthly:,.0f} por mes en producto, "
               f"≈ {monthly / float(s['price_sub']):,.0f} huevos al precio de suscripción.")

with tab_list:
    if sales.empty:
        st.caption("Sin ventas todavía.")
    else:
        monthly = sales.assign(Mes=sales["sale_date"].dt.strftime("%Y-%m")).pivot_table(
            index="Mes", columns="channel", values="amount", aggfunc="sum", fill_value=0)
        st.bar_chart(monthly, height=260, color=["#c0812f", "#8a6fb0", "#2f7653"][: len(monthly.columns)])
        st.dataframe(
            sales[["sale_date", "customer", "channel", "eggs", "amount", "paid"]].rename(columns={
                "sale_date": "Fecha", "customer": "Cliente", "channel": "Canal", "eggs": "Huevos",
                "amount": "Importe", "paid": "Pagado"}),
            hide_index=True, width="stretch",
            column_config={"Fecha": st.column_config.DateColumn(format="DD MMM YYYY"),
                           "Importe": st.column_config.NumberColumn(format="$%.0f"),
                           "Pagado": st.column_config.CheckboxColumn()},
        )
