// Owner setup portal: the farm's owner defines the project once (farm, site,
// business lines, costs, capital) and the operator, buyer and investor portals
// are fed from it. Every edit re-runs the project model before it is saved.
import { readLedger, writeLedger } from './ledger-api.js'
import { escape, openForm } from './record-form.js'
import { icon } from './ui.js'

const monthNames = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']
const sourceLabels = {
  actual: 'Registrado', decided: 'Decidido', investor: 'Resumen para inversionistas', plan: 'Modelo Excel',
  estimate: 'Estimado', research: 'Investigación', pending: 'Pendiente',
}
const tenureLabels = { rented: 'Rentado', owned: 'Propio', 'lease-to-own': 'Renta con opción a compra', other: 'Otro' }
const kindLabels = { existing: 'Aportado', movable: 'Movible', animals: 'Animales', fixed: 'Fijo al terreno', intangible: 'Intangible' }
const DEFAULT_CURVES = {
  lay: [[0, 0], [16, 0], [18, 0.15], [20, 0.5], [22, 0.8], [24, 1], [65, 0.9], [85, 0.75]],
  feed: [[0, 0.65], [16, 0.8], [18, 1]],
}
const steps = [['farm', 'Granja'], ['site', 'Terreno y zonas'], ['shared', 'Insumos compartidos'], ['lines', 'Líneas de negocio'],
  ['costs', 'Costos fijos'], ['capital', 'Inversión y activos'], ['funding', 'Fondeo'], ['portals', 'Portales']]

const whole = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 0 })
const thousands = value => value == null ? '—' : (Math.round(value / 1000) < 0 ? '−$' : '$') + whole.format(Math.abs(Math.round(value / 1000))) + 'k'
const money = value => value == null ? '—' : (value < 0 ? '−$' : '$') + new Intl.NumberFormat('es-MX', { maximumFractionDigits: 2 }).format(Math.abs(value))

const state = {
  id: 'valle-de-bravo', definition: null, revision: '', schema: null, projects: [], result: null,
  error: '', dirty: false, checking: false, notice: '', open: new Set(), runs: 0,
}
let previewTimer

// ---------------------------------------------------------------- paths

const at = (object, path) => path.split('.').reduce((node, key) => node?.[key], object)
function put(object, path, value) {
  const keys = path.split('.')
  const last = keys.pop()
  const parent = keys.reduce((node, key, i) => {
    if (node[key] == null) node[key] = /^\d+$/.test(keys[i + 1] ?? last) ? [] : {}
    return node[key]
  }, object)
  parent[last] = value
}
function removeAt(object, path) {
  const keys = path.split('.')
  const index = Number(keys.pop())
  at(object, keys.join('.')).splice(index, 1)
}

// ---------------------------------------------------------------- controls

function control(path, value, type, label, choices = []) {
  const common = `data-path="${escape(path)}" data-type="${type}" aria-label="${escape(label)}"`
  if (type === 'source') {
    return `<select ${common}>${state.schema.sources.map(s => `<option value="${s}" ${s === value ? 'selected' : ''}>${escape(sourceLabels[s] || s)}</option>`).join('')}</select>`
  }
  if (type === 'select') {
    return `<select ${common}>${choices.map(([v, l]) => `<option value="${escape(v)}" ${String(v) === String(value ?? '') ? 'selected' : ''}>${escape(l)}</option>`).join('')}</select>`
  }
  if (type === 'months' || type === 'season') {
    const list = value || []
    return `<fieldset class="su-chips" data-group="${escape(path)}" data-type="${type}"><legend class="visually-hidden">${escape(label)}</legend>${monthNames.map((name, i) => {
      const on = type === 'months' ? list.includes(i + 1) : Boolean(list[i])
      return `<label><input type="checkbox" data-chip="${i}" ${on ? 'checked' : ''} aria-label="${name}"><span aria-hidden="true">${name[0]}</span></label>`
    }).join('')}</fieldset>`
  }
  if (type === 'textarea') return `<textarea ${common} rows="2">${escape(value ?? '')}</textarea>`
  if (type === 'lines') return `<textarea ${common} rows="2">${escape((value || []).join('\n'))}</textarea>`
  if (type === 'percent') {
    const shown = value == null ? '' : +(value * 100).toFixed(4)
    return `<span class="su-suffix"><input type="number" step="any" min="0" max="100" inputmode="decimal" ${common} value="${shown}"><i>%</i></span>`
  }
  if (type === 'number' || type === 'int' || type === 'signed') {
    const min = type === 'signed' ? '' : 'min="0"'
    return `<input type="number" step="${type === 'number' ? 'any' : '1'}" ${min} inputmode="decimal" ${common} value="${escape(value ?? '')}">`
  }
  const inputType = { month: 'month', date: 'date' }[type] || 'text'
  return `<input type="${inputType}" ${common} value="${escape(value ?? '')}">`
}
const field = (path, label, type = 'text', choices, hint = '') =>
  `<label class="su-field"><span>${escape(label)}</span>${control(path, at(state.definition, path), type, label, choices)}${hint ? `<small>${escape(hint)}</small>` : ''}</label>`

function table(path, columns, kind, addLabel) {
  const list = at(state.definition, path) || []
  const head = columns.map(c => `<th scope="col">${escape(c.label)}</th>`).join('') + '<th scope="col"><span class="visually-hidden">Quitar</span></th>'
  const body = list.map((row, i) => `<tr>${columns.map(c =>
    `<td class="su-${c.type}">${control(`${path}.${i}.${c.key}`, at(row, c.key), c.type, `${c.label}, fila ${i + 1}`, c.choices)}</td>`).join('')}
    <td><button type="button" class="su-remove" data-remove="${escape(path)}.${i}" aria-label="Quitar fila ${i + 1}">×</button></td></tr>`).join('')
  return `<div class="lg-table-wrap"><table class="lg-table su-table"><thead><tr>${head}</tr></thead>
    <tbody>${body || `<tr><td colspan="${columns.length + 1}" class="su-empty">Nada todavía.</td></tr>`}</tbody></table></div>
    <button type="button" class="secondary-btn su-add" data-add="${escape(path)}" data-kind="${kind}">${icon('plus', 14)} ${escape(addLabel)}</button>`
}

function entryTable(path, schema) {
  const rows = Object.entries(schema).map(([key, spec]) => {
    const base = `${path}.${key}`
    const entry = at(state.definition, base) || {}
    const type = spec.kind === 'percent' ? 'percent' : spec.kind === 'months' ? 'months' : 'number'
    const unit = spec.kind === 'percent' ? spec.unit.replace(/^%\s?/, '') : spec.kind === 'months' ? '' : spec.unit
    return `<tr class="${entry.value == null ? 'su-pending' : ''}"><th scope="row">${escape(spec.label)}${unit ? `<small>${escape(unit)}</small>` : ''}</th>
      <td class="su-${type}">${control(base + '.value', entry.value, type, spec.label)}</td>
      <td class="su-source">${control(base + '.source', entry.source, 'source', spec.label + ', fuente')}</td>
      <td class="su-note">${control(base + '.note', entry.note, 'text', spec.label + ', nota')}</td></tr>`
  }).join('')
  return `<div class="lg-table-wrap"><table class="lg-table su-table su-entries"><thead><tr><th scope="col">Supuesto</th><th scope="col">Valor</th><th scope="col">Fuente</th><th scope="col">Nota</th></tr></thead><tbody>${rows}</tbody></table></div>`
}

// ---------------------------------------------------------------- new rows

function newRow(kind, path) {
  const d = state.definition
  const start = d.start_month || new Date().toISOString().slice(0, 7)
  const count = (at(d, path) || []).length + 1
  const pending = { value: null, source: 'pending', note: '' }
  return {
    zone: { name: `Zona ${count}`, area_m2: null, use: '', line: '' },
    cohort: { label: `Módulo ${count}`, hens: 400, intake: start + '-01', age_weeks: 12, first_restock_shift: 0 },
    group: { label: `Grupo ${count}`, units: 1, first_intake: start + '-01' },
    product: { name: 'Producto nuevo', unit: 'pieza', season: Array(12).fill(1), quantity_per_year: { ...pending },
      price: { ...pending }, variable_cost_per_unit: { value: 0, source: 'estimate' } },
    capex: { item: 'Concepto nuevo', value: null, source: 'pending', month: start, note: '' },
    cost: { item: 'Costo nuevo', value: null, source: 'pending', note: '' },
    asset: { item: 'Activo nuevo', kind: 'movable', cost: null, value_year5: null, source: 'estimate', note: '' },
    cash: { item: 'Aportación de capital', value: null, month: start, source: 'decided' },
  }[kind]
}

function newLine(template) {
  const d = state.definition
  const spec = state.schema.templates[template]
  const ids = new Set(d.lines.map(l => l.id))
  const stem = { layer_flock: 'flock', batch_growout: 'batch', seasonal_output: 'seasonal' }[template]
  let n = 1
  while (ids.has(`${stem}-${n}`)) n++
  const line = {
    id: `${stem}-${n}`, name: { layer_flock: 'Parvada nueva', batch_growout: 'Línea de engorda nueva', seasonal_output: 'Línea de temporada nueva' }[template],
    template, description: '', links: [],
    parameters: Object.fromEntries(Object.entries(spec.parameters).map(([key, p]) =>
      [key, p.kind === 'months' ? { value: [], source: 'decided', note: '' } : { value: null, source: 'pending', note: '' }])),
    capex: [], direct_costs: [],
    resources: { land_m2: { value: null, source: 'pending', note: '' }, labour_hours_week: { value: null, source: 'pending', note: '' } },
  }
  if (template === 'layer_flock') Object.assign(line, { curves: structuredClone(DEFAULT_CURVES), cohorts: [newRow('cohort', 'none')] })
  if (template === 'batch_growout') Object.assign(line, { product: 'Carne', groups: [newRow('group', 'none')] })
  if (template === 'seasonal_output') Object.assign(line, { products: [] })
  return line
}

// ---------------------------------------------------------------- form

function lineCard(line, i) {
  const p = `lines.${i}`
  const template = state.schema.templates[line.template]
  const lineResult = state.result?.lines?.find(l => l.id === line.id)
  const y2 = lineResult?.years?.[1] || lineResult?.years?.[0]
  const units = line.template === 'layer_flock'
    ? `<h4>Egg Mobiles o módulos</h4>${table(`${p}.cohorts`, [
        { key: 'label', label: 'Módulo', type: 'text' }, { key: 'hens', label: 'Gallinas', type: 'int' },
        { key: 'intake', label: 'Llegada', type: 'date' }, { key: 'age_weeks', label: 'Edad al llegar (semanas)', type: 'number' },
        { key: 'first_restock_shift', label: 'Ajuste de la 1.ª reposición (meses)', type: 'signed' }], 'cohort', 'Agregar módulo')}
      <p class="su-hint">Las curvas de postura y alimento por edad usan el perfil estándar de gallina de pastoreo.</p>`
    : line.template === 'batch_growout'
      ? `<h4>Corrales o lotes</h4><div class="su-grid">${field(`${p}.product`, 'Producto que se vende')}</div>${table(`${p}.groups`, [
          { key: 'label', label: 'Grupo', type: 'text' }, { key: 'units', label: 'Corrales o lotes', type: 'int' },
          { key: 'first_intake', label: 'Primera entrada', type: 'date' }], 'group', 'Agregar grupo')}`
      : `<h4>Productos y temporada</h4><div class="su-grid">${field(`${p}.starts`, 'Inicio de ventas', 'month', null, 'Déjalo vacío para empezar con el proyecto.')}</div>${table(`${p}.products`, [
          { key: 'name', label: 'Producto', type: 'text' }, { key: 'unit', label: 'Unidad', type: 'text' },
          { key: 'quantity_per_year.value', label: 'Por año', type: 'number' }, { key: 'price.value', label: 'Precio (MXN)', type: 'number' },
          { key: 'variable_cost_per_unit.value', label: 'Costo por unidad (MXN)', type: 'number' },
          { key: 'season', label: 'Meses de venta', type: 'season' }, { key: 'quantity_per_year.source', label: 'Fuente', type: 'source' }], 'product', 'Agregar producto')}`
  return `<details class="panel su-line" data-line="${escape(line.id)}" ${state.open.has(line.id) ? 'open' : ''}>
    <summary><span class="su-line-title"><strong>${escape(line.name || 'Línea sin nombre')}</strong><small>${escape(template.label)} · ${escape(line.id)}</small></span>
      <span class="su-line-figures">${y2 ? `${thousands(y2.revenue)} ingresos · ${thousands(y2.contribution)} contribución <small>${escape(y2.label)}</small>` : ''}</span></summary>
    <div class="su-line-body">
      <div class="su-grid">${field(`${p}.name`, 'Nombre')}${field(`${p}.description`, 'Qué hace', 'textarea')}
        ${field(`${p}.links`, 'Relación con otras líneas', 'lines', null, 'Una por renglón, p. ej. “El estiércol abona las camas”.')}</div>
      ${units}
      ${Object.keys(template.parameters).length ? `<h4>Supuestos</h4>${entryTable(`${p}.parameters`, template.parameters)}` : ''}
      <h4>Costos directos mensuales</h4>${table(`${p}.direct_costs`, [
        { key: 'item', label: 'Concepto', type: 'text' }, { key: 'from', label: 'Desde', type: 'month' }, { key: 'to', label: 'Hasta', type: 'month' },
        { key: 'value', label: 'Por mes (MXN)', type: 'number' }, { key: 'source', label: 'Fuente', type: 'source' }], 'cost', 'Agregar costo directo')}
      <h4>Inversión (capex)</h4>${table(`${p}.capex`, [
        { key: 'item', label: 'Concepto', type: 'text' }, { key: 'month', label: 'Mes', type: 'month' },
        { key: 'value', label: 'Monto (MXN)', type: 'number' }, { key: 'source', label: 'Fuente', type: 'source' }], 'capex', 'Agregar inversión')}
      <h4>Recursos que usa</h4><p class="su-hint">El terreno y la mano de obra por línea son lo que el optimizador de la granja va a balancear.</p>
      ${entryTable(`${p}.resources`, { land_m2: { label: 'Terreno', unit: 'm²', kind: 'number' }, labour_hours_week: { label: 'Mano de obra', unit: 'horas/semana', kind: 'number' } })}
      <div class="su-line-actions"><button type="button" class="secondary-btn su-danger" data-remove-line="${i}">Quitar ${escape(line.name || 'línea')}</button></div>
    </div></details>`
}

function formHtml() {
  const d = state.definition
  const lineChoices = [['', '—'], ...d.lines.map(l => [l.id, l.name])]
  const zoned = (d.site?.zones || []).reduce((sum, z) => sum + (z.area_m2 || 0), 0)
  return `
    <section class="panel lg-panel su-section" id="su-farm"><header><h3>1 · Granja</h3><span class="lg-note">Quién y cuándo</span></header>
      <div class="su-grid">${field('name', 'Nombre del proyecto')}${field('status', 'Estatus')}
        ${field('start_month', 'Primer mes del plan', 'month')}${field('horizon_months', 'Meses proyectados', 'int')}
        ${field('fiscal_year_start_month', 'Inicio del año fiscal', 'select', monthNames.map((m, i) => [i + 1, m]))}
        ${field('currency', 'Moneda', 'select', [['MXN', 'MXN · Peso mexicano']])}</div>
      <div class="su-grid su-wide">${field('description', 'Descripción breve', 'textarea')}</div></section>

    <section class="panel lg-panel su-section" id="su-site"><header><h3>2 · Terreno y zonas</h3><span class="lg-note">${d.site?.area_m2 ? `${whole.format(zoned)} de ${whole.format(d.site.area_m2)} m² con zona asignada` : 'Terreno y zonas'}</span></header>
      <div class="su-grid">${field('site.location', 'Ubicación')}${field('site.area_m2', 'Superficie total (m²)', 'number')}
        ${field('site.tenure', 'Tenencia del terreno', 'select', state.schema.tenures.map(t => [t, tenureLabels[t] || t]))}${field('site.lease_years', 'Plazo de renta (años)', 'number')}</div>
      <h4>Zonas</h4><p class="su-hint">Potreros, camas, construcciones. Ligar una zona a una línea le dice al operador dónde trabaja cada línea.</p>
      ${table('site.zones', [{ key: 'name', label: 'Zona', type: 'text' }, { key: 'area_m2', label: 'Superficie (m²)', type: 'number' },
        { key: 'use', label: 'Uso', type: 'text' }, { key: 'line', label: 'Línea de negocio', type: 'select', choices: lineChoices }], 'zone', 'Agregar zona')}</section>

    <section class="panel lg-panel su-section" id="su-shared"><header><h3>3 · Insumos compartidos</h3><span class="lg-note">Los usan todas las líneas</span></header>
      ${entryTable('parameters', state.schema.shared)}</section>

    <section class="su-section" id="su-lines"><header class="su-lines-head"><h3>4 · Líneas de negocio</h3>
      <div class="su-add-line">${Object.entries(state.schema.templates).map(([key, t]) =>
        `<button type="button" class="secondary-btn" data-add-line="${key}">${icon('plus', 14)} ${escape(t.label)}</button>`).join('')}</div></header>
      ${d.lines.length ? d.lines.map(lineCard).join('') : '<p class="panel su-empty-panel">Todavía no hay líneas de negocio. Agrega una parvada de postura, una línea de engorda o una línea de temporada.</p>'}</section>

    <section class="panel lg-panel su-section" id="su-costs"><header><h3>5 · Costos fijos compartidos</h3><span class="lg-note">Por mes mientras están vigentes</span></header>
      ${table('fixed_costs', [{ key: 'item', label: 'Concepto', type: 'text' }, { key: 'from', label: 'Desde', type: 'month' }, { key: 'to', label: 'Hasta', type: 'month' },
        { key: 'value', label: 'Por mes (MXN)', type: 'number' }, { key: 'source', label: 'Fuente', type: 'source' }], 'cost', 'Agregar costo fijo')}</section>

    <section class="panel lg-panel su-section" id="su-capital"><header><h3>6 · Inversión y activos</h3><span class="lg-note">La inversión de cada línea se define dentro de la línea</span></header>
      <h4>Inversión compartida</h4>${table('capex', [{ key: 'item', label: 'Concepto', type: 'text' }, { key: 'month', label: 'Mes', type: 'month' },
        { key: 'value', label: 'Monto (MXN)', type: 'number' }, { key: 'source', label: 'Fuente', type: 'source' }], 'capex', 'Agregar inversión')}
      <h4>Activos</h4><p class="su-hint">Lo que ya existe o se va a comprar, y cuánto vale después. Los inversionistas ven esta lista.</p>
      ${table('assets', [{ key: 'item', label: 'Activo', type: 'text' }, { key: 'kind', label: 'Tipo', type: 'select', choices: Object.entries(kindLabels) },
        { key: 'cost', label: 'Costo (MXN)', type: 'number' }, { key: 'value_year5', label: 'Valor al año 5', type: 'number' },
        { key: 'source', label: 'Fuente', type: 'source' }], 'asset', 'Agregar activo')}</section>

    <section class="panel lg-panel su-section" id="su-funding"><header><h3>7 · Fondeo</h3><span class="lg-note">Solo términos agregados: sin nombres de inversionistas</span></header>
      <div class="su-grid">${field('funding.name', 'Ronda')}${field('funding.instrument', 'Instrumento')}
        ${field('funding.round_min', 'Mínimo de la ronda (MXN)', 'number')}${field('funding.round_max', 'Máximo de la ronda (MXN)', 'number')}
        ${field('funding.price_per_share', 'Precio por acción (MXN)', 'number')}${field('funding.founders_contribution', 'Aportación de fundadores (MXN)', 'number')}</div>
      <h4>Capital recibido</h4>${table('funding.cash_in', [{ key: 'item', label: 'Concepto', type: 'text' }, { key: 'month', label: 'Mes', type: 'month' },
        { key: 'value', label: 'Monto (MXN)', type: 'number' }], 'cash', 'Agregar aportación')}</section>`
}

// ---------------------------------------------------------------- portals and summary

function perMonth(quantity) {
  return quantity >= 10 ? `~${whole.format(quantity / 12)} al mes` : `${+quantity.toFixed(1)} al año`
}

function portalsHtml() {
  const d = state.definition
  const r = state.result
  const operator = []
  const buyer = []
  for (const line of d.lines) {
    const out = r?.lines?.find(l => l.id === line.id)
    const sold = name => out?.products.find(p => p.name === name)?.years?.[1]?.quantity ?? 0
    if (line.template === 'layer_flock') {
      for (const c of line.cohorts || []) operator.push(`<strong>${escape(c.label)}</strong> · recolección de huevo con hora, rechazos, muertes, alimento`)
      const v = key => line.parameters[key]?.value
      buyer.push(`<strong>Huevo · membresía</strong> · ${money(v('price_membership'))}/huevo (${money((v('price_membership') || 0) * 12)} la docena) · ${perMonth(sold('Huevo · membresía'))}`)
      buyer.push(`<strong>Huevo · mayoreo</strong> · ${money(v('price_wholesale'))}/huevo · ${perMonth(sold('Huevo · mayoreo'))}`)
      if (v('spent_hen_price')) buyer.push(`<strong>Gallinas de desecho</strong> · ${money(v('spent_hen_price'))} c/u · en cada reposición`)
    } else if (line.template === 'batch_growout') {
      for (const g of line.groups || []) operator.push(`<strong>${escape(line.name)} · ${escape(g.label)}</strong> · entradas, muertes, alimento, peso de venta`)
      const v = key => line.parameters[key]?.value
      buyer.push(`<strong>${escape(line.product || line.name)}</strong> · ${money(v('price_per_kg'))}/kg · ${perMonth(sold(line.product || 'Carne'))}`)
    } else if (line.products?.length) {
      operator.push(`<strong>${escape(line.name)}</strong> · cosechas y ventas de ${escape(line.products.map(p => p.name).join(', '))}`)
      for (const p of line.products) buyer.push(`<strong>${escape(p.name)}</strong> · ${money(p.price?.value)} por ${escape(p.unit || 'pieza')} · ${perMonth(sold(p.name))}`)
    } else {
      operator.push(`<strong>${escape(line.name)}</strong> · actividades e insumos (sin ventas planeadas)`)
    }
  }
  const zones = d.site?.zones || []
  if (zones.length) operator.push(`<strong>Tareas del día</strong> · por zona: ${escape(zones.map(z => z.name).join(', '))}`)
  operator.push(`<strong>Gastos</strong> · ${d.fixed_costs.length} categorías compartidas más los costos de cada línea`)
  const y2 = r?.years?.[1] || r?.years?.[0]
  const investor = r ? [
    `<strong>Plan contra el que se compara</strong> · corrida ${escape(r.hash.slice(0, 10))}${state.dirty ? ' (sin guardar)' : ''}`,
    `<strong>${escape(y2.label)}</strong> · ingresos ${thousands(y2.revenue)}, EBITDA ${thousands(y2.ebitda)}`,
    `<strong>Inversión</strong> · ${thousands(r.capex_total)} · caja acumulada más baja ${thousands(r.cash_low_point.amount)}`,
    `<strong>Cada mes, real contra plan</strong> · ${escape(d.lines.filter(l => l.template !== 'seasonal_output' || l.products?.length).map(l => l.name).join(', ') || 'todavía sin líneas')}`,
    `<strong>Activos</strong> · ${(d.assets || []).length} en la lista`,
  ] : ['Corrige la configuración para ver el plan.']
  const column = (title, glyph, items, note) => `<div class="su-portal"><h4>${icon(glyph, 16)} ${title}</h4><ul>${items.map(i => `<li>${i}</li>`).join('')}</ul><p class="su-hint">${note}</p></div>`
  return `<section class="panel lg-panel su-section" id="su-portals"><header><h3>8 · Qué recibe cada portal</h3><span class="lg-note">Sale de esta configuración</span></header>
    <div class="su-portals">
      ${column('Operador', 'operations', operator, 'Lo que el equipo de la granja captura cada día.')}
      ${column('Comprador', 'egg', buyer.length ? buyer : ['Todavía no hay productos a la venta.'], 'Catálogo y disponibilidad planeada (año 2).')}
      ${column('Inversionista', 'chart', investor, 'Congelar un plan oficial llega con el portal del inversionista.')}
    </div></section>`
}

function sideHtml() {
  const r = state.result
  const y2 = r?.years?.[1] || r?.years?.[0]
  const status = state.error ? 'Hay que corregir algo' : state.checking ? 'Revisando…' : state.dirty ? 'Cambios sin guardar' : 'Guardado'
  return `<div class="panel su-summary">
    <p class="eyebrow">Modelo en vivo</p>
    <p class="su-status ${state.error ? 'is-error' : state.dirty ? 'is-dirty' : ''}" role="status">${escape(status)}</p>
    ${state.error ? `<p class="su-error" role="alert">${escape(state.error)}</p>` : ''}
    ${state.notice ? `<p class="su-notice">${escape(state.notice)}</p>` : ''}
    ${r && y2 ? `<dl class="su-kpis">
      <div><dt>Ingresos · ${escape(y2.label)}</dt><dd>${thousands(y2.revenue)}</dd></div>
      <div><dt>EBITDA · ${escape(y2.label)}</dt><dd>${thousands(y2.ebitda)}</dd></div>
      <div><dt>Inversión</dt><dd>${thousands(r.capex_total)}</dd></div>
      <div><dt>Caja acumulada más baja</dt><dd>${thousands(r.cash_low_point.amount)}</dd></div></dl>
      <table class="su-mini"><caption class="visually-hidden">EBITDA por año</caption><tbody>${r.years.map(y =>
        `<tr><th scope="row">${escape(y.label)}</th><td>${thousands(y.ebitda)}</td></tr>`).join('')}</tbody></table>
      <p class="su-pending-count">${r.missing.length ? `${r.missing.length} supuestos pendientes, cuentan como cero` : 'Sin supuestos pendientes'}</p>` : ''}
    <div class="su-actions">
      <button type="button" class="primary-btn" data-save ${!state.dirty || state.error || state.checking ? 'disabled' : ''}>Guardar configuración</button>
      <button type="button" class="secondary-btn" data-discard ${state.dirty ? '' : 'disabled'}>Descartar cambios</button>
      <a class="su-link" href="#units/${escape(state.id)}">Abrir en Unidades de negocio ${icon('arrowRight', 14)}</a>
    </div></div>`
}

// ---------------------------------------------------------------- page

function render(root) {
  root.innerHTML = `<section class="su-page">
    <header class="lg-heading"><div><p class="eyebrow">Portal del dueño · Configuración</p><h1 class="page-heading">Configuración del proyecto</h1></div>
      <div class="su-project"><label class="su-field su-inline"><span>Proyecto</span><select data-project aria-label="Proyecto">${state.projects.map(p =>
        `<option value="${escape(p.id)}" ${p.id === state.id ? 'selected' : ''}>${escape(p.name)}</option>`).join('')}</select></label>
        <button type="button" class="secondary-btn" data-new>${icon('plus', 14)} Proyecto nuevo</button></div></header>
    <p class="su-intro">Define la granja una sola vez. La captura diaria del operador, el catálogo del comprador y el plan del inversionista salen de esta configuración. Todos los montos están en pesos mexicanos.</p>
    <nav class="su-steps" aria-label="Secciones de la configuración">${steps.map(([key, label], i) => `<button type="button" data-step="${key}">${i + 1}. ${escape(label)}</button>`).join('')}</nav>
    <div class="su-layout"><div class="su-main"><form class="su-form" novalidate>${formHtml()}</form><div class="su-portals-slot">${portalsHtml()}</div></div>
      <aside class="su-side" aria-label="Modelo en vivo">${sideHtml()}</aside></div></section>`
  bind(root)
}

function refreshDerived(root) {
  root.querySelector('.su-side').innerHTML = sideHtml()
  root.querySelector('.su-portals-slot').innerHTML = portalsHtml()
  for (const card of root.querySelectorAll('details[data-line]')) {
    const line = state.result?.lines?.find(l => l.id === card.dataset.line)
    const y2 = line?.years?.[1] || line?.years?.[0]
    const figures = card.querySelector('.su-line-figures')
    if (figures) figures.innerHTML = y2 ? `${thousands(y2.revenue)} revenue · ${thousands(y2.contribution)} contribution <small>${escape(y2.label)}</small>` : ''
  }
}

function rerenderForm(root) {
  root.querySelector('.su-form').innerHTML = formHtml()
}

function changed(root, { structure = false } = {}) {
  state.dirty = true
  state.notice = ''
  if (structure) rerenderForm(root)
  clearTimeout(previewTimer)
  state.checking = true
  refreshDerived(root)
  previewTimer = setTimeout(() => preview(root), 400)
}

async function preview(root) {
  const run = ++state.runs
  try {
    const result = await readLedger('project_preview', { definition: state.definition })
    if (run !== state.runs) return
    state.result = result
    state.error = ''
    if (result.dropped_scenarios?.length) state.notice = `Al guardar se quitarán los escenarios que usan supuestos eliminados: ${result.dropped_scenarios.join(', ')}.`
  } catch (error) {
    if (run !== state.runs) return
    state.error = error.message
  }
  state.checking = false
  if (root.isConnected) refreshDerived(root)
}

function readInput(input) {
  const raw = input.value
  switch (input.dataset.type) {
    case 'number': case 'int': case 'signed': return raw === '' ? null : Number(raw)
    case 'percent': return raw === '' ? null : Math.round(Number(raw) * 1e8) / 1e10
    case 'lines': return raw.split('\n').map(s => s.trim()).filter(Boolean)
    case 'select': return /^\d+$/.test(raw) && input.dataset.path === 'fiscal_year_start_month' ? Number(raw) : raw
    case 'month': case 'date': return raw || undefined
    default: return raw
  }
}

function syncSource(root, entryPath) {
  const entry = at(state.definition, entryPath)
  if (!entry || !('source' in entry)) return
  if (entry.value == null && entry.source !== 'pending') entry.source = 'pending'
  else if (entry.value != null && entry.source === 'pending') entry.source = 'estimate'
  else return
  const select = root.querySelector(`[data-path="${CSS.escape(entryPath + '.source')}"]`)
  if (select) select.value = entry.source
}

function bind(root) {
  const form = root.querySelector('.su-form')
  form.addEventListener('input', event => {
    const input = event.target
    if (input.dataset.chip != null) return
    const path = input.dataset.path
    if (!path) return
    const value = readInput(input)
    if (value === undefined) {
      const keys = path.split('.')
      const last = keys.pop()
      const parent = at(state.definition, keys.join('.'))
      if (parent) delete parent[last]
    } else put(state.definition, path, value)
    if (path.endsWith('.value')) syncSource(root, path.slice(0, -6))
    const product = /^(lines\.\d+\.products\.\d+)\.quantity_per_year\.source$/.exec(path)
    if (product) {
      for (const key of ['price', 'variable_cost_per_unit']) {
        const entry = at(state.definition, `${product[1]}.${key}`)
        if (entry && entry.value != null) entry.source = value
      }
    }
    const structural = /^lines\.\d+\.name$/.test(path)
    if (structural) {
      const card = input.closest('details')
      const title = card?.querySelector('.su-line-title strong')
      if (title) title.textContent = value || 'Unnamed line'
    }
    changed(root)
  })
  form.addEventListener('change', event => {
    const input = event.target
    if (input.dataset.chip == null) return
    const group = input.closest('[data-group]')
    const path = group.dataset.group
    const boxes = [...group.querySelectorAll('[data-chip]')]
    if (group.dataset.type === 'months') {
      const months = boxes.filter(b => b.checked).map(b => Number(b.dataset.chip) + 1)
      if (months.length === 12) { input.checked = false; return }
      put(state.definition, path, months)
      if (path.endsWith('.value')) {
        const entry = at(state.definition, path.slice(0, -6))
        if (entry.source === 'pending') entry.source = 'estimate'
      }
    } else {
      const old = at(state.definition, path) || []
      put(state.definition, path, boxes.map((b, i) => b.checked ? (old[i] || 1) : 0))
    }
    changed(root)
  })
  form.addEventListener('toggle', event => {
    const card = event.target.closest?.('details[data-line]')
    if (!card) return
    if (card.open) state.open.add(card.dataset.line)
    else state.open.delete(card.dataset.line)
  }, true)
  form.addEventListener('click', event => {
    const add = event.target.closest('[data-add]')
    const remove = event.target.closest('[data-remove]')
    const addLine = event.target.closest('[data-add-line]')
    const removeLine = event.target.closest('[data-remove-line]')
    if (add) {
      const list = at(state.definition, add.dataset.add)
      const row = newRow(add.dataset.kind, add.dataset.add)
      if (list) list.push(row)
      else put(state.definition, add.dataset.add, [row])
      changed(root, { structure: true })
    } else if (remove) {
      removeAt(state.definition, remove.dataset.remove)
      changed(root, { structure: true })
    } else if (addLine) {
      const line = newLine(addLine.dataset.addLine)
      state.definition.lines.push(line)
      state.open.add(line.id)
      changed(root, { structure: true })
      root.querySelector(`details[data-line="${CSS.escape(line.id)}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    } else if (removeLine) {
      const line = state.definition.lines[Number(removeLine.dataset.removeLine)]
      if (!confirm(`¿Quitar ${line.name} y todos sus supuestos de esta configuración? No se pierde nada hasta que guardes.`)) return
      state.definition.lines.splice(Number(removeLine.dataset.removeLine), 1)
      for (const zone of state.definition.site?.zones || []) if (zone.line === line.id) zone.line = ''
      changed(root, { structure: true })
    }
  })
  root.querySelector('.su-steps').addEventListener('click', event => {
    const step = event.target.closest('[data-step]')
    if (step) root.querySelector('#su-' + step.dataset.step)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  })
  root.querySelector('.su-side').addEventListener('click', async event => {
    if (event.target.closest('[data-save]')) await save(root)
    if (event.target.closest('[data-discard]')) await load(root, state.id)
  })
  root.querySelector('[data-project]').addEventListener('change', async event => {
    if (state.dirty && !confirm('¿Descartar los cambios sin guardar de este proyecto?')) { event.target.value = state.id; return }
    await load(root, event.target.value)
  })
  root.querySelector('[data-new]').addEventListener('click', () => {
    if (state.dirty && !confirm('¿Descartar los cambios sin guardar de este proyecto?')) return
    openForm('Proyecto nuevo', `<label>Nombre del proyecto<input name="name" type="text" required maxlength="80"></label>
      <label>Primer mes del plan<input name="start_month" type="month" required value="${new Date().toISOString().slice(0, 7)}"></label>
      <label>Empezar desde<select name="copy_of"><option value="">Un proyecto en blanco</option>${state.projects.map(p =>
        `<option value="${escape(p.id)}">Una copia de ${escape(p.name)}</option>`).join('')}</select></label>`, 'Crear proyecto', async data => {
      const created = await writeLedger('project_create', { name: data.get('name'), start_month: data.get('start_month'), copy_of: data.get('copy_of') || null })
      await load(root, created.id)
    })
  })
}

async function save(root) {
  const button = root.querySelector('[data-save]')
  if (button) button.disabled = true
  try {
    const saved = await writeLedger('project_save', { definition: state.definition, revision: state.revision })
    state.revision = saved.revision
    state.dirty = false
    state.notice = saved.dropped_scenarios?.length ? `Guardado. Escenarios quitados: ${saved.dropped_scenarios.join(', ')}.` : 'Guardado. La versión anterior queda en el historial del proyecto.'
    state.projects = (await readLedger('projects')).projects
  } catch (error) {
    state.error = error.message
  }
  refreshDerived(root)
}

async function load(root, id) {
  root.innerHTML = '<p class="lg-loading" role="status">Abriendo la configuración del proyecto…</p>'
  try {
    const [{ definition, revision, schema }, { projects }] = await Promise.all([
      readLedger('project_definition', { id }), readLedger('projects')])
    Object.assign(state, { id, definition, revision, schema, projects, dirty: false, error: '', notice: '', result: null, checking: true })
    state.open = new Set(definition.lines.slice(0, 1).map(l => l.id))
    render(root)
    await preview(root)
  } catch (error) {
    root.innerHTML = `<section class="panel lg-panel lg-failure"><h2>No se pudo abrir la configuración del proyecto</h2><p role="alert">${escape(error.message)}</p></section>`
  }
}

export function renderSetup(root) {
  const [, id] = location.hash.slice(1).split('/')
  if (state.definition && state.dirty && root.isConnected && !id) {
    render(root)
    refreshDerived(root)
    return
  }
  return load(root, id || state.id)
}
