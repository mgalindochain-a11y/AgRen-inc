import { renderContacts, seedOperations } from './operations.js'
import { renderForecast } from './forecast.js'
import { renderOverview } from './overview.js'
import { renderLedger } from './ledger.js'
import { renderUnits } from './units.js'
import { renderSetup } from './setup.js'
import { renderOperator } from './operator.js'
import { seedEnterprise, renderEnterprise } from './enterprise.js'
import { openBrief } from './brief.js'
import { icon } from './ui.js'
import { readLedger } from './ledger-api.js'

const storageKey = 'agren.workspace.v1'
const today = () => new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
const pages = {
  overview: ['Panorama', 'overview', renderOverview],
  ledger: ['Bitácora', 'ledger', renderLedger],
  units: ['Unidades de negocio', 'units', renderUnits],
  setup: ['Configuración', 'setup', renderSetup],
  operator: ['Operador', 'operations', renderOperator],
  forecast: ['Modelo financiero', 'forecast', renderForecast],
  contacts: ['Contactos', 'users', renderContacts],
  enterprise: ['Plan empresarial', 'briefcase', renderEnterprise],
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
  notify('No se pudo abrir el almacenamiento local. Se muestra una demostración de solo lectura.')
}

function save(patch, original) {
  if (storageFault) {
    notify('El almacenamiento local no está disponible. No se pudieron guardar tus cambios.')
    return false
  }
  try {
    const disk = JSON.parse(localStorage.getItem(storageKey) || '{}')
    for (const key of Object.keys(patch)) {
      if (key in disk && JSON.stringify(disk[key]) !== JSON.stringify(original[key])) {
        state = { ...state, ...disk }
        render()
        notify('Este grupo de registros cambió en otra pestaña. Vuelve a abrirlo para editar la versión más reciente.')
        return false
      }
    }
    const next = { ...state, ...disk, ...patch }
    localStorage.setItem(storageKey, JSON.stringify(next))
    state = next
  } catch {
    notify('Tu navegador no pudo guardar este cambio.')
    return false
  }
  render()
  return true
}
function context() {
  const original = state
  return { state: original, today: today(), save: patch => save(patch, original), notify }
}
const compactNames = { ledger: 'Bitácora', units: 'Unidades', setup: 'Configuración', forecast: 'Modelo', enterprise: 'Empresa' }
nav.innerHTML = Object.entries(pages).map(([key, [label, glyph]]) =>
  '<a href="#' + key + '" aria-label="' + label + '">' + icon(glyph, 16) +
  '<span class="full-name">' + label + '</span><span class="compact-name">' + (compactNames[key] || label) + '</span></a>').join('')
document.querySelector('#brief-action').innerHTML = icon('file', 15) + 'Ficha de la granja'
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
  if (key === 'ledger') footerStatus.textContent = 'Registros operativos · Bitácora'
  else if (key === 'units') footerStatus.textContent = 'Modelo del proyecto · Supuestos con fuente'
  else if (key === 'setup') footerStatus.textContent = 'Portal del dueño · Configuración del proyecto'
  else if (key === 'operator') footerStatus.textContent = 'Portal del operador · Captura diaria'
  else footerStatus.textContent = storageFault ? 'Demostración de solo lectura' : state.scaffoldImport ? 'Espacio local · Registros de la granja importados' : 'Datos de ejemplo · Guardados en este dispositivo'
  main.className = 'view-' + key
  if (key === 'ledger') {
    renderLedger(main, context(), page === 'operations' ? 'records' : section)
  } else if (key === 'overview') {
    if (!main.querySelector('.hero')) main.innerHTML = '<p class="lg-loading" role="status">Abriendo el panorama de la granja…</p>'
    productionContext().then(ctx => {
      if (version !== renderVersion) return
      footerStatus.textContent = ctx.live ? 'Producción · Bitácora' : 'Sin conexión · Registros de planeación del navegador'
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
    try { state = readState(); render() } catch { notify('No se pudo cargar el espacio de trabajo guardado.') }
  }
})
render()
