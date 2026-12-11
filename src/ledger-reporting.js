import { sectionHead, stats, panel, table, button } from './ledger-ui.js'
import { escape, openForm } from './record-form.js'
import { number } from './ui.js'

const mxn = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', currencyDisplay: 'narrowSymbol', maximumFractionDigits: 2 })
// Report text is generated in Spanish by the ledger; only the sample-data wording is normalized here.
const reportText = text => text.replace('datos de demostración', 'datos de ejemplo')

function measure(value, unit) {
  if (value == null) return '—'
  if (unit === '%') return number(value * 100) + '%'
  if (unit === '$') return mxn.format(value)
  return number(value)
}

function saveFile(name, text, type) {
  const link = document.createElement('a')
  const url = URL.createObjectURL(new Blob([text], { type }))
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function weekMonday(day) {
  const date = new Date(day + 'T12:00:00Z')
  date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7)
  return date.toISOString().slice(0, 10)
}

let reportMonth = ''
function editHours(ctx, period, weeks) {
  const day = ctx.today.startsWith(period) ? ctx.today : period + '-07'
  const date = weekMonday(day)
  const previous = start => weeks.find(week => week.date === start)?.hours ?? ''
  const form = openForm('Registrar horas del dueño',
    `<label>Semana que incluye<input type="date" name="date" value="${escape(day)}" required></label>
     <label>Horas esta semana<input type="number" name="hours" min="0" max="168" step="any" value="${escape(previous(date))}" required></label>
     <p class="op-full lg-note">Esto fija el total de la semana que empieza el lunes.</p>`,
    'Guardar horas semanales', async data => {
      const result = await ctx.write('owner-hours', { date: data.get('date'), hours: Number(data.get('hours')) })
      reportMonth = result.week.slice(0, 7)
      ctx.notify('Horas semanales del dueño guardadas.')
      ctx.refresh()
    })
  form.elements.date.onchange = () => {
    if (form.elements.date.value) form.elements.hours.value = previous(weekMonday(form.elements.date.value))
  }
}

async function renderReport(root, ctx) {
  const period = reportMonth || ctx.today.slice(0, 7)
  const { report: r, markdown, weeks } = await ctx.read('report', { period })
  const rows = [...r.kpis, ...r.plan_vs_actual].map(kpi => [
    kpi.name, measure(kpi.actual, kpi.unit), measure(kpi.plan, kpi.unit),
    { ok: 'En plan', alerta: 'Fuera de plan', 'sin datos': 'Sin datos' }[kpi.status] || kpi.status,
  ])
  const monthPicker = `<label class="lg-tools">Mes <input type="month" aria-label="Mes del reporte" value="${escape(r.period)}" required></label>`
  const receipts = [['Inversión (capex)', mxn.format(r.capex)], ['Fondeo recibido', mxn.format(r.funding_received)],
    ['Autonomía de caja', r.runway_months == null ? 'Sin quema operativa' : number(r.runway_months) + ' meses']]
  const notes = r.notes.length ? '<ul>' + r.notes.map(note => '<li>' + escape(reportText(note)) + '</li>').join('') + '</ul>' : ''
  root.innerHTML = sectionHead('Reporte mensual', monthPicker) +
    stats([['Ingresos', mxn.format(r.revenue), 'MXN'], ['Costos operativos', mxn.format(r.operating_costs), 'MXN'],
      ['Margen operativo', mxn.format(r.margin), 'MXN'], ['Caja final', mxn.format(r.cash_end), 'MXN']]) +
    panel('Real contra plan', table(['Indicador', 'Real', 'Plan', 'Estatus'], rows, 'Aún no hay indicadores de producción.')) +
    '<div class="lg-columns">' +
    panel('Caja y capital', table(['Medida', 'Resultado'], receipts, '')) +
    panel('Tiempo del dueño', `<p class="lg-note">${r.owner_hours == null ? 'No hay horas registradas este mes.' : number(r.owner_hours) + ' horas en total este mes.'}</p>` +
      (weeks.length ? table(['Semana del', 'Horas'], weeks.map(w => [w.date, number(w.hours)]), '') : ''), button('Registrar horas', 'hours')) +
    '</div>' + panel('Compromisos operativos', table(['Compromiso', 'Monto (MXN)', 'Términos'], r.commitments.map(c =>
      [c.name, mxn.format(c.amount), reportText(c.note) || '—']), 'Sin compromisos.')) +
    panel('Archivos del reporte', notes, button('Markdown', 'markdown') + button('JSON', 'json'))
  root.querySelector('[type="month"]').onchange = event => {
    if (!event.target.value || !event.target.reportValidity()) return
    reportMonth = event.target.value
    ctx.refresh()
  }
  root.querySelector('[data-action="hours"]').onclick = () => editHours(ctx, period, weeks)
  root.querySelector('[data-action="markdown"]').onclick = () => saveFile('agren-' + r.period + '.md', markdown, 'text/markdown')
  root.querySelector('[data-action="json"]').onclick = () => saveFile('agren-' + r.period + '.json', JSON.stringify(r, null, 2), 'application/json')
}

const categories = [
  ['Parvada y producción', [
    ['plan_lay_rate', 'Postura a producción plena', '%'], ['ramp_weeks', 'Tiempo a producción plena', 'semanas'],
    ['plan_mortality_annual', 'Mortalidad anual', '%'], ['plan_reject_rate', 'Rechazados esperados', '%'],
  ]],
  ['Ventas y costos', [
    ['plan_sub_share', 'Mezcla de ventas por suscripción', '%'], ['price_sub', 'Precio por huevo en suscripción', 'MXN'],
    ['price_wholesale', 'Precio por huevo en mayoreo', 'MXN'], ['plan_cost_per_egg', 'Costo no laboral por huevo', 'MXN'],
    ['payroll_monthly', 'Nómina mensual', 'MXN'],
  ]],
  ['Fondeo de la ronda 2', [
    ['ronda2_closed', 'Estado de la ronda 2', 'status'], ['loan_principal', 'Capital del tramo A', 'MXN'],
    ['loan_rate_annual', 'Interés anual', '%'], ['royalty_pct', 'Regalía sobre margen de contribución', '%'],
    ['presale_total', 'Preventa del tramo B', 'MXN'], ['presale_months', 'Periodo de entrega de producto', 'meses'],
  ]],
]

function showSetting(value, unit) {
  if (unit === 'status') return value ? 'Cerrada' : 'Proyectada'
  if (unit === 'MXN') return mxn.format(value)
  if (unit === '%') return number(value * 100) + '%'
  return number(value) + ' ' + unit
}

function editSettings(ctx, category, values) {
  const [title, fields] = category
  const inputs = fields.map(([key, label, unit]) => {
    if (unit === 'status') {
      return `<label>${label}<select name="${key}"><option value="0">Proyectada</option><option value="1" ${values[key] ? 'selected' : ''}>Cerrada</option></select></label>`
    }
    const count = unit === 'semanas' || unit === 'meses'
    const humanValue = unit === '%' ? Number((values[key] * 100).toPrecision(13)) : values[key]
    return `<label>${label} (${unit})<input type="number" required name="${key}" value="${escape(humanValue)}"
      min="${count ? '1' : '0'}" ${unit === '%' ? 'max="100"' : ''} step="${count ? '1' : 'any'}"></label>`
  })
  openForm(title, inputs.join(''), 'Guardar supuestos', async data => {
    const changes = {}
    for (const [key, , unit] of fields) {
      const amount = Number(data.get(key))
      const value = unit === '%' ? amount / 100 : amount
      if (value !== values[key]) changes[key] = value
    }
    if (!Object.keys(changes).length) return
    await ctx.write('plan-settings', { values: changes })
    ctx.notify('Plan operativo guardado.')
    ctx.refresh()
  })
}

async function renderSettings(root, ctx) {
  const { values, samples } = await ctx.read('settings')
  const sections = categories.map((group, index) => panel(group[0],
    table(['Supuesto', 'Plan operativo'], group[1].map(([key, label, unit]) =>
      [label, showSetting(values[key], unit)]), ''), button('Editar supuestos', 'group-' + index)))
  const canClear = samples.total > samples.protected
  let sampleText = samples.total ? number(samples.total) + ' filas de ejemplo en la bitácora operativa.' : 'La bitácora no tiene filas de ejemplo.'
  if (samples.protected) sampleText += ' Hay registros reales que usan ' + number(samples.protected) + ' clientes o parvadas de ejemplo. Esas referencias se conservarán.'
  const action = samples.total ? 'clear' : 'load'
  const actionText = action === 'clear' ? 'Borrar datos de ejemplo' : 'Cargar datos de ejemplo'
  root.innerHTML = sectionHead('Plan operativo') + '<p class="lg-note">Estos supuestos alimentan las comparaciones de la bitácora contra el plan y los reportes mensuales.</p>' +
    '<div class="lg-columns">' + sections.slice(0, 2).join('') + '</div>' + sections[2] +
    panel('Datos de ejemplo', `<p class="lg-note">${escape(sampleText)}</p>`, canClear || !samples.total ? button(actionText, 'demo') : '')
  categories.forEach((group, i) => {
    root.querySelector('[data-action="group-' + i + '"]').onclick = () => editSettings(ctx, group, values)
  })
  const demoButton = root.querySelector('[data-action="demo"]')
  if (demoButton) demoButton.onclick = () => {
    const confirm = action === 'clear' ? 'Eliminar las ' + number(samples.total - samples.protected) + ' filas de ejemplo elegibles.'
      : 'Agregar a esta bitácora las parvadas, producción, clientes y ventas de ejemplo.'
    openForm(actionText, `<label class="op-full"><input type="checkbox" name="confirm" required> ${escape(confirm)}</label>`,
      actionText, async data => {
        await ctx.write('demo-data', { action, confirmed: data.has('confirm') })
        ctx.notify(action === 'clear' ? 'Datos de ejemplo elegibles borrados.' : 'Datos de ejemplo cargados.')
        ctx.refresh()
      })
  }
}

export const reportingViews = { report: renderReport, settings: renderSettings }
