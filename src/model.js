// Farm-owned equations. Calculus supplies the definition and projection contracts.
const engineKey = 'agren.farm-projection';
const engineRevision = 'farm-r1';
const modelVersion = 1;

export const defaultAssumptions = Object.freeze({
  hens: 480,
  layRate: 80,
  eggPrice: 54,
  feedKgPerHenDay: 0.115,
  feedPrice: 8.5,
  cropYieldKg: 9600,
  cropPrice: 28,
  cropCostPerKg: 9.5,
  monthlyOverhead: 26500,
});

export const assumptionFields = [
  { key: 'hens', label: 'Gallinas ponedoras', unit: 'gallinas', min: 0, max: 100000, step: 1 },
  { key: 'layRate', label: 'Postura diaria', unit: '%', min: 0, max: 100, step: 0.1 },
  { key: 'eggPrice', label: 'Precio del huevo', unit: 'MXN/docena', min: 0, max: 10000, step: 0.01 },
  { key: 'feedKgPerHenDay', label: 'Alimento diario por gallina', unit: 'kg/gallina', min: 0, max: 1, step: 0.001 },
  { key: 'feedPrice', label: 'Precio del alimento', unit: 'MXN/kg', min: 0, max: 1000, step: 0.01 },
  { key: 'cropYieldKg', label: 'Cosecha anual de cultivos', unit: 'kg/año', min: 0, max: 1000000, step: 1 },
  { key: 'cropPrice', label: 'Precio promedio de cultivos', unit: 'MXN/kg', min: 0, max: 10000, step: 0.01 },
  { key: 'cropCostPerKg', label: 'Costo de producción de cultivos', unit: 'MXN/kg', min: 0, max: 10000, step: 0.01 },
  { key: 'monthlyOverhead', label: 'Gastos fijos mensuales', unit: 'MXN/mes', min: 0, max: 10000000, step: 1 },
];

// Display text for each scenario. `scenarios` below feeds the Calculus definition hash,
// so its English labels stay as they are and the interface reads this table instead.
export const scenarioText = {
  downside: { label: 'Pesimista', description: '15% menos huevos y cultivos, y 10% más en el precio del alimento.' },
  base: { label: 'Base', description: 'Los rendimientos y precios siguen tus supuestos de planeación.' },
  upside: { label: 'Optimista', description: '10% más huevos y cultivos, y 5% menos en el precio del alimento.' },
}

export const scenarios = {
  downside: {
    label: 'Downside', description: '15% lower egg and crop yields, 10% higher feed price.',
    yieldFactor: 0.85, feedPriceFactor: 1.1,
  },
  base: {
    label: 'Base', description: 'Yields and prices follow your planning assumptions.',
    yieldFactor: 1, feedPriceFactor: 1,
  },
  upside: {
    label: 'Upside', description: '10% higher egg and crop yields, 5% lower feed price.',
    yieldFactor: 1.1, feedPriceFactor: 0.95,
  },
};

// Illustrative Jan–Dec share of each crop's annual harvest. Growing costs are
// recognized in the harvest month. The model assumes that all production sells.
const cropPlan = {
  tomatoes: { sharePercent: 60, harvestPercent: [2, 2, 4, 6, 10, 15, 18, 16, 12, 8, 4, 3] },
  greens: { sharePercent: 40, harvestPercent: [9, 9, 10, 10, 9, 7, 6, 6, 7, 8, 9, 10] },
};

export function validateAssumptions(overrides = {}) {
  if (!overrides || typeof overrides !== 'object' || Array.isArray(overrides)) {
    throw new RangeError('Los supuestos de planeación deben ser un objeto.');
  }
  for (const key of Object.keys(overrides)) {
    if (!Object.hasOwn(defaultAssumptions, key)) throw new RangeError('Supuesto desconocido: ' + key);
  }
  const assumptions = { ...defaultAssumptions, ...overrides };
  for (const { key, label, min, max, step } of assumptionFields) {
    const value = assumptions[key];
    const increment = value / step;
    if (!Number.isFinite(value) || value < min || value > max ||
        Math.abs(increment - Math.round(increment)) > 1e-7) {
      throw new RangeError(label + ' debe estar entre ' + min + ' y ' + max + ', en incrementos de ' + step + '.');
    }
    assumptions[key] = Number(value.toFixed(Math.round(-Math.log10(step))));
  }
  return assumptions;
}

function rounded(value) {
  return Math.round(value * 100) / 100;
}

// Difference of rounded cumulative harvests allocates the entire annual weight
// across months, even for fractional scenario yields.
function cropCalendar(annualKg, plan) {
  let share = 0;
  return plan.harvestPercent.map((portion) => {
    const previous = Math.round(annualKg * share);
    share += portion;
    return (Math.round(annualKg * share) - previous) / 100;
  });
}

export function forecast(overrides = {}, scenario = 'base', startMonth = '2027-01') {
  const assumptions = validateAssumptions(overrides);
  if (!Object.hasOwn(scenarios, scenario)) throw new RangeError('Escenario de proyección desconocido.');
  if (typeof startMonth !== 'string' || !/^(?:19\d{2}|[2-9]\d{3})-(0[1-9]|1[0-2])$/.test(startMonth) ||
      startMonth > '9999-01') throw new RangeError('Usa un mes de inicio entre 1900-01 y 9999-01.');
  const [startYear, startNumber] = startMonth.split('-').map(Number);
  const { yieldFactor, feedPriceFactor } = scenarios[scenario];
  const annualHarvest = rounded(assumptions.cropYieldKg * yieldFactor);
  const annualTomatoes = rounded(annualHarvest * cropPlan.tomatoes.sharePercent / 100);
  const tomatoes = cropCalendar(annualTomatoes, cropPlan.tomatoes);
  const greens = cropCalendar(rounded(annualHarvest - annualTomatoes), cropPlan.greens);
  const months = [];
  const totals = {};
  for (let offset = 0; offset < 12; offset++) {
    const date = new Date(Date.UTC(startYear, startNumber + offset, 0));
    const days = date.getUTCDate();
    const calendarMonth = date.getUTCMonth();
    const month = date.toISOString().slice(0, 7);
    const eggs = Math.round(days * assumptions.hens * Math.min(1, assumptions.layRate / 100 * yieldFactor));
    const tomatoKg = tomatoes[calendarMonth];
    const greensKg = greens[calendarMonth];
    const cropKg = rounded(tomatoKg + greensKg);
    const eggRevenue = rounded(eggs * assumptions.eggPrice / 12);
    const cropRevenue = rounded(cropKg * assumptions.cropPrice);
    const feedCost = rounded(days * assumptions.hens * assumptions.feedKgPerHenDay * assumptions.feedPrice * feedPriceFactor);
    const cropCost = rounded(cropKg * assumptions.cropCostPerKg);
    const overhead = assumptions.monthlyOverhead;
    const revenue = rounded(eggRevenue + cropRevenue);
    const cost = rounded(feedCost + cropCost + overhead);
    const row = {
      eggs, tomatoKg, greensKg, cropKg, eggRevenue, cropRevenue, revenue,
      feedCost, cropCost, overhead, cost, profit: rounded(revenue - cost),
    };
    months.push({ month, ...row });
    for (const [metric, value] of Object.entries(row)) {
      totals[metric] = rounded((totals[metric] ?? 0) + value);
    }
  }
  return { modelVersion, scenario, startMonth, assumptions, months, totals };
}

const projectionMetrics = [
  ['layers', 'eggs', 'eggs'], ['tomatoes', 'tomatoKg', 'kg'], ['greens', 'greensKg', 'kg'],
  ['layers', 'eggRevenue', 'MXN'], ['crops', 'cropRevenue', 'MXN'], ['layers', 'feedCost', 'MXN'],
  ['crops', 'cropCost', 'MXN'], ['farm', 'overhead', 'MXN'], ['farm', 'revenue', 'MXN'],
  ['farm', 'cost', 'MXN'], ['farm', 'profit', 'MXN'],
];

export function calculusProjections(run) {
  return run.months.flatMap((row) => projectionMetrics.map(([subject, metric, unit]) => ({
    subject_id: subject, period_id: row.month, metric_key: metric, projected_value: row[metric], unit,
  })));
}

function canonicalize(value) {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonicalize(value[key])]));
  }
  return value;
}

export async function calculusDefinition(overrides = {}) {
  const definition = {
    engine_key: engineKey, schema_version: 1, currency: 'MXN',
    assumptions: validateAssumptions(overrides), crops: structuredClone(cropPlan), scenarios: structuredClone(scenarios),
  };
  const bytes = new TextEncoder().encode(JSON.stringify(canonicalize(definition)));
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const hash = Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return {
    schema: 'modeling.definition.v1', product_id: 'agren', model_id: 'farm-projection',
    model_version: modelVersion, definition_schema_version: 1, engine_key: engineKey,
    engine_revision: engineRevision, definition_hash: hash, definition,
  };
}
