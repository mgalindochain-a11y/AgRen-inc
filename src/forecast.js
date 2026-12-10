import { assumptionFields, calculusDefinition, defaultAssumptions, forecast, scenarios } from './model.js'
import { readLedger } from './ledger-api.js'
import { table } from './ledger-ui.js'
import { openForm } from './record-form.js'
import { parseSnapshot } from './scaffold.js'

const money = new Intl.NumberFormat('en-MX', {
  style: 'currency', currency: 'MXN', currencyDisplay: 'narrowSymbol', maximumFractionDigits: 0
})
const quantity = new Intl.NumberFormat('en-MX', { maximumFractionDigits: 1 })
const shortNumber = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })
const formatMonth = (month, options) => new Intl.DateTimeFormat('en', {
  timeZone: 'UTC', ...options
}).format(new Date(month + '-01T12:00:00Z'))

const assumptionGroups = [
  ['Layer flock', ['hens', 'layRate', 'eggPrice', 'feedKgPerHenDay', 'feedPrice']],
  ['Crop production', ['cropYieldKg', 'cropPrice', 'cropCostPerKg']],
  ['Farm overhead', ['monthlyOverhead']]
]

export function forecastStartMonth(today) {
  const [year, month] = today.split('-').map(Number)
  return new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 7)
}

function operatingMargin(totals) {
  return totals.revenue > 0 ? (100 * totals.profit / totals.revenue).toFixed(1) + '%' : '—'
}

function periodLabel(months) {
  return [months[0], months.at(-1)]
    .map(row => formatMonth(row.month, { month: 'short', year: 'numeric' }))
    .join(' – ')
}

export function assumptionSource(state) {
  const snapshot = state.scaffoldImport
  const plan = state.appliedOperatingPlan ?? snapshot?.lastAppliedPlan ?? (snapshot?.appliedAssumptions ? snapshot : null)
  if (!plan) return snapshot
    ? 'The latest import supplied production records. This projection retains the workspace’s planning assumptions.'
    : 'The forecast uses editable planning assumptions for egg and crop sales.'
  const revised = Object.entries(plan.assumptions).some(([key, value]) =>
    (state.assumptions?.[key] ?? defaultAssumptions[key]) !== value)
  const source = revised ? 'Some mapped inputs have since been edited.' : 'The mapped inputs match the selected plan.'
  const date = /^\d{4}-\d{2}-\d{2}$/.test(plan.asOf) ? ' dated ' + plan.asOf : ''
  return `The operating plan${date} supplied flock capacity, laying rate, effective egg price, crop harvest and payroll. Feed inputs are separate assumptions. ${source}`
}

async function reviewOperatingPlan(trigger, ctx, current) {
  trigger.disabled = true
  trigger.textContent = 'Reading operating plan…'
  try {
    const snapshot = await readLedger('snapshot', { date: ctx.today })
    if (!trigger.isConnected) return
    const { metadata } = parseSnapshot(JSON.stringify(snapshot))
    const { sourceId, asOf, assumptions } = metadata
    const rows = assumptionFields.filter(field => Object.hasOwn(assumptions, field.key)).map(field => [
      field.label + ' (' + field.unit + ')',
      current[field.key].toLocaleString('en'),
      assumptions[field.key].toLocaleString('en'),
    ])
    const preview = '<div class="op-full"><p>Review the ledger inputs for ' + asOf + '.</p>' +
      table(['Forecast input', 'Current', 'Operating plan'], rows) +
      '<p class="lg-note">The plan uses full flock capacity, egg prices adjusted for the sales mix and rejects, payroll as overhead, and zero commercial crop harvest. Feed and crop costs and the crop sale price remain editable scenario inputs.</p></div>'
    openForm('Use operating plan', preview, 'Apply five inputs', () => {
      const saved = ctx.save({
        assumptions: { ...ctx.state.assumptions, ...assumptions },
        appliedOperatingPlan: { sourceId, asOf, assumptions },
      })
      if (saved) ctx.notify('Five operating plan inputs applied.')
      return saved
    })
  } catch (error) {
    if (trigger.isConnected) ctx.notify(error.message || 'The operating plan could not be read.')
  } finally {
    trigger.disabled = false
    trigger.textContent = 'Use operating plan'
  }
}

function chartScale(maximum) {
  const roughStep = Math.max(maximum, 4) / 4
  const magnitude = 10 ** Math.floor(Math.log10(roughStep))
  const step = [1, 2, 2.5, 5, 10].find(size => size * magnitude >= roughStep) * magnitude
  return step * Math.ceil(Math.max(maximum, 1) / step)
}

function monthlyChart(months) {
  const maximum = chartScale(Math.max(...months.map(row => Math.max(row.revenue, row.cost))))
  const grid = [1, 0.75, 0.5, 0.25, 0].map(fraction =>
    `<div><span>$${shortNumber.format(fraction * maximum)}</span><i></i></div>`
  ).join('')
  const groups = months.map(row => {
    const month = formatMonth(row.month, { month: 'short' })
    const detail = `${month} · Revenue ${money.format(row.revenue)} · Costs ${money.format(row.cost)}`
    return `<div class="fm-chart-group" title="${detail}">
      <div class="fm-bars">
        <div class="fm-bar fm-revenue" style="height:${100 * row.revenue / maximum}%"></div>
        <div class="fm-bar fm-costs" style="height:${100 * row.cost / maximum}%"></div>
      </div><span class="fm-month">${month}</span></div>`
  }).join('')
  return `<div class="fm-chart" aria-hidden="true"><div class="fm-grid">${grid}</div>
    <div class="fm-series">${groups}</div></div>`
}

function scenarioComparison(outputs, selected) {
  const rows = outputs.map(([key, output]) =>
    `<tr class="${selected === key ? 'fm-current' : ''}"><th scope="row">
      <span class="fm-scenario-key fm-key-${key}" aria-hidden="true"></span>${scenarios[key].label}
      ${selected === key ? '<span class="fm-sr"> (selected)</span>' : ''}</th>
      <td>${money.format(output.totals.revenue)}</td>
      <td>${money.format(output.totals.cost)}</td>
      <td>${money.format(output.totals.profit)}</td>
      <td>${operatingMargin(output.totals)}</td></tr>`
  ).join('')
  return `<div class="fm-table-wrap"><table class="fm-table">
    <caption class="fm-sr">Annual scenario comparison, MXN</caption>
    <thead><tr><th scope="col">Scenario</th><th scope="col">Revenue</th><th scope="col">Costs</th>
      <th scope="col">Operating profit</th><th scope="col">Margin</th></tr></thead><tbody>${rows}</tbody></table></div>`
}

function monthlyTable(months) {
  return `<details class="fm-monthly"><summary>Monthly production and financials</summary>
    <div class="fm-table-wrap"><table class="fm-table"><caption class="fm-sr">Monthly forecast, MXN</caption>
      <thead><tr><th scope="col">Month</th><th scope="col">Eggs</th><th scope="col">Crop kg</th>
      <th scope="col">Revenue</th><th scope="col">Costs</th><th scope="col">Operating profit</th></tr></thead>
      <tbody>${months.map(row => `<tr><th scope="row">${formatMonth(row.month, { month: 'short', year: 'numeric' })}</th>
      <td>${quantity.format(row.eggs)}</td><td>${quantity.format(row.cropKg)}</td>
      <td>${money.format(row.revenue)}</td><td>${money.format(row.cost)}</td>
      <td>${money.format(row.profit)}</td></tr>`).join('')}</tbody>
    </table></div></details>`
}

function downloadFile(filename, body, type) {
  const url = URL.createObjectURL(new Blob([body], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function exportForecast(output) {
  const columns = [
    ['eggs', 'Eggs (units)'], ['tomatoKg', 'Tomatoes (kg)'], ['greensKg', 'Leafy greens (kg)'],
    ['cropKg', 'Crop harvest (kg)'],
    ['eggRevenue', 'Egg revenue (MXN)'], ['cropRevenue', 'Crop revenue (MXN)'],
    ['revenue', 'Total revenue (MXN)'], ['feedCost', 'Feed costs (MXN)'],
    ['cropCost', 'Crop costs (MXN)'], ['overhead', 'Overhead (MXN)'],
    ['cost', 'Operating costs (MXN)'], ['profit', 'Operating profit (MXN)']
  ]
  const rows = [
    ['Basis', 'Scenario', 'Month', ...columns.map(([, label]) => label)],
    ...output.months.map(row => ['Illustrative operating projection', output.scenario, row.month, ...columns.map(([key]) => row[key])]),
    ['Illustrative operating projection', output.scenario, 'Total', ...columns.map(([key]) => output.totals[key])]
  ]
  const csv = rows.map(row => row.join(',')).join('\r\n') + '\r\n'
  downloadFile(`agren-forecast-${output.scenario}-${output.startMonth}.csv`, csv, 'text/csv;charset=utf-8')
}

function showAssumptions(root, ctx, assumptions, scenario, startMonth) {
  const dialog = document.createElement('dialog')
  dialog.className = 'fm-dialog'
  dialog.setAttribute('aria-labelledby', 'fm-dialog-title')
  const fields = new Map(assumptionFields.map(field => [field.key, field]))
  const groups = assumptionGroups.map(([label, keys]) => `<fieldset><legend>${label}</legend>
    <div class="fm-input-grid">${keys.map(key => {
      const field = fields.get(key)
      return `<label for="fm-input-${key}">${field.label} <span>${field.unit}</span>
        <input id="fm-input-${key}" name="${key}" type="number" required
        min="${field.min}" max="${field.max}" step="${field.step}" value="${Number(assumptions[key])}"></label>`
    }).join('')}</div></fieldset>`).join('')
  dialog.innerHTML = `<form><header><div><div class="eyebrow">Financial model</div>
    <h2 id="fm-dialog-title">Farm assumptions</h2></div><button type="button" data-close class="fm-close" aria-label="Close">×</button></header>
    <p>These planning inputs apply to all three projections. A zero crop harvest models a farm with no crop sales.</p>
    ${groups}<p class="fm-error" role="alert"></p>
    <footer><button type="button" data-close class="secondary-btn">Cancel</button>
      <button type="submit" class="primary-btn">Save assumptions</button></footer></form>`
  root.append(dialog)
  dialog.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', () => dialog.close()))
  dialog.addEventListener('close', () => dialog.remove(), { once: true })
  dialog.querySelector('form').addEventListener('submit', event => {
    event.preventDefault()
    const assumptions = Object.fromEntries([...new FormData(event.currentTarget)].map(([key, value]) => [key, Number(value)]))
    const error = dialog.querySelector('.fm-error')
    try {
      forecast(assumptions, scenario, startMonth)
    } catch {
      error.textContent = 'Check the numbers and the allowed ranges before saving.'
      return
    }
    if (ctx.save({ assumptions })) {
      if (dialog.open) dialog.close()
      root.querySelector('[data-edit-assumptions]')?.focus()
      ctx.notify('Farm assumptions saved')
    } else {
      error.textContent = 'Your browser could not save these assumptions. Try again.'
    }
  })
  dialog.showModal()
}

export function renderForecast(root, ctx) {
  const scenario = Object.hasOwn(scenarios, ctx.state.scenario) ? ctx.state.scenario : 'base'
  const startMonth = forecastStartMonth(ctx.today)
  const assumptions = { ...defaultAssumptions, ...ctx.state.assumptions }
  let outputs
  try {
    outputs = ['downside', 'base', 'upside'].map(key => [key, forecast(assumptions, key, startMonth)])
  } catch {
    root.innerHTML = `<section class="fm-page"><h1 class="page-heading">Financial model</h1>
      <div class="panel fm-recovery"><p>Saved assumptions contain an invalid value.</p>
      <button class="secondary-btn" type="button">Restore sample assumptions</button></div></section>`
    root.querySelector('button').addEventListener('click', () => ctx.save({ assumptions: { ...defaultAssumptions } }))
    return
  }
  const active = outputs.find(([key]) => key === scenario)[1]
  const { months, totals } = active
  const buttons = outputs.map(([key]) => `<button type="button" data-scenario="${key}"
    aria-pressed="${key === scenario}">${scenarios[key].label}</button>`).join('')
  root.innerHTML = `<section class="fm-page">
    <header class="fm-titlebar"><div><div class="eyebrow">Alternative farm scenario</div>
      <h1 class="page-heading">Financial model</h1></div>
      <div class="fm-actions"><button data-export class="secondary-btn" type="button">Export CSV</button>
      <button data-use-operating-plan class="secondary-btn" type="button">Use operating plan</button>
      <button data-edit-assumptions class="primary-btn" type="button">Edit assumptions</button></div></header>
    <div class="fm-toolbar"><div class="fm-scenarios" role="group" aria-label="Forecast scenario">${buttons}</div>
      <span class="fm-period">${periodLabel(months)} · MXN</span></div>
    <p class="fm-scenario-note">${assumptionSource(ctx.state)} ${scenarios[scenario].description}</p>
    <div class="panel fm-totals">
      <div><span>Annual revenue</span><strong>${money.format(totals.revenue)}</strong>
        <small>${money.format(totals.eggRevenue)} eggs · ${money.format(totals.cropRevenue)} crops</small></div>
      <div><span>Operating costs</span><strong>${money.format(totals.cost)}</strong>
        <small>Feed, crop inputs and overhead</small></div>
      <div><span>Operating profit</span><strong>${money.format(totals.profit)}</strong>
        <small>${totals.revenue > 0 ? operatingMargin(totals) + ' operating margin' : 'Zero projected revenue'}</small></div>
    </div>
    <section class="panel fm-chart-panel"><header class="fm-panel-title"><div>
      <h2 class="section-title">Projected revenue and costs</h2></div>
      <div class="fm-legend"><span><i class="fm-revenue"></i>Revenue</span>
        <span><i class="fm-costs"></i>Operating costs</span></div></header>
      ${monthlyChart(months)}${monthlyTable(months)}</section>
    <section class="panel fm-comparison"><header class="fm-panel-title"><h2 class="section-title">Scenario comparison</h2>
      <span class="fm-unit">Annual · MXN</span></header>${scenarioComparison(outputs, scenario)}
      <div class="fm-footnote"><p>The September 2026 operating plan budgets egg sales and zero Huertas revenue. This alternative projects sales from the assumptions above. The production ledger tracks farm entries separately.</p>
      <p>Operating profit is before financing, taxes and capital expenditure. Forecasts assume all production is sold.</p>
      <button type="button" class="fm-definition" data-export-model>Export Calculus model</button></div>
    </section>
  </section>`
  root.querySelectorAll('[data-scenario]').forEach(button => button.addEventListener('click', () => {
    if (button.dataset.scenario !== scenario && ctx.save({ scenario: button.dataset.scenario })) {
      root.querySelector(`[data-scenario="${button.dataset.scenario}"]`)?.focus()
    }
  }))
  root.querySelector('[data-export]').addEventListener('click', () => exportForecast(active))
  root.querySelector('[data-use-operating-plan]').addEventListener('click', event => reviewOperatingPlan(event.currentTarget, ctx, assumptions))
  root.querySelector('[data-export-model]').addEventListener('click', async () => {
    try {
      const definition = await calculusDefinition(assumptions)
      downloadFile('agren-model.json', JSON.stringify(definition, null, 2) + '\n', 'application/json')
    } catch {
      ctx.notify('The model definition could not be exported.')
    }
  })
  root.querySelector('[data-edit-assumptions]').addEventListener('click', () => showAssumptions(root, ctx, assumptions, scenario, startMonth))
}
