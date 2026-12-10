import { sectionHead, stats, panel, table, button } from './ledger-ui.js'
import { escape, openForm } from './record-form.js'
import { number } from './ui.js'

const mxn = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'MXN', currencyDisplay: 'narrowSymbol', maximumFractionDigits: 2 })
const titles = {
  'Postura (huevos por gallina por día)': 'Laying rate',
  'Participación de suscripción': 'Eggs sold by subscription',
  'Costo no laboral por huevo': 'Non-labour cost per sellable egg',
  'Huevo vendible': 'Sellable eggs',
  'Mortalidad anualizada': 'Annualized mortality',
  'Huevo roto o rechazado': 'Broken or rejected eggs',
  'Nómina mensual': 'Monthly payroll',
  'Tramo A: intereses del mes': 'Tranche A · Monthly loan interest',
  'Tramo A: regalía sobre margen de contribución': 'Tranche A · Contribution margin royalty',
  'Tramo B: preventa por entregar (en producto)': 'Tranche B · Product presale outstanding',
}

function reportText(text) {
  return text
    .replace('proyectado: Ronda 2 sin cerrar', 'Projected · Round 2 open')
    .replace('términos por confirmar', 'Terms pending')
    .replace(/entrega esperada (.+) por mes/, 'Expected monthly delivery $1')
    .replace('Incluye datos de demostración.', 'Includes sample records.')
    .replace('Sin registro diario de producción este mes.', 'No daily production entries this month.')
    .replace(/Registro diario incompleto: (\d+) de (\d+) días con datos\./, 'Daily production recorded on $1 of $2 days.')
    .replace(/Caja para ([\d.,]+) meses a la quema actual\./, 'Cash covers $1 months at the current burn rate.')
}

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
  const form = openForm('Record owner hours',
    `<label>Week containing<input type="date" name="date" value="${escape(day)}" required></label>
     <label>Hours this week<input type="number" name="hours" min="0" max="168" step="any" value="${escape(previous(date))}" required></label>
     <p class="op-full lg-note">This sets the total for the week beginning Monday.</p>`,
    'Save weekly hours', async data => {
      const result = await ctx.write('owner-hours', { date: data.get('date'), hours: Number(data.get('hours')) })
      reportMonth = result.week.slice(0, 7)
      ctx.notify('Weekly owner hours saved.')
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
    titles[kpi.name] || kpi.name, measure(kpi.actual, kpi.unit), measure(kpi.plan, kpi.unit),
    { ok: 'On plan', alerta: 'Off plan', 'sin datos': 'No data' }[kpi.status] || kpi.status,
  ])
  const monthPicker = `<label class="lg-tools">Month <input type="month" aria-label="Report month" value="${escape(r.period)}" required></label>`
  const receipts = [['Capital expenditure', mxn.format(r.capex)], ['Funding received', mxn.format(r.funding_received)],
    ['Cash runway', r.runway_months == null ? 'No operating burn' : number(r.runway_months) + ' months']]
  const notes = r.notes.length ? '<ul>' + r.notes.map(note => '<li>' + escape(reportText(note)) + '</li>').join('') + '</ul>' : ''
  root.innerHTML = sectionHead('Monthly report', monthPicker) +
    stats([['Revenue', mxn.format(r.revenue), 'MXN'], ['Operating costs', mxn.format(r.operating_costs), 'MXN'],
      ['Operating margin', mxn.format(r.margin), 'MXN'], ['Closing cash', mxn.format(r.cash_end), 'MXN']]) +
    panel('Actuals against plan', table(['Indicator', 'Actual', 'Plan', 'Status'], rows, 'No production indicators yet.')) +
    '<div class="lg-columns">' +
    panel('Cash and capital', table(['Measure', 'Result'], receipts, '')) +
    panel('Owner time', `<p class="lg-note">${r.owner_hours == null ? 'No hours recorded this month.' : number(r.owner_hours) + ' total hours this month.'}</p>` +
      (weeks.length ? table(['Week beginning', 'Hours'], weeks.map(w => [w.date, number(w.hours)]), '') : ''), button('Record hours', 'hours')) +
    '</div>' + panel('Operating commitments', table(['Commitment', 'Amount (MXN)', 'Terms'], r.commitments.map(c =>
      [titles[c.name] || c.name, mxn.format(c.amount), reportText(c.note) || '—']), 'No commitments.')) +
    panel('Report files', notes, button('Markdown', 'markdown') + button('JSON', 'json'))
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
  ['Flock and production', [
    ['plan_lay_rate', 'Full-production laying rate', '%'], ['ramp_weeks', 'Time to full production', 'weeks'],
    ['plan_mortality_annual', 'Annual mortality', '%'], ['plan_reject_rate', 'Expected rejects', '%'],
  ]],
  ['Sales and costs', [
    ['plan_sub_share', 'Subscription sales mix', '%'], ['price_sub', 'Subscription price per egg', 'MXN'],
    ['price_wholesale', 'Wholesale price per egg', 'MXN'], ['plan_cost_per_egg', 'Non-labour cost per egg', 'MXN'],
    ['payroll_monthly', 'Monthly payroll', 'MXN'],
  ]],
  ['Round 2 funding', [
    ['ronda2_closed', 'Round 2 status', 'status'], ['loan_principal', 'Tranche A principal', 'MXN'],
    ['loan_rate_annual', 'Annual interest', '%'], ['royalty_pct', 'Contribution margin royalty', '%'],
    ['presale_total', 'Tranche B presale', 'MXN'], ['presale_months', 'Product delivery period', 'months'],
  ]],
]

function showSetting(value, unit) {
  if (unit === 'status') return value ? 'Closed' : 'Projected'
  if (unit === 'MXN') return mxn.format(value)
  if (unit === '%') return number(value * 100) + '%'
  return number(value) + ' ' + unit
}

function editSettings(ctx, category, values) {
  const [title, fields] = category
  const inputs = fields.map(([key, label, unit]) => {
    if (unit === 'status') {
      return `<label>${label}<select name="${key}"><option value="0">Projected</option><option value="1" ${values[key] ? 'selected' : ''}>Closed</option></select></label>`
    }
    const count = unit === 'weeks' || unit === 'months'
    const humanValue = unit === '%' ? Number((values[key] * 100).toPrecision(13)) : values[key]
    return `<label>${label} (${unit})<input type="number" required name="${key}" value="${escape(humanValue)}"
      min="${count ? '1' : '0'}" ${unit === '%' ? 'max="100"' : ''} step="${count ? '1' : 'any'}"></label>`
  })
  openForm(title, inputs.join(''), 'Save assumptions', async data => {
    const changes = {}
    for (const [key, , unit] of fields) {
      const amount = Number(data.get(key))
      const value = unit === '%' ? amount / 100 : amount
      if (value !== values[key]) changes[key] = value
    }
    if (!Object.keys(changes).length) return
    await ctx.write('plan-settings', { values: changes })
    ctx.notify('Operating plan saved.')
    ctx.refresh()
  })
}

async function renderSettings(root, ctx) {
  const { values, samples } = await ctx.read('settings')
  const sections = categories.map((group, index) => panel(group[0],
    table(['Assumption', 'Operating plan'], group[1].map(([key, label, unit]) =>
      [label, showSetting(values[key], unit)]), ''), button('Edit assumptions', 'group-' + index)))
  const canClear = samples.total > samples.protected
  let sampleText = samples.total ? number(samples.total) + ' sample rows in the operating ledger.' : 'The ledger has no sample rows.'
  if (samples.protected) sampleText += ' Real entries use ' + number(samples.protected) + ' sample customer or flock records. Those references will be kept.'
  const action = samples.total ? 'clear' : 'load'
  const actionText = action === 'clear' ? 'Clear sample data' : 'Load sample data'
  root.innerHTML = sectionHead('Operating plan') + '<p class="lg-note">These assumptions drive the ledger’s actuals comparisons and monthly reports.</p>' +
    '<div class="lg-columns">' + sections.slice(0, 2).join('') + '</div>' + sections[2] +
    panel('Sample data', `<p class="lg-note">${escape(sampleText)}</p>`, canClear || !samples.total ? button(actionText, 'demo') : '')
  categories.forEach((group, i) => {
    root.querySelector('[data-action="group-' + i + '"]').onclick = () => editSettings(ctx, group, values)
  })
  const demoButton = root.querySelector('[data-action="demo"]')
  if (demoButton) demoButton.onclick = () => {
    const confirm = action === 'clear' ? 'Remove the ' + number(samples.total - samples.protected) + ' eligible sample rows.'
      : 'Add the illustrative flocks, production, customers and sales to this ledger.'
    openForm(actionText, `<label class="op-full"><input type="checkbox" name="confirm" required> ${escape(confirm)}</label>`,
      actionText, async data => {
        await ctx.write('demo-data', { action, confirmed: data.has('confirm') })
        ctx.notify(action === 'clear' ? 'Eligible sample data cleared.' : 'Sample data loaded.')
        ctx.refresh()
      })
  }
}

export const reportingViews = { report: renderReport, settings: renderSettings }
