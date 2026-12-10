import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import test from 'node:test';
import { calculusDefinition, calculusProjections, forecast } from '../src/model.js';

test('base-year farm projection reconciles production, costs and profit', () => {
  const { months, totals } = forecast();
  assert.equal(months.length, 12);
  assert.equal(totals.eggs, 480 * 0.8 * 365);
  assert.equal(totals.cropKg, 9600);
  assert.equal(totals.tomatoKg, 5760);
  assert.equal(totals.greensKg, 3840);
  assert.equal(totals.eggRevenue, totals.eggs / 12 * 54);
  assert.equal(totals.cropRevenue, 9600 * 28);
  assert.equal(totals.feedCost, 171258);
  assert.equal(totals.cost, totals.feedCost + 9600 * 9.5 + 12 * 26500);
  assert.equal(totals.profit, 319062);
  for (const row of months) {
    assert.equal(row.profit, Math.round((row.revenue - row.cost) * 100) / 100);
  }
});

test('rolling months preserve harvest and include February 29', () => {
  const { months, totals } = forecast({ cropYieldKg: 197 }, 'downside', '2027-12');
  assert.equal(months[0].month, '2027-12');
  assert.equal(months[11].month, '2028-11');
  assert.equal(months[2].eggs, Math.round(480 * 0.8 * 0.85 * 29));
  assert.equal(totals.cropKg, 167.45);
  assert.equal(months[0].greensKg, forecast({ cropYieldKg: 197 }, 'downside').months[11].greensKg);
});

test('scenarios respect flock capacity and change annual costs and operating profit', () => {
  const base = forecast();
  const down = forecast({}, 'downside');
  const up = forecast({}, 'upside');
  assert.ok(down.totals.profit < base.totals.profit && base.totals.profit < up.totals.profit);
  assert.ok(down.totals.feedCost > base.totals.feedCost && base.totals.feedCost > up.totals.feedCost);
  assert.equal(forecast({ hens: 10, layRate: 100 }, 'upside').totals.eggs, 3650);
  const empty = forecast({ hens: 0, cropYieldKg: 0 });
  assert.equal(empty.totals.revenue, 0);
  assert.equal(empty.totals.profit, -12 * 26500);
});

test('rejects malformed assumptions, dates and scenarios', () => {
  for (const overrides of [{ hens: 2.5 }, { layRate: 101 }, { hens: '3' }, { hens: NaN }, { heens: 3 }, null]) {
    assert.throws(() => forecast(overrides), RangeError);
  }
  assert.throws(() => forecast({}, 'invalid'), RangeError);
  for (const start of ['2027-13', '2027-1', '0027-01', '9999-12', false]) {
    assert.throws(() => forecast({}, 'base', start), RangeError);
  }
});

test('Calculus export has a stable default definition hash and uniquely keyed projections', async () => {
  const envelope = await calculusDefinition();
  assert.equal(envelope.schema, 'modeling.definition.v1');
  assert.equal(envelope.definition_hash, 'a791e955338b3ea0ea3ae6614a66ad1daa5fcceeb4e79d1a03bffb1d098b9927');
  assert.notEqual((await calculusDefinition({ hens: 481 })).definition_hash, envelope.definition_hash);
  const projections = calculusProjections(forecast());
  assert.equal(projections.length, 132);
  assert.equal(new Set(projections.map(row => [row.subject_id, row.period_id, row.metric_key].join('/'))).size, 132);
  assert.ok(projections.every(row => Number.isFinite(row.projected_value) && row.unit));
});

const calculusSource = process.env.CALCULUS_SRC;
test('Calculus registry executes the browser model and validates egg price sensitivity', { skip: !calculusSource }, () => {
  const runCalculus = (...args) => JSON.parse(execFileSync('python3', ['integrations/calculus_adapter.py', ...args], {
    cwd: new URL('..', import.meta.url),
    env: { ...process.env, PYTHONPATH: resolve(calculusSource), PYTHONDONTWRITEBYTECODE: '1' },
    encoding: 'utf8',
  }));
  const run = runCalculus('--scenario', 'downside', '--start', '2028-02');
  const expected = forecast({}, 'downside', '2028-02');
  assert.deepEqual(run.summary, expected.totals);
  assert.deepEqual(run.projections, calculusProjections(expected));
  assert.equal(run.work_units, 12);
  const sensitivity = runCalculus('--sensitivity');
  assert.equal(sensitivity.schema, 'modeling.sensitivity.v1');
  assert.equal(sensitivity.run_count, 3);
  assert.equal(sensitivity.estimated_work_units, 36);
  assert.equal(sensitivity.all_validations_pass, true);
  assert.equal(sensitivity.baseline.profit, forecast().totals.profit);
});
