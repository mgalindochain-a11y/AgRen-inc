import { readLedger } from './ledger-api.js'
import { escape } from './record-form.js'
import { icon } from './ui.js'

const view = { project: 'valle-de-bravo', scenario: 'base' }
const sourceLabels = {
  actual: 'Registrado', decided: 'Decidido', investor: 'Resumen para inversionistas', plan: 'Modelo Excel',
  estimate: 'Estimado · confirmar', research: 'Investigación', pending: 'Pendiente',
}
const lineIcons = { layer_flock: ['egg', 'ochre'], batch_growout: ['bird', 'clay'], seasonal_output: ['sprout', 'sage'] }
const kindLabels = { existing: 'Aportado', movable: 'Movible', animals: 'Animales', fixed: 'Fijo al terreno', intangible: 'Intangible' }

const whole = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 0 })
const fine = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 2 })
const cents = new Intl.NumberFormat('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const months = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic']

function money(value, precise = false) {
  if (value == null) return '—'
  return (value < 0 ? '−$' : '$') + (precise ? cents : whole).format(Math.abs(value))
}
function thousands(value) {
  if (value == null) return '—'
  const rounded = Math.round(value / 1000)
  return (rounded < 0 ? '−$' : '$') + whole.format(Math.abs(rounded)) + 'k'
}
function signedThousands(value) {
  const rounded = Math.round(value / 1000)
  return rounded === 0 ? '$0k' : (rounded > 0 ? '+' : '') + thousands(value)
}
function measure(value, kind) {
  if (value == null) return '—'
  if (kind === 'months') return value.length ? value.map(m => months[m - 1]).join(', ') : 'Ninguno'
  if (kind === 'percent') return fine.format(value * 100) + '%'
  if (kind === 'money') return money(value, Math.abs(value) < 100 && value % 1 !== 0)
  return (Math.abs(value) < 10 ? fine : whole).format(value)
}
const shownUnit = (unit, kind) => kind === 'percent' ? unit.replace(/^%\s?\/?/, '') : kind === 'months' ? '' : unit
const badge = source => `<span class="bu-source bu-${escape(source)}">${escape(sourceLabels[source] || source)}</span>`
const note = text => text ? `<small>${escape(text)}</small>` : ''

function parameterRows(rows) {
  return rows.map(row => {
    const changed = JSON.stringify(row.value) !== JSON.stringify(row.base_value)
    return `<tr${row.value == null ? ' class="bu-missing"' : ''}><th scope="row">${escape(row.label)}${note(row.note)}</th>
      <td class="bu-value">${escape(measure(row.value, row.kind))} <span class="bu-unit">${escape(shownUnit(row.unit, row.kind))}</span>
        ${changed ? `<small class="bu-changed">Caso base ${escape(measure(row.base_value, row.kind))}</small>` : ''}</td>
      <td>${badge(row.source)}</td></tr>`
  }).join('')
}
function itemRows(items, valueOf = item => money(item.value), extra = () => '') {
  return items.map(item => `<tr${item.value === null ? ' class="bu-missing"' : ''}><th scope="row">${escape(item.item)}${note(item.note)}</th>
    ${extra(item)}<td class="bu-value">${escape(valueOf(item))}</td><td>${badge(item.source)}</td></tr>`).join('')
}
function table(headers, body, cls = '') {
  return `<div class="lg-table-wrap"><table class="lg-table ${cls}"><thead><tr>${headers.map(h => `<th scope="col">${escape(h)}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>`
}
function yearRow(label, values, cls = '') {
  return `<tr class="${cls}"><th scope="row">${escape(label)}</th>${values.map(v => `<td>${escape(thousands(v))}</td>`).join('')}</tr>`
}
const active = item => item.from && item.to ? `${item.from} a ${item.to}` : item.from ? `Desde ${item.from}` : item.to ? `Hasta ${item.to}` : 'Siempre'

function unitSummary(line) {
  if (line.template === 'layer_flock') {
    const hens = line.units.reduce((sum, unit) => sum + unit.hens, 0)
    return `${line.units.length} Egg Mobiles · ${whole.format(hens)} gallinas`
  }
  if (line.template === 'batch_growout') {
    const pens = line.units.reduce((sum, unit) => sum + unit.units, 0)
    const per = line.parameters.find(p => p.key === 'heads_per_unit')?.value
    return `${line.units.length} ${line.units.length === 1 ? 'grupo' : 'grupos'} · ${pens} ${pens === 1 ? 'lote' : 'corrales'} de ${per}`
  }
  return line.products.length ? line.products.map(p => p.name).join(', ') : 'Sin ventas proyectadas'
}
function unitList(line) {
  if (!line.units.length) return ''
  return `<ul class="bu-units">${line.units.map(unit => line.template === 'layer_flock'
    ? `<li><strong>${escape(unit.label)}</strong> · ${whole.format(unit.hens)} pollitas de ${unit.age_weeks} semanas · llegan el ${escape(unit.intake)}${unit.status ? ` · ${escape(unit.status)}` : ''}</li>`
    : `<li><strong>${escape(unit.label)}</strong> · primera entrada ${escape(unit.first_intake)}</li>`).join('')}</ul>`
}

function linePanel(line, years) {
  const [glyph, tint] = lineIcons[line.template] || ['chart', 'sage']
  const hasMoney = line.years.some(y => y.revenue || y.variable_costs)
  const margin = line.years.map(y => y.revenue ? Math.round(100 * y.contribution / y.revenue) + '%' : '—')
  const budget = yearRow('Ingresos', line.years.map(y => y.revenue), 'bu-total') +
    line.products.map(p => yearRow(p.name, p.years.map(y => y.revenue), 'bu-indent')).join('') +
    yearRow('Costos variables', line.years.map(y => -y.variable_costs), 'bu-total') +
    line.costs.map(c => yearRow(c.item, c.years.map(v => -v), 'bu-indent')).join('') +
    yearRow('Contribución', line.years.map(y => y.contribution), 'bu-total') +
    `<tr><th scope="row">Margen de contribución</th>${margin.map(m => `<td>${m}</td>`).join('')}</tr>`
  const products = line.product_inputs.map(p => `<tr><th scope="row">${escape(p.name)}${note(p.quantity_per_year.note)}</th>
    <td class="bu-value">${escape(measure(p.quantity_per_year.value))} <span class="bu-unit">${escape(p.unit)}</span></td>
    <td class="bu-value">${escape(money(p.price.value))}</td>
    <td>${escape(p.season.map((w, i) => w ? months[i] : '').filter(Boolean).join(', '))}</td><td>${badge(p.quantity_per_year.source)}</td></tr>`).join('')
  return `<section class="panel bu-unit" id="line-${escape(line.id)}">
    <header class="bu-unit-head"><i class="icon-tile ${tint}">${icon(glyph, 18)}</i>
      <div><p class="eyebrow">Línea de negocio · ${escape(line.template_label)}</p><h2 class="section-title">${escape(line.name)}</h2>
      <p class="bu-capacity">${escape(unitSummary(line))}</p></div></header>
    ${line.description ? `<p class="bu-description">${escape(line.description)}</p>` : ''}
    ${line.links.length ? `<ul class="bu-chips">${line.links.map(link => `<li>${escape(link)}</li>`).join('')}</ul>` : ''}
    ${unitList(line)}
    ${hasMoney ? `<h3 class="bu-subhead">Presupuesto de la línea</h3>${table(['', ...years.map(y => y.label)], budget, 'bu-years')}` : ''}
    ${line.parameters.length ? `<details class="bu-assumptions"><summary>Supuestos <span>${line.parameters.filter(p => p.source === 'estimate').length} estimados · ${line.parameters.filter(p => p.value == null).length} pendientes</span></summary>
      ${table(['Supuesto', 'Valor', 'Fuente'], parameterRows(line.parameters), 'bu-table')}</details>` : ''}
    ${products ? `<details class="bu-assumptions"><summary>Productos y temporada</summary>${table(['Producto', 'Por año', 'Precio', 'Temporada', 'Fuente'], products, 'bu-table')}</details>` : ''}
    ${line.direct_costs.length ? `<details class="bu-assumptions"><summary>Costos directos mensuales</summary>
      ${table(['Concepto', 'Vigencia', 'Por mes', 'Fuente'], itemRows(line.direct_costs, undefined, item => `<td>${escape(active(item))}</td>`), 'bu-table')}</details>` : ''}
    ${line.capex.length ? `<details class="bu-assumptions"><summary>Inversión <span>${escape(money(line.capex_total))}</span></summary>
      ${table(['Concepto', 'Mes', 'Monto', 'Fuente'], itemRows(line.capex, undefined, item => `<td>${escape(item.month)}</td>`), 'bu-table')}</details>` : ''}
  </section>`
}

function reconciliationPanel(result) {
  const rec = result.reconciliation
  if (!rec) return ''
  const labels = { revenue: 'Ingresos', variable_costs: 'Costos variables', fixed_costs: 'Costos fijos', ebitda: 'EBITDA',
    investment: 'Inversión y reposición', free_cash_flow: 'Flujo libre', cash_end: 'Caja final' }
  const years = rec.years[0]?.reported.map((_, i) => 'Año ' + (i + 1)) || []
  const body = rec.years.map(row => `<tr><th scope="row">${escape(labels[row.key] || row.key)}</th>${row.model.map((m, i) => {
    const gap = m - row.reported[i]
    const close = Math.abs(gap) <= Math.max(10000, Math.abs(row.reported[i]) * 0.02)
    return `<td><span class="bu-model">${escape(thousands(m))}</span><small class="${close ? 'bu-ok' : 'bu-off'}">${escape(thousands(row.reported[i]))} · ${escape(signedThousands(gap))}</small></td>`
  }).join('')}</tr>`).join('')
  const units = rec.lines.map(u => `<tr><th scope="row">${escape(u.line)} · año ${u.year}</th>
    <td><span class="bu-model">${escape(thousands(u.model.revenue))}</span><small>${escape(thousands(u.reported.revenue))} reportado</small></td>
    <td><span class="bu-model">${escape(thousands(u.model.contribution))}</span><small>${escape(thousands(u.reported.contribution))} reportado</small></td></tr>`).join('')
  return `<section class="panel lg-panel bu-recon"><header><h3>Modelo contra resumen para inversionistas</h3><span class="lg-note">${escape(rec.source)}</span></header>
    <p class="lg-note">Cada celda muestra el modelo, luego la cifra reportada y la diferencia. En verde si está dentro de 2% o $10k.</p>
    ${table(['', ...years], body, 'bu-years')}
    ${table(['Línea de negocio', 'Ingresos', 'Contribución'], units, 'bu-years')}
    ${rec.notes.length ? `<ul class="bu-notes">${rec.notes.map(n => `<li>${escape(n)}</li>`).join('')}</ul>` : ''}</section>`
}

function sharedPanel(result) {
  return `<section class="panel lg-panel"><header><h3>Costos fijos compartidos</h3><span class="lg-note">Por mes mientras están vigentes</span></header>
      ${table(['Concepto', 'Vigencia', 'Por mes', 'Fuente'], itemRows(result.fixed_costs, undefined, item => `<td>${escape(active(item))}</td>`), 'bu-table')}
      <h3 class="bu-subhead">Parámetros compartidos</h3>${table(['Parámetro', 'Valor', 'Fuente'], parameterRows(result.shared), 'bu-table')}
      <h3 class="bu-subhead">Inversión compartida</h3>${table(['Concepto', 'Mes', 'Monto', 'Fuente'], itemRows(result.capex, undefined, item => `<td>${escape(item.month)}</td>`), 'bu-table')}
      <p class="lg-note">Inversión total del plan, todas las líneas: ${escape(money(result.capex_total))}.</p></section>`
}

function assetsPanel(result) {
  if (!result.assets.length) return ''
  const bought = result.assets.filter(a => a.kind !== 'existing')
  const cost = bought.reduce((s, a) => s + (a.cost || 0), 0)
  const movable = bought.filter(a => a.kind === 'movable' || a.kind === 'animals').reduce((s, a) => s + (a.cost || 0), 0)
  const later = bought.reduce((s, a) => s + (a.value_year5 || 0), 0)
  return `<section class="panel lg-panel"><header><h3>Activos</h3><span class="lg-note">El terreno es rentado, así que casi todo lo que se compra se puede mover</span></header>
    ${table(['Activo', 'Tipo', 'Costo', 'Valor al año 5', 'Fuente'], result.assets.map(a => `<tr><th scope="row">${escape(a.item)}${note(a.note)}</th>
      <td>${escape(kindLabels[a.kind] || a.kind)}</td><td class="bu-value">${escape(money(a.cost))}</td><td class="bu-value">${escape(money(a.value_year5))}</td><td>${badge(a.source)}</td></tr>`).join(''), 'bu-table')}
    <p class="lg-note">Comprado: ${escape(money(cost))}, del cual ${cost ? Math.round(100 * movable / cost) : 0}% es equipo movible o animales. Valor estimado al año 5: ${escape(money(later))}.</p></section>`
}

function fundingPanel(result) {
  const f = result.funding
  if (!f.name) return ''
  const rows = [
    ['Tamaño de la ronda', `${money(f.round_min)} – ${money(f.round_max)}`],
    ['Precio por acción', money(f.price_per_share)],
    ['Instrumento', f.instrument],
    ['Aportación de fundadores', `${money(f.founders_contribution)} (${money(f.founders_in_kind)} en especie)`],
    ['Valor de la empresa después de la ronda', `${money(f.post_money_min)} – ${money(f.post_money_max)}`],
    ['Flujo libre acumulado más bajo', `${money(result.cash_low_point.amount)} en ${result.cash_low_point.period || '—'}`],
  ]
  return `<section class="panel lg-panel"><header><h3>${escape(f.name)}</h3>${badge(f.source)}</header>
    <dl class="bu-capital">${rows.map(([label, value]) => `<div><dt>${escape(label)}</dt><dd>${escape(value)}</dd></div>`).join('')}</dl></section>`
}

function projection(result) {
  const years = result.years
  return `<section class="panel lg-panel bu-projection"><header><h3>Proyección a ${years.length} años</h3>
      <span class="lg-note">El año 1 empieza en ${escape(result.project.start_month)} · ${escape(result.project.currency)} · antes de impuestos</span></header>
    ${table(['', ...years.map(y => y.label)],
      yearRow('Ingresos', years.map(y => y.revenue), 'bu-total') +
      result.lines.filter(l => l.years.some(y => y.revenue)).map(l => yearRow(l.name, l.years.map(y => y.revenue), 'bu-indent')).join('') +
      yearRow('Costos variables', years.map(y => -y.variable_costs)) +
      yearRow('Contribución', years.map(y => y.contribution), 'bu-total') +
      yearRow('Costos fijos', years.map(y => -y.fixed_costs)) +
      yearRow('EBITDA', years.map(y => y.ebitda), 'bu-total') +
      yearRow('Inversión y reposición', years.map(y => -y.investment)) +
      yearRow('Flujo libre', years.map(y => y.free_cash_flow), 'bu-total') +
      yearRow('Fondeo recibido', years.map(y => y.funding)) +
      yearRow('Caja final', years.map(y => y.cash_end), 'bu-total'), 'bu-years')}
  </section>`
}

function render(root, result) {
  const y2 = result.years[1] || result.years[0]
  const current = result.scenarios.find(s => s.id === result.scenario)
  const effect = result.effect_vs_base
  root.innerHTML = `<section class="bu-page">
    <header class="lg-heading"><div><p class="eyebrow">AgRen · Modelo del proyecto</p><h1 class="page-heading">Unidades de negocio</h1></div>
      <div class="segmented bu-scenarios" role="group" aria-label="Escenario">${result.scenarios.map(s =>
        `<button type="button" data-scenario="${escape(s.id)}" aria-pressed="${s.id === result.scenario}" title="${escape(s.description)}">${escape(s.label)}</button>`).join('')}</div></header>
    <div class="bu-intro"><div><h2 class="section-title">${escape(result.project.name)}</h2>
      <p>${escape(result.project.description)}</p></div><p class="bu-status">${escape(result.project.status)}<br><span>${escape(current?.description || '')}</span></p></div>
    ${effect ? `<p class="panel bu-effect">Efecto en el EBITDA del año 2: <strong>${escape(signedThousands(effect[1]))}</strong> al año en el modelo${current.reported_effect != null ? ` · resumen para inversionistas: <strong>${escape(signedThousands(current.reported_effect))}</strong>` : ''}.</p>` : ''}
    <dl class="lg-stats">
      <div><dt>Ingresos · ${escape(y2.label)}</dt><dd>${thousands(y2.revenue)}</dd><small>Primer año completo</small></div>
      <div><dt>Contribución</dt><dd>${thousands(y2.contribution)}</dd><small>${Math.round(100 * y2.contribution / y2.revenue)}% de los ingresos</small></div>
      <div><dt>Costos fijos</dt><dd>${thousands(y2.fixed_costs)}</dd><small>Sobre todo nómina con prestaciones</small></div>
      <div><dt>EBITDA</dt><dd>${thousands(y2.ebitda)}</dd><small>${Math.round(100 * y2.ebitda / y2.revenue)}% de margen</small></div>
      <div><dt>Inversión</dt><dd>${thousands(result.capex_total)}</dd><small>Inversión inicial</small></div>
    </dl>
    ${reconciliationPanel(result)}
    ${result.missing.length ? `<section class="panel lg-panel bu-todo"><header><h3>${result.missing.length} supuestos pendientes</h3>
      <span class="lg-note">Cuentan como cero hasta que se llenen</span></header><ul>${result.missing.map(m =>
        `<li><strong>${escape(m.where)}</strong> · ${escape(m.label)}${m.note ? ` <span>— ${escape(m.note)}</span>` : ''}</li>`).join('')}</ul></section>` : ''}
    <h2 class="bu-group-title">Líneas de negocio</h2>
    ${result.lines.map(line => linePanel(line, result.years)).join('')}
    <h2 class="bu-group-title">Nivel granja</h2>
    ${projection(result)}
    ${sharedPanel(result)}
    ${assetsPanel(result)}
    ${fundingPanel(result)}
    <p class="bu-footer">Corrida ${escape(result.hash.slice(0, 12))} · ${escape(result.engine)} · projects/${escape(result.project.id)}.json. La misma definición y el mismo escenario siempre dan esta corrida.</p>
  </section>`
  root.querySelectorAll('[data-scenario]').forEach(button => button.onclick = () => {
    view.scenario = button.dataset.scenario
    renderUnits(root)
  })
}

export async function renderUnits(root) {
  const [, id] = location.hash.slice(1).split('/')
  if (id && id !== view.project) Object.assign(view, { project: id, scenario: 'base' })
  if (!root.querySelector('.bu-page')) root.innerHTML = '<p class="lg-loading" role="status">Corriendo el modelo del proyecto…</p>'
  try {
    const result = await readLedger('project', { id: view.project, scenario: view.scenario })
    if (root.isConnected) render(root, result)
  } catch (error) {
    root.innerHTML = `<section class="panel lg-panel lg-failure"><h2>No se pudo correr el modelo del proyecto</h2><p role="alert">${escape(error.message)}</p></section>`
  }
}
