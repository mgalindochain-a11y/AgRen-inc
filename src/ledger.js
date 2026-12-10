import { icon } from './ui.js'

// The default Streamlit page lives at the ledger root. Other paths match
// app.py's st.Page filenames, including when Streamlit uses a URL prefix.
const workflows = [
  ['Production', [['', 'Daily flock log'], ['tablero', 'Actuals vs. plan'], ['huertas', 'Crop beds']]],
  ['Business', [['ventas', 'Sales & subscriptions'], ['caja', 'Cash & runway'], ['reporte', 'Monthly report']]],
  ['Planning', [['ajustes', 'Plan & settings'], ['planeacion', 'Export to planner']]],
]
let selectedPath = ''

function ledgerBase() {
  const configured = import.meta.env.VITE_LEDGER_URL?.trim()
  if (!configured) {
    const host = window.location.hostname
    if (!['localhost', '127.0.0.1', '[::1]'].includes(host)) return null
    return new URL('http://' + (host === '[::1]' ? 'localhost' : host) + ':8517/')
  }
  try {
    const url = new URL(configured, window.location.origin)
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null
    url.search = ''
    url.hash = ''
    if (!url.pathname.endsWith('/')) url.pathname += '/'
    return url
  } catch {
    return null
  }
}

export function renderLedger(root) {
  // Keep the active ledger session and its unfinished form when an unrelated
  // workspace update (e.g. another tab saving planning assumptions) rerenders.
  if (root.querySelector('.ledger-page')) return
  const base = ledgerBase()
  root.innerHTML = `<section class="ledger-page">
    <header class="ledger-heading"><h1 class="page-heading">Farm ledger</h1>
    <p>Production, sales and cash entries save to the farm’s operating database.</p></header>
    <section class="panel ledger-panel" aria-label="Operating ledger"></section></section>`
  const panel = root.querySelector('.ledger-panel')
  if (!base) {
    panel.innerHTML = `<div class="ledger-setup"><h2 class="section-title">Connect the operating ledger</h2>
      <p>Set <code>VITE_LEDGER_URL</code> to the Streamlit address when building this workspace, or run both apps locally with <code>npm start</code>.</p>
      <a href="#operations">Import a saved farm snapshot ${icon('arrowRight', 14)}</a></div>`
    return
  }
  panel.innerHTML = `<div class="ledger-toolbar"><label for="ledger-workflow">Workflow</label>
    <select id="ledger-workflow"></select>
    <a class="secondary-btn ledger-open" target="_blank" rel="noopener noreferrer">Open full page ${icon('arrowUp', 15)}</a></div>
    <iframe class="ledger-frame" title="Farm operating ledger"></iframe>`
  const picker = panel.querySelector('select')
  for (const [group, items] of workflows) {
    const choices = document.createElement('optgroup')
    choices.label = group
    for (const [path, name] of items) choices.append(new Option(name, path))
    picker.append(choices)
  }
  const frame = panel.querySelector('iframe')
  const direct = panel.querySelector('.ledger-open')
  function showWorkflow() {
    selectedPath = picker.value
    const label = picker.selectedOptions[0].text
    const page = new URL(selectedPath, base)
    direct.href = page.href
    direct.setAttribute('aria-label', 'Open ' + label + ' in a new tab')
    frame.title = 'Farm ledger · ' + label
    page.searchParams.set('embed', 'true')
    frame.src = page.href
  }
  picker.value = selectedPath
  picker.addEventListener('change', showWorkflow)
  showWorkflow()
}
