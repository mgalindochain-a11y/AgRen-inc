import { BookOpen, Bird, ChartNoAxesCombined, ClipboardList, Leaf, NotebookTabs, Settings2, Truck, Wallet, createElement } from 'lucide'
import { readLedger, writeLedger } from './ledger-api.js'
import { productionViews } from './ledger-production.js'
import { commercialViews } from './ledger-commercial.js'
import { reportingViews } from './ledger-reporting.js'
import { renderOperations } from './operations.js'
import { escape } from './record-form.js'
import { dateLabel } from './ui.js'

const groups = [
  ['Production', [['flocks', 'Flock log', Bird], ['beds', 'Crop beds', Leaf], ['performance', 'Actuals vs. plan', ChartNoAxesCombined]]],
  ['Business', [['sales', 'Sales & deliveries', Truck], ['cash', 'Cash & runway', Wallet], ['report', 'Monthly report', BookOpen]]],
  ['Planning', [['settings', 'Operating plan', Settings2], ['records', 'Planning records', NotebookTabs]]],
]
const views = { ...productionViews, ...commercialViews, ...reportingViews, records: renderOperations }
const glyph = node => createElement(node, { width: 16, height: 16, 'stroke-width': 1.6, 'aria-hidden': 'true' }).outerHTML
const target = section => '#ledger/' + section

export function renderLedger(root, ctx, requested = 'flocks', force = false) {
  const section = Object.hasOwn(views, requested) ? requested : 'flocks'
  if (!force && section !== 'records' && root.querySelector('.ledger-page')?.dataset.section === section) return
  const links = groups.map(([group, pages]) => `<div class="lg-link-group"><h2>${group}</h2>
    ${pages.map(([id, label, image]) => `<a href="${target(id)}" ${id === section ? 'aria-current="page"' : ''}>${glyph(image)}${escape(label)}</a>`).join('')}</div>`).join('')
  const options = groups.map(([group, pages]) => `<optgroup label="${group}">${pages.map(([id,label]) =>
    `<option value="${id}" ${id === section ? 'selected' : ''}>${escape(label)}</option>`).join('')}</optgroup>`).join('')
  root.innerHTML = `<section class="ledger-page" data-section="${section}">
    <header class="lg-heading"><div><p class="eyebrow">AgRen · Valle de Bravo</p><h1 class="page-heading">Farm ledger</h1></div>
    <div class="lg-date"><span>${dateLabel(ctx.today, { weekday: 'long', month: 'short', day: 'numeric' })}</span><small data-record-status></small></div></header>
    <div class="lg-layout"><nav class="lg-nav" aria-label="Farm ledger sections">${links}</nav>
    <label class="lg-mobile-nav">${glyph(ClipboardList)}<span>Ledger</span><select aria-label="Ledger section">${options}</select></label>
    <div class="lg-content op-page" aria-live="polite"><p class="lg-loading">Opening farm records…</p></div></div></section>`
  const content = root.querySelector('.lg-content')
  const status = root.querySelector('[data-record-status]')
  const go = id => { location.hash = target(id) }
  root.querySelector('.lg-mobile-nav select').onchange = event => go(event.target.value)
  readLedger('meta').then(meta => {
    if (!status.isConnected) return
    if (meta.hasDemo) status.innerHTML = '<a href="#ledger/settings"><i></i>Includes demo records</a>'
    else status.textContent = 'Operating database'
  }).catch(() => { status.textContent = 'Database unavailable' })
  const pageContext = {
    ...ctx, go, read: readLedger, write: writeLedger,
    refresh() {
      if (content.isConnected) renderLedger(root, ctx, section, true)
    },
  }
  Promise.resolve().then(() => views[section](content, pageContext)).catch(error => {
    if (!content.isConnected) return
    content.innerHTML = `<section class="panel lg-panel lg-failure"><h2>Unable to load this view</h2><p role="alert">${escape(error.message)}</p>
      <button type="button" class="secondary-btn">Try again</button></section>`
    content.querySelector('button').onclick = pageContext.refresh
  })
}
