import { assumptionFields, defaultAssumptions, validateAssumptions } from './model.js'
import { escape } from './record-form.js'

const schema = 'agren.workspace-snapshot.v1'
const dayMs = 86_400_000
const maxFileBytes = 128 * 1024
const mappedKeys = ['hens', 'layRate', 'eggPrice', 'monthlyOverhead', 'cropYieldKg']
const planKeys = {
  posture: 1, rejectRate: 1, subscriptionShare: 1, subscriptionPerEgg: 10000,
  wholesalePerEgg: 10000, nonLaborPerSellableEgg: 10000, payrollMonthly: 10_000_000,
}
const sourceSettings = new Set(['plan_lay_rate', 'plan_reject_rate', 'plan_sub_share', 'price_sub',
  'price_wholesale', 'plan_cost_per_egg', 'payroll_monthly'])

function ensure(condition, message) {
  if (!condition) throw new Error(message)
}

function object(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(value + 'T00:00:00Z')
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value
}

export function recordOrigin(row) {
  if (row.origin === 'ledger') return 'ledger'
  if (row.origin === 'manual') return 'manual'
  if (row.origin === 'demo') return 'demo'
  if (row.origin === 'imported' && row.source === 'agren-sqlite') return 'imported'
  // Earlier workspace seeds used these reserved identifiers before origin was persisted.
  return /^(?:eggs|crop)-\d{4}-\d{2}-\d{2}$|^sample-contact-[0-4]$/.test(row.id) ? 'demo' : 'manual'
}

export function parseSnapshot(text) {
  ensure(typeof text === 'string' && text.length <= maxFileBytes, 'Elige una instantánea de menos de 128 KB.')
  let source
  try { source = JSON.parse(text) } catch { throw new Error('Este archivo no contiene JSON válido.') }
  ensure(object(source) && source.schema === schema && source.source === 'agren-sqlite',
    'Elige una instantánea de la bitácora de la granja AgRen.')
  ensure(typeof source.sourceId === 'string' && /^agren-ledger-[a-f0-9]{16}$/.test(source.sourceId), 'El identificador de la bitácora no es válido.')
  ensure(source.demoExcluded === true && source.currency === 'MXN', 'Esta importación requiere registros en MXN sin datos de ejemplo.')
  ensure(validDate(source.fromDate) && validDate(source.asOf) && (Date.parse(source.asOf) - Date.parse(source.fromDate)) === 89 * dayMs,
    'La instantánea debe cubrir 90 días consecutivos e incluir una fecha final válida.')
  ensure(Array.isArray(source.actuals) && source.actuals.length <= 90, 'La instantánea contiene un número no válido de observaciones diarias.')
  const seenDates = new Set()
  const logs = []
  for (const row of source.actuals) {
    ensure(object(row) && validDate(row.date) && row.date >= source.fromDate && row.date <= source.asOf && !seenDates.has(row.date),
      'Las fechas diarias deben ser únicas y estar dentro del periodo de la instantánea.')
    seenDates.add(row.date)
    ensure(row.eggs === null || (Number.isSafeInteger(row.eggs) && row.eggs >= 0 && row.eggs <= 1_000_000_000),
      'Las observaciones de huevo deben ser conteos enteros no negativos o nulos.')
    ensure(row.cropKg === null || (Number.isFinite(row.cropKg) && row.cropKg >= 0 && row.cropKg <= 1_000_000_000),
      'Las observaciones de cosecha deben ser pesos no negativos o nulos.')
    ensure(row.eggs !== null || row.cropKg !== null, 'Cada observación diaria necesita un conteo de huevos o un peso de cosecha.')
    const base = { date: row.date, origin: 'imported', source: 'agren-sqlite', sourceId: source.sourceId, notes: '' }
    if (row.eggs !== null) logs.push({ ...base, id: source.sourceId + ':' + row.date + ':eggs', kind: 'eggs', product: 'Huevos',
      quantity: row.eggs, unit: 'huevos', location: 'Todos los módulos registrados' })
    if (row.cropKg !== null) logs.push({ ...base, id: source.sourceId + ':' + row.date + ':crop', kind: 'crop', product: 'Cosecha de Huertas',
      quantity: row.cropKg, unit: 'kg', location: 'Todas las camas registradas' })
  }
  ensure(object(source.assumptions) && Object.keys(source.assumptions).length === mappedKeys.length &&
    mappedKeys.every(key => Object.hasOwn(source.assumptions, key)), 'Los datos propuestos para la proyección no coinciden con el esquema v1 de la instantánea.')
  validateAssumptions(source.assumptions)
  ensure(object(source.plan), 'Falta el desglose del plan de origen.')
  const plan = {}
  for (const [key, maximum] of Object.entries(planKeys)) {
    const value = source.plan[key]
    ensure(Number.isFinite(value) && value >= 0 && value <= maximum, 'El plan de origen contiene un valor no válido para ' + key + '.')
    plan[key] = value
  }
  ensure(Array.isArray(source.savedPlanKeys) && source.savedPlanKeys.length <= sourceSettings.size &&
    new Set(source.savedPlanKeys).size === source.savedPlanKeys.length &&
    source.savedPlanKeys.every(key => sourceSettings.has(key)), 'La lista de ajustes guardados del plan no es válida.')
  return {
    logs,
    metadata: { schema, sourceId: source.sourceId, asOf: source.asOf, fromDate: source.fromDate, mode: 'actual',
      assumptions: Object.fromEntries(mappedKeys.map(key => [key, source.assumptions[key]])), plan, savedPlanKeys: [...source.savedPlanKeys] },
  }
}

export function prepareImport(state, snapshot, applyAssumptions = false) {
  const { metadata, logs: incoming } = snapshot
  const inWindow = row => recordOrigin(row) === 'imported' && row.sourceId === metadata.sourceId &&
    row.date >= metadata.fromDate && row.date <= metadata.asOf
  const previous = new Map(state.logs.filter(inWindow).map(row => [row.id, row]))
  const seen = new Set(incoming.map(row => row.id))
  const fromOtherLedger = row => recordOrigin(row) === 'imported' && row.sourceId !== metadata.sourceId
  const otherSourceCount = state.logs.filter(fromOtherLedger).length
  const changingLedger = otherSourceCount > 0 || Boolean(state.scaffoldImport && state.scaffoldImport.sourceId !== metadata.sourceId)
  const retained = state.logs.filter(row => recordOrigin(row) !== 'demo' && !inWindow(row) && !fromOtherLedger(row))
  ensure(!retained.some(row => seen.has(row.id)), 'Un registro local entra en conflicto con un identificador de origen. No se modificó ningún registro.')
  const added = incoming.filter(row => !previous.has(row.id)).length
  const updated = incoming.filter(row => {
    const old = previous.get(row.id)
    return old && (old.quantity !== row.quantity || old.kind !== row.kind || old.product !== row.product || old.unit !== row.unit || old.location !== row.location)
  }).length
  const removed = [...previous.keys()].filter(id => !seen.has(id)).length + otherSourceCount
  const demoLogs = state.logs.filter(row => recordOrigin(row) === 'demo')
  const demoContacts = state.contacts.filter(row => recordOrigin(row) === 'demo')
  const patch = {
    logs: [...retained, ...incoming],
    scaffoldImport: { ...metadata, appliedAssumptions: applyAssumptions,
      lastAppliedPlan: applyAssumptions ? { sourceId: metadata.sourceId, asOf: metadata.asOf, assumptions: metadata.assumptions }
        : (state.scaffoldImport?.lastAppliedPlan ?? null) },
  }
  if (demoLogs.length || demoContacts.length) {
    const archived = state.demoArchive ?? { logs: [], contacts: [] }
    patch.demoArchive = { logs: [...archived.logs, ...demoLogs], contacts: [...archived.contacts, ...demoContacts] }
    patch.contacts = state.contacts.filter(row => recordOrigin(row) !== 'demo')
  }
  if (applyAssumptions) {
    patch.assumptions = { ...state.assumptions, ...metadata.assumptions }
    patch.appliedOperatingPlan = { sourceId: metadata.sourceId, asOf: metadata.asOf, assumptions: metadata.assumptions }
    validateAssumptions(patch.assumptions)
  }
  return { patch, added, updated, removed, changingLedger, otherSourceCount, demoCount: demoLogs.length + demoContacts.length, retainedCount: retained.length }
}

function preview(state, snapshot, summary) {
  const { metadata } = snapshot
  const mapped = assumptionFields.filter(field => mappedKeys.includes(field.key))
  const retained = assumptionFields.filter(field => !mappedKeys.includes(field.key)).map(field => field.label.toLowerCase())
  const current = { ...defaultAssumptions, ...state.assumptions }
  return `<dl class="sc-import-counts"><div><dt>Registros nuevos</dt><dd>${summary.added}</dd></div>
    <div><dt>Modificados</dt><dd>${summary.updated}</dd></div><div><dt>Eliminados</dt><dd>${summary.removed}</dd></div></dl>
    <p><strong>${metadata.fromDate} – ${metadata.asOf}</strong><br>Bitácora · ${escape(metadata.sourceId)}</p>
    <p>${snapshot.logs.length ? snapshot.logs.length + ' registros de producción cubren los huevos recolectados brutos y los kilogramos cosechados en las camas.' : 'El origen no contiene registros de producción reales en este periodo.'}
    ${summary.retainedCount} registros de producción locales o fuera del periodo se quedan en el espacio de trabajo.
    ${summary.demoCount ? summary.demoCount + ' registros de ejemplo pasarán al archivo de ejemplo.' : ''}</p>
    ${summary.changingLedger ? '<label class="sc-check"><input type="checkbox" name="confirmLedger" required> Cambiar este espacio de trabajo a la bitácora seleccionada y eliminar los ' + summary.otherSourceCount + ' registros importados de otras bitácoras, incluidos los periodos anteriores.</label>' : ''}
    ${summary.updated || summary.removed > summary.otherSourceCount ? '<label class="sc-check"><input type="checkbox" name="confirmReplace" required> Reemplazar los registros modificados y eliminar los faltantes de esta bitácora en el periodo seleccionado.</label>' : ''}
    <details><summary>Revisar los datos propuestos para la proyección</summary>
    <table class="sc-inputs"><thead><tr><th>Dato</th><th>Actual</th><th>Propuesto</th></tr></thead>
    <tbody>${mapped.map(field => `<tr><td>${field.label} (${field.unit})</td><td>${current[field.key].toLocaleString('es-MX')}</td><td>${metadata.assumptions[field.key].toLocaleString('es-MX')}</td></tr>`).join('')}</tbody></table>
    <p>El número de gallinas usa la capacidad planeada. El precio por docena refleja la mezcla de canales planeada y los rechazados. Los gastos fijos incluyen solo la nómina. El plan de origen no registra ingresos por cosecha.</p>
    <p>El origen usa ${metadata.savedPlanKeys.length} ajustes guardados del plan y ${sourceSettings.size - metadata.savedPlanKeys.length} ajustes predeterminados. El espacio de trabajo conserva sus supuestos de ${retained.join(', ')} y el escenario seleccionado.</p></details>
    <label class="sc-check"><input type="checkbox" name="usePlan"> Aplicar también los cinco datos propuestos para la proyección</label>`
}

export function openScaffoldImport(ctx) {
  const opener = document.activeElement
  const dialog = document.createElement('dialog')
  dialog.className = 'op-dialog sc-import'
  dialog.setAttribute('aria-labelledby', 'sc-import-title')
  dialog.innerHTML = `<form><div class="op-dialog-head"><h2 class="section-title" id="sc-import-title">Importar registros de la granja</h2>
    <button class="op-x" type="button" data-close aria-label="Cerrar diálogo">×</button></div>
    <p>Elige una instantánea de producción de AgRen para guardar una copia con fecha en los registros de planeación de este navegador.</p>
    <label class="sc-file">Instantánea de la granja (.json)<input type="file" accept=".json,application/json" required></label>
    <div data-preview aria-live="polite"></div><p class="op-error" role="alert" hidden></p>
    <div class="op-dialog-footer"><button class="secondary-btn" type="button" data-close>Cancelar</button>
    <button class="primary-btn" type="submit" disabled>Importar registros</button></div></form>`
  document.body.append(dialog)
  dialog.addEventListener('close', () => { dialog.remove(); if (opener?.isConnected) opener.focus() }, { once: true })
  for (const button of dialog.querySelectorAll('[data-close]')) button.onclick = () => dialog.close()
  const form = dialog.querySelector('form'), input = form.querySelector('input[type="file"]')
  const output = form.querySelector('[data-preview]'), error = form.querySelector('[role="alert"]'), submit = form.querySelector('[type="submit"]')
  let reviewed = null
  let readToken = 0
  function showError(message) { error.hidden = false; error.textContent = message }
  input.onchange = async () => {
    const token = ++readToken
    reviewed = null
    submit.disabled = true
    error.hidden = true
    output.replaceChildren()
    const file = input.files[0]
    if (!file) return
    try {
      ensure(file.size <= maxFileBytes, 'Elige una instantánea de menos de 128 KB.')
      const snapshot = parseSnapshot(await file.text())
      if (token !== readToken || !dialog.open) return
      const summary = prepareImport(ctx.state, snapshot)
      output.innerHTML = preview(ctx.state, snapshot, summary)
      reviewed = snapshot
      submit.disabled = false
    } catch (cause) {
      if (token === readToken) showError(cause.message)
    }
  }
  form.onsubmit = event => {
    event.preventDefault()
    if (!reviewed || !form.reportValidity()) return
    try {
      const { patch } = prepareImport(ctx.state, reviewed, Boolean(form.elements.usePlan?.checked))
      if (ctx.save(patch) === false) {
        input.disabled = true
        submit.disabled = true
        showError('Vuelve a abrir la importación para revisar el espacio de trabajo actual e inténtalo de nuevo.')
        return
      }
      dialog.close()
      ctx.notify?.('Registros de la granja importados')
    } catch (cause) { showError(cause.message) }
  }
  dialog.showModal()
  input.focus()
}
