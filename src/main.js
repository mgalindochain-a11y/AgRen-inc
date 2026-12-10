import { renderContacts, seedOperations } from './operations.js'
import { renderForecast } from './forecast.js'
import { renderOverview } from './overview.js'
import { renderLedger } from './ledger.js'
import { seedEnterprise, renderEnterprise } from './enterprise.js'
import { openBrief } from './brief.js'
import { icon } from './ui.js'
import { readLedger } from './ledger-api.js'

const storageKey = 'agren.workspace.v1'
const today = () => new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
const pages = {
  overview: ['Overview', 'overview', renderOverview],
  ledger: ['Farm ledger', 'ledger', renderLedger],
  forecast: ['Financial model', 'forecast', renderForecast],
  contacts: ['Contacts', 'users', renderContacts],
  enterprise: ['Enterprise plan', 'briefcase', renderEnterprise],
}
const main = document.querySelector('main')
const nav = document.querySelector('#main-nav')
let toastTimeout
function notify(message) {
  const notice = document.querySelector('#notice')
  notice.textContent = message
  notice.classList.add('show')
  clearTimeout(toastTimeout)
  toastTimeout = setTimeout(() => notice.classList.remove('show'), 4500)
}
function seed() {
  return { ...seedOperations(today()), enterprise: seedEnterprise(), scenario: 'base', assumptions: {} }
}
function readState() {
  const stored = localStorage.getItem(storageKey)
  if (stored) return { ...seed(), ...JSON.parse(stored) }
  const initial = seed()
  localStorage.setItem(storageKey, JSON.stringify(initial))
  return initial
}
let state
let storageFault = false
try {
  state = readState()
} catch {
  state = seed()
  storageFault = true
  notify('Local storage could not be opened. Showing a read-only demo.')
}

function save(patch, original) {
  if (storageFault) {
    notify('Local storage is unavailable. Your changes could not be saved.')
    return false
  }
  try {
    const disk = JSON.parse(localStorage.getItem(storageKey) || '{}')
    for (const key of Object.keys(patch)) {
      if (key in disk && JSON.stringify(disk[key]) !== JSON.stringify(original[key])) {
        state = { ...state, ...disk }
        render()
        notify('This record group changed in another tab. Reopen it to edit the latest version.')
        return false
      }
    }
    const next = { ...state, ...disk, ...patch }
    localStorage.setItem(storageKey, JSON.stringify(next))
    state = next
  } catch {
    notify('Your browser could not save this change.')
    return false
  }
  render()
  return true
}
function context() {
  const original = state
  return { state: original, today: today(), save: patch => save(patch, original), notify }
}
const compactNames = { ledger: 'Ledger', forecast: 'Model', enterprise: 'Enterprise' }
nav.innerHTML = Object.entries(pages).map(([key, [label, glyph]]) =>
  '<a href="#' + key + '" aria-label="' + label + '">' + icon(glyph, 16) +
  '<span class="full-name">' + label + '</span><span class="compact-name">' + (compactNames[key] || label) + '</span></a>').join('')
document.querySelector('#brief-action').innerHTML = icon('file', 15) + 'Farm brief'
async function productionContext() {
  const date = today()
  try {
    const live = await readLedger('overview', { date })
    const ctx = context()
    return { ...ctx, live, state: { ...ctx.state, logs: live.logs } }
  } catch {
    return { ...context(), ledgerOffline: true }
  }
}
document.querySelector('#brief-action').onclick = async () => openBrief(await productionContext())

let renderVersion = 0
function render() {
  const version = ++renderVersion
  const [page, section] = location.hash.slice(1).split('/')
  const selected = page === 'operations' ? 'ledger' : page
  const key = Object.hasOwn(pages, selected) ? selected : 'overview'
  for (const link of nav.querySelectorAll('a')) {
    if (link.hash === '#' + key) link.setAttribute('aria-current', 'page')
    else link.removeAttribute('aria-current')
  }
  document.title = 'AgRen · ' + pages[key][0]
  const footerStatus = document.querySelector('#storage-status')
  if (key === 'ledger') footerStatus.textContent = 'Operating records · Farm ledger'
  else footerStatus.textContent = storageFault ? 'Read-only demo' : state.scaffoldImport ? 'Local workspace · Farm records imported' : 'Sample records · Saved on this device'
  main.className = 'view-' + key
  if (key === 'ledger') {
    renderLedger(main, context(), page === 'operations' ? 'records' : section)
  } else if (key === 'overview') {
    if (!main.querySelector('.hero')) main.innerHTML = '<p class="lg-loading" role="status">Opening farm overview…</p>'
    productionContext().then(ctx => {
      if (version !== renderVersion) return
      footerStatus.textContent = ctx.live ? 'Production · Farm ledger' : 'Offline · Browser planning records'
      renderOverview(main, ctx)
    })
  } else {
    pages[key][2](main, context())
  }
}
window.addEventListener('hashchange', () => {
  if (location.hash === '#content') return
  render()
  main.focus({ preventScroll: true })
  window.scrollTo(0, 0)
})
window.addEventListener('storage', event => {
  if (event.key === storageKey && !document.querySelector('dialog[open]')) {
    try { state = readState(); render() } catch { notify('The saved workspace could not be loaded.') }
  }
})
render()
