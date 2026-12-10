import test from 'node:test'
import assert from 'node:assert/strict'
import { parseSnapshot, prepareImport, recordOrigin } from '../src/scaffold.js'
import { seedOperations } from '../src/operations.js'

const sourceId = 'agren-ledger-1234567890abcdef'
const fixture = {
  schema: 'agren.workspace-snapshot.v1', source: 'agren-sqlite', sourceId,
  fromDate: '2026-09-12', asOf: '2026-12-10', currency: 'MXN', demoExcluded: true,
  actuals: [{ date: '2026-12-09', eggs: 0, cropKg: null }, { date: '2026-12-10', eggs: 282, cropKg: 19.5 }],
  assumptions: { hens: 900, layRate: 72, eggPrice: 84.36, monthlyOverhead: 24000, cropYieldKg: 0 },
  plan: { posture: .72, rejectRate: .05, subscriptionShare: .8, subscriptionPerEgg: 8,
    wholesalePerEgg: 5, nonLaborPerSellableEgg: 2.85, payrollMonthly: 24000 },
  savedPlanKeys: [],
}
const parse = (overrides = {}) => parseSnapshot(JSON.stringify({ ...fixture, ...overrides }))
const manual = { id: 'hand-entered', date: '2026-12-10', kind: 'crop', quantity: 9, product: 'Herbs', unit: 'kg', location: 'Field C', notes: '' }
const state = () => {
  const seeded = seedOperations('2026-12-10')
  return { ...seeded, logs: [...seeded.logs, manual], assumptions: { feedPrice: 10, hens: 510 } }
}

test('source zero, null and daily units remain distinct', () => {
  const rows = parse().logs
  assert.deepEqual(rows.map(row => [row.kind, row.quantity]), [['eggs', 0], ['eggs', 282], ['crop', 19.5]])
  assert.equal(recordOrigin(rows[0]), 'imported')
  assert.equal(recordOrigin(manual), 'manual')
})

test('version, bounded assumptions, unique civil dates and types are enforced before merge', () => {
  for (const overrides of [
    { schema: 'snapshot-preview' }, { currency: 'USD' }, { demoExcluded: false },
    { fromDate: '2026-02-30' }, { asOf: '2026-12-09' }, { actuals: [fixture.actuals[0], fixture.actuals[0]] },
    { actuals: [{ date: '2026-12-09', eggs: null, cropKg: null }] },
    { actuals: [{ date: '2026-12-09', eggs: .5, cropKg: null }] },
    { actuals: [{ date: '2026-12-09', eggs: '12', cropKg: null }] },
    { assumptions: { ...fixture.assumptions, layRate: 101 } },
    { assumptions: { ...fixture.assumptions, feedPrice: 2 } },
  ]) assert.throws(() => parse(overrides))
})

test('actual import archives workspace seeds, retains manual records and applies plan only by choice', () => {
  const original = state(), snapshot = parse(), first = prepareImport(original, snapshot)
  assert.equal(first.added, 3)
  assert.equal(first.demoCount, 25)
  assert.equal(first.patch.logs.length, 4)
  assert.equal(first.patch.logs[0], manual)
  assert.equal(first.patch.contacts.length, 0)
  assert.equal(first.patch.demoArchive.logs.length, 20)
  assert.ok(!Object.hasOwn(first.patch, 'assumptions'))
  const withPlan = prepareImport(original, snapshot, true)
  assert.deepEqual(withPlan.patch.assumptions, { ...fixture.assumptions, feedPrice: 10 })
  const current = { ...original, ...withPlan.patch }
  const repeated = prepareImport(current, snapshot)
  assert.deepEqual(repeated.patch.logs, current.logs)
  assert.deepEqual(repeated.patch.scaffoldImport.lastAppliedPlan, current.scaffoldImport.lastAppliedPlan)
  assert.deepEqual([repeated.added, repeated.updated, repeated.removed, repeated.demoCount], [0, 0, 0, 0])
})

test('same-source snapshot removes missing rows only in-window and counts revisions', () => {
  const original = state(), first = prepareImport(original, parse())
  const historical = { ...first.patch.logs[1], id: sourceId + ':2026-08-01:eggs', date: '2026-08-01' }
  const current = { ...original, ...first.patch, logs: [...first.patch.logs, historical] }
  const updated = prepareImport(current, parse({ actuals: [{ date: '2026-12-10', eggs: 279, cropKg: 19.5 }] }))
  assert.equal(updated.updated, 1); assert.equal(updated.removed, 1)
  assert.equal(updated.changingLedger, false)
  assert.ok(updated.patch.logs.includes(historical)); assert.ok(updated.patch.logs.includes(manual))
})

test('a different source replaces the old ledger, preserving manual records without double-counting', () => {
  const original = state(), first = prepareImport(original, parse())
  const current = { ...original, ...first.patch }
  const replacement = prepareImport(current, parse({ sourceId: 'agren-ledger-0123456789abcdef' }))
  assert.equal(replacement.changingLedger, true)
  assert.equal(replacement.otherSourceCount, 3)
  assert.equal(replacement.removed, 3)
  assert.equal(replacement.patch.logs.length, 4)
  assert.ok(replacement.patch.logs.includes(manual))
  assert.ok(!replacement.patch.logs.some(row => row.sourceId === sourceId))
})
