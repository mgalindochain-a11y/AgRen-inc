import { assumptionFields, forecast, scenarios } from './model.js'
import { assumptionSource, forecastStartMonth } from './forecast.js'
import { escape } from './record-form.js'
import { recordOrigin } from './scaffold.js'

const money = new Intl.NumberFormat('en-MX', {
  style: 'currency', currency: 'MXN', currencyDisplay: 'narrowSymbol', maximumFractionDigits: 0
})
const amount = new Intl.NumberFormat('en', { maximumFractionDigits: 3 })
const date = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const month = new Intl.DateTimeFormat('en', { month: 'short', year: 'numeric', timeZone: 'UTC' })

function calendarDate(value) {
  return new Date(value + 'T12:00:00Z')
}

const sourceLabels = {
  demo: 'Illustrative sample',
  ledger: 'Farm ledger',
  imported: 'Imported farm log',
  manual: 'Manual entry'
}

function ledgerProduction(ctx) {
  const snapshot = ctx.live || ctx.state.scaffoldImport
  if (!ctx.live && snapshot?.mode !== 'actual') return ''
  const expectedSource = ctx.live ? (ctx.live.demo ? 'demo' : 'ledger') : 'imported'
  const logs = ctx.state.logs.filter(record => recordOrigin(record) === expectedSource
    && record.date >= snapshot.fromDate && record.date <= snapshot.asOf)
  const quantities = [['eggs', 'eggs collected'], ['crop', 'kg of crops harvested']].flatMap(([kind, unit]) => {
    const records = logs.filter(record => record.kind === kind)
    if (!records.length) return []
    const total = records.reduce((sum, row) => sum + row.quantity, 0)
    return [amount.format(total) + ' ' + unit]
  })
  return `<section><h3>${expectedSource === 'demo' ? 'Sample production' : 'Recorded production'}</h3>
    <p class="brief-detail">${date.format(calendarDate(snapshot.fromDate))} – ${date.format(calendarDate(snapshot.asOf))} · ${sourceLabels[expectedSource]}</p>
    <p>${quantities.length ? quantities.join(' and ') + '.' : 'No production entries in this period.'}</p></section>`
}

function financialBrief(ctx) {
  const key = Object.hasOwn(scenarios, ctx.state.scenario) ? ctx.state.scenario : 'base'
  let run
  try {
    run = forecast(ctx.state.assumptions, key, forecastStartMonth(ctx.today))
  } catch {
    return '<p>Open the financial model and update the saved assumptions to prepare the investor forecast.</p>'
  }
  const { totals, months } = run
  const period = [months[0], months.at(-1)].map(row => month.format(calendarDate(row.month + '-01'))).join(' – ')
  const inputs = assumptionFields.map(field =>
    `<div><dt>${field.label}</dt><dd>${amount.format(run.assumptions[field.key])} ${field.unit}</dd></div>`
  ).join('')
  const formation = ctx.state.enterprise?.workstreams.find(item => item.id === 'formation')
  const proposedStructure = formation?.details?.structure
  const structureLine = proposedStructure
    ? `The team is reviewing the ${escape(proposedStructure.toLowerCase())} option.`
    : 'The founders are evaluating how the farm will operate and receive capital.'
  return `<p class="brief-intro">AgRen is seeking farm investment. Its September 2026 operating plan budgets sales of pasture-raised eggs by subscription and wholesale, with zero sales from the Huertas beds.</p>
    ${ledgerProduction(ctx)}
    <section><h3>Illustrative operating projection</h3><p class="brief-detail">${period} · ${scenarios[key].label} scenario · MXN</p>
    <dl class="brief-measures"><div><dt>Annual revenue</dt><dd>${money.format(totals.revenue)}</dd></div>
    <div><dt>Operating costs</dt><dd>${money.format(totals.cost)}</dd></div>
    <div><dt>Operating profit</dt><dd>${money.format(totals.profit)}</dd></div></dl>
    <p>Projected egg sales contribute ${money.format(totals.eggRevenue)} and projected crop sales contribute ${money.format(totals.cropRevenue)}. Operating profit is before financing, taxes and capital expenditure.</p></section>
    <section><h3>Forecast assumptions</h3><p class="brief-detail">${assumptionSource(ctx.state)}</p>
    <dl class="brief-assumptions">${inputs}</dl>
    <p>${scenarios[key].description} All production is assumed to sell.</p></section>
    <section><h3>Enterprise formation</h3><p>${structureLine} Discussions cover signing authority, invoicing and whether proposed funding takes the form of a loan, product presale or equity.</p></section>`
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
  return `<p class="brief-intro">AgRen is developing relationships with subscription and wholesale buyers. ${ctx.live?.demo ? 'The quantities below come from the demonstration ledger.' : 'Production is shown by product and source.'}</p>
    <section><h3>Production ledger</h3><p class="brief-detail">${date.format(start)} – ${date.format(end)}</p>
    ${rows ? `<table class="brief-output"><thead><tr><th scope="col">Product</th><th scope="col">Period total</th>
      <th scope="col">Latest day</th></tr></thead><tbody>${rows}</tbody></table>`
      : '<p>The farm has no production entries for this period.</p>'}
    </section><section><h3>Purchasing enquiries</h3>
    <p>Eggs are counted at collection. The farm must confirm saleable quantities, pack sizes, pricing and delivery dates before accepting an order.</p></section>`
}

export function openBrief(ctx) {
  const existing = document.querySelector('dialog.brief-dialog[open]')
  if (existing) { existing.focus(); return }
  document.querySelector('dialog.brief-dialog:not([open])')?.remove()
  const dialog = document.createElement('dialog')
  dialog.className = 'brief-dialog'
  dialog.setAttribute('aria-labelledby', 'brief-title')
  dialog.innerHTML = `<div class="brief-tools"><div role="group" class="brief-tabs" aria-label="Brief audience">
    <button type="button" data-audience="investors">Investors</button>
    <button type="button" data-audience="buyers">Buyers</button></div>
    <div class="brief-actions"><button type="button" data-print class="primary-btn">Print / save PDF</button>
    <button type="button" data-close class="brief-close" aria-label="Close farm brief">×</button></div></div>
    <article class="brief-paper"></article>`
  const render = audience => {
    dialog.querySelectorAll('[data-audience]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.audience === audience))
    })
    dialog.querySelector('.brief-paper').innerHTML = `<header><div class="brief-brand">AgRen</div>
      <h2 id="brief-title">${audience === 'buyers' ? 'Buyer brief' : 'Investor brief'}</h2>
      <p class="brief-date">Pre-incorporation farm project · ${date.format(calendarDate(ctx.today))}${ctx.ledgerOffline ? ' · Offline planning records' : ''}</p>
      </header>${audience === 'buyers' ? buyerBrief(ctx) : financialBrief(ctx)}
      <footer>${audience === 'buyers' ? 'Availability and delivery dates are confirmed by the farm before each order.' : 'Financial figures are scenario projections from editable assumptions.'}</footer>`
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
