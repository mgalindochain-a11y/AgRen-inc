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
  ensure(typeof text === 'string' && text.length <= maxFileBytes, 'Choose a snapshot smaller than 128 KB.')
  let source
  try { source = JSON.parse(text) } catch { throw new Error('This file does not contain valid JSON.') }
  ensure(object(source) && source.schema === schema && source.source === 'agren-sqlite',
    'Choose an AgRen farm ledger snapshot.')
  ensure(typeof source.sourceId === 'string' && /^agren-ledger-[a-f0-9]{16}$/.test(source.sourceId), 'The ledger identifier is invalid.')
  ensure(source.demoExcluded === true && source.currency === 'MXN', 'This import requires MXN records with demo entries excluded.')
  ensure(validDate(source.fromDate) && validDate(source.asOf) && (Date.parse(source.asOf) - Date.parse(source.fromDate)) === 89 * dayMs,
    'The snapshot must cover 90 consecutive days and include a valid end date.')
  ensure(Array.isArray(source.actuals) && source.actuals.length <= 90, 'The snapshot contains an invalid number of daily observations.')
  const seenDates = new Set()
  const logs = []
  for (const row of source.actuals) {
    ensure(object(row) && validDate(row.date) && row.date >= source.fromDate && row.date <= source.asOf && !seenDates.has(row.date),
      'Daily dates must be unique and inside the stated snapshot window.')
    seenDates.add(row.date)
    ensure(row.eggs === null || (Number.isSafeInteger(row.eggs) && row.eggs >= 0 && row.eggs <= 1_000_000_000),
      'Egg observations must be whole, nonnegative counts or null.')
    ensure(row.cropKg === null || (Number.isFinite(row.cropKg) && row.cropKg >= 0 && row.cropKg <= 1_000_000_000),
      'Harvest observations must be nonnegative weights or null.')
    ensure(row.eggs !== null || row.cropKg !== null, 'A daily observation needs an egg count or harvest weight.')
    const base = { date: row.date, origin: 'imported', source: 'agren-sqlite', sourceId: source.sourceId, notes: '' }
    if (row.eggs !== null) logs.push({ ...base, id: source.sourceId + ':' + row.date + ':eggs', kind: 'eggs', product: 'Eggs',
      quantity: row.eggs, unit: 'eggs', location: 'All recorded modules' })
    if (row.cropKg !== null) logs.push({ ...base, id: source.sourceId + ':' + row.date + ':crop', kind: 'crop', product: 'Huertas harvest',
      quantity: row.cropKg, unit: 'kg', location: 'All recorded beds' })
  }
  ensure(object(source.assumptions) && Object.keys(source.assumptions).length === mappedKeys.length &&
    mappedKeys.every(key => Object.hasOwn(source.assumptions, key)), 'The proposed projection inputs do not match the v1 snapshot schema.')
  validateAssumptions(source.assumptions)
  ensure(object(source.plan), 'The source plan breakdown is missing.')
  const plan = {}
  for (const [key, maximum] of Object.entries(planKeys)) {
    const value = source.plan[key]
    ensure(Number.isFinite(value) && value >= 0 && value <= maximum, 'The source plan contains an invalid value for ' + key + '.')
    plan[key] = value
  }
  ensure(Array.isArray(source.savedPlanKeys) && source.savedPlanKeys.length <= sourceSettings.size &&
    new Set(source.savedPlanKeys).size === source.savedPlanKeys.length &&
    source.savedPlanKeys.every(key => sourceSettings.has(key)), 'The saved plan settings list is invalid.')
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
  ensure(!retained.some(row => seen.has(row.id)), 'A local entry conflicts with a source identifier. No records were changed.')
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
  return `<dl class="sc-import-counts"><div><dt>New entries</dt><dd>${summary.added}</dd></div>
    <div><dt>Changed</dt><dd>${summary.updated}</dd></div><div><dt>Removed</dt><dd>${summary.removed}</dd></div></dl>
    <p><strong>${metadata.fromDate} – ${metadata.asOf}</strong><br>Farm ledger · ${escape(metadata.sourceId)}</p>
    <p>${snapshot.logs.length ? snapshot.logs.length + ' production entries cover gross eggs collected and harvested kilograms across beds.' : 'The source contains no actual production entries in this window.'}
    ${summary.retainedCount} local or out-of-window production entries stay in the workspace.
    ${summary.demoCount ? summary.demoCount + ' example records will move to the demo archive.' : ''}</p>
    ${summary.changingLedger ? '<label class="sc-check"><input type="checkbox" name="confirmLedger" required> Switch this workspace to the selected ledger and remove all ' + summary.otherSourceCount + ' imported entries from other ledgers, including earlier periods.</label>' : ''}
    ${summary.updated || summary.removed > summary.otherSourceCount ? '<label class="sc-check"><input type="checkbox" name="confirmReplace" required> Replace changed entries and remove missing entries for this ledger in the selected window.</label>' : ''}
    <details><summary>Review proposed projection inputs</summary>
    <table class="sc-inputs"><thead><tr><th>Input</th><th>Current</th><th>Proposed</th></tr></thead>
    <tbody>${mapped.map(field => `<tr><td>${field.label} (${field.unit})</td><td>${current[field.key].toLocaleString('en')}</td><td>${metadata.assumptions[field.key].toLocaleString('en')}</td></tr>`).join('')}</tbody></table>
    <p>Hen count uses planned capacity. Price per dozen reflects the planned channel mix and rejects. Overhead includes payroll only. The source plan books no harvest revenue.</p>
    <p>The source uses ${metadata.savedPlanKeys.length} saved plan settings and ${sourceSettings.size - metadata.savedPlanKeys.length} default settings. The workspace keeps its ${retained.join(', ')} and selected scenario.</p></details>
    <label class="sc-check"><input type="checkbox" name="usePlan"> Also apply the five proposed projection inputs</label>`
}

export function openScaffoldImport(ctx) {
  const opener = document.activeElement
  const dialog = document.createElement('dialog')
  dialog.className = 'op-dialog sc-import'
  dialog.setAttribute('aria-labelledby', 'sc-import-title')
  dialog.innerHTML = `<form><div class="op-dialog-head"><h2 class="section-title" id="sc-import-title">Import farm records</h2>
    <button class="op-x" type="button" data-close aria-label="Close dialog">×</button></div>
    <p>Choose an AgRen production snapshot to save a dated copy in this browser’s planning records.</p>
    <label class="sc-file">Farm snapshot (.json)<input type="file" accept=".json,application/json" required></label>
    <div data-preview aria-live="polite"></div><p class="op-error" role="alert" hidden></p>
    <div class="op-dialog-footer"><button class="secondary-btn" type="button" data-close>Cancel</button>
    <button class="primary-btn" type="submit" disabled>Import records</button></div></form>`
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
      ensure(file.size <= maxFileBytes, 'Choose a snapshot smaller than 128 KB.')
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
        showError('Reopen the import to review the current workspace and try again.')
        return
      }
      dialog.close()
      ctx.notify?.('Farm records imported')
    } catch (cause) { showError(cause.message) }
  }
  dialog.showModal()
  input.focus()
}
