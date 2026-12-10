import { panel, sectionHead, stats, table, button } from './ledger-ui.js'
import { escape, openForm, options } from './record-form.js'
import { number, dateLabel } from './ui.js'

const peso = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'MXN', currencyDisplay: 'narrowSymbol' })
const money = value => peso.format(value)
const fullDate = iso => dateLabel(iso, { month: 'short', day: 'numeric', year: 'numeric' })
const channels = { suscripcion: 'Subscription', mayoreo: 'Wholesale', preventa: 'Presale delivery' }
const kinds = { operacion: 'Operating', capex: 'Capital expenditure', fondeo: 'Funding', financiamiento: 'Financing', sales: 'Paid egg sales' }
const labels = {
  'Alimento': 'Feed', 'Nómina': 'Payroll', 'Sanidad': 'Animal health', 'Empaque': 'Packaging',
  'Entrega y combustible': 'Delivery and fuel', 'Servicios': 'Utilities', 'Otros': 'Other',
  'Aves': 'Birds', 'Gallinero móvil': 'Mobile coop', 'Cercas y potreros': 'Fencing and pasture',
  'Vehículo': 'Vehicle', 'Equipo': 'Equipment', 'Huertas': 'Crop beds', 'Ronda 1': 'Round 1',
  'Ronda 2': 'Round 2', 'Aportación de socios': 'Partner contributions', 'Ronda 2 Tramo A': 'Round 2, tranche A',
  'Pago de intereses': 'Interest payment', 'Pago de capital': 'Principal repayment', 'Regalía': 'Royalty',
}
const pageSize = 10

function dateField(today, max = true) {
  return `<label>Date<input name="date" required type="date" value="${escape(today)}" ${max ? `max="${escape(today)}"` : ''}></label>`
}
function numericField(label, key, value, step, min = 0) {
  return `<label>${escape(label)}<input type="number" name="${key}" value="${escape(value)}" step="${step}" min="${min}" max="1000000000" required></label>`
}
function checked(name, label, value) {
  return `<label class="op-full">${escape(label)}<select name="${name}">${options([['true','Yes'],['false','No']], String(Boolean(value)))}</select></label>`
}
function customerOptions(customers, selected) {
  return options([['','Unspecified customer'], ...customers.map(c => [String(c.id), c.name])], String(selected || ''))
}
function submit(ctx, action, message, payload) {
  return ctx.write(action, payload).then(() => {
    ctx.notify(message)
    return ctx.refresh()
  })
}

function openSale(ctx, data) {
  const form = openForm('Record sale', `
    ${dateField(ctx.today)}
    <label>Channel<select name="channel">${options(Object.entries(channels), 'mayoreo')}</select></label>
    <label class="op-full">Customer<select name="customer_id">${customerOptions(data.customers, '')}</select></label>
    ${numericField('Eggs', 'eggs', 12, 1, 1)}
    <label>Price per egg (MXN)<input name="price_per_egg" type="number" min="0" step="0.01" placeholder="Use customer or channel price"></label>
    ${checked('paid','Payment received',true)}
    <label class="op-full">Notes<textarea name="notes" rows="2" maxlength="1000"></textarea></label>
    <p class="lg-note op-full" data-sale-estimate aria-live="polite"></p>`, 'Save sale', data => {
    const fields = Object.fromEntries(data)
    return submit(ctx, 'sale', 'Sale recorded.', {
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
      ? `${money(amount)} in product against the presale balance. Cash received on this delivery is $0.`
      : `Sale value · ${money(amount)} MXN`
  }
  form.addEventListener('input', update)
  update()
}

function openCustomer(ctx, data, existing) {
  const customer = existing || { name:'', kind:'suscripcion', zone:'', dozens_per_week:2, price_per_egg:data.prices.suscripcion, active:1, started_on:ctx.today }
  const form = openForm(existing ? 'Edit customer' : 'Add customer', `
    <label class="op-full">Customer name<input type="text" name="name" value="${escape(customer.name)}" required maxlength="200"></label>
    <label>Type<select name="kind" ${existing ? 'disabled' : ''}>${options(Object.entries(channels).filter(([key]) => key !== 'preventa'), customer.kind)}</select></label>
    <label>Start date<input type="date" name="started_on" value="${escape(customer.started_on)}" required ${existing ? 'disabled' : ''}></label>
    <label class="op-full">Delivery zone<input type="text" name="zone" maxlength="200" value="${escape(customer.zone)}"></label>
    ${numericField('Dozens per week', 'dozens_per_week', customer.dozens_per_week, 'any')}
    ${numericField('Price per egg (MXN)', 'price_per_egg', customer.price_per_egg, 0.01)}
    ${checked('active','Active customer',customer.active)}
  `, existing ? 'Save changes' : 'Add customer', data => {
    const fields = Object.fromEntries(data)
    return submit(ctx, 'customer', 'Customer saved.', {
      ...fields, id: existing?.id, dozens_per_week: Number(fields.dozens_per_week), price_per_egg: Number(fields.price_per_egg), active: fields.active === 'true',
    })
  })
  if (!existing) form.elements.kind.onchange = () => { form.elements.price_per_egg.value = data.prices[form.elements.kind.value] }
}

function openDelivery(ctx, data) {
  const form = openForm('Weekly deliveries', `
    ${dateField(ctx.today)}
    <label>Payment<select name="paid">${options([['true','Received'],['false','Outstanding']], 'true')}</select></label>
    <p class="lg-note op-full" data-preview aria-live="polite"></p>
  `, 'Record deliveries', async fields => {
    const result = await ctx.write('deliveries', { date: fields.get('date'), paid: fields.get('paid') === 'true' })
    ctx.notify(result.customers ? `Recorded ${number(result.customers)} deliveries.` : 'All deliveries for this date are already recorded.')
    await ctx.refresh()
  })
  const preview = form.querySelector('[data-preview]')
  const saveButton = form.querySelector('[type=submit]')
  const display = value => {
    preview.textContent = value.customers
      ? `${number(value.customers)} subscribers are due for delivery · ${number(value.eggs)} eggs · ${money(value.amount)} MXN.`
      : 'There are no pending subscription deliveries for this date.'
    saveButton.disabled = !value.customers
  }
  display(data.deliveries)
  form.elements.date.onchange = async () => {
    const day = form.elements.date.value
    saveButton.disabled = true
    preview.textContent = 'Checking pending deliveries…'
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
      ? `<div class="op-page-nav"><span>${start + 1}–${start + list.length} of ${number(rows.length)}</span><div>
          <button type="button" data-prev ${page ? '' : 'disabled'}>Previous</button>
          <button type="button" data-next ${start + list.length < rows.length ? '' : 'disabled'}>Next</button></div></div>` : '')
    if (editCustomer && list.length) {
      const column = document.createElement('th')
      column.scope = 'col'
      column.textContent = 'Actions'
      root.querySelector('thead tr').append(column)
      root.querySelectorAll('tbody tr').forEach((row, index) => {
        const customer = list[index]
        const edit = document.createElement('button')
        edit.type = 'button'
        edit.className = 'op-edit'
        edit.textContent = 'Edit'
        edit.setAttribute('aria-label', 'Edit ' + customer.name)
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
  root.innerHTML = sectionHead('Sales & subscriptions', button('Weekly deliveries','delivery') + button('Record sale','sale',true))
    + stats([['Active subscribers',number(data.subscribers)], ['Weekly commitment',number(data.committed) + ' doz'],
      ['Full-flock target',number(data.target) + ' doz/wk'], ['Additional subscribers',number(data.needed)]])
    + panel('Sales ledger', '<div data-sales-list></div>')
    + panel('Customers', `<p class="lg-note"><progress aria-label="Subscription volume committed" max="100" value="${share}"></progress> ${number(share)}% of planned weekly subscription volume committed.</p>
        <div data-customers-list></div>`, button('Add customer','customer'))
    + panel('Tranche B · Product presale', stats([['Presale value',money(plan.planned)],
      ['Delivered in product',money(plan.delivered)], ['Balance to deliver',money(Math.max(0,remaining))]])
      + `<p class="lg-note">${plan.closed ? 'Funding round closed.' : 'Projected terms while the funding round is open.'}
      ${plan.monthly === null ? '' : `Planned deliveries total ${money(plan.monthly)} MXN per month.`}${remaining < 0 ? ` Deliveries exceed the plan by ${money(-remaining)} MXN.` : ''}</p>`)
    + panel('Monthly sales by channel', '<div data-channel-list></div>')
  showPaged(root.querySelector('[data-channel-list]'), data.months, ['Month','Subscriptions','Wholesale','Presale deliveries'],
    r => [r.period,money(r.suscripcion),money(r.mayoreo),money(r.preventa)], 'No recorded sales this period.')
  showPaged(root.querySelector('[data-sales-list]'), data.sales,
    ['Date','Customer','Channel','Eggs','Value (MXN)','Payment'], s => [fullDate(s.sale_date), s.customer || 'Unspecified',
      channels[s.channel], number(s.eggs), money(s.amount), s.channel === 'preventa' ? 'Prepaid product' : s.paid ? 'Received' : 'Outstanding'],
    'No sales recorded yet.')
  const customerList = root.querySelector('[data-customers-list]')
  showPaged(customerList, data.customers, ['Customer','Type','Delivery zone','Dozens/week','Price/egg','Status'],
    c => [c.name,channels[c.kind],c.zone || '—',number(c.dozens_per_week),money(c.price_per_egg),c.active ? 'Active' : 'Paused'],
    'No customers recorded yet.', customer => openCustomer(ctx, data, customer))
  root.querySelector('[data-action="sale"]').onclick = () => openSale(ctx, data)
  root.querySelector('[data-action="customer"]').onclick = () => openCustomer(ctx, data)
  root.querySelector('[data-action="delivery"]').onclick = () => openDelivery(ctx, data)
}

function openMovement(ctx, categories) {
  const form = openForm('Record cash movement', `
    ${dateField(ctx.today, false)}
    <label>Type<select name="kind">${options(Object.keys(categories).map(k => [k,kinds[k]]), 'operacion')}</select></label>
    <label>Category<select name="category"></select></label>
    <label>Direction<select name="direction">${options([['out','Cash out'],['in','Cash in']], 'out')}</select></label>
    ${numericField('Amount (MXN)', 'amount', '', 0.01, 0.01)}
    <label class="op-full">Description<textarea name="description" rows="2" maxlength="1000"></textarea></label>
  `, 'Save movement', data => {
    const fields = Object.fromEntries(data)
    return submit(ctx, 'cash-movement', 'Cash movement saved.', { ...fields, amount: Number(fields.amount) })
  })
  function update() {
    const kind = form.elements.kind.value
    form.elements.category.innerHTML = options(categories[kind].map(c => [c, labels[c] || c]), '')
    form.elements.direction.value = ['fondeo','financiamiento'].includes(kind) ? 'in' : 'out'
  }
  form.elements.kind.onchange = update
  update()
}

async function cashView(root, ctx) {
  const data = await ctx.read('cash', { date: ctx.today })
  root.innerHTML = sectionHead('Cash & runway', button('Record movement','cash',true))
    + stats([['Cash balance',money(data.balance),'MXN · through ' + dateLabel(ctx.today)],
      ['Operating cash flow',money(data.operatingCash),'Current month'],
      ['Runway',data.runway === null ? 'No net burn' : number(data.runway) + ' months','Three-month average operating burn']])
    + panel('Cash movements', '<div data-movement-list></div>')
    + panel('Monthly cash flow', '<div data-month-list></div>')
  showPaged(root.querySelector('[data-movement-list]'), data.movements,
    ['Date','Type','Category','Description','Amount (MXN)'], r => [fullDate(r.date),kinds[r.kind],labels[r.category] || channels[r.category] || r.category,
      r.description || '—', money(r.amount)], 'No cash movements or paid sales yet.')
  showPaged(root.querySelector('[data-month-list]'), data.months, ['Month','Cash in','Cash out','Net flow'],
    r => [r.period,money(r.inflow),money(r.outflow),money(r.inflow - r.outflow)], 'Monthly totals appear after the first cash entry.')
  root.querySelector('[data-action="cash"]').onclick = () => openMovement(ctx, data.categories)
}

export const commercialViews = { sales: salesView, cash: cashView }
