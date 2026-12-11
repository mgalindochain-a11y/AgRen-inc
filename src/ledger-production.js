import { button, panel, sectionHead, stats, table } from './ledger-ui.js'
import { escape, openForm, options } from './record-form.js'
import { dateLabel, number } from './ui.js'
import './ledger-production.css'

const activitySlug = activity => ({ Cosecha: 'harvest', Siembra: 'planting', Riego: 'water' })[activity] || 'worked'
const dayLabel = iso => dateLabel(iso, { day: 'numeric', month: 'short' })
const bedLabel = name => name
const dec = value => value == null ? '—' : number(Math.round(value * 10) / 10)
const pct = value => value == null ? '—' : dec(value * 100) + '%'
const optionList = (values, selected) => options(values.map(v => [v, v]), selected)
let filterModule = ''
let selectedBed = ''
let bedOffset = 0
let performanceWindow = '30'

function openFlock(ctx) {
  openForm('Registrar parvada', `
    <label class="op-full">Nombre del módulo<input name="module" type="text" maxlength="80" required placeholder="p. ej. Pastoreo norte"></label>
    <label>Gallinas recibidas<input name="hens_placed" type="number" min="1" step="1" required></label>
    <label>Fecha de llegada<input name="placed_on" type="date" value="${escape(ctx.today)}" required></label>`,
  'Registrar parvada', async fields => {
    await ctx.write('register_flock', {
      module: fields.get('module'), hens_placed: Number(fields.get('hens_placed')), placed_on: fields.get('placed_on'),
    })
    ctx.notify('Parvada registrada.')
    await ctx.refresh()
  })
}

function openDaily(ctx, flocks, initialModule, initialDate = ctx.today) {
  let revision
  let loaded = false
  const form = openForm('Registro diario de la parvada', `
    <label>Módulo<select name="module">${optionList(flocks.map(f => f.module), initialModule)}</select></label>
    <label>Fecha de recolección<input type="date" name="log_date" max="${escape(ctx.today)}" value="${escape(initialDate)}" required></label>
    <p class="op-full prod-form-status" data-entry-status role="status"></p>
    <label>Huevos recolectados<input name="eggs_collected" type="number" min="0" step="1" required></label>
    <label>Huevos rechazados<input name="eggs_rejected" type="number" min="0" step="1" required value="0"></label>
    <label>Alimento usado (kg)<input name="feed_kg" type="number" min="0" step="any" required value="0"></label>
    <label>Gallinas muertas<input name="deaths" type="number" min="0" step="1" required value="0"></label>
    <label class="op-full">Registrado por <small>(opcional)</small><input name="entered_by" type="text" maxlength="80"></label>
    <label class="op-full">Notas de campo <small>(opcional)</small><textarea name="notes" maxlength="500" rows="2"></textarea></label>`,
  'Guardar registro', async fields => {
    if (!loaded) throw new Error('Espera a que cargue este registro.')
    const values = Object.fromEntries(fields)
    for (const key of ['eggs_collected', 'eggs_rejected', 'deaths', 'feed_kg']) values[key] = Number(values[key])
    await ctx.write('record_daily', { ...values, revision })
    ctx.notify('Registro diario guardado.')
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
    status.textContent = 'Buscando un registro guardado…'
    try {
      const { entry, revision: current } = await ctx.read('daily_entry', { module: module.value, log_date: log_date.value })
      if (token !== request || !form.isConnected) return
      revision = current
      for (const key of ['eggs_collected', 'eggs_rejected', 'deaths', 'feed_kg', 'entered_by', 'notes']) {
        form.elements[key].value = entry ? entry[key] ?? '' : (['eggs_rejected', 'deaths', 'feed_kg'].includes(key) ? '0' : '')
      }
      status.textContent = entry ? 'Editando los totales guardados de este módulo y fecha.' : 'Registro nuevo para este módulo y fecha.'
      submit.textContent = entry ? 'Actualizar registro' : 'Guardar registro'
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
    return `<article><i class="prod-dot"></i><div><strong>${escape(f.module)}</strong><p>Llegó el ${escape(dayLabel(f.placed_on))} · ${number(f.hens_placed)} recibidas</p></div>
      <div class="prod-flock-count"><b>${number(f.hens_alive)}</b><small>gallinas vivas</small>
      ${loss > 0 ? `<span>${number(loss)} perdidas</span>` : ''}</div></article>`
  }).join('') + '</div>'
}

function missingDays(flocks) {
  const missingCount = flocks.reduce((total, flock) => total + flock.missing.length, 0)
  if (!missingCount) return ''
  return `<details class="prod-missing"><summary>${number(missingCount)} ${missingCount === 1 ? 'registro diario faltante' : 'registros diarios faltantes'} en los últimos 14 días</summary>
    ${flocks.filter(f => f.missing.length).map(f => `<div><strong>${escape(f.module)}</strong><div class="prod-day-links">
      ${f.missing.map(d => `<button type="button" data-fill-date="${d}" data-module="${escape(f.module)}">${dayLabel(d)}</button>`).join('')}</div></div>`).join('')}</details>`
}

async function flocksView(root, ctx) {
  const { logs, flocks } = await ctx.read('flocks')
  const latest = logs[0]?.log_date
  const day = logs.filter(row => row.log_date === latest)
  const title = latest ? dayLabel(latest) : 'Aún no hay registros'
  const latestTotal = key => day.length ? dec(day.reduce((sum, row) => sum + row[key], 0)) : '—'
  if (filterModule && !flocks.some(f => f.module === filterModule)) filterModule = ''
  const visible = logs.filter(row => !filterModule || row.module === filterModule)
  const heading = sectionHead('Producción de parvadas',
    button('Registrar parvada', 'register', !flocks.length) + (flocks.length ? button('Registrar recolección', 'log', true) : ''))
  const filters = flocks.length ? `<label class="prod-filter">Módulo <select data-module-filter>${options([['', 'Todos los módulos'], ...flocks.map(f => [f.module, f.module])], filterModule)}</select></label>` : ''
  const rows = visible.map(row => [dayLabel(row.log_date), row.module, number(row.eggs_collected),
    number(row.eggs_rejected), dec(row.feed_kg), number(row.deaths)])
  root.innerHTML = heading +
    stats([['Gallinas vivas', number(flocks.reduce((n, f) => n + f.hens_alive, 0)), `${flocks.length} módulos de parvada`],
      ['Huevos recolectados', latestTotal('eggs_collected'), title], ['Huevos rechazados', latestTotal('eggs_rejected'), title],
      ['Alimento usado', day.length ? latestTotal('feed_kg') + ' kg' : '—', title]]) +
    (flocks.length ? panel('Módulos de parvada', flockTiles(flocks)) : '<p class="lg-note">Registra la primera parvada para empezar su registro diario de recolección.</p>') +
    panel('Diario de recolección', table(['Fecha', 'Módulo', 'Recolectados', 'Rechazados', 'Alimento (kg)', 'Muertes'], rows,
      'No hay recolecciones registradas en las últimas dos semanas.'), filters) + missingDays(flocks)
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
    actionHeading.setAttribute('aria-label', 'Acciones')
    journal.tHead.rows[0].append(actionHeading)
    Array.from(journal.tBodies[0].rows).forEach((tr, i) => {
      const row = visible[i]
      const edit = document.createElement('button')
      edit.type = 'button'
      edit.className = 'op-edit'
      edit.textContent = 'Editar'
      edit.setAttribute('aria-label', 'Editar el registro de ' + row.module + ' del ' + row.log_date)
      edit.onclick = () => openDaily(ctx, flocks, row.module, row.log_date)
      tr.insertCell().append(edit)
    })
  }
}

function openBedActivity(ctx, data) {
  const form = openForm('Registrar actividad en camas', `
    <label>Fecha<input type="date" name="log_date" value="${escape(ctx.today)}" max="${escape(ctx.today)}" required></label>
    <label>Actividad<select name="activity">${options(data.activities.map(a => [a, a]), data.activities[0])}</select></label>
    <fieldset class="prod-bed-checks op-full"><legend>Camas</legend><div>${data.beds.map(b => `<label><input type="checkbox" name="beds" value="${escape(b)}"${b === selectedBed ? ' checked' : ''}><span>${escape(b.slice(-2))}</span></label>`).join('')}</div></fieldset>
    <label>Cultivo <small>(opcional)</small><input type="text" name="crop" maxlength="100"></label>
    <label data-weight>Cosecha total (kg)<input type="number" name="quantity_kg" min="0" step="any" value="0"></label>
    <label class="op-full">Notas de campo <small>(opcional)</small><textarea name="notes" maxlength="500" rows="2"></textarea></label>`,
  'Guardar actividad', async fields => {
    const beds = fields.getAll('beds')
    if (!beds.length) throw new Error('Selecciona al menos una cama.')
    await ctx.write('record_beds', {
      ...Object.fromEntries(fields), beds, quantity_kg: fields.get('activity') === 'Cosecha' ? Number(fields.get('quantity_kg')) : 0,
    })
    ctx.notify(beds.length === 1 ? 'Actividad en cama guardada.' : 'Actividad guardada en ' + beds.length + ' camas.')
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
    const activity = row ? row.activity : 'Sin actividad'
    return `<button type="button" class="prod-bed ${row ? activitySlug(row.activity) : 'idle'}" data-bed="${escape(b)}" aria-pressed="${selectedBed === b}"
      aria-label="${escape(bedLabel(b) + ', ' + activity + (row?.crop ? ', ' + row.crop : ''))}">
      <span class="prod-bed-no">${escape(bedLabel(b))}</span><span class="prod-bed-crop">${escape(row?.crop || activity)}</span></button>`
  }).join('')
  const latestCaption = `<p class="prod-map-note">24 camas de cultivo · 480 m². Selecciona una cama para ver su actividad.</p>`
  const records = data.history.map(r => [dayLabel(r.log_date), bedLabel(r.bed), r.activity,
    r.crop || '—', r.activity === 'Cosecha' ? number(r.quantity_kg) : '—', r.notes || '—'])
  const pagination = data.total ? `<div class="prod-pagination"><span>${bedOffset + 1}–${bedOffset + records.length} de ${number(data.total)}</span>
    <button type="button" class="secondary-btn" data-prev ${bedOffset ? '' : 'disabled'}>Anterior</button>
    <button type="button" class="secondary-btn" data-next ${bedOffset + data.limit < data.total ? '' : 'disabled'}>Siguiente</button></div>` : ''
  root.innerHTML = sectionHead('Camas de cultivo', button('Registrar actividad en camas', 'bed-activity', true)) +
    panel('Bloque de campo', latestCaption + `<div class="prod-bed-map">${cells}</div>`) +
    panel(selectedBed ? 'Actividad de ' + bedLabel(selectedBed).toLowerCase() : 'Diario de actividad en camas',
      table(['Fecha', 'Cama', 'Actividad', 'Cultivo', 'Cosecha (kg)', 'Notas'], records, 'No hay actividad registrada para esta selección.') + pagination,
      selectedBed ? button('Ver todas las camas', 'all') : '')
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
  if (!points.length) return '<p class="lg-note">Registra una recolección para comparar los huevos vendibles con el plan.</p>'
  const w = 620, h = 160, top = 16, bottom = 135, left = 52, right = 595
  const highest = points.reduce((max, point) => Math.max(max, point.plan, point.actual), 1)
  const step = 10 ** Math.floor(Math.log10(highest))
  const ceiling = Math.ceil(highest / step) * step
  const x = i => points.length === 1 ? (left + right) / 2 : left + i * (right - left) / (points.length - 1)
  const y = n => bottom - n / ceiling * (bottom - top)
  const line = k => points.map((p, i) => x(i).toFixed(1) + ',' + y(p[k]).toFixed(1)).join(' ')
  const grid = [0, .5, 1].map(f => `<line x1="${left}" x2="${right}" y1="${y(ceiling * f)}" y2="${y(ceiling * f)}" stroke="#dde2d5"/><text x="${left - 9}" y="${y(ceiling * f) + 4}" text-anchor="end">${dec(ceiling * f)}</text>`).join('')
  const last = points.at(-1)
  return `<div class="prod-legend"><span><i></i>Huevos vendibles</span><span><i></i>Plan Becker</span></div>
    <svg class="prod-chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="Huevos vendibles y plan de la granja en los días registrados">
      ${grid}<polyline points="${line('plan')}" stroke="#b58d49" stroke-dasharray="5 4"/><polyline points="${line('actual')}" stroke="#3c7048"/>
      <circle cx="${x(points.length - 1)}" cy="${y(last.plan)}" r="3" fill="#b58d49"/><circle cx="${x(points.length - 1)}" cy="${y(last.actual)}" r="3" fill="#3c7048"/>
      <text x="${left}" y="157">${escape(dayLabel(points[0].date))}</text><text x="${right}" y="157" text-anchor="end">${escape(dayLabel(last.date))}</text>
    </svg>`
}

async function performanceView(root, ctx) {
  const data = await ctx.read('performance', { window: performanceWindow })
  const s = data.summary
  const window = `<label class="prod-filter">Periodo <select data-perf-window>${options([['7', 'Últimos 7 días'], ['30', 'Últimos 30 días'], ['all', 'Todos los registros']], performanceWindow)}</select></label>`
  root.innerHTML = sectionHead('Real vs. plan', window) +
    stats([['Postura', pct(s.lay_rate), 'Plan ' + pct(s.plan_lay_rate)], ['Huevos vendibles', number(s.sellable), 'Plan ' + dec(s.plan_sellable)],
      ['Tasa de rechazo', pct(s.reject_rate), 'Plan ' + pct(data.target_reject)], ['Mortalidad anualizada', pct(s.mortality_annual), 'Plan ' + pct(data.target_mortality)]]) +
    panel('Huevos vendibles por día registrado', yieldChart(data.chart)) +
    panel('Postura por módulo', table(['Módulo', 'Real', 'Plan', 'Huevos vendibles', 'Días registrados'],
      data.modules.map(m => [m.module, pct(m.lay_rate), pct(m.plan_lay_rate), dec(m.sellable), number(m.days_logged)]), 'No hay registros de módulos en este periodo.')) +
    panel('Producción semanal', table(['Semana del', 'Recolectados', 'Vendibles', 'Plan', 'Muertes', 'Alimento (kg)'],
      data.weekly.map(w => [dayLabel(w.date), number(w.eggs), number(w.actual), dec(w.plan), number(w.deaths), dec(w.feed)]), 'No hay registros semanales en este periodo.')) +
    `<p class="lg-note">${number(s.days_logged)} días registrados · ${dec(s.feed_per_hen_g)} g de alimento por gallina al día · meta mensual a capacidad total: ${dec(data.monthly_capacity)} huevos vendibles.</p>`
  root.querySelector('[data-perf-window]').onchange = event => { performanceWindow = event.target.value; ctx.refresh() }
}

export const productionViews = { flocks: flocksView, beds: bedsView, performance: performanceView }
