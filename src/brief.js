import { assumptionFields, forecast, scenarios, scenarioText } from './model.js'
import { assumptionSource, forecastStartMonth } from './forecast.js'
import { structureLabel } from './enterprise.js'
import { escape } from './record-form.js'
import { recordOrigin } from './scaffold.js'

const money = new Intl.NumberFormat('es-MX', {
  style: 'currency', currency: 'MXN', currencyDisplay: 'narrowSymbol', maximumFractionDigits: 0
})
const amount = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 3 })
const date = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const month = new Intl.DateTimeFormat('es-MX', { month: 'short', year: 'numeric', timeZone: 'UTC' })

function calendarDate(value) {
  return new Date(value + 'T12:00:00Z')
}

const sourceLabels = {
  demo: 'Datos de ejemplo ilustrativos',
  ledger: 'Bitácora',
  imported: 'Bitácora importada',
  manual: 'Captura manual'
}

function ledgerProduction(ctx) {
  const snapshot = ctx.live || ctx.state.scaffoldImport
  if (!ctx.live && snapshot?.mode !== 'actual') return ''
  const expectedSource = ctx.live ? (ctx.live.demo ? 'demo' : 'ledger') : 'imported'
  const logs = ctx.state.logs.filter(record => recordOrigin(record) === expectedSource
    && record.date >= snapshot.fromDate && record.date <= snapshot.asOf)
  const quantities = [['eggs', 'huevos recolectados'], ['crop', 'kg de cultivos cosechados']].flatMap(([kind, unit]) => {
    const records = logs.filter(record => record.kind === kind)
    if (!records.length) return []
    const total = records.reduce((sum, row) => sum + row.quantity, 0)
    return [amount.format(total) + ' ' + unit]
  })
  return `<section><h3>${expectedSource === 'demo' ? 'Producción de ejemplo' : 'Producción registrada'}</h3>
    <p class="brief-detail">${date.format(calendarDate(snapshot.fromDate))} – ${date.format(calendarDate(snapshot.asOf))} · ${sourceLabels[expectedSource]}</p>
    <p>${quantities.length ? quantities.join(' y ') + '.' : 'Sin registros de producción en este periodo.'}</p></section>`
}

function financialBrief(ctx) {
  const key = Object.hasOwn(scenarios, ctx.state.scenario) ? ctx.state.scenario : 'base'
  let run
  try {
    run = forecast(ctx.state.assumptions, key, forecastStartMonth(ctx.today))
  } catch {
    return '<p>Abre el modelo financiero y actualiza los supuestos guardados para preparar la proyección para inversionistas.</p>'
  }
  const { totals, months } = run
  const period = [months[0], months.at(-1)].map(row => month.format(calendarDate(row.month + '-01'))).join(' – ')
  const inputs = assumptionFields.map(field =>
    `<div><dt>${field.label}</dt><dd>${amount.format(run.assumptions[field.key])} ${field.unit}</dd></div>`
  ).join('')
  const formation = ctx.state.enterprise?.workstreams.find(item => item.id === 'formation')
  const proposedStructure = formation?.details?.structure
  const structureLine = proposedStructure
    ? `El equipo está revisando la opción de ${escape(structureLabel(proposedStructure).toLowerCase())}.`
    : 'Los fundadores están evaluando cómo operará la granja y cómo recibirá capital.'
  return `<p class="brief-intro">AgRen busca inversión para la granja. Su plan operativo de septiembre de 2026 presupuesta ventas de huevo de gallinas en pastoreo por suscripción y mayoreo, con ventas cero de las camas de Huertas.</p>
    ${ledgerProduction(ctx)}
    <section><h3>Proyección operativa ilustrativa</h3><p class="brief-detail">${period} · escenario ${scenarioText[key].label.toLowerCase()} · MXN</p>
    <dl class="brief-measures"><div><dt>Ingresos anuales</dt><dd>${money.format(totals.revenue)}</dd></div>
    <div><dt>Costos operativos</dt><dd>${money.format(totals.cost)}</dd></div>
    <div><dt>Utilidad operativa</dt><dd>${money.format(totals.profit)}</dd></div></dl>
    <p>Las ventas proyectadas de huevo aportan ${money.format(totals.eggRevenue)} y las ventas proyectadas de cultivos aportan ${money.format(totals.cropRevenue)}. La utilidad operativa es antes de financiamiento, impuestos e inversión (capex).</p></section>
    <section><h3>Supuestos de la proyección</h3><p class="brief-detail">${assumptionSource(ctx.state)}</p>
    <dl class="brief-assumptions">${inputs}</dl>
    <p>${scenarioText[key].description} Se supone que toda la producción se vende.</p></section>
    <section><h3>Constitución de la empresa</h3><p>${structureLine} Las conversaciones cubren la autoridad para firmar, la facturación y si el fondeo propuesto será un préstamo, una preventa de producto o capital.</p></section>`
}

function buyerBrief(ctx) {
  const logs = ctx.state.logs || []
  const snapshot = ctx.state.scaffoldImport
  const endDate = !ctx.live && snapshot?.mode === 'actual'
    ? logs.reduce((current, row) => row.date <= ctx.today && row.date > current ? row.date : current, snapshot.asOf)
    : ctx.today
  const end = calendarDate(endDate)
  const start = new Date(end)
  start.setUTCDate(start.getUTCDate() - 13)
  const first = start.toISOString().slice(0, 10)
  const products = new Map()
  for (const record of logs) {
    if (record.date < first || record.date > endDate) continue
    const source = recordOrigin(record)
    const key = JSON.stringify([record.product, record.unit, source])
    const item = products.get(key) || { product: record.product, unit: record.unit, source, total: 0, lastDate: record.date, lastQuantity: 0 }
    item.total += record.quantity
    if (record.date > item.lastDate) {
      item.lastDate = record.date
      item.lastQuantity = 0
    }
    if (record.date === item.lastDate) item.lastQuantity += record.quantity
    products.set(key, item)
  }
  const rows = [...products.values()].sort((a, b) => a.product.localeCompare(b.product)).map(item =>
    `<tr><th scope="row">${escape(item.product)}<small>${sourceLabels[item.source]}</small></th><td>${amount.format(item.total)} ${escape(item.unit)}</td>
      <td>${amount.format(item.lastQuantity)} ${escape(item.unit)}<small>${date.format(calendarDate(item.lastDate))}</small></td></tr>`
  ).join('')
  return `<p class="brief-intro">AgRen está desarrollando relaciones con compradores de suscripción y mayoreo. ${ctx.live?.demo ? 'Las cantidades de abajo provienen de la bitácora de ejemplo.' : 'La producción se muestra por producto y fuente.'}</p>
    <section><h3>Bitácora de producción</h3><p class="brief-detail">${date.format(start)} – ${date.format(end)}</p>
    ${rows ? `<table class="brief-output"><thead><tr><th scope="col">Producto</th><th scope="col">Total del periodo</th>
      <th scope="col">Último día</th></tr></thead><tbody>${rows}</tbody></table>`
      : '<p>La granja no tiene registros de producción en este periodo.</p>'}
    </section><section><h3>Consultas de compra</h3>
    <p>Los huevos se cuentan al recolectarlos. La granja debe confirmar cantidades vendibles, presentaciones, precios y fechas de entrega antes de aceptar un pedido.</p></section>`
}

export function openBrief(ctx) {
  const existing = document.querySelector('dialog.brief-dialog[open]')
  if (existing) { existing.focus(); return }
  document.querySelector('dialog.brief-dialog:not([open])')?.remove()
  const dialog = document.createElement('dialog')
  dialog.className = 'brief-dialog'
  dialog.setAttribute('aria-labelledby', 'brief-title')
  dialog.innerHTML = `<div class="brief-tools"><div role="group" class="brief-tabs" aria-label="Destinatario de la ficha">
    <button type="button" data-audience="investors">Inversionistas</button>
    <button type="button" data-audience="buyers">Compradores</button></div>
    <div class="brief-actions"><button type="button" data-print class="primary-btn">Imprimir / guardar PDF</button>
    <button type="button" data-close class="brief-close" aria-label="Cerrar la ficha de la granja">×</button></div></div>
    <article class="brief-paper"></article>`
  const render = audience => {
    dialog.querySelectorAll('[data-audience]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.audience === audience))
    })
    dialog.querySelector('.brief-paper').innerHTML = `<header><div class="brief-brand">AgRen</div>
      <h2 id="brief-title">${audience === 'buyers' ? 'Ficha para compradores' : 'Ficha para inversionistas'}</h2>
      <p class="brief-date">Proyecto de granja en preconstitución · ${date.format(calendarDate(ctx.today))}${ctx.ledgerOffline ? ' · Registros de planeación sin conexión' : ''}</p>
      </header>${audience === 'buyers' ? buyerBrief(ctx) : financialBrief(ctx)}
      <footer>${audience === 'buyers' ? 'La granja confirma la disponibilidad y las fechas de entrega antes de cada pedido.' : 'Las cifras financieras son proyecciones por escenario a partir de supuestos editables.'}</footer>`
  }
  render('investors')
  dialog.querySelectorAll('[data-audience]').forEach(button => button.addEventListener('click', () => render(button.dataset.audience)))
  dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close())
  dialog.querySelector('[data-print]').addEventListener('click', () => window.print())
  dialog.addEventListener('close', () => {
    dialog.remove()
    if (!document.querySelector('dialog.brief-dialog[open]')) document.body.classList.remove('brief-open')
  }, { once: true })
  document.body.append(dialog)
  document.body.classList.add('brief-open')
  dialog.showModal()
}
