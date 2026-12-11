import { panel, sectionHead, stats, table, button } from './ledger-ui.js'
import { escape, openForm, options } from './record-form.js'
import { number, dateLabel } from './ui.js'

const peso = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', currencyDisplay: 'narrowSymbol' })
const money = value => peso.format(value)
const fullDate = iso => dateLabel(iso, { month: 'short', day: 'numeric', year: 'numeric' })
const channels = { suscripcion: 'Suscripción', mayoreo: 'Mayoreo', preventa: 'Entrega de preventa' }
const kinds = { operacion: 'Operativo', capex: 'Inversión (capex)', fondeo: 'Fondeo', financiamiento: 'Financiamiento', sales: 'Ventas de huevo cobradas' }
const pageSize = 10

function dateField(today, max = true) {
  return `<label>Fecha<input name="date" required type="date" value="${escape(today)}" ${max ? `max="${escape(today)}"` : ''}></label>`
}
function numericField(label, key, value, step, min = 0) {
  return `<label>${escape(label)}<input type="number" name="${key}" value="${escape(value)}" step="${step}" min="${min}" max="1000000000" required></label>`
}
function checked(name, label, value) {
  return `<label class="op-full">${escape(label)}<select name="${name}">${options([['true','Sí'],['false','No']], String(Boolean(value)))}</select></label>`
}
function customerOptions(customers, selected) {
  return options([['','Cliente sin especificar'], ...customers.map(c => [String(c.id), c.name])], String(selected || ''))
}
function submit(ctx, action, message, payload) {
  return ctx.write(action, payload).then(() => {
    ctx.notify(message)
    return ctx.refresh()
  })
}

function openSale(ctx, data) {
  const form = openForm('Registrar venta', `
    ${dateField(ctx.today)}
    <label>Canal<select name="channel">${options(Object.entries(channels), 'mayoreo')}</select></label>
    <label class="op-full">Cliente<select name="customer_id">${customerOptions(data.customers, '')}</select></label>
    ${numericField('Huevos', 'eggs', 12, 1, 1)}
    <label>Precio por huevo (MXN)<input name="price_per_egg" type="number" min="0" step="0.01" placeholder="Usar el precio del cliente o del canal"></label>
    ${checked('paid','Pago recibido',true)}
    <label class="op-full">Notas<textarea name="notes" rows="2" maxlength="1000"></textarea></label>
    <p class="lg-note op-full" data-sale-estimate aria-live="polite"></p>`, 'Guardar venta', data => {
    const fields = Object.fromEntries(data)
    return submit(ctx, 'sale', 'Venta registrada.', {
      ...fields, customer_id: fields.customer_id ? Number(fields.customer_id) : null,
      eggs: Number(fields.eggs), price_per_egg: Number(fields.price_per_egg), paid: fields.paid === 'true',
    })
  })
  const f = form.elements
  function update() {
    const presale = f.channel.value === 'preventa'
    f.paid.disabled = presale
    if (presale) f.paid.value = 'false'
    const customer = data.customers.find(c => c.id === Number(f.customer_id.value))
    const fallback = customer?.price_per_egg ?? data.prices[f.channel.value === 'mayoreo' ? 'mayoreo' : 'suscripcion']
    const amount = Number(f.eggs.value) * (Number(f.price_per_egg.value) || fallback)
    form.querySelector('[data-sale-estimate]').textContent = presale
      ? `${money(amount)} en producto contra el saldo de la preventa. El efectivo recibido en esta entrega es $0.`
      : `Valor de la venta · ${money(amount)} MXN`
  }
  form.addEventListener('input', update)
  update()
}

function openCustomer(ctx, data, existing) {
  const customer = existing || { name:'', kind:'suscripcion', zone:'', dozens_per_week:2, price_per_egg:data.prices.suscripcion, active:1, started_on:ctx.today }
  const form = openForm(existing ? 'Editar cliente' : 'Agregar cliente', `
    <label class="op-full">Nombre del cliente<input type="text" name="name" value="${escape(customer.name)}" required maxlength="200"></label>
    <label>Tipo<select name="kind" ${existing ? 'disabled' : ''}>${options(Object.entries(channels).filter(([key]) => key !== 'preventa'), customer.kind)}</select></label>
    <label>Fecha de inicio<input type="date" name="started_on" value="${escape(customer.started_on)}" required ${existing ? 'disabled' : ''}></label>
    <label class="op-full">Zona de entrega<input type="text" name="zone" maxlength="200" value="${escape(customer.zone)}"></label>
    ${numericField('Docenas por semana', 'dozens_per_week', customer.dozens_per_week, 'any')}
    ${numericField('Precio por huevo (MXN)', 'price_per_egg', customer.price_per_egg, 0.01)}
    ${checked('active','Cliente activo',customer.active)}
  `, existing ? 'Guardar cambios' : 'Agregar cliente', data => {
    const fields = Object.fromEntries(data)
    return submit(ctx, 'customer', 'Cliente guardado.', {
      ...fields, id: existing?.id, dozens_per_week: Number(fields.dozens_per_week), price_per_egg: Number(fields.price_per_egg), active: fields.active === 'true',
    })
  })
  if (!existing) form.elements.kind.onchange = () => { form.elements.price_per_egg.value = data.prices[form.elements.kind.value] }
}

function openDelivery(ctx, data) {
  const form = openForm('Entregas semanales', `
    ${dateField(ctx.today)}
    <label>Pago<select name="paid">${options([['true','Recibido'],['false','Por cobrar']], 'true')}</select></label>
    <p class="lg-note op-full" data-preview aria-live="polite"></p>
  `, 'Registrar entregas', async fields => {
    const result = await ctx.write('deliveries', { date: fields.get('date'), paid: fields.get('paid') === 'true' })
    ctx.notify(result.customers ? `Se registraron ${number(result.customers)} entregas.` : 'Todas las entregas de esta fecha ya están registradas.')
    await ctx.refresh()
  })
  const preview = form.querySelector('[data-preview]')
  const saveButton = form.querySelector('[type=submit]')
  const display = value => {
    preview.textContent = value.customers
      ? `${number(value.customers)} suscriptores por entregar · ${number(value.eggs)} huevos · ${money(value.amount)} MXN.`
      : 'No hay entregas de suscripción pendientes para esta fecha.'
    saveButton.disabled = !value.customers
  }
  display(data.deliveries)
  form.elements.date.onchange = async () => {
    const day = form.elements.date.value
    saveButton.disabled = true
    preview.textContent = 'Revisando entregas pendientes…'
    try {
      const result = await ctx.read('delivery-preview', { date: day })
      if (form.elements.date.value === day) display(result)
    } catch (error) {
      if (form.elements.date.value === day) preview.textContent = error.message
    }
  }
}

function showPaged(root, rows, headers, renderRow, empty, editCustomer) {
  let page = 0
  function render() {
    const start = page * pageSize
    const list = rows.slice(start, start + pageSize)
    root.innerHTML = table(headers, list.map(renderRow), empty) + (rows.length > pageSize
      ? `<div class="op-page-nav"><span>${start + 1}–${start + list.length} de ${number(rows.length)}</span><div>
          <button type="button" data-prev ${page ? '' : 'disabled'}>Anterior</button>
          <button type="button" data-next ${start + list.length < rows.length ? '' : 'disabled'}>Siguiente</button></div></div>` : '')
    if (editCustomer && list.length) {
      const column = document.createElement('th')
      column.scope = 'col'
      column.textContent = 'Acciones'
      root.querySelector('thead tr').append(column)
      root.querySelectorAll('tbody tr').forEach((row, index) => {
        const customer = list[index]
        const edit = document.createElement('button')
        edit.type = 'button'
        edit.className = 'op-edit'
        edit.textContent = 'Editar'
        edit.setAttribute('aria-label', 'Editar ' + customer.name)
        edit.onclick = () => editCustomer(customer)
        row.insertCell().append(edit)
      })
    }
    if (rows.length > pageSize) {
      root.querySelector('[data-prev]').onclick = () => { page--; render(); root.querySelector('button:enabled')?.focus() }
      root.querySelector('[data-next]').onclick = () => { page++; render(); root.querySelector('button:enabled')?.focus() }
    }
  }
  render()
}

async function salesView(root, ctx) {
  const data = await ctx.read('sales', { date: ctx.today })
  const share = data.target ? Math.min(100, data.committed / data.target * 100) : 0
  const plan = data.presale
  const remaining = plan.planned - plan.delivered
  root.innerHTML = sectionHead('Ventas y suscripciones', button('Entregas semanales','delivery') + button('Registrar venta','sale',true))
    + stats([['Suscriptores activos',number(data.subscribers)], ['Compromiso semanal',number(data.committed) + ' doc'],
      ['Meta con parvada completa',number(data.target) + ' doc/sem'], ['Suscriptores adicionales',number(data.needed)]])
    + panel('Bitácora de ventas', '<div data-sales-list></div>')
    + panel('Clientes', `<p class="lg-note"><progress aria-label="Volumen de suscripción comprometido" max="100" value="${share}"></progress> ${number(share)}% del volumen semanal de suscripción planeado está comprometido.</p>
        <div data-customers-list></div>`, button('Agregar cliente','customer'))
    + panel('Tramo B · Preventa de producto', stats([['Valor de la preventa',money(plan.planned)],
      ['Entregado en producto',money(plan.delivered)], ['Saldo por entregar',money(Math.max(0,remaining))]])
      + `<p class="lg-note">${plan.closed ? 'Ronda de fondeo cerrada.' : 'Términos proyectados mientras la ronda de fondeo está abierta.'}
      ${plan.monthly === null ? '' : `Las entregas planeadas suman ${money(plan.monthly)} MXN al mes.`}${remaining < 0 ? ` Las entregas superan el plan por ${money(-remaining)} MXN.` : ''}</p>`)
    + panel('Ventas mensuales por canal', '<div data-channel-list></div>')
  showPaged(root.querySelector('[data-channel-list]'), data.months, ['Mes','Suscripciones','Mayoreo','Entregas de preventa'],
    r => [r.period,money(r.suscripcion),money(r.mayoreo),money(r.preventa)], 'No hay ventas registradas en este periodo.')
  showPaged(root.querySelector('[data-sales-list]'), data.sales,
    ['Fecha','Cliente','Canal','Huevos','Valor (MXN)','Pago'], s => [fullDate(s.sale_date), s.customer || 'Sin especificar',
      channels[s.channel], number(s.eggs), money(s.amount), s.channel === 'preventa' ? 'Producto prepagado' : s.paid ? 'Recibido' : 'Por cobrar'],
    'Aún no hay ventas registradas.')
  const customerList = root.querySelector('[data-customers-list]')
  showPaged(customerList, data.customers, ['Cliente','Tipo','Zona de entrega','Docenas/semana','Precio/huevo','Estatus'],
    c => [c.name,channels[c.kind],c.zone || '—',number(c.dozens_per_week),money(c.price_per_egg),c.active ? 'Activo' : 'En pausa'],
    'Aún no hay clientes registrados.', customer => openCustomer(ctx, data, customer))
  root.querySelector('[data-action="sale"]').onclick = () => openSale(ctx, data)
  root.querySelector('[data-action="customer"]').onclick = () => openCustomer(ctx, data)
  root.querySelector('[data-action="delivery"]').onclick = () => openDelivery(ctx, data)
}

function openMovement(ctx, categories) {
  const form = openForm('Registrar movimiento de caja', `
    ${dateField(ctx.today, false)}
    <label>Tipo<select name="kind">${options(Object.keys(categories).map(k => [k,kinds[k]]), 'operacion')}</select></label>
    <label>Categoría<select name="category"></select></label>
    <label>Dirección<select name="direction">${options([['out','Salida de caja'],['in','Entrada de caja']], 'out')}</select></label>
    ${numericField('Monto (MXN)', 'amount', '', 0.01, 0.01)}
    <label class="op-full">Descripción<textarea name="description" rows="2" maxlength="1000"></textarea></label>
  `, 'Guardar movimiento', data => {
    const fields = Object.fromEntries(data)
    return submit(ctx, 'cash-movement', 'Movimiento de caja guardado.', { ...fields, amount: Number(fields.amount) })
  })
  function update() {
    const kind = form.elements.kind.value
    form.elements.category.innerHTML = options(categories[kind].map(c => [c, c]), '')
    form.elements.direction.value = ['fondeo','financiamiento'].includes(kind) ? 'in' : 'out'
  }
  form.elements.kind.onchange = update
  update()
}

async function cashView(root, ctx) {
  const data = await ctx.read('cash', { date: ctx.today })
  root.innerHTML = sectionHead('Caja y autonomía', button('Registrar movimiento','cash',true))
    + stats([['Saldo de caja',money(data.balance),'MXN · al ' + dateLabel(ctx.today)],
      ['Flujo de caja operativo',money(data.operatingCash),'Mes en curso'],
      ['Autonomía',data.runway === null ? 'Sin quema neta' : number(data.runway) + ' meses','Quema operativa promedio de tres meses']])
    + panel('Movimientos de caja', '<div data-movement-list></div>')
    + panel('Flujo de caja mensual', '<div data-month-list></div>')
  showPaged(root.querySelector('[data-movement-list]'), data.movements,
    ['Fecha','Tipo','Categoría','Descripción','Monto (MXN)'], r => [fullDate(r.date),kinds[r.kind],channels[r.category] || r.category,
      r.description || '—', money(r.amount)], 'Aún no hay movimientos de caja ni ventas cobradas.')
  showPaged(root.querySelector('[data-month-list]'), data.months, ['Mes','Entradas','Salidas','Flujo neto'],
    r => [r.period,money(r.inflow),money(r.outflow),money(r.inflow - r.outflow)], 'Los totales mensuales aparecen después del primer movimiento de caja.')
  root.querySelector('[data-action="cash"]').onclick = () => openMovement(ctx, data.categories)
}

export const commercialViews = { sales: salesView, cash: cashView }
