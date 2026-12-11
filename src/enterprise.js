import { escape, openForm, options } from './record-form.js'

const topics = [
  {
    id: 'founders', title: 'Fundadores y aportaciones',
    decision: 'Registrar lo que aporta cada fundador y acordar cómo tratar cada aportación.',
    nextAction: 'Enumerar a los fundadores y conciliar las primeras aportaciones con recibos o registros de trabajo.',
    fields: [['founders', 'Fundadores y funciones'], ['ownership', 'Propuesta de participación y proceso de aprobación']],
  },
  {
    id: 'land', title: 'Terreno y derechos de operación',
    decision: 'Documentar cómo puede usar el equipo operativo cada gallinero, parcela y fuente de agua.',
    nextAction: 'Solicitar el permiso del dueño del terreno e identificar los activos incluidos.',
    fields: [['property', 'Predio, activo y propietario'], ['scope', 'Uso permitido y duración'], ['permission', 'Permiso, condiciones y entrega']],
  },
  {
    id: 'governance', title: 'Gobierno y firmas',
    decision: 'Asignar la responsabilidad de pedidos, pagos y compromisos.',
    nextAction: 'Redactar límites de gasto y confirmar quién puede firmar en nombre de cada parte.',
    fields: [['signer', 'Firmantes y alcance'], ['spending', 'Límites de gasto y aprobaciones'], ['decisions', 'Proceso de votación y de resolución de disputas']],
  },
  {
    id: 'formation', title: 'Constitución legal',
    decision: 'Elegir una jurisdicción y una figura legal junto con los fundadores y su asesor.',
    nextAction: 'Confirmar la jurisdicción de operación y luego comparar los tipos de entidad adecuados con un abogado.',
    fields: [['jurisdiction', 'País y estado de la constitución propuesta'], ['legalForm', 'Figura legal propuesta'], ['adviser', 'Asesor legal y pasos de constitución']],
  },
  {
    id: 'fiscal', title: 'Impuestos y facturación',
    decision: 'Identificar quién puede facturar y cobrar mientras la constitución está pendiente.',
    nextAction: 'Revisar con un asesor fiscal local el esquema de facturación y cobranza del piloto.',
    fields: [['jurisdiction', 'País, estado y jurisdicción fiscal aplicable'], ['taxAdviser', 'Contador que confirma el régimen fiscal y las obligaciones'], ['regime', 'Régimen fiscal propuesto y pasos de registro (ejemplo en México: RFC)'], ['issuer', 'Antes de la constitución: quién emite las facturas y titular de la cuenta de cobro'], ['after', 'Después de la constitución: quién emite las facturas, titular de la cuenta y transición (ejemplo en México: CFDI)'], ['reconcile', 'Responsable de los registros y la conciliación']],
  },
  {
    id: 'capital', title: 'Capital de trabajo',
    decision: 'Estimar la caja necesaria para cubrir los costos de la granja hasta los primeros cobros a clientes.',
    nextAction: 'Comparar los costos de alimento, cosecha y entrega con la caja disponible y los plazos de pago.',
    fields: [['need', 'Necesidad de fondeo, momento y uso'], ['source', 'Fuente de fondeo propuesta y términos'],
      ['loan', 'Préstamo propuesto del Tramo A: capital, interés y pago'], ['royalty', 'Regalía propuesta del Tramo A: base del margen de contribución y fechas de pago'],
      ['presale', 'Preventa propuesta del Tramo B: producto adeudado, precios y calendario de entrega'], ['received', 'Efectivo realmente recibido: fecha, monto y referencia del recibo'],
      ['equity', 'Propuestas de capital y aprobaciones de los fundadores'], ['collection', 'Cobros esperados y reserva de caja']],
  },
  {
    id: 'pilot', title: 'Términos del piloto comercial',
    decision: 'Redactar un acuerdo piloto de entrega de huevo o venta de cultivos para el comprador y el operador de la granja.',
    nextAction: 'Elegir al primer comprador y completar los términos propuestos del piloto antes de aceptar un pedido.',
    fields: [
      ['order', 'Comprador, producto, cantidad y calendario de entrega'], ['operator', 'Operador de la granja y obligaciones'],
      ['issuer', 'Quién emite las facturas y quién recibe el pago'], ['costs', 'Costos directos y comisiones'],
      ['repayment', 'Términos de devolución de las aportaciones'], ['split', 'Propuesta de reparto del remanente'],
      ['cadence', 'Frecuencia de conciliación y registros'], ['exit', 'Salida, entrega y liquidación final'],
    ],
  },
]
const statuses = ['Proposed', 'Ready for review', 'Reviewed']
// Status, structure, treatment and contribution-type values are stored in saved workspaces;
// these tables translate only what the person reads.
const statusLabels = { Proposed: 'Propuesto', 'Ready for review': 'Listo para revisión', Reviewed: 'Revisado' }
const kindLabels = { Cash: 'Efectivo', Asset: 'Activo', Labour: 'Trabajo' }
const treatmentLabels = { 'Pending agreement': 'Pendiente de acuerdo', 'Expense reimbursement': 'Reembolso de gastos', 'Founder loan': 'Préstamo del fundador', 'Equity proposal': 'Propuesta de capital' }
const structureLabels = { 'Founder-led pilot': 'Piloto liderado por un fundador', 'Collaboration agreement per pilot': 'Convenio de colaboración por piloto', 'Incorporated operator': 'Operador constituido' }
const label = (table, value) => table[value] ?? value
export const structureLabel = value => label(structureLabels, value)
const structures = {
  'Founder-led pilot': 'Identifica al fundador que firmará, facturará y cobrará. Registra el límite de gasto y qué compromisos requieren la aprobación de los demás fundadores.',
  'Collaboration agreement per pilot': 'Nombra al operador, a quien emite las facturas y al firmante de cada piloto. Acuerden quién aprueba los costos, concilia los ingresos y firma los términos de salida.',
  'Incorporated operator': 'Identifica la entidad propuesta, los firmantes autorizados, quién emite las facturas y la cuenta bancaria. Confirma la constitución, la autoridad para firmar y los umbrales de aprobación antes de trasladar contratos.',
}
const treatments = ['Pending agreement', 'Expense reimbursement', 'Founder loan', 'Equity proposal']
const kinds = ['Cash', 'Asset', 'Labour']
let activeTab = 'decisions'
const numberFormat = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 2 })
const dateFormat = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeZone: 'UTC' })

export function seedEnterprise() {
  return {
    workstreams: topics.map(({ id, decision, nextAction }) => ({
      id, status: 'Proposed', decision, nextAction, owner: '', evidence: '', details: {},
    })),
    contributions: [],
  }
}

function decisionTable(plan) {
  const rows = plan.workstreams.map(record => {
    const topic = topics.find(item => item.id === record.id)
    if (!topic) return ''
    return `<tr>
      <td data-label="Frente de trabajo" class="op-cell-title">${topic.title}<small>${escape(record.decision)}</small></td>
      <td data-label="Responsable">${escape(record.owner) || 'Sin asignar'}</td>
      <td data-label="Revisión"><span class="op-stage ${record.status === 'Reviewed' ? 'op-stage-good' : ''}">${escape(label(statusLabels, record.status))}</span></td>
      <td class="op-action-cell"><button type="button" class="op-edit" data-workstream="${topic.id}" aria-label="Editar ${topic.title}">Editar</button></td>
    </tr>`
  })
  return `<div class="op-table-wrap"><table class="op-table ent-decisions"><thead><tr>
    <th>Frente de trabajo</th><th>Responsable</th><th>Revisión</th><th><span class="op-sr">Acciones</span></th></tr></thead><tbody>${rows.join('')}</tbody></table></div>`
}

function contributionTable(records) {
  if (!records.length) return `<div class="ent-empty"><h3>No hay aportaciones registradas</h3>
    <p>Registra el efectivo, los activos o el trabajo que aporta un fundador, con su valor y el tratamiento propuesto.</p></div>`
  return `<div class="op-table-wrap"><table class="op-table"><thead><tr>
    <th>Aportante</th><th>Fecha</th><th>Tipo</th><th class="op-numeric">Valor (MXN)</th><th>Tratamiento propuesto</th><th><span class="op-sr">Acciones</span></th></tr></thead>
    <tbody>${[...records].sort((a, b) => b.date.localeCompare(a.date)).map(record => `<tr>
      <td data-label="Aportante" class="op-cell-title">${escape(record.contributor)}<small>${escape(record.purpose)}</small></td>
      <td data-label="Fecha">${dateFormat.format(new Date(record.date + 'T12:00:00Z'))}</td>
      <td data-label="Tipo">${escape(label(kindLabels, record.kind))}</td>
      <td data-label="Valor (MXN)" class="op-numeric">${numberFormat.format(record.amount)}</td>
      <td data-label="Tratamiento propuesto">${escape(label(treatmentLabels, record.treatment))}</td>
      <td class="op-action-cell"><button type="button" class="op-edit" data-contribution="${escape(record.id)}" aria-label="Editar la aportación de ${escape(record.contributor)}">Editar</button></td>
    </tr>`).join('')}</tbody></table></div>`
}

export function renderEnterprise(root, ctx) {
  const plan = ctx.state.enterprise
  const isRegister = activeTab === 'decisions'
  const reviewed = plan.workstreams.filter(item => item.status === 'Reviewed').length
  const ready = plan.workstreams.filter(item => item.status === 'Ready for review').length
  root.innerHTML = `<section class="op-page ent-page">
    <header class="op-page-head"><div><span class="eyebrow">Preconstitución</span>
    <h1 class="page-heading">Plan empresarial</h1></div><button type="button" class="primary-btn" data-new-contribution><span aria-hidden="true">＋</span> Agregar aportación</button></header>
    <dl class="op-summaries"><div><dt>Decisiones revisadas</dt><dd>${reviewed} <small>de ${plan.workstreams.length}</small></dd></div>
     <div><dt>Listas para revisión</dt><dd>${ready}</dd></div><div><dt>Aportaciones de fundadores</dt><dd>${plan.contributions.length}</dd></div></dl>
    <section class="panel op-ledger" aria-label="Registros de la empresa">
      <div class="op-ledger-head"><h2 class="section-title">${isRegister ? 'Registro de decisiones' : 'Bitácora de aportaciones'}</h2>
        <div class="op-tabs" role="group" aria-label="Tipo de registro de la empresa">
        <button type="button" data-tab="decisions" aria-pressed="${isRegister}">Decisiones</button>
        <button type="button" data-tab="contributions" aria-pressed="${!isRegister}">Aportaciones</button></div></div>
      ${isRegister ? decisionTable(plan) : contributionTable(plan.contributions)}
    </section>
    <p class="ent-footnote">${isRegister ? 'El estado de revisión refleja la evaluación del equipo. Sigue archivando recibos y convenios firmados en el frente de trabajo correspondiente.' : 'Cada registro muestra el tratamiento propuesto para la aportación de un fundador. La asignación de participación requiere un convenio aparte entre los fundadores.'}</p>
  </section>`
  root.querySelector('[data-new-contribution]').onclick = () => openContribution(ctx)
  for (const button of root.querySelectorAll('[data-tab]')) {
    button.onclick = () => {
      activeTab = button.dataset.tab
      renderEnterprise(root, ctx)
      root.querySelector('[data-tab][aria-pressed="true"]').focus({ preventScroll: true })
    }
  }
  for (const button of root.querySelectorAll('[data-workstream]')) {
    button.onclick = () => openDecision(ctx, button.dataset.workstream)
  }
  for (const button of root.querySelectorAll('[data-contribution]')) {
    button.onclick = () => openContribution(ctx, plan.contributions.find(record => record.id === button.dataset.contribution))
  }
}

function field(label, name, value, required = false) {
  return `<label class="op-full">${label}<input type="text" maxlength="240" name="${name}" value="${escape(value)}" ${required ? 'required' : ''}></label>`
}

function description(label, name, value) {
  return `<label class="op-full">${label}<textarea name="${name}" maxlength="1200" rows="2">${escape(value)}</textarea></label>`
}

function jurisdictionReference(id) {
  if (!['formation', 'fiscal'].includes(id)) return ''
  const link = id === 'formation'
    ? '<a href="https://mua.economia.gob.mx/mua-web/muaHome" target="_blank" rel="noopener noreferrer">Secretaría de Economía · Autorización de denominación o razón social</a>'
    : '<a href="https://www.sat.gob.mx/portal/public/tramites/inscripcion-y-avisos-rfc-pm" target="_blank" rel="noopener noreferrer">SAT · Inscripción y avisos al RFC de personas morales</a>'
  return `<aside class="ent-reference op-full"><strong>Referencia para México</strong><p>Confirma la jurisdicción de la granja con un asesor local antes de usar estos recursos.</p>${link}</aside>`
}

function openDecision(ctx, id) {
  const topic = topics.find(item => item.id === id)
  const record = ctx.state.enterprise.workstreams.find(item => item.id === id)
  const fields = `${description('Decisión por revisar', 'decision', record.decision)}
    ${id === 'formation' ? `<label class="op-full">Estructura operativa propuesta<select name="structure">${options([['', 'Seleccionar para revisión'], ...Object.keys(structures).map(name => [name, label(structureLabels, name)])], record.details.structure ?? '')}</select></label>
      <details class="ent-reference op-full"><summary>Comparar firmas, facturación y aprobaciones</summary>
      ${Object.entries(structures).map(([name, note]) => `<p><strong>${label(structureLabels, name)}</strong><br>${note}</p>`).join('')}</details>` : ''}
    ${topic.fields.map(([key, label]) => field(label, 'detail-' + key, record.details[key])).join('')}
    ${field('Persona responsable', 'owner', record.owner)}
    ${description('Siguiente acción', 'nextAction', record.nextAction)}
    ${field('Referencia de evidencia', 'evidence', record.evidence)}
    <label class="op-full">Estado de revisión<select name="status">${options(statuses.map(value => [value, label(statusLabels, value)]), record.status)}</select></label>
    ${jurisdictionReference(id)}`
  openForm(topic.title, fields, 'Guardar decisión', data => {
    const { enterprise } = ctx.state
    const updated = {
      ...record, decision: data.get('decision'), owner: data.get('owner'), nextAction: data.get('nextAction'),
      evidence: data.get('evidence'), status: data.get('status'),
      details: { ...record.details, ...Object.fromEntries(topic.fields.map(([key]) => [key, data.get('detail-' + key)])),
        ...(id === 'formation' ? { structure: data.get('structure') } : {}) },
    }
    const workstreams = enterprise.workstreams.map(item => item.id === id ? updated : item)
    if (ctx.save({ enterprise: { ...enterprise, workstreams } }) === false) return false
    ctx.notify?.('Decisión guardada')
    return true
  })
}

function openContribution(ctx, record) {
  const fields = `${field('Aportante', 'contributor', record?.contributor, true)}
    <label>Tipo<select name="kind">${options(kinds.map(value => [value, label(kindLabels, value)]), record?.kind ?? 'Cash')}</select></label>
    <label>Fecha de la aportación<input type="date" required name="date" max="${escape(ctx.today)}" value="${escape(record?.date ?? ctx.today)}"></label>
    <label>Valor registrado (MXN)<input type="number" required min="0" max="999999999999" step=".01" name="amount" value="${escape(record?.amount)}"></label>
    <label>Tratamiento propuesto<select name="treatment">${options(treatments.map(value => [value, label(treatmentLabels, value)]), record?.treatment ?? treatments[0])}</select></label>
    ${field('Propósito o trabajo aportado', 'purpose', record?.purpose, true)}
    ${field('Referencia de evidencia', 'evidence', record?.evidence)}
    <p class="ent-form-note op-full">Para activos o trabajo, registra el estimado acordado y cita la valuación o el registro de trabajo.</p>`
  openForm(record ? 'Editar aportación' : 'Agregar aportación', fields, 'Guardar aportación', data => {
    const { enterprise } = ctx.state
    const updated = { ...Object.fromEntries(data), id: record?.id ?? crypto.randomUUID(), amount: Number(data.get('amount')) }
    if (record && !enterprise.contributions.some(item => item.id === record.id)) throw new Error('Aportación no disponible')
    const contributions = record ? enterprise.contributions.map(item => item.id === record.id ? updated : item) : [updated, ...enterprise.contributions]
    activeTab = 'contributions'
    if (ctx.save({ enterprise: { ...enterprise, contributions } }) === false) return false
    ctx.notify?.('Aportación guardada')
    return true
  })
}
