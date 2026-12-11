// Operator portal: today's capture on the farm. Modules, pen groups, zones,
// lines and cost concepts all come from the project setup, so every record
// lands in the categories the plan uses.
import { readLedger, writeLedger } from './ledger-api.js'
import { escape } from './record-form.js'
import { icon } from './ui.js'

const NAME_KEY = 'agren.operator.name'
const view = { project: 'valle-de-bravo', date: null, day: null, notice: '', errors: {} }
const whole = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 1 })
const pesos = value => '$' + new Intl.NumberFormat('es-MX', { maximumFractionDigits: 2 }).format(value)
const localDate = () => new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
const nowTime = () => new Date().toTimeString().slice(0, 5)
const eventLabels = { intake: 'Entrada', deaths: 'Muertes', feed: 'Alimento', sale: 'Venta' }

const options = (list, selected = '') => list.map(([value, label]) =>
  `<option value="${escape(value)}" ${value === selected ? 'selected' : ''}>${escape(label)}</option>`).join('')
const num = (name, label, opts = '') => `<label class="op-mini"><span>${escape(label)}</span><input name="${name}" type="number" min="0" inputmode="decimal" ${opts}></label>`
const errorFor = key => `<p class="ot-error" role="alert" ${view.errors[key] ? '' : 'hidden'}>${escape(view.errors[key] || '')}</p>`

function collectionCards(day) {
  const byModule = Object.fromEntries(day.flock_days.map(row => [row.module, row]))
  return day.modules.map(m => {
    if (!m.on_farm) return `<article class="ot-card is-waiting"><h3>${escape(m.module)}</h3><p>${whole.format(m.hens)} gallinas llegan el ${escape(m.arrival)}.</p></article>`
    const totals = byModule[m.module] || { eggs_collected: 0, eggs_rejected: 0, deaths: 0, feed_kg: 0 }
    const list = day.collections.filter(c => c.module === m.module)
    const key = 'collection:' + m.module
    return `<article class="ot-card"><header><h3>${escape(m.module)}</h3><span>${escape(m.line_name)} · ${whole.format(m.hens)} gallinas</span></header>
      <dl class="ot-totals"><div><dt>Huevos</dt><dd>${whole.format(totals.eggs_collected)}</dd></div><div><dt>Rechazados</dt><dd>${whole.format(totals.eggs_rejected)}</dd></div>
        <div><dt>Muertes</dt><dd>${whole.format(totals.deaths)}</dd></div><div><dt>Alimento</dt><dd>${whole.format(totals.feed_kg)} kg</dd></div></dl>
      ${list.length ? `<ul class="ot-list">${list.map(c => `<li><strong>${escape(c.collected_at.slice(11, 16))}</strong> ${whole.format(c.eggs)} huevos${c.rejected ? ` · ${c.rejected} rechazados` : ''}${c.entered_by ? ` · ${escape(c.entered_by)}` : ''}</li>`).join('')}</ul>` : ''}
      <form class="ot-form" data-op="record_collection" data-key="${escape(key)}" data-fixed='${escape(JSON.stringify({ module: m.module }))}'>
        <label class="op-mini"><span>Hora</span><input name="time" type="time" required value="${nowTime()}"></label>
        ${num('eggs', 'Huevos', 'required step="1" data-int')}${num('rejected', 'Rechazados', 'step="1" data-int value="0"')}
        <button type="submit" class="primary-btn">Agregar recolección</button></form>${errorFor(key)}
      <form class="ot-form ot-secondary" data-op="record_flock_check" data-key="${escape(key)}:check" data-fixed='${escape(JSON.stringify({ module: m.module }))}'>
        ${num('deaths', 'Muertes', 'step="1" data-int value="0"')}${num('feed_kg', 'Alimento (kg)', 'step="any" value="0"')}
        <button type="submit" class="secondary-btn">Agregar muertes y alimento</button></form>${errorFor(key + ':check')}
    </article>`
  }).join('') || '<p class="ot-empty">La configuración no tiene módulos de postura.</p>'
}

function batchCards(day) {
  return day.groups.map(g => {
    const key = `batch:${g.line}:${g.group}`
    const list = day.batches.filter(b => b.line === g.line && b.grp === g.group)
    return `<article class="ot-card"><header><h3>${escape(g.group)}</h3><span>${escape(g.line_name)} · ${escape(g.product)}</span></header>
      ${list.length ? `<ul class="ot-list">${list.map(b => `<li><strong>${escape(eventLabels[b.event])}</strong>${b.heads ? ` ${b.heads} cabezas` : ''}${b.kg ? ` · ${whole.format(b.kg)} kg` : ''}${b.amount ? ` · ${pesos(b.amount)}` : ''}</li>`).join('')}</ul>` : ''}
      <form class="ot-form" data-op="record_batch_event" data-key="${escape(key)}" data-fixed='${escape(JSON.stringify({ line: g.line, group: g.group }))}'>
        <label class="op-mini"><span>Evento</span><select name="event">${options(Object.entries(eventLabels))}</select></label>
        ${num('heads', 'Cabezas', 'step="1" data-int value="0"')}${num('kg', 'Kg', 'step="any" value="0"')}${num('amount', 'Venta (MXN)', 'step="any" value="0"')}
        <button type="submit" class="primary-btn">Registrar</button></form>${errorFor(key)}</article>`
  }).join('') || '<p class="ot-empty">La configuración no tiene corrales ni lotes.</p>'
}

function harvestPanel(day) {
  const lines = [['', 'Sin línea'], ...day.lines.map(l => [l.id, l.name])]
  const zones = [['', 'Sin zona'], ...day.zones.map(z => [z, z])]
  const products = [...new Set(day.products.map(p => p.product).filter(Boolean))]
  return `<article class="ot-card ot-wide">
    ${day.harvests.length ? `<ul class="ot-list">${day.harvests.map(h => `<li><strong>${escape(h.product)}</strong> ${whole.format(h.quantity)} ${escape(h.unit)}${h.kg ? ` · ${whole.format(h.kg)} kg` : ''}${h.zone ? ` · ${escape(h.zone)}` : ''}</li>`).join('')}</ul>` : '<p class="ot-empty">No hay cosechas hoy.</p>'}
    <form class="ot-form" data-op="record_harvest" data-key="harvest">
      <label class="op-mini"><span>Producto</span><input name="product" required list="ot-products" maxlength="100"></label>
      <datalist id="ot-products">${products.map(p => `<option value="${escape(p)}"></option>`).join('')}</datalist>
      ${num('quantity', 'Cantidad', 'required step="any"')}
      <label class="op-mini"><span>Unidad</span><input name="unit" required value="kg" maxlength="20"></label>
      ${num('kg', 'Peso (kg)', 'step="any" value="0"')}
      <label class="op-mini"><span>Line</span><select name="line">${options(lines)}</select></label>
      <label class="op-mini"><span>Zone</span><select name="zone">${options(zones)}</select></label>
      <button type="submit" class="primary-btn">Registrar cosecha</button></form>${errorFor('harvest')}</article>`
}

function taskPanel(day) {
  const lines = [['', 'Sin línea'], ...day.lines.map(l => [l.id, l.name])]
  const zones = [['', 'Sin zona'], ...day.zones.map(z => [z, z])]
  const lineName = id => day.lines.find(l => l.id === id)?.name || ''
  return `<article class="ot-card ot-wide">
    ${day.tasks.length ? `<ul class="ot-tasks">${day.tasks.map(t => `<li class="is-${t.status}">
      <form class="ot-task" data-op="update_task" data-key="task:${t.id}" data-fixed='${escape(JSON.stringify({ id: t.id }))}'>
        <div class="ot-task-title"><strong>${escape(t.title)}</strong><small>${escape([t.zone, lineName(t.line), t.assigned_to].filter(Boolean).join(' · '))}</small></div>
        <label class="op-mini"><span>Horas</span><input name="hours" type="number" min="0" max="24" step="any" value="${t.hours ?? ''}"></label>
        <label class="op-mini ot-grow"><span>Reporte</span><input name="report" maxlength="1000" value="${escape(t.report || '')}"></label>
        <button type="submit" name="status" value="done" class="${t.status === 'done' ? 'primary-btn' : 'secondary-btn'}">Hecha</button>
        <button type="submit" name="status" value="skipped" class="secondary-btn">Omitir</button>
      </form>${errorFor('task:' + t.id)}</li>`).join('')}</ul>` : '<p class="ot-empty">No hay tareas planeadas para este día.</p>'}
    <form class="ot-form" data-op="add_task" data-key="task:new">
      <label class="op-mini ot-grow"><span>Tarea nueva</span><input name="title" required maxlength="160" placeholder="Mover el Egg Mobile 1"></label>
      <label class="op-mini"><span>Zone</span><select name="zone">${options(zones)}</select></label>
      <label class="op-mini"><span>Line</span><select name="line">${options(lines)}</select></label>
      <label class="op-mini"><span>Responsable</span><input name="assigned_to" maxlength="80"></label>
      <button type="submit" class="secondary-btn">${icon('plus', 14)} Agregar tarea</button></form>${errorFor('task:new')}</article>`
}

function expensePanel(day) {
  const lines = [['shared', 'Compartido (granja)'], ...day.lines.map(l => [l.id, l.name])]
  const selected = view.expenseLine || 'shared'
  const lineName = id => day.lines.find(l => l.id === id)?.name || 'Compartido'
  return `<article class="ot-card ot-wide">
    ${day.expenses.length ? `<ul class="ot-list">${day.expenses.map(e => `<li><strong>${pesos(e.amount)}</strong> ${escape(e.concept)} · ${escape(lineName(e.line))}${e.kind === 'capex' ? ' · inversión' : ''}${e.description ? ` · ${escape(e.description)}` : ''}</li>`).join('')}</ul>` : '<p class="ot-empty">No hay gastos registrados hoy.</p>'}
    <form class="ot-form" data-op="record_expense" data-key="expense">
      <label class="op-mini"><span>Línea</span><select name="line" data-expense-line>${options(lines, selected)}</select></label>
      <label class="op-mini"><span>Concepto</span><select name="concept">${options((day.concepts[selected] || []).map(c => [c, c]))}</select></label>
      ${num('amount', 'Monto (MXN)', 'required step="any"')}
      <label class="op-mini"><span>Tipo</span><select name="kind">${options([['operating', 'Operación'], ['capex', 'Inversión']])}</select></label>
      <label class="op-mini ot-grow"><span>Descripción</span><input name="description" maxlength="300"></label>
      <button type="submit" class="primary-btn">Registrar gasto</button></form>${errorFor('expense')}</article>`
}

function render(root) {
  const day = view.day
  const totals = day.flock_days.reduce((sum, row) => ({ eggs: sum.eggs + row.eggs_collected, rejected: sum.rejected + row.eggs_rejected,
    deaths: sum.deaths + row.deaths, feed: sum.feed + row.feed_kg }), { eggs: 0, rejected: 0, deaths: 0, feed: 0 })
  const done = day.tasks.filter(t => t.status === 'done').length
  const spent = day.expenses.reduce((sum, e) => sum + e.amount, 0)
  root.innerHTML = `<section class="ot-page">
    <header class="lg-heading"><div><p class="eyebrow">Portal del operador · ${escape(day.project.name)}</p><h1 class="page-heading">Hoy en la granja</h1></div>
      <div class="ot-controls"><label class="op-mini"><span>Día</span><input type="date" data-day value="${escape(day.date)}" max="${localDate()}"></label>
        <label class="op-mini"><span>Tu nombre</span><input data-name maxlength="80" value="${escape(localStorage.getItem(NAME_KEY) || '')}" placeholder="Quién registra"></label></div></header>
    ${view.notice ? `<p class="ot-notice" role="status">${escape(view.notice)}</p>` : ''}
    <dl class="lg-stats ot-stats">
      <div><dt>Huevos recolectados</dt><dd>${whole.format(totals.eggs)}</dd><small>${whole.format(totals.rejected)} rechazados</small></div>
      <div><dt>Muertes</dt><dd>${whole.format(totals.deaths)}</dd><small>Todos los módulos</small></div>
      <div><dt>Alimento</dt><dd>${whole.format(totals.feed)} kg</dd><small>Parvadas de postura</small></div>
      <div><dt>Tareas</dt><dd>${done} de ${day.tasks.length}</dd><small>Hechas</small></div>
      <div><dt>Gastado</dt><dd>${pesos(spent)}</dd><small>Registrado hoy</small></div></dl>
    <h2 class="ot-title">${icon('egg', 16)} Recolección de huevo</h2><div class="ot-grid">${collectionCards(day)}</div>
    <h2 class="ot-title">${icon('bird', 16)} Corrales y lotes</h2><div class="ot-grid">${batchCards(day)}</div>
    <h2 class="ot-title">${icon('sprout', 16)} Cosechas</h2>${harvestPanel(day)}
    <h2 class="ot-title">${icon('operations', 16)} Tareas y reporte de trabajo</h2>${taskPanel(day)}
    <h2 class="ot-title">${icon('ledger', 16)} Gastos</h2>${expensePanel(day)}
    <p class="bu-footer">Los módulos, corrales, zonas y conceptos de gasto salen de la configuración del proyecto. Cámbialos en Configuración.</p></section>`
  bind(root)
}

function payloadOf(form, submitter) {
  const payload = { project: view.project, date: view.day.date, entered_by: localStorage.getItem(NAME_KEY) || '',
    ...JSON.parse(form.dataset.fixed || '{}') }
  for (const element of form.elements) {
    if (!element.name || element.type === 'submit') continue
    if (element.type === 'number') payload[element.name] = element.value === '' ? (element.name === 'hours' ? null : 0)
      : 'int' in element.dataset ? parseInt(element.value, 10) : Number(element.value)
    else payload[element.name] = element.value
  }
  if (submitter?.name) payload[submitter.name] = submitter.value
  if (form.dataset.op === 'update_task') delete payload.entered_by
  return payload
}

function bind(root) {
  root.querySelector('[data-day]').onchange = event => { if (event.target.value) load(root, event.target.value) }
  root.querySelector('[data-name]').onchange = event => localStorage.setItem(NAME_KEY, event.target.value.trim())
  root.querySelector('[data-expense-line]')?.addEventListener('change', event => {
    view.expenseLine = event.target.value
    const concept = event.target.form.elements.concept
    concept.innerHTML = options((view.day.concepts[view.expenseLine] || []).map(c => [c, c]))
  })
  for (const form of root.querySelectorAll('form[data-op]')) {
    form.onsubmit = async event => {
      event.preventDefault()
      if (!form.reportValidity()) return
      const buttons = form.querySelectorAll('button')
      buttons.forEach(b => { b.disabled = true })
      try {
        await writeLedger(form.dataset.op, payloadOf(form, event.submitter))
        delete view.errors[form.dataset.key]
        view.notice = 'Guardado.'
        await load(root, view.day.date, form.dataset.key)
      } catch (error) {
        view.errors[form.dataset.key] = error.message
        const message = form.nextElementSibling
        if (message?.classList.contains('ot-error')) { message.textContent = error.message; message.hidden = false }
        buttons.forEach(b => { b.disabled = false })
      }
    }
  }
}

async function load(root, date, focusKey) {
  if (!view.day) root.innerHTML = '<p class="lg-loading" role="status">Abriendo la captura del día…</p>'
  try {
    view.day = await readLedger('operator_day', { project: view.project, date })
    if (!root.isConnected) return
    const scroll = window.scrollY
    render(root)
    if (focusKey) {
      window.scrollTo(0, scroll)
      root.querySelector(`form[data-key="${CSS.escape(focusKey)}"] input:not([type=hidden])`)?.focus({ preventScroll: true })
    }
  } catch (error) {
    root.innerHTML = `<section class="panel lg-panel lg-failure"><h2>No se pudo abrir la captura del día</h2><p role="alert">${escape(error.message)}</p></section>`
  }
}

export function renderOperator(root) {
  const [, id] = location.hash.slice(1).split('/')
  if (id) view.project = id
  view.notice = ''
  view.errors = {}
  return load(root, view.day?.date || localDate())
}
