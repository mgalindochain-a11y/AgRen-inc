import { assumptionFields, calculusDefinition, defaultAssumptions, forecast, scenarioText, scenarios } from './model.js'
import { readLedger } from './ledger-api.js'
import { table } from './ledger-ui.js'
import { openForm } from './record-form.js'
import { parseSnapshot } from './scaffold.js'

const money = new Intl.NumberFormat('es-MX', {
  style: 'currency', currency: 'MXN', currencyDisplay: 'narrowSymbol', maximumFractionDigits: 0
})
const quantity = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 1 })
const shortNumber = new Intl.NumberFormat('es-MX', { notation: 'compact', maximumFractionDigits: 1 })
const formatMonth = (month, options) => new Intl.DateTimeFormat('es-MX', {
  timeZone: 'UTC', ...options
}).format(new Date(month + '-01T12:00:00Z'))

const assumptionGroups = [
  ['Gallinas ponedoras', ['hens', 'layRate', 'eggPrice', 'feedKgPerHenDay', 'feedPrice']],
  ['Producción de cultivos', ['cropYieldKg', 'cropPrice', 'cropCostPerKg']],
  ['Gastos fijos de la granja', ['monthlyOverhead']]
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
    ? 'La última importación aportó registros de producción. Esta proyección conserva los supuestos de planeación del espacio de trabajo.'
    : 'La proyección usa supuestos de planeación editables para las ventas de huevo y cultivos.'
  const revised = Object.entries(plan.assumptions).some(([key, value]) =>
    (state.assumptions?.[key] ?? defaultAssumptions[key]) !== value)
  const source = revised ? 'Algunos datos mapeados se han editado desde entonces.' : 'Los datos mapeados coinciden con el plan seleccionado.'
  const date = /^\d{4}-\d{2}-\d{2}$/.test(plan.asOf) ? ' con fecha ' + plan.asOf : ''
  return `El plan operativo${date} aportó la capacidad de la parvada, la postura, el precio efectivo del huevo, la cosecha de cultivos y la nómina. Los datos de alimento son supuestos aparte. ${source}`
}

async function reviewOperatingPlan(trigger, ctx, current) {
  trigger.disabled = true
  trigger.textContent = 'Leyendo el plan operativo…'
  try {
    const snapshot = await readLedger('snapshot', { date: ctx.today })
    if (!trigger.isConnected) return
    const { metadata } = parseSnapshot(JSON.stringify(snapshot))
    const { sourceId, asOf, assumptions } = metadata
    const rows = assumptionFields.filter(field => Object.hasOwn(assumptions, field.key)).map(field => [
      field.label + ' (' + field.unit + ')',
      current[field.key].toLocaleString('es-MX'),
      assumptions[field.key].toLocaleString('es-MX'),
    ])
    const preview = '<div class="op-full"><p>Revisa los datos de la bitácora al ' + asOf + '.</p>' +
      table(['Dato de la proyección', 'Actual', 'Plan operativo'], rows) +
      '<p class="lg-note">El plan usa la capacidad total de la parvada, precios de huevo ajustados por la mezcla de ventas y los rechazados, la nómina como gasto fijo y cero cosecha comercial de cultivos. Los costos de alimento y de cultivos, y el precio de venta de los cultivos, siguen siendo datos editables del escenario.</p></div>'
    openForm('Usar el plan operativo', preview, 'Aplicar cinco datos', () => {
      const saved = ctx.save({
        assumptions: { ...ctx.state.assumptions, ...assumptions },
        appliedOperatingPlan: { sourceId, asOf, assumptions },
      })
      if (saved) ctx.notify('Se aplicaron cinco datos del plan operativo.')
      return saved
    })
  } catch (error) {
    if (trigger.isConnected) ctx.notify(error.message || 'No se pudo leer el plan operativo.')
  } finally {
    trigger.disabled = false
    trigger.textContent = 'Usar el plan operativo'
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
    const detail = `${month} · Ingresos ${money.format(row.revenue)} · Costos ${money.format(row.cost)}`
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
      <span class="fm-scenario-key fm-key-${key}" aria-hidden="true"></span>${scenarioText[key].label}
      ${selected === key ? '<span class="fm-sr"> (seleccionado)</span>' : ''}</th>
      <td>${money.format(output.totals.revenue)}</td>
      <td>${money.format(output.totals.cost)}</td>
      <td>${money.format(output.totals.profit)}</td>
      <td>${operatingMargin(output.totals)}</td></tr>`
  ).join('')
  return `<div class="fm-table-wrap"><table class="fm-table">
    <caption class="fm-sr">Comparación anual de escenarios, MXN</caption>
    <thead><tr><th scope="col">Escenario</th><th scope="col">Ingresos</th><th scope="col">Costos</th>
      <th scope="col">Utilidad operativa</th><th scope="col">Margen</th></tr></thead><tbody>${rows}</tbody></table></div>`
}

function monthlyTable(months) {
  return `<details class="fm-monthly"><summary>Producción y finanzas mensuales</summary>
    <div class="fm-table-wrap"><table class="fm-table"><caption class="fm-sr">Proyección mensual, MXN</caption>
      <thead><tr><th scope="col">Mes</th><th scope="col">Huevos</th><th scope="col">Cultivos (kg)</th>
      <th scope="col">Ingresos</th><th scope="col">Costos</th><th scope="col">Utilidad operativa</th></tr></thead>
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
    ['eggs', 'Huevos (piezas)'], ['tomatoKg', 'Jitomates (kg)'], ['greensKg', 'Hortalizas de hoja (kg)'],
    ['cropKg', 'Cosecha de cultivos (kg)'],
    ['eggRevenue', 'Ingresos por huevo (MXN)'], ['cropRevenue', 'Ingresos por cultivos (MXN)'],
    ['revenue', 'Ingresos totales (MXN)'], ['feedCost', 'Costo de alimento (MXN)'],
    ['cropCost', 'Costo de cultivos (MXN)'], ['overhead', 'Gastos fijos (MXN)'],
    ['cost', 'Costos operativos (MXN)'], ['profit', 'Utilidad operativa (MXN)']
  ]
  const rows = [
    ['Base', 'Escenario', 'Mes', ...columns.map(([, label]) => label)],
    ...output.months.map(row => ['Proyección operativa ilustrativa', output.scenario, row.month, ...columns.map(([key]) => row[key])]),
    ['Proyección operativa ilustrativa', output.scenario, 'Total', ...columns.map(([key]) => output.totals[key])]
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
  dialog.innerHTML = `<form><header><div><div class="eyebrow">Modelo financiero</div>
    <h2 id="fm-dialog-title">Supuestos de la granja</h2></div><button type="button" data-close class="fm-close" aria-label="Cerrar">×</button></header>
    <p>Estos datos de planeación aplican a las tres proyecciones. Una cosecha de cultivos en cero modela una granja sin ventas de cultivos.</p>
    ${groups}<p class="fm-error" role="alert"></p>
    <footer><button type="button" data-close class="secondary-btn">Cancelar</button>
      <button type="submit" class="primary-btn">Guardar supuestos</button></footer></form>`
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
      error.textContent = 'Revisa los números y los rangos permitidos antes de guardar.'
      return
    }
    if (ctx.save({ assumptions })) {
      if (dialog.open) dialog.close()
      root.querySelector('[data-edit-assumptions]')?.focus()
      ctx.notify('Supuestos de la granja guardados')
    } else {
      error.textContent = 'Tu navegador no pudo guardar estos supuestos. Inténtalo de nuevo.'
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
    root.innerHTML = `<section class="fm-page"><h1 class="page-heading">Modelo financiero</h1>
      <div class="panel fm-recovery"><p>Los supuestos guardados contienen un valor no válido.</p>
      <button class="secondary-btn" type="button">Restaurar supuestos de ejemplo</button></div></section>`
    root.querySelector('button').addEventListener('click', () => ctx.save({ assumptions: { ...defaultAssumptions } }))
    return
  }
  const active = outputs.find(([key]) => key === scenario)[1]
  const { months, totals } = active
  const buttons = outputs.map(([key]) => `<button type="button" data-scenario="${key}"
    aria-pressed="${key === scenario}">${scenarioText[key].label}</button>`).join('')
  root.innerHTML = `<section class="fm-page">
    <header class="fm-titlebar"><div><div class="eyebrow">Escenario alternativo de la granja</div>
      <h1 class="page-heading">Modelo financiero</h1></div>
      <div class="fm-actions"><button data-export class="secondary-btn" type="button">Exportar CSV</button>
      <button data-use-operating-plan class="secondary-btn" type="button">Usar el plan operativo</button>
      <button data-edit-assumptions class="primary-btn" type="button">Editar supuestos</button></div></header>
    <div class="fm-toolbar"><div class="fm-scenarios" role="group" aria-label="Escenario de proyección">${buttons}</div>
      <span class="fm-period">${periodLabel(months)} · MXN</span></div>
    <p class="fm-scenario-note">${assumptionSource(ctx.state)} ${scenarioText[scenario].description}</p>
    <div class="panel fm-totals">
      <div><span>Ingresos anuales</span><strong>${money.format(totals.revenue)}</strong>
        <small>${money.format(totals.eggRevenue)} huevos · ${money.format(totals.cropRevenue)} cultivos</small></div>
      <div><span>Costos operativos</span><strong>${money.format(totals.cost)}</strong>
        <small>Alimento, insumos de cultivos y gastos fijos</small></div>
      <div><span>Utilidad operativa</span><strong>${money.format(totals.profit)}</strong>
        <small>${totals.revenue > 0 ? 'Margen operativo de ' + operatingMargin(totals) : 'Ingresos proyectados en cero'}</small></div>
    </div>
    <section class="panel fm-chart-panel"><header class="fm-panel-title"><div>
      <h2 class="section-title">Ingresos y costos proyectados</h2></div>
      <div class="fm-legend"><span><i class="fm-revenue"></i>Ingresos</span>
        <span><i class="fm-costs"></i>Costos operativos</span></div></header>
      ${monthlyChart(months)}${monthlyTable(months)}</section>
    <section class="panel fm-comparison"><header class="fm-panel-title"><h2 class="section-title">Comparación de escenarios</h2>
      <span class="fm-unit">Anual · MXN</span></header>${scenarioComparison(outputs, scenario)}
      <div class="fm-footnote"><p>El plan operativo de septiembre de 2026 presupuesta ventas de huevo e ingresos cero de Huertas. Esta alternativa proyecta las ventas a partir de los supuestos de arriba. La bitácora de producción registra por separado los datos de la granja.</p>
      <p>La utilidad operativa es antes de financiamiento, impuestos e inversión (capex). Las proyecciones suponen que toda la producción se vende.</p>
      <button type="button" class="fm-definition" data-export-model>Exportar modelo Calculus</button></div>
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
      ctx.notify('No se pudo exportar la definición del modelo.')
    }
  })
  root.querySelector('[data-edit-assumptions]').addEventListener('click', () => showAssumptions(root, ctx, assumptions, scenario, startMonth))
}
