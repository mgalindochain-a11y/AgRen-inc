import { forecast, scenarioText } from './model.js'
import { forecastStartMonth } from './forecast.js'
import { openLogForm } from './operations.js'
import { icon, number, money, shifted, dateLabel } from './ui.js'

import { escape as esc } from './record-form.js'

const chartView = { kind: 'eggs' }
function daily(logs, kind, end, days) {
  return Array.from({ length: days }, (_, index) => {
    const date = shifted(end, index - days + 1)
    const records = logs.filter(row => row.kind === kind && row.date === date)
    return { date, amount: records.reduce((sum, row) => sum + row.quantity, 0), recorded: records.length > 0 }
  })
}
const sum = rows => rows.reduce((total, row) => total + row.amount, 0)

function changeLabel(current, previous) {
  if (!previous) return 'Sin volumen previo para comparar'
  const delta = (current / previous - 1) * 100
  return '<span class="delta ' + (delta < 0 ? 'down' : '') + '">' + icon(delta < 0 ? 'arrowDown' : 'arrowUp', 12) +
    (Math.abs(delta) < 0.1 ? '0' : Math.abs(delta).toFixed(1)) + '%</span> vs. semana anterior'
}
function metric(glyph, tint, label, value, unit, detail) {
  return '<div class="metric"><div class="metric-top"><i class="icon-tile ' + tint + '">' + icon(glyph, 17) +
    '</i><span>' + label + '</span></div><div class="metric-value">' + value + ' <small>' + unit +
    '</small></div><div class="metric-detail">' + detail + '</div></div>'
}
function seriesPath(points) {
  return points.map(({ x, y }, index) => (index ? 'L' : 'M') + x.toFixed(2) + ' ' + y.toFixed(2)).join(' ')
}
function segments(rows) {
  const groups = []
  for (let index = 0; index < rows.length; index++) {
    if (!rows[index].recorded) continue
    if (!rows[index - 1]?.recorded) groups.push([])
    groups.at(-1).push(rows[index])
  }
  return groups
}
function chartSVG(data, prior, unit) {
  const small = matchMedia('(max-width: 660px)').matches
  const left = small ? 33 : 39, right = small ? 359 : 653, top = 11, bottom = 137
  const values = [...data, ...prior].filter(row => row.recorded).map(row => row.amount)
  if (!values.length) return '<p class="no-series">Sin registros de producción en estas dos semanas.</p>'
  const min = Math.min(...values), max = Math.max(...values)
  const rawStep = Math.max(1, (max - min) / 3)
  const order = 10 ** Math.floor(Math.log10(rawStep))
  const step = ([1, 2, 5, 10].find(n => n * order >= rawStep) || 10) * order
  const low = Math.max(0, Math.floor((min - step * 0.3) / step) * step)
  const high = Math.max(low + step, Math.ceil((max + step * 0.25) / step) * step)
  const x = index => left + (right - left) * index / 6
  const y = value => bottom - (value - low) * (bottom - top) / (high - low)
  const points = rows => rows.map((row, index) => ({ x: x(index), y: y(row.amount), recorded: row.recorded }))
  const current = points(data), previous = points(prior)
  let grid = ''
  for (let tick = low; tick <= high; tick += step) {
    grid += '<line x1="' + left + '" x2="' + right + '" y1="' + y(tick) + '" y2="' + y(tick) + '" stroke="#e4e5dc" stroke-dasharray="3 5"/>' +
      '<text x="' + (left - 10) + '" y="' + (y(tick) + 3.5) + '" text-anchor="end">' + number(tick) + '</text>'
  }
  const observation = row => row.recorded ? number(row.amount) + ' ' + unit + ' registrados' : 'Sin registro'
  const detail = i => dateLabel(data[i].date) + ' · ' + observation(data[i]) + '. Semana anterior · ' + observation(prior[i]) + '.'
  const area = segments(current).map(group => '<path d="' + seriesPath(group) + ' L' + group.at(-1).x + ' ' + bottom + ' L' + group[0].x + ' ' + bottom + ' Z" fill="url(#area)"/>').join('')
  return '<svg class="production-svg" viewBox="0 0 ' + (right + 24) + ' 169" role="group" aria-label="' + unit + ' registrados por día, semana actual y anterior">' +
    '<defs><linearGradient id="area" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#819d6b" stop-opacity=".37"/><stop offset="100%" stop-color="#add09c" stop-opacity=".05"/></linearGradient></defs>' +
    grid + area +
    '<path d="' + segments(previous).map(seriesPath).join(' ') + '" fill="none" stroke="#bd9e60" stroke-width="2" stroke-linejoin="round" stroke-dasharray="5 5"/>' +
    previous.filter(p => p.recorded).map(p => '<circle cx="' + p.x + '" cy="' + p.y + '" r="2.2" fill="#bd9e60"/>').join('') +
    '<path d="' + segments(current).map(seriesPath).join(' ') + '" fill="none" stroke="#346845" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>' +
    current.map((p, i) => '<g tabindex="0" role="img" data-point="' + i + '" aria-label="' + detail(i) + '"><title>' + detail(i) +
      '</title><circle cx="' + p.x + '" cy="' + (p.recorded ? p.y : bottom) + '" r="13" fill="transparent"/>' +
      (p.recorded ? '<circle cx="' + p.x + '" cy="' + p.y + '" r="3.6" fill="#fffefa" stroke="#346845" stroke-width="2"/>' : '') +
      '</g><text x="' + p.x + '" y="160" text-anchor="middle">' + dateLabel(data[i].date) + '</text>').join('') + '</svg>'
}
function productionPanel(ctx) {
  const crop = chartView.kind === 'crop'
  const rows = daily(ctx.state.logs, chartView.kind, ctx.today, 7)
  const prior = daily(ctx.state.logs, chartView.kind, shifted(ctx.today, -7), 7)
  return '<div class="panel-inside"><div class="panel-head"><div><h2 class="section-title">Tendencia de producción</h2><p>' +
    (crop ? 'Cosecha diaria en kilogramos' : 'Recolección diaria de huevos') + ' · últimos 7 días</p></div>' +
    '<div class="segmented" role="group" aria-label="Tipo de producción"><button data-kind="eggs" aria-pressed="' + !crop +
    '">Huevos</button><button data-kind="crop" aria-pressed="' + crop + '">Cultivos</button></div></div>' +
    '<div class="legend"><span><i></i>Esta semana</span><span><i class="prior"></i>Semana anterior</span></div>' +
    '<div class="graph">' + chartSVG(rows, prior, crop ? 'kg' : 'huevos') + '<div class="graph-tip" hidden></div></div></div>'
}
function prepareChart(root, ctx) {
  const panel = root.querySelector('#production-chart')
  panel.innerHTML = productionPanel(ctx)
  panel.querySelectorAll('[data-kind]').forEach(btn => btn.onclick = () => {
    chartView.kind = btn.dataset.kind
    prepareChart(root, ctx)
    panel.querySelector('[aria-pressed="true"]').focus({ preventScroll: true })
  })
  const tip = panel.querySelector('.graph-tip')
  panel.querySelectorAll('[data-point]').forEach(point => {
    const show = () => { tip.hidden = false; tip.textContent = point.getAttribute('aria-label') }
    const hide = () => { tip.hidden = true }
    point.onpointerenter = point.onfocus = show
    point.onpointerleave = point.onblur = hide
  })
}

function revenuePanel(model) {
  const total = model.totals
  const tomatoSales = total.cropKg ? total.cropRevenue * total.tomatoKg / total.cropKg : 0
  const parts = [
    { name: 'Huevos', value: total.eggRevenue, color: '#366046' },
    { name: 'Jitomates', value: tomatoSales, color: '#9ca778' },
    { name: 'Hortalizas de hoja', value: total.cropRevenue - tomatoSales, color: '#d1b57d' },
  ]
  let cursor = 0
  const conic = parts.map(({ value, color }) => {
    const start = cursor
    cursor += total.revenue ? value / total.revenue * 100 : 0
    return color + ' ' + start + '% ' + cursor + '%'
  })
  return '<div class="panel-inside"><div class="panel-head"><div><h2 class="section-title">Composición de ingresos</h2><p>Proyección anual · caso ' + scenarioText[model.scenario].label.toLowerCase() +
    '</p></div><a class="icon-link" href="#forecast" aria-label="Abrir el modelo financiero">' + icon('arrowUp', 17) + '</a></div>' +
    '<div class="mix-body"><div class="donut" aria-hidden="true" style="background:' +
    (total.revenue ? 'conic-gradient(' + conic.join(',') + ')' : '#ddd') + '"><div><span>Anual</span><strong>MXN</strong></div></div>' +
    '<ul class="mix-list">' + parts.map(part => '<li><i style="background:' + part.color + '"></i><span>' + part.name + '</span><strong>' +
      (total.revenue ? Math.round(100 * part.value / total.revenue) : 0) + '%</strong></li>').join('') + '</ul></div></div>'
}

function recentPanel(logs, live) {
  const sorted = [...logs].reverse().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 4)
  return '<div class="panel-inside"><div class="panel-head"><h2 class="section-title">Producción reciente</h2><a class="text-link" href="' + (live ? '#ledger' : '#ledger/records') + '">Todos los registros ' +
    icon('arrowRight', 15) + '</a></div><table class="recent-table"><thead><tr><th>Producto</th><th>Ubicación</th><th>Fecha</th><th>Producción</th></tr></thead><tbody>' +
    sorted.map(row => '<tr><td><span class="record-name"><i class="icon-tile ' + (row.kind === 'eggs' ? 'ochre' : 'sage') + '">' +
      icon(row.kind === 'eggs' ? 'egg' : 'sprout', 15) + '</i>' + esc(row.product) + '</span></td><td>' + esc(row.location) + '</td><td>' + dateLabel(row.date) +
      '</td><td>' + number(row.quantity) + ' ' + esc(row.unit) + '</td></tr>').join('') + '</tbody></table></div>'
}
function followUps(contacts) {
  const next = contacts.filter(contact => contact.followUp && contact.stage !== 'Closed').sort((a, b) => a.followUp.localeCompare(b.followUp)).slice(0, 3)
  return '<div class="panel-inside"><div class="panel-head"><h2 class="section-title">Próximos seguimientos</h2><a class="icon-link" href="#contacts" aria-label="Ver contactos">' +
    icon('arrowUp', 17) + '</a></div><ul class="follow-list">' + (next.length ? next.map(contact =>
      '<li><time datetime="' + esc(contact.followUp) + '"><small>' + dateLabel(contact.followUp, { month: 'short' }) + '</small>' +
      dateLabel(contact.followUp, { day: 'numeric' }) + '</time><div><strong>' + esc(contact.name) + '</strong><p>' + esc(contact.nextStep || contact.interest) + '</p></div></li>').join('') :
      '<li>Los seguimientos aparecerán aquí cuando los programes.</li>') + '</ul></div>'
}
export function renderOverview(root, ctx) {
  const { logs, contacts, scenario, assumptions } = ctx.state
  const model = forecast(assumptions, scenario, forecastStartMonth(ctx.today))
  const collections = daily(logs, 'eggs', ctx.today, 7), harvests = daily(logs, 'crop', ctx.today, 7)
  const lastWeek = shifted(ctx.today, -7)
  const weeklyMetric = (rows, kind, glyph, tint, label, unit) => {
    const hasRecords = rows.some(row => row.recorded)
    const amount = sum(rows)
    const detail = hasRecords ? changeLabel(amount, sum(daily(logs, kind, lastWeek, 7))) : 'Sin registros esta semana'
    return metric(glyph, tint, label, hasRecords ? number(amount) : '—', unit, detail)
  }
  const active = contacts.filter(contact => contact.stage !== 'Closed')
  root.innerHTML = '<section class="hero"><div class="hero-art" role="img" aria-label="Grabado de una granja y campos cultivados"></div><div class="hero-copy">' +
    '<p class="hero-status"><i></i> Preconstitución · ' + (ctx.live ? (ctx.live.demo ? 'Bitácora de ejemplo' : 'Bitácora') : 'Registros de planeación sin conexión') +
    '</p><h1>Panorama de la granja</h1><p class="hero-date">Valle de Bravo · ' + dateLabel(ctx.today, { month: 'long', day: 'numeric', year: 'numeric' }) +
    '</p><div class="hero-actions"><button type="button" id="quick-log">' + icon('plus', 15) + ' Registrar producción</button><a href="#enterprise">Plan empresarial ' + icon('arrowRight', 15) +
    '</a></div></div></section><div class="metrics">' +
    weeklyMetric(collections, 'eggs', 'egg', 'ochre', 'Huevos esta semana', 'huevos') +
    weeklyMetric(harvests, 'crop', 'sprout', 'sage', 'Cosecha esta semana', 'kg') +
    metric('chart', 'clay', 'Ingresos proyectados', money(model.totals.revenue), '', 'Caso ' + scenarioText[scenario].label.toLowerCase() + ' · 12 meses · MXN') +
    metric('users', 'lavender', 'Contactos activos', number(active.length), '', active.filter(c => c.kind === 'investor').length + ' inversionistas · ' + active.filter(c => c.kind === 'client').length + ' clientes') +
    '</div><div class="overview-grid"><section class="panel" id="production-chart"></section><section class="panel">' + revenuePanel(model) +
    '</section><section class="panel">' + recentPanel(logs, ctx.live) + '</section><section class="panel">' + followUps(contacts) + '</section></div>'
  root.querySelector('#quick-log').onclick = () => {
    if (ctx.live) location.hash = 'ledger/flocks'
    else openLogForm(ctx)
  }
  prepareChart(root, ctx)
}
