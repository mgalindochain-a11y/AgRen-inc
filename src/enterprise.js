import { escape, openForm, options } from './record-form.js'

const topics = [
  {
    id: 'founders', title: 'Founders & contributions',
    decision: 'Record what each founder brings and agree how to treat each contribution.',
    nextAction: 'List the founders and reconcile the first contributions against receipts or work records.',
    fields: [['founders', 'Founders and roles'], ['ownership', 'Proposed ownership and approval process']],
  },
  {
    id: 'land', title: 'Land & operating rights',
    decision: 'Document how the operating team can use each coop, field and water source.',
    nextAction: 'Request the landowner’s permission and identify the assets covered.',
    fields: [['property', 'Parcel, asset and owner'], ['scope', 'Permitted use and duration'], ['permission', 'Permission, conditions and handover']],
  },
  {
    id: 'governance', title: 'Governance & signing',
    decision: 'Assign responsibility for orders, payments and commitments.',
    nextAction: 'Draft spending limits and confirm who can sign on behalf of each party.',
    fields: [['signer', 'Signatories and scope'], ['spending', 'Spending limits and approvals'], ['decisions', 'Voting and dispute process']],
  },
  {
    id: 'formation', title: 'Legal formation',
    decision: 'Choose a jurisdiction and legal form with the founders and their adviser.',
    nextAction: 'Confirm the operating jurisdiction, then compare suitable entity types with counsel.',
    fields: [['jurisdiction', 'Country and state of proposed formation'], ['legalForm', 'Proposed legal form'], ['adviser', 'Legal adviser and formation steps']],
  },
  {
    id: 'fiscal', title: 'Tax & invoicing',
    decision: 'Identify who can invoice and collect proceeds while formation is pending.',
    nextAction: 'Review the pilot invoicing and collection arrangement with a local tax adviser.',
    fields: [['jurisdiction', 'Country, state and applicable tax jurisdiction'], ['taxAdviser', 'Accountant confirming tax regime and obligations'], ['regime', 'Proposed tax regime and registration steps (Mexico example: RFC)'], ['issuer', 'Before formation: invoice issuer and collection account holder'], ['after', 'After formation: invoice issuer, account holder and transition (Mexico example: CFDI)'], ['reconcile', 'Records and reconciliation responsibility']],
  },
  {
    id: 'capital', title: 'Working capital',
    decision: 'Estimate the cash needed to cover farm costs through the first customer collections.',
    nextAction: 'Compare feed, harvest and delivery costs with available cash and payment terms.',
    fields: [['need', 'Funding need, timing and use'], ['source', 'Proposed funding source and terms'],
      ['loan', 'Proposed Tramo A loan: principal, interest and repayment'], ['royalty', 'Proposed Tramo A royalty: contribution margin basis and payment dates'],
      ['presale', 'Proposed Tramo B presale: product owed, pricing and delivery schedule'], ['received', 'Cash actually received: date, amount and receipt reference'],
      ['equity', 'Equity proposals and founder approvals'], ['collection', 'Expected collections and cash reserve']],
  },
  {
    id: 'pilot', title: 'Commercial pilot terms',
    decision: 'Draft an egg delivery or crop sale pilot agreement for the buyer and farm operator.',
    nextAction: 'Select the first buyer and complete the proposed pilot terms before accepting an order.',
    fields: [
      ['order', 'Buyer, product, quantity and delivery schedule'], ['operator', 'Farm operator and obligations'],
      ['issuer', 'Invoice issuer and payment recipient'], ['costs', 'Direct costs and fees'],
      ['repayment', 'Contribution repayment terms'], ['split', 'Proposed residual proceeds split'],
      ['cadence', 'Reconciliation cadence and records'], ['exit', 'Exit, handover and final settlement'],
    ],
  },
]
const statuses = ['Proposed', 'Ready for review', 'Reviewed']
const structures = {
  'Founder-led pilot': 'Identify the founder who will sign, invoice and collect. Record the spending limit and which commitments require the other founders’ approval.',
  'Collaboration agreement per pilot': 'Name the operator, invoice issuer and signatory for each pilot. Agree who approves costs, reconciles proceeds and signs the exit terms.',
  'Incorporated operator': 'Identify the proposed entity, authorized signatories, invoice issuer and bank account. Confirm formation, signing authority and approval thresholds before moving contracts.',
}
const treatments = ['Pending agreement', 'Expense reimbursement', 'Founder loan', 'Equity proposal']
const kinds = ['Cash', 'Asset', 'Labour']
let activeTab = 'decisions'
const numberFormat = new Intl.NumberFormat('en', { maximumFractionDigits: 2 })
const dateFormat = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' })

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
      <td data-label="Workstream" class="op-cell-title">${topic.title}<small>${escape(record.decision)}</small></td>
      <td data-label="Responsible">${escape(record.owner) || 'Unassigned'}</td>
      <td data-label="Review"><span class="op-stage ${record.status === 'Reviewed' ? 'op-stage-good' : ''}">${escape(record.status)}</span></td>
      <td class="op-action-cell"><button type="button" class="op-edit" data-workstream="${topic.id}" aria-label="Edit ${topic.title}">Edit</button></td>
    </tr>`
  })
  return `<div class="op-table-wrap"><table class="op-table ent-decisions"><thead><tr>
    <th>Workstream</th><th>Responsible</th><th>Review</th><th><span class="op-sr">Actions</span></th></tr></thead><tbody>${rows.join('')}</tbody></table></div>`
}

function contributionTable(records) {
  if (!records.length) return `<div class="ent-empty"><h3>No contributions recorded</h3>
    <p>Log cash, assets or labour supplied by a founder with its value and proposed treatment.</p></div>`
  return `<div class="op-table-wrap"><table class="op-table"><thead><tr>
    <th>Contributor</th><th>Date</th><th>Type</th><th class="op-numeric">Value (MXN)</th><th>Proposed treatment</th><th><span class="op-sr">Actions</span></th></tr></thead>
    <tbody>${[...records].sort((a, b) => b.date.localeCompare(a.date)).map(record => `<tr>
      <td data-label="Contributor" class="op-cell-title">${escape(record.contributor)}<small>${escape(record.purpose)}</small></td>
      <td data-label="Date">${dateFormat.format(new Date(record.date + 'T12:00:00Z'))}</td>
      <td data-label="Type">${escape(record.kind)}</td>
      <td data-label="Value (MXN)" class="op-numeric">${numberFormat.format(record.amount)}</td>
      <td data-label="Proposed treatment">${escape(record.treatment)}</td>
      <td class="op-action-cell"><button type="button" class="op-edit" data-contribution="${escape(record.id)}" aria-label="Edit contribution by ${escape(record.contributor)}">Edit</button></td>
    </tr>`).join('')}</tbody></table></div>`
}

export function renderEnterprise(root, ctx) {
  const plan = ctx.state.enterprise
  const isRegister = activeTab === 'decisions'
  const reviewed = plan.workstreams.filter(item => item.status === 'Reviewed').length
  const ready = plan.workstreams.filter(item => item.status === 'Ready for review').length
  root.innerHTML = `<section class="op-page ent-page">
    <header class="op-page-head"><div><span class="eyebrow">Pre-incorporation</span>
    <h1 class="page-heading">Enterprise plan</h1></div><button type="button" class="primary-btn" data-new-contribution><span aria-hidden="true">＋</span> Add contribution</button></header>
    <dl class="op-summaries"><div><dt>Decisions reviewed</dt><dd>${reviewed} <small>of ${plan.workstreams.length}</small></dd></div>
     <div><dt>Ready for review</dt><dd>${ready}</dd></div><div><dt>Founder contributions</dt><dd>${plan.contributions.length}</dd></div></dl>
    <section class="panel op-ledger" aria-label="Enterprise records">
      <div class="op-ledger-head"><h2 class="section-title">${isRegister ? 'Decision register' : 'Contribution ledger'}</h2>
        <div class="op-tabs" role="group" aria-label="Enterprise record type">
        <button type="button" data-tab="decisions" aria-pressed="${isRegister}">Decisions</button>
        <button type="button" data-tab="contributions" aria-pressed="${!isRegister}">Contributions</button></div></div>
      ${isRegister ? decisionTable(plan) : contributionTable(plan.contributions)}
    </section>
    <p class="ent-footnote">${isRegister ? 'Review status records the team’s assessment. Keep filing receipts and signed agreements with the relevant workstream.' : 'Each entry records a founder’s proposed treatment. Ownership allocations require a separate founder agreement.'}</p>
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
    ? '<a href="https://mua.economia.gob.mx/mua-web/muaHome" target="_blank" rel="noopener noreferrer">Secretaría de Economía · Company name authorization</a>'
    : '<a href="https://www.sat.gob.mx/portal/public/tramites/inscripcion-y-avisos-rfc-pm" target="_blank" rel="noopener noreferrer">SAT · Entity RFC registration and notices</a>'
  return `<aside class="ent-reference op-full"><strong>Mexico reference</strong><p>Confirm the farm’s jurisdiction with a local adviser before using these resources.</p>${link}</aside>`
}

function openDecision(ctx, id) {
  const topic = topics.find(item => item.id === id)
  const record = ctx.state.enterprise.workstreams.find(item => item.id === id)
  const fields = `${description('Decision to review', 'decision', record.decision)}
    ${id === 'formation' ? `<label class="op-full">Proposed operating structure<select name="structure">${options([['', 'Select for review'], ...Object.keys(structures).map(name => [name, name])], record.details.structure ?? '')}</select></label>
      <details class="ent-reference op-full"><summary>Compare signing, invoicing and approvals</summary>
      ${Object.entries(structures).map(([name, note]) => `<p><strong>${name}</strong><br>${note}</p>`).join('')}</details>` : ''}
    ${topic.fields.map(([key, label]) => field(label, 'detail-' + key, record.details[key])).join('')}
    ${field('Responsible person', 'owner', record.owner)}
    ${description('Next action', 'nextAction', record.nextAction)}
    ${field('Evidence reference', 'evidence', record.evidence)}
    <label class="op-full">Review status<select name="status">${options(statuses.map(value => [value, value]), record.status)}</select></label>
    ${jurisdictionReference(id)}`
  openForm(topic.title, fields, 'Save decision', data => {
    const { enterprise } = ctx.state
    const updated = {
      ...record, decision: data.get('decision'), owner: data.get('owner'), nextAction: data.get('nextAction'),
      evidence: data.get('evidence'), status: data.get('status'),
      details: { ...record.details, ...Object.fromEntries(topic.fields.map(([key]) => [key, data.get('detail-' + key)])),
        ...(id === 'formation' ? { structure: data.get('structure') } : {}) },
    }
    const workstreams = enterprise.workstreams.map(item => item.id === id ? updated : item)
    if (ctx.save({ enterprise: { ...enterprise, workstreams } }) === false) return false
    ctx.notify?.('Decision saved')
    return true
  })
}

function openContribution(ctx, record) {
  const fields = `${field('Contributor', 'contributor', record?.contributor, true)}
    <label>Type<select name="kind">${options(kinds.map(value => [value, value]), record?.kind ?? 'Cash')}</select></label>
    <label>Date supplied<input type="date" required name="date" max="${escape(ctx.today)}" value="${escape(record?.date ?? ctx.today)}"></label>
    <label>Recorded value (MXN)<input type="number" required min="0" max="999999999999" step=".01" name="amount" value="${escape(record?.amount)}"></label>
    <label>Proposed treatment<select name="treatment">${options(treatments.map(value => [value, value]), record?.treatment ?? treatments[0])}</select></label>
    ${field('Purpose or work supplied', 'purpose', record?.purpose, true)}
    ${field('Evidence reference', 'evidence', record?.evidence)}
    <p class="ent-form-note op-full">For assets or labour, record the agreed estimate and reference the valuation or work log.</p>`
  openForm(record ? 'Edit contribution' : 'Add contribution', fields, 'Save contribution', data => {
    const { enterprise } = ctx.state
    const updated = { ...Object.fromEntries(data), id: record?.id ?? crypto.randomUUID(), amount: Number(data.get('amount')) }
    if (record && !enterprise.contributions.some(item => item.id === record.id)) throw new Error('Contribution unavailable')
    const contributions = record ? enterprise.contributions.map(item => item.id === record.id ? updated : item) : [updated, ...enterprise.contributions]
    activeTab = 'contributions'
    if (ctx.save({ enterprise: { ...enterprise, contributions } }) === false) return false
    ctx.notify?.('Contribution saved')
    return true
  })
}
