import { button, panel, sectionHead, stats, table } from './ledger-ui.js'
import { escape, openForm, options } from './record-form.js'
import { dateLabel, number } from './ui.js'
import './ledger-production.css'

const activityNames = {
  'Preparación de suelo': 'Soil preparation', Composta: 'Compost', Siembra: 'Planting',
  Riego: 'Irrigation', Deshierbe: 'Weeding', 'Control de plagas': 'Pest control', Cosecha: 'Harvest',
}
const activitySlug = activity => ({ Cosecha: 'harvest', Siembra: 'planting', Riego: 'water' })[activity] || 'worked'
const dayLabel = iso => dateLabel(iso, { day: 'numeric', month: 'short' })
const bedLabel = name => name.replace(/^Cama /, 'Bed ')
const dec = value => value == null ? '—' : number(Math.round(value * 10) / 10)
const pct = value => value == null ? '—' : dec(value * 100) + '%'
const optionList = (values, selected) => options(values.map(v => [v, v]), selected)
let filterModule = ''
let selectedBed = ''
let bedOffset = 0
let performanceWindow = '30'

function openFlock(ctx) {
  openForm('Register flock', `
    <label class="op-full">Module name<input name="module" type="text" maxlength="80" required placeholder="e.g. North pasture"></label>
    <label>Hens received<input name="hens_placed" type="number" min="1" step="1" required></label>
    <label>Arrival date<input name="placed_on" type="date" value="${escape(ctx.today)}" required></label>`,
  'Register flock', async fields => {
    await ctx.write('register_flock', {
      module: fields.get('module'), hens_placed: Number(fields.get('hens_placed')), placed_on: fields.get('placed_on'),
    })
    ctx.notify('Flock registered.')
    await ctx.refresh()
  })
}

function openDaily(ctx, flocks, initialModule, initialDate = ctx.today) {
  let revision
  let loaded = false
  const form = openForm('Daily flock entry', `
    <label>Module<select name="module">${optionList(flocks.map(f => f.module), initialModule)}</select></label>
    <label>Collection date<input type="date" name="log_date" max="${escape(ctx.today)}" value="${escape(initialDate)}" required></label>
    <p class="op-full prod-form-status" data-entry-status role="status"></p>
    <label>Eggs collected<input name="eggs_collected" type="number" min="0" step="1" required></label>
    <label>Rejected eggs<input name="eggs_rejected" type="number" min="0" step="1" required value="0"></label>
    <label>Feed used (kg)<input name="feed_kg" type="number" min="0" step="any" required value="0"></label>
    <label>Hen deaths<input name="deaths" type="number" min="0" step="1" required value="0"></label>
    <label class="op-full">Recorded by <small>(optional)</small><input name="entered_by" type="text" maxlength="80"></label>
    <label class="op-full">Field notes <small>(optional)</small><textarea name="notes" maxlength="500" rows="2"></textarea></label>`,
  'Save entry', async fields => {
    if (!loaded) throw new Error('Wait for this entry to load.')
    const values = Object.fromEntries(fields)
    for (const key of ['eggs_collected', 'eggs_rejected', 'deaths', 'feed_kg']) values[key] = Number(values[key])
    await ctx.write('record_daily', { ...values, revision })
    ctx.notify('Daily flock entry saved.')
    await ctx.refresh()
  })
  const { module, log_date } = form.elements
  const status = form.querySelector('[data-entry-status]')
  const submit = form.querySelector('[type=submit]')
  let request = 0
  async function loadEntry() {
    const token = ++request
    loaded = false
    submit.disabled = true
    status.textContent = 'Checking for a saved entry…'
    try {
      const { entry, revision: current } = await ctx.read('daily_entry', { module: module.value, log_date: log_date.value })
      if (token !== request || !form.isConnected) return
      revision = current
      for (const key of ['eggs_collected', 'eggs_rejected', 'deaths', 'feed_kg', 'entered_by', 'notes']) {
        form.elements[key].value = entry ? entry[key] ?? '' : (['eggs_rejected', 'deaths', 'feed_kg'].includes(key) ? '0' : '')
      }
      status.textContent = entry ? 'Editing the saved totals for this module and date.' : 'New entry for this module and date.'
      submit.textContent = entry ? 'Update entry' : 'Save entry'
      loaded = true
      submit.disabled = false
    } catch (error) {
      if (token === request) status.textContent = error.message
    }
  }
  module.onchange = log_date.onchange = loadEntry
  loadEntry()
}

function flockTiles(flocks) {
  return '<div class="prod-flocks">' + flocks.map(f => {
    const loss = f.hens_placed - f.hens_alive
    return `<article><i class="prod-dot"></i><div><strong>${escape(f.module)}</strong><p>Arrived ${escape(dayLabel(f.placed_on))} · ${number(f.hens_placed)} placed</p></div>
      <div class="prod-flock-count"><b>${number(f.hens_alive)}</b><small>live hens</small>
      ${loss > 0 ? `<span>${number(loss)} lost</span>` : ''}</div></article>`
  }).join('') + '</div>'
}

function missingDays(flocks) {
  const missingCount = flocks.reduce((total, flock) => total + flock.missing.length, 0)
  if (!missingCount) return ''
  return `<details class="prod-missing"><summary>${number(missingCount)} missing daily ${missingCount === 1 ? 'entry' : 'entries'} in the past 14 days</summary>
    ${flocks.filter(f => f.missing.length).map(f => `<div><strong>${escape(f.module)}</strong><div class="prod-day-links">
      ${f.missing.map(d => `<button type="button" data-fill-date="${d}" data-module="${escape(f.module)}">${dayLabel(d)}</button>`).join('')}</div></div>`).join('')}</details>`
}

async function flocksView(root, ctx) {
  const { logs, flocks } = await ctx.read('flocks')
  const latest = logs[0]?.log_date
  const day = logs.filter(row => row.log_date === latest)
  const title = latest ? dayLabel(latest) : 'No records yet'
  const latestTotal = key => day.length ? dec(day.reduce((sum, row) => sum + row[key], 0)) : '—'
  if (filterModule && !flocks.some(f => f.module === filterModule)) filterModule = ''
  const visible = logs.filter(row => !filterModule || row.module === filterModule)
  const heading = sectionHead('Flock production',
    button('Register flock', 'register', !flocks.length) + (flocks.length ? button('Log collection', 'log', true) : ''))
  const filters = flocks.length ? `<label class="prod-filter">Module <select data-module-filter>${options([['', 'All modules'], ...flocks.map(f => [f.module, f.module])], filterModule)}</select></label>` : ''
  const rows = visible.map(row => [dayLabel(row.log_date), row.module, number(row.eggs_collected),
    number(row.eggs_rejected), dec(row.feed_kg), number(row.deaths)])
  root.innerHTML = heading +
    stats([['Live hens', number(flocks.reduce((n, f) => n + f.hens_alive, 0)), `${flocks.length} flock modules`],
      ['Eggs collected', latestTotal('eggs_collected'), title], ['Eggs rejected', latestTotal('eggs_rejected'), title],
      ['Feed used', day.length ? latestTotal('feed_kg') + ' kg' : '—', title]]) +
    (flocks.length ? panel('Flock modules', flockTiles(flocks)) : '<p class="lg-note">Register the first flock to start its daily collection record.</p>') +
    panel('Collection journal', table(['Date', 'Module', 'Collected', 'Rejected', 'Feed (kg)', 'Deaths'], rows,
      'No collections recorded in the past two weeks.'), filters) + missingDays(flocks)
  root.querySelector('[data-action=register]').onclick = () => openFlock(ctx)
  const open = root.querySelector('[data-action=log]')
  if (open) open.onclick = () => openDaily(ctx, flocks, filterModule)
  const filter = root.querySelector('[data-module-filter]')
  if (filter) filter.onchange = () => { filterModule = filter.value; ctx.refresh() }
  for (const b of root.querySelectorAll('[data-fill-date]')) {
    b.onclick = () => openDaily(ctx, flocks, b.dataset.module, b.dataset.fillDate)
  }
  // Each row opens the full editable record, including the recorder and field notes.
  const journal = root.querySelector('table')
  if (journal && rows.length) {
    const actionHeading = document.createElement('th')
    actionHeading.scope = 'col'
    actionHeading.setAttribute('aria-label', 'Actions')
    journal.tHead.rows[0].append(actionHeading)
    Array.from(journal.tBodies[0].rows).forEach((tr, i) => {
      const row = visible[i]
      const edit = document.createElement('button')
      edit.type = 'button'
      edit.className = 'op-edit'
      edit.textContent = 'Edit'
      edit.setAttribute('aria-label', 'Edit ' + row.module + ' entry on ' + row.log_date)
      edit.onclick = () => openDaily(ctx, flocks, row.module, row.log_date)
      tr.insertCell().append(edit)
    })
  }
}

function openBedActivity(ctx, data) {
  const form = openForm('Record bed activity', `
    <label>Date<input type="date" name="log_date" value="${escape(ctx.today)}" max="${escape(ctx.today)}" required></label>
    <label>Activity<select name="activity">${options(data.activities.map(a => [a, activityNames[a] ?? a]), data.activities[0])}</select></label>
    <fieldset class="prod-bed-checks op-full"><legend>Beds</legend><div>${data.beds.map(b => `<label><input type="checkbox" name="beds" value="${escape(b)}"${b === selectedBed ? ' checked' : ''}><span>${escape(b.slice(-2))}</span></label>`).join('')}</div></fieldset>
    <label>Crop <small>(optional)</small><input type="text" name="crop" maxlength="100"></label>
    <label data-weight>Total harvest (kg)<input type="number" name="quantity_kg" min="0" step="any" value="0"></label>
    <label class="op-full">Field notes <small>(optional)</small><textarea name="notes" maxlength="500" rows="2"></textarea></label>`,
  'Save activity', async fields => {
    const beds = fields.getAll('beds')
    if (!beds.length) throw new Error('Select at least one bed.')
    await ctx.write('record_beds', {
      ...Object.fromEntries(fields), beds, quantity_kg: fields.get('activity') === 'Cosecha' ? Number(fields.get('quantity_kg')) : 0,
    })
    ctx.notify(beds.length === 1 ? 'Bed activity saved.' : 'Activity saved across ' + beds.length + ' beds.')
    bedOffset = 0
    await ctx.refresh()
  })
  const activity = form.elements.activity
  function syncWeight() {
    const harvest = activity.value === 'Cosecha'
    form.querySelector('[data-weight]').hidden = !harvest
    form.elements.quantity_kg.required = harvest
    form.elements.quantity_kg.disabled = !harvest
  }
  activity.onchange = syncWeight
  syncWeight()
}

async function bedsView(root, ctx) {
  const data = await ctx.read('beds', { bed: selectedBed, offset: bedOffset })
  const latest = new Map(data.latest.map(row => [row.bed, row]))
  const cells = data.beds.map(b => {
    const row = latest.get(b)
    const activity = row ? activityNames[row.activity] || row.activity : 'No activity'
    return `<button type="button" class="prod-bed ${row ? activitySlug(row.activity) : 'idle'}" data-bed="${escape(b)}" aria-pressed="${selectedBed === b}"
      aria-label="${escape(bedLabel(b) + ', ' + activity + (row?.crop ? ', ' + row.crop : ''))}">
      <span class="prod-bed-no">${escape(bedLabel(b))}</span><span class="prod-bed-crop">${escape(row?.crop || activity)}</span></button>`
  }).join('')
  const latestCaption = `<p class="prod-map-note">24 growing beds · 480 m². Select a bed to see its activity.</p>`
  const records = data.history.map(r => [dayLabel(r.log_date), bedLabel(r.bed), activityNames[r.activity] || r.activity,
    r.crop || '—', r.activity === 'Cosecha' ? number(r.quantity_kg) : '—', r.notes || '—'])
  const pagination = data.total ? `<div class="prod-pagination"><span>${bedOffset + 1}–${bedOffset + records.length} of ${number(data.total)}</span>
    <button type="button" class="secondary-btn" data-prev ${bedOffset ? '' : 'disabled'}>Previous</button>
    <button type="button" class="secondary-btn" data-next ${bedOffset + data.limit < data.total ? '' : 'disabled'}>Next</button></div>` : ''
  root.innerHTML = sectionHead('Crop beds', button('Record bed activity', 'bed-activity', true)) +
    panel('Field block', latestCaption + `<div class="prod-bed-map">${cells}</div>`) +
    panel(selectedBed ? bedLabel(selectedBed) + ' activity' : 'Bed activity journal',
      table(['Date', 'Bed', 'Activity', 'Crop', 'Harvest (kg)', 'Notes'], records, 'No activity recorded for this selection.') + pagination,
      selectedBed ? button('Show all beds', 'all') : '')
  root.querySelector('[data-action=bed-activity]').onclick = () => openBedActivity(ctx, data)
  function selectBed(bed) { selectedBed = bed === selectedBed ? '' : bed; bedOffset = 0; ctx.refresh() }
  root.querySelectorAll('[data-bed]').forEach(b => b.onclick = () => selectBed(b.dataset.bed))
  const all = root.querySelector('[data-action=all]')
  if (all) all.onclick = () => selectBed('')
  const prev = root.querySelector('[data-prev]'), next = root.querySelector('[data-next]')
  if (prev) prev.onclick = () => { bedOffset -= data.limit; ctx.refresh() }
  if (next) next.onclick = () => { bedOffset += data.limit; ctx.refresh() }
}

function yieldChart(points) {
  if (!points.length) return '<p class="lg-note">Record a collection to compare saleable eggs with plan.</p>'
  const w = 620, h = 160, top = 16, bottom = 135, left = 52, right = 595
  const highest = points.reduce((max, point) => Math.max(max, point.plan, point.actual), 1)
  const step = 10 ** Math.floor(Math.log10(highest))
  const ceiling = Math.ceil(highest / step) * step
  const x = i => points.length === 1 ? (left + right) / 2 : left + i * (right - left) / (points.length - 1)
  const y = n => bottom - n / ceiling * (bottom - top)
  const line = k => points.map((p, i) => x(i).toFixed(1) + ',' + y(p[k]).toFixed(1)).join(' ')
  const grid = [0, .5, 1].map(f => `<line x1="${left}" x2="${right}" y1="${y(ceiling * f)}" y2="${y(ceiling * f)}" stroke="#dde2d5"/><text x="${left - 9}" y="${y(ceiling * f) + 4}" text-anchor="end">${dec(ceiling * f)}</text>`).join('')
  const last = points.at(-1)
  return `<div class="prod-legend"><span><i></i>Saleable eggs</span><span><i></i>Becker plan</span></div>
    <svg class="prod-chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="Saleable eggs and farm plan across the recorded days">
      ${grid}<polyline points="${line('plan')}" stroke="#b58d49" stroke-dasharray="5 4"/><polyline points="${line('actual')}" stroke="#3c7048"/>
      <circle cx="${x(points.length - 1)}" cy="${y(last.plan)}" r="3" fill="#b58d49"/><circle cx="${x(points.length - 1)}" cy="${y(last.actual)}" r="3" fill="#3c7048"/>
      <text x="${left}" y="157">${escape(dayLabel(points[0].date))}</text><text x="${right}" y="157" text-anchor="end">${escape(dayLabel(last.date))}</text>
    </svg>`
}

async function performanceView(root, ctx) {
  const data = await ctx.read('performance', { window: performanceWindow })
  const s = data.summary
  const window = `<label class="prod-filter">Period <select data-perf-window>${options([['7', 'Last 7 days'], ['30', 'Last 30 days'], ['all', 'All records']], performanceWindow)}</select></label>`
  root.innerHTML = sectionHead('Actuals vs. plan', window) +
    stats([['Laying rate', pct(s.lay_rate), 'Plan ' + pct(s.plan_lay_rate)], ['Saleable eggs', number(s.sellable), 'Plan ' + dec(s.plan_sellable)],
      ['Rejection rate', pct(s.reject_rate), 'Plan ' + pct(data.target_reject)], ['Annualized mortality', pct(s.mortality_annual), 'Plan ' + pct(data.target_mortality)]]) +
    panel('Saleable eggs by recorded day', yieldChart(data.chart)) +
    panel('Laying rate by module', table(['Module', 'Actual', 'Plan', 'Saleable eggs', 'Days recorded'],
      data.modules.map(m => [m.module, pct(m.lay_rate), pct(m.plan_lay_rate), dec(m.sellable), number(m.days_logged)]), 'No module entries in this period.')) +
    panel('Weekly production', table(['Week of', 'Collected', 'Saleable', 'Plan', 'Deaths', 'Feed (kg)'],
      data.weekly.map(w => [dayLabel(w.date), number(w.eggs), number(w.actual), dec(w.plan), number(w.deaths), dec(w.feed)]), 'No weekly records in this period.')) +
    `<p class="lg-note">${number(s.days_logged)} recorded days · ${dec(s.feed_per_hen_g)} g feed per hen-day · full-capacity monthly target ${dec(data.monthly_capacity)} saleable eggs.</p>`
  root.querySelector('[data-perf-window]').onchange = event => { performanceWindow = event.target.value; ctx.refresh() }
}

export const productionViews = { flocks: flocksView, beds: bedsView, performance: performanceView }
