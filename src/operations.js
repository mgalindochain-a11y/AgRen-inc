import { escape, openForm, options } from './record-form.js'
import { openScaffoldImport, recordOrigin } from './scaffold.js'

const stages = ['Prospect', 'In discussion', 'Committed', 'Closed']
// Stage values are stored in saved workspaces; only their display text is translated.
const stageLabels = { Prospect: 'Prospecto', 'In discussion': 'En conversación', Committed: 'Comprometido', Closed: 'Cerrado' }
const stageLabel = stage => stageLabels[stage] ?? stage
const dateFormat = new Intl.DateTimeFormat('es-MX', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
const quantityFormat = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 2 })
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
    [1, 'Jitomates', 66], [3, 'Hortalizas de hoja', 38], [5, 'Jitomates', 76],
    [8, 'Hortalizas de hoja', 41], [10, 'Jitomates', 83], [12, 'Hortalizas de hoja', 55],
  ]
  for (const [day, quantity] of eggCounts.entries()) {
    const date = offsetDate(today, day - 13)
    logs.push({ id: 'eggs-' + date, origin: 'demo', date, kind: 'eggs', product: 'Huevos', quantity, unit: 'huevos', location: 'Gallinero norte', notes: '' })
  }
  for (const [day, product, quantity] of harvests) {
    const date = offsetDate(today, day - 13)
    logs.push({ id: 'crop-' + date, origin: 'demo', date, kind: 'crop', product, quantity, unit: 'kg', location: product === 'Jitomates' ? 'Parcela A' : 'Parcela B', notes: '' })
  }
  const samples = [
    ['Mercado Verde', 'client', 'Committed', 'Entrega semanal de huevo', 'Confirmar la próxima ventana de entrega', 1],
    ['Tierra Alta Partners', 'investor', 'In discussion', 'Ampliación de gallineros', 'Compartir la proyección operativa', 3],
    ['Casa Oliva', 'client', 'In discussion', 'Jitomates y hortalizas de hoja', 'Organizar una degustación de productos', 2],
    ['Semilla Fund', 'investor', 'Prospect', 'Infraestructura de la granja', 'Programar una visita a la granja', 5],
    ['Mesa Local', 'client', 'Prospect', 'Verduras de temporada', 'Enviar la lista de disponibilidad de temporada', 4],
  ]
  const contacts = samples.map(([name, kind, stage, interest, nextStep, days], index) => ({
    id: 'sample-contact-' + index, origin: 'demo', name, kind, stage, interest, nextStep,
    followUp: offsetDate(today, days), email: '',
  }))
  return { logs, contacts }
}

function typeLabel(kind) {
  if (kind === 'eggs') return 'Huevos'
  if (kind === 'crop') return 'Cultivos'
  return kind === 'investor' ? 'Inversionista' : 'Cliente'
}

function pageHeading(title, action, extra = '', tag = 'h1') {
  return `<header class="op-page-head"><${tag} class="page-heading">${title}</${tag}>
    <div class="op-actions">${extra}<button class="primary-btn" type="button" data-action="new"><span aria-hidden="true">＋</span> ${action}</button></div></header>`
}

function filterBar(options, selected) {
  return `<div class="op-tabs" role="group" aria-label="Filtrar registros">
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
    footer: `<div class="op-page-nav"><span>${records.length ? first + 1 : 0}–${Math.min(first + pageSize, records.length)} de ${records.length}</span>
      ${pages > 1 ? `<div><button type="button" data-shift="-1" ${view.page === 0 ? 'disabled' : ''}>Anterior</button>
      <button type="button" data-shift="1" ${view.page + 1 >= pages ? 'disabled' : ''}>Siguiente</button></div>` : ''}</div>`,
  }
}

function editButton(id, label) {
  return `<button type="button" class="op-edit" data-edit="${escape(id)}" aria-label="Editar ${escape(label)}">Editar</button>`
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
    ${pageHeading('Registros de planeación', 'Agregar registro de planeación', '<button class="secondary-btn" type="button" data-download>Exportar instantánea</button><button class="secondary-btn" type="button" data-import>Importar instantánea</button>', 'h2')}
    ${summaries([['Huevos recolectados · 7 días', quantityFormat.format(total('eggs')), 'huevos'], ['Cultivos cosechados · 7 días', quantityFormat.format(total('crop')), 'kg'], ['Registros · 7 días', weekly.length, '']])}
    <section class="panel op-ledger" aria-label="Bitácora de producción">
      <div class="op-ledger-head"><h2 class="section-title">Bitácora de producción</h2>
        ${filterBar([['all', 'Toda la actividad'], ['eggs', 'Huevos'], ['crop', 'Cultivos']], view.filter)}</div>
      <div class="op-table-wrap"><table class="op-table"><thead><tr><th>Fecha</th><th>Producto</th><th>Ubicación</th><th class="op-numeric">Cantidad</th><th><span class="op-sr">Acciones</span></th></tr></thead>
      <tbody>${rows.map(row => `<tr><td data-label="Fecha">${formatDate(row.date)}</td>
        <td data-label="Producto" class="op-cell-title">${escape(row.product)}</td>
        <td data-label="Ubicación">${escape(row.location) || '—'}</td>
        <td data-label="Cantidad" class="op-numeric">${quantityFormat.format(row.quantity)} <small>${escape(row.unit)}</small></td>
        <td class="op-action-cell">${recordOrigin(row) === 'imported' ? '<small title="' + escape(row.sourceId) + '">Instantánea importada</small>' : editButton(row.id, 'el registro de ' + row.product + ' del ' + formatDate(row.date))}</td></tr>`).join('')}</tbody></table></div>
        ${rows.length ? '' : '<p class="op-empty">Ningún registro de producción coincide con esta vista.</p>'}${footer}
    </section><p class="op-source-note">Estos registros y las instantáneas importadas se guardan en este navegador. Registra la producción de la granja en la <a href="#ledger/flocks">bitácora de parvadas</a> y en las <a href="#ledger/beds">camas de cultivo</a> para actualizar el panorama.</p></section>`
  bindView(root, ctx, 'logs', renderOperations, openLogForm)
  root.querySelector('[data-import]').onclick = () => openScaffoldImport(ctx)
  root.querySelector('[data-download]').onclick = () => openForm('Exportar instantánea de producción',
    `<label>Hasta la fecha<input type="date" name="date" value="${escape(ctx.today)}" max="${escape(ctx.today)}" required></label>
     <p class="lg-note op-full">Incluye 90 días de recolecciones de huevo y totales de cosecha registrados. Los datos de ejemplo se excluyen.</p>`,
    'Descargar JSON', async fields => {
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
    ${pageHeading('Contactos', 'Agregar contacto')}
    ${summaries([['Clientes', contacts.filter(c => c.kind === 'client').length, ''], ['Inversionistas', contacts.filter(c => c.kind === 'investor').length, ''], ['Seguimientos pendientes', due, '']])}
    <section class="panel op-ledger" aria-label="Embudo de relaciones">
      <div class="op-ledger-head"><h2 class="section-title">Embudo de relaciones</h2>
        ${filterBar([['all', 'Todos los contactos'], ['client', 'Clientes'], ['investor', 'Inversionistas']], view.filter)}</div>
      <div class="op-table-wrap"><table class="op-table"><thead><tr><th>Contacto</th><th>Tipo</th><th>Etapa</th><th>Siguiente paso</th><th><span class="op-sr">Acciones</span></th></tr></thead>
      <tbody>${rows.map(row => `<tr><td data-label="Contacto" class="op-cell-title">${escape(row.name)}${row.interest ? `<small>${escape(row.interest)}</small>` : ''}</td>
        <td data-label="Tipo">${typeLabel(row.kind)}</td>
        <td data-label="Etapa"><span class="op-stage ${row.stage === 'Committed' ? 'op-stage-good' : ''}">${escape(stageLabel(row.stage))}</span></td>
        <td data-label="Siguiente paso">${escape(row.nextStep) || '—'}${row.followUp ? `<small>${formatDate(row.followUp)}</small>` : ''}</td>
        <td class="op-action-cell">${editButton(row.id, row.name)}</td></tr>`).join('')}</tbody></table></div>
        ${rows.length ? '' : '<p class="op-empty">Ningún contacto coincide con esta vista.</p>'}${footer}
    </section></section>`
  bindView(root, ctx, 'contacts', renderContacts, openContactForm)
}

function saveRow(ctx, key, row, isEditing) {
  const rows = ctx.state[key]
  if (isEditing && !rows.some(record => record.id === row.id)) throw new Error('Registro no disponible')
  const updated = isEditing ? rows.map(record => record.id === row.id ? row : record) : [row, ...rows]
  const view = views[key]
  if (view.filter !== 'all' && view.filter !== row.kind) view.filter = row.kind
  view.page = 0
  if (ctx.save({ [key]: updated }) === false) return false
  ctx.notify?.(key === 'logs' ? 'Actividad guardada' : 'Contacto guardado')
  return true
}

export function openLogForm(ctx, record) {
  const kind = record?.kind ?? 'eggs'
  const form = openForm(record ? 'Editar actividad' : 'Registrar actividad', `
    <label>Actividad<select name="kind">${options([['eggs', 'Recolección de huevo'], ['crop', 'Cosecha de cultivos']], kind)}</select></label>
    <label>Fecha<input type="date" name="date" required max="${escape(ctx.today)}" value="${escape(record?.date ?? ctx.today)}"></label>
    <label data-crop>Cultivo<input type="text" name="product" maxlength="80" list="op-products" value="${escape(kind === 'crop' ? record?.product : '')}"></label>
    <datalist id="op-products"><option>Jitomates</option><option>Hortalizas de hoja</option></datalist>
    <label>Ubicación<input type="text" name="location" required maxlength="80" list="op-locations" placeholder="Gallinero o parcela" value="${escape(record?.location ?? 'Gallinero norte')}"></label>
    <datalist id="op-locations"><option>Gallinero norte</option><option>Parcela A</option><option>Parcela B</option></datalist>
    <label><span data-quantity-label></span><input type="number" name="quantity" required max="99999999" value="${escape(record?.quantity ?? '')}"></label>
    <label class="op-full">Notas <small>(opcional)</small><textarea name="notes" maxlength="500" rows="2">${escape(record?.notes)}</textarea></label>`,
    'Guardar actividad', data => {
      const eggs = data.get('kind') === 'eggs'
      return saveRow(ctx, 'logs', {
        id: record?.id ?? crypto.randomUUID(), origin: record ? recordOrigin(record) : 'manual', date: data.get('date'), kind: eggs ? 'eggs' : 'crop',
        product: eggs ? 'Huevos' : data.get('product'), quantity: Number(data.get('quantity')),
        unit: eggs ? 'huevos' : 'kg', location: data.get('location'), notes: data.get('notes'),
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
    form.querySelector('[data-quantity-label]').textContent = eggs ? 'Cantidad (huevos)' : 'Cantidad (kg)'
    if (changeLocation && (!location.value || ['North coop', 'Field A', 'Gallinero norte', 'Parcela A'].includes(location.value))) {
      location.value = eggs ? 'Gallinero norte' : 'Parcela A'
    }
  }
  syncFields(false)
  form.elements.kind.onchange = () => syncFields(true)
}

export function openContactForm(ctx, record) {
  openForm(record ? 'Editar contacto' : 'Agregar contacto', `
    <label class="op-full">Nombre u organización<input type="text" name="name" required maxlength="80" value="${escape(record?.name)}"></label>
    <label>Tipo<select name="kind">${options([['client', 'Cliente'], ['investor', 'Inversionista']], record?.kind ?? 'client')}</select></label>
    <label>Etapa<select name="stage">${options(stages.map(stage => [stage, stageLabel(stage)]), record?.stage ?? stages[0])}</select></label>
    <label class="op-full">Correo electrónico <small>(opcional)</small><input type="email" name="email" maxlength="180" value="${escape(record?.email)}"></label>
    <label class="op-full">Interés <small>(opcional)</small><input type="text" name="interest" maxlength="160" value="${escape(record?.interest)}"></label>
    <label class="op-full">Siguiente paso <small>(opcional)</small><input type="text" name="nextStep" maxlength="180" value="${escape(record?.nextStep)}"></label>
    <label>Fecha de seguimiento <small>(opcional)</small><input type="date" name="followUp" value="${escape(record?.followUp)}"></label>`,
    'Guardar contacto', data => saveRow(ctx, 'contacts', {
      id: record?.id ?? crypto.randomUUID(), origin: record ? recordOrigin(record) : 'manual',
      ...Object.fromEntries(data),
    }, Boolean(record)))
}
