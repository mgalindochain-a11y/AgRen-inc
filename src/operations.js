import { escape, openForm, options } from './record-form.js'
import { openScaffoldImport, recordOrigin } from './scaffold.js'

const stages = ['Prospect', 'In discussion', 'Committed', 'Closed']
const dateFormat = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
const quantityFormat = new Intl.NumberFormat('en', { maximumFractionDigits: 2 })
const pageSize = 8
const views = {
  logs: { filter: 'all', page: 0 },
  contacts: { filter: 'all', page: 0 },
}

function offsetDate(date, offset) {
  const shifted = new Date(date + 'T12:00:00Z')
  shifted.setUTCDate(shifted.getUTCDate() + offset)
  return shifted.toISOString().slice(0, 10)
}

function formatDate(date) {
  return dateFormat.format(new Date(date + 'T12:00:00Z'))
}

export function seedOperations(today = new Date().toLocaleDateString('en-CA')) {
  const logs = []
  const eggCounts = [378, 383, 375, 386, 392, 385, 381, 384, 389, 377, 393, 387, 391, 388]
  const harvests = [
    [1, 'Tomatoes', 66], [3, 'Leafy greens', 38], [5, 'Tomatoes', 76],
    [8, 'Leafy greens', 41], [10, 'Tomatoes', 83], [12, 'Leafy greens', 55],
  ]
  for (const [day, quantity] of eggCounts.entries()) {
    const date = offsetDate(today, day - 13)
    logs.push({ id: 'eggs-' + date, origin: 'demo', date, kind: 'eggs', product: 'Eggs', quantity, unit: 'eggs', location: 'North coop', notes: '' })
  }
  for (const [day, product, quantity] of harvests) {
    const date = offsetDate(today, day - 13)
    logs.push({ id: 'crop-' + date, origin: 'demo', date, kind: 'crop', product, quantity, unit: 'kg', location: product === 'Tomatoes' ? 'Field A' : 'Field B', notes: '' })
  }
  const samples = [
    ['Mercado Verde', 'client', 'Committed', 'Weekly egg delivery', 'Confirm the next delivery window', 1],
    ['Tierra Alta Partners', 'investor', 'In discussion', 'Coop expansion', 'Share the operating forecast', 3],
    ['Casa Oliva', 'client', 'In discussion', 'Tomatoes and leafy greens', 'Arrange a produce tasting', 2],
    ['Semilla Fund', 'investor', 'Prospect', 'Farm infrastructure', 'Schedule a farm visit', 5],
    ['Mesa Local', 'client', 'Prospect', 'Seasonal vegetables', 'Send the seasonal availability list', 4],
  ]
  const contacts = samples.map(([name, kind, stage, interest, nextStep, days], index) => ({
    id: 'sample-contact-' + index, origin: 'demo', name, kind, stage, interest, nextStep,
    followUp: offsetDate(today, days), email: '',
  }))
  return { logs, contacts }
}

function typeLabel(kind) {
  if (kind === 'eggs') return 'Eggs'
  if (kind === 'crop') return 'Crops'
  return kind === 'investor' ? 'Investor' : 'Client'
}

function pageHeading(title, action, extra = '', tag = 'h1') {
  return `<header class="op-page-head"><${tag} class="page-heading">${title}</${tag}>
    <div class="op-actions">${extra}<button class="primary-btn" type="button" data-action="new"><span aria-hidden="true">＋</span> ${action}</button></div></header>`
}

function filterBar(options, selected) {
  return `<div class="op-tabs" role="group" aria-label="Filter records">
    ${options.map(([value, label]) => `<button type="button" data-filter="${value}" aria-pressed="${selected === value}">${label}</button>`).join('')}
  </div>`
}

function summaries(items) {
  return `<dl class="op-summaries">${items.map(([label, value, unit]) => `<div><dt>${label}</dt>
    <dd>${value} ${unit ? `<small>${unit}</small>` : ''}</dd></div>`).join('')}</dl>`
}

function paged(records, view) {
  const pages = Math.max(1, Math.ceil(records.length / pageSize))
  view.page = Math.max(0, Math.min(view.page, pages - 1))
  const first = view.page * pageSize
  return {
    rows: records.slice(first, first + pageSize),
    footer: `<div class="op-page-nav"><span>${records.length ? first + 1 : 0}–${Math.min(first + pageSize, records.length)} of ${records.length}</span>
      ${pages > 1 ? `<div><button type="button" data-shift="-1" ${view.page === 0 ? 'disabled' : ''}>Previous</button>
      <button type="button" data-shift="1" ${view.page + 1 >= pages ? 'disabled' : ''}>Next</button></div>` : ''}</div>`,
  }
}

function editButton(id, label) {
  return `<button type="button" class="op-edit" data-edit="${escape(id)}" aria-label="Edit ${escape(label)}">Edit</button>`
}

function bindView(root, ctx, key, render, open) {
  const view = views[key]
  root.querySelector('[data-action="new"]').onclick = () => open(ctx)
  for (const button of root.querySelectorAll('[data-edit]')) {
    button.onclick = () => open(ctx, ctx.state[key].find(row => row.id === button.dataset.edit))
  }
  for (const button of root.querySelectorAll('[data-filter]')) {
    button.onclick = () => {
      view.filter = button.dataset.filter
      view.page = 0
      render(root, ctx)
      root.querySelector('[data-filter][aria-pressed="true"]').focus({ preventScroll: true })
    }
  }
  for (const button of root.querySelectorAll('[data-shift]')) {
    button.onclick = () => {
      view.page += Number(button.dataset.shift)
      render(root, ctx)
      root.querySelector('[data-shift]:enabled')?.focus({ preventScroll: true })
    }
  }
}

export function renderOperations(root, ctx) {
  const { logs } = ctx.state
  const weekStart = offsetDate(ctx.today, -6)
  const weekly = logs.filter(row => row.date >= weekStart && row.date <= ctx.today)
  const total = kind => weekly.filter(row => row.kind === kind).reduce((sum, row) => sum + row.quantity, 0)
  const view = views.logs
  const filtered = logs.filter(row => view.filter === 'all' || view.filter === row.kind)
    .sort((a, b) => b.date.localeCompare(a.date))
  const { rows, footer } = paged(filtered, view)
  root.innerHTML = `<section class="op-page">
    ${pageHeading('Planning records', 'Add planning entry', '<button class="secondary-btn" type="button" data-download>Export snapshot</button><button class="secondary-btn" type="button" data-import>Import snapshot</button>', 'h2')}
    ${summaries([['Eggs collected · 7 days', quantityFormat.format(total('eggs')), 'eggs'], ['Crops harvested · 7 days', quantityFormat.format(total('crop')), 'kg'], ['Entries · 7 days', weekly.length, '']])}
    <section class="panel op-ledger" aria-label="Production ledger">
      <div class="op-ledger-head"><h2 class="section-title">Production ledger</h2>
        ${filterBar([['all', 'All activity'], ['eggs', 'Eggs'], ['crop', 'Crops']], view.filter)}</div>
      <div class="op-table-wrap"><table class="op-table"><thead><tr><th>Date</th><th>Product</th><th>Location</th><th class="op-numeric">Quantity</th><th><span class="op-sr">Actions</span></th></tr></thead>
      <tbody>${rows.map(row => `<tr><td data-label="Date">${formatDate(row.date)}</td>
        <td data-label="Product" class="op-cell-title">${escape(row.product)}</td>
        <td data-label="Location">${escape(row.location) || '—'}</td>
        <td data-label="Quantity" class="op-numeric">${quantityFormat.format(row.quantity)} <small>${escape(row.unit)}</small></td>
        <td class="op-action-cell">${recordOrigin(row) === 'imported' ? '<small title="' + escape(row.sourceId) + '">Imported snapshot</small>' : editButton(row.id, row.product + ' entry on ' + formatDate(row.date))}</td></tr>`).join('')}</tbody></table></div>
        ${rows.length ? '' : '<p class="op-empty">No production entries match this view.</p>'}${footer}
    </section><p class="op-source-note">These entries and imported snapshots are stored in this browser. Record farm output in the <a href="#ledger/flocks">flock log</a> and <a href="#ledger/beds">crop beds</a> to update the overview.</p></section>`
  bindView(root, ctx, 'logs', renderOperations, openLogForm)
  root.querySelector('[data-import]').onclick = () => openScaffoldImport(ctx)
  root.querySelector('[data-download]').onclick = () => openForm('Export production snapshot',
    `<label>Through date<input type="date" name="date" value="${escape(ctx.today)}" max="${escape(ctx.today)}" required></label>
     <p class="lg-note op-full">Includes 90 days of recorded egg collections and harvest totals. Demonstration records are excluded.</p>`,
    'Download JSON', async fields => {
      const snapshot = await ctx.read('snapshot', { date: fields.get('date') })
      const url = URL.createObjectURL(new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' }))
      const link = document.createElement('a')
      link.href = url
      link.download = 'agren-production-' + snapshot.asOf + '.json'
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    })
}

export function renderContacts(root, ctx) {
  const { contacts } = ctx.state
  const view = views.contacts
  const filtered = contacts.filter(row => view.filter === 'all' || view.filter === row.kind)
    .sort((a, b) => (a.followUp || '9999').localeCompare(b.followUp || '9999') || a.name.localeCompare(b.name))
  const { rows, footer } = paged(filtered, view)
  const due = contacts.filter(row => row.stage !== 'Closed' && row.followUp && row.followUp <= ctx.today).length
  root.innerHTML = `<section class="op-page">
    ${pageHeading('Contacts', 'Add contact')}
    ${summaries([['Clients', contacts.filter(c => c.kind === 'client').length, ''], ['Investors', contacts.filter(c => c.kind === 'investor').length, ''], ['Follow-ups due', due, '']])}
    <section class="panel op-ledger" aria-label="Relationship pipeline">
      <div class="op-ledger-head"><h2 class="section-title">Relationship pipeline</h2>
        ${filterBar([['all', 'All contacts'], ['client', 'Clients'], ['investor', 'Investors']], view.filter)}</div>
      <div class="op-table-wrap"><table class="op-table"><thead><tr><th>Contact</th><th>Type</th><th>Stage</th><th>Next step</th><th><span class="op-sr">Actions</span></th></tr></thead>
      <tbody>${rows.map(row => `<tr><td data-label="Contact" class="op-cell-title">${escape(row.name)}${row.interest ? `<small>${escape(row.interest)}</small>` : ''}</td>
        <td data-label="Type">${typeLabel(row.kind)}</td>
        <td data-label="Stage"><span class="op-stage ${row.stage === 'Committed' ? 'op-stage-good' : ''}">${escape(row.stage)}</span></td>
        <td data-label="Next step">${escape(row.nextStep) || '—'}${row.followUp ? `<small>${formatDate(row.followUp)}</small>` : ''}</td>
        <td class="op-action-cell">${editButton(row.id, row.name)}</td></tr>`).join('')}</tbody></table></div>
        ${rows.length ? '' : '<p class="op-empty">No contacts match this view.</p>'}${footer}
    </section></section>`
  bindView(root, ctx, 'contacts', renderContacts, openContactForm)
}

function saveRow(ctx, key, row, isEditing) {
  const rows = ctx.state[key]
  if (isEditing && !rows.some(record => record.id === row.id)) throw new Error('Record unavailable')
  const updated = isEditing ? rows.map(record => record.id === row.id ? row : record) : [row, ...rows]
  const view = views[key]
  if (view.filter !== 'all' && view.filter !== row.kind) view.filter = row.kind
  view.page = 0
  if (ctx.save({ [key]: updated }) === false) return false
  ctx.notify?.(key === 'logs' ? 'Activity saved' : 'Contact saved')
  return true
}

export function openLogForm(ctx, record) {
  const kind = record?.kind ?? 'eggs'
  const form = openForm(record ? 'Edit activity' : 'Log activity', `
    <label>Activity<select name="kind">${options([['eggs', 'Egg collection'], ['crop', 'Crop harvest']], kind)}</select></label>
    <label>Date<input type="date" name="date" required max="${escape(ctx.today)}" value="${escape(record?.date ?? ctx.today)}"></label>
    <label data-crop>Crop<input type="text" name="product" maxlength="80" list="op-products" value="${escape(kind === 'crop' ? record?.product : '')}"></label>
    <datalist id="op-products"><option>Tomatoes</option><option>Leafy greens</option></datalist>
    <label>Location<input type="text" name="location" required maxlength="80" list="op-locations" placeholder="Coop or field" value="${escape(record?.location ?? 'North coop')}"></label>
    <datalist id="op-locations"><option>North coop</option><option>Field A</option><option>Field B</option></datalist>
    <label><span data-quantity-label></span><input type="number" name="quantity" required max="99999999" value="${escape(record?.quantity ?? '')}"></label>
    <label class="op-full">Notes <small>(optional)</small><textarea name="notes" maxlength="500" rows="2">${escape(record?.notes)}</textarea></label>`,
    'Save activity', data => {
      const eggs = data.get('kind') === 'eggs'
      return saveRow(ctx, 'logs', {
        id: record?.id ?? crypto.randomUUID(), origin: record ? recordOrigin(record) : 'manual', date: data.get('date'), kind: eggs ? 'eggs' : 'crop',
        product: eggs ? 'Eggs' : data.get('product'), quantity: Number(data.get('quantity')),
        unit: eggs ? 'eggs' : 'kg', location: data.get('location'), notes: data.get('notes'),
      }, Boolean(record))
    })
  function syncFields(changeLocation) {
    const eggs = form.elements.kind.value === 'eggs'
    const { quantity, product, location } = form.elements
    form.querySelector('[data-crop]').hidden = eggs
    product.disabled = eggs
    product.required = !eggs
    quantity.min = eggs ? '1' : '0.01'
    quantity.step = eggs ? '1' : '0.01'
    form.querySelector('[data-quantity-label]').textContent = eggs ? 'Quantity (eggs)' : 'Quantity (kg)'
    if (changeLocation && (!location.value || ['North coop', 'Field A'].includes(location.value))) {
      location.value = eggs ? 'North coop' : 'Field A'
    }
  }
  syncFields(false)
  form.elements.kind.onchange = () => syncFields(true)
}

export function openContactForm(ctx, record) {
  openForm(record ? 'Edit contact' : 'Add contact', `
    <label class="op-full">Name or organization<input type="text" name="name" required maxlength="80" value="${escape(record?.name)}"></label>
    <label>Type<select name="kind">${options([['client', 'Client'], ['investor', 'Investor']], record?.kind ?? 'client')}</select></label>
    <label>Stage<select name="stage">${options(stages.map(stage => [stage, stage]), record?.stage ?? stages[0])}</select></label>
    <label class="op-full">Email <small>(optional)</small><input type="email" name="email" maxlength="180" value="${escape(record?.email)}"></label>
    <label class="op-full">Interest <small>(optional)</small><input type="text" name="interest" maxlength="160" value="${escape(record?.interest)}"></label>
    <label class="op-full">Next step <small>(optional)</small><input type="text" name="nextStep" maxlength="180" value="${escape(record?.nextStep)}"></label>
    <label>Follow-up date <small>(optional)</small><input type="date" name="followUp" value="${escape(record?.followUp)}"></label>`,
    'Save contact', data => saveRow(ctx, 'contacts', {
      id: record?.id ?? crypto.randomUUID(), origin: record ? recordOrigin(record) : 'manual',
      ...Object.fromEntries(data),
    }, Boolean(record)))
}
