# BSF sizing: what it takes to earn the model's 15% feed saving

Derived 2026-12-10 from `projects/valle-de-bravo.json` and
`control-maestro-spec.md`. Founder-confirmed: the larvae plant is running and
growing. These figures size the *target*; they are planning assumptions to
replace with one week of weighed measurements.

## Assumptions (validate on site)

| Parameter | Value | Source |
|---|---|---|
| Feed per adult hen | 0.115 kg/day | Control Maestro `Supuestos` B20 |
| Feed price | $13.00 MXN/kg ($520 / 40 kg sack) | `Supuestos` B29 |
| Modelled saving | 15% flat multiplier on feed cost | `Supuestos` B21 |
| Feed dry matter | ~88% | standard layer feed |
| Fresh larvae dry matter | ~35% | typical fresh BSF larvae |
| Waste → fresh larvae | 15% wet-to-wet (range 12–18%) | planning assumption only |
| Tray yield | 10 kg fresh / m² / 12-day cycle (range 8–15 kg, 10–14 d) | planning assumption only |

The 15% in the Excel/model is a cost multiplier, not a ration. Earning it
means *removing* 15% of purchased feed weight and replacing the nutrients
with larvae — roughly 2.5 kg of fresh larvae per 1 kg of feed saved
(dry-matter equivalent, before amino-acid/energy balancing).

## Ramp (feed-equivalent hens drive feed use; pullets eat 65–80% of adult)

| Stage | Feed-eq. hens | Feed saved (15%) | Fresh larvae | Waste in @15% | Active tray m²* |
|---|---|---|---|---|---|
| Now — M1 pullets (10 Dec 2026) | 258 | 31 kg/wk | 78 kg/wk | 0.52 t/wk | 13 |
| 5 Jan 2027 — M1 adult (18 wk) | 397 | 48 kg/wk | 121 kg/wk | 0.80 t/wk | 21 |
| 29 Jan 2027 — M2 arrives | 657 | 79 kg/wk | 199 kg/wk | 1.33 t/wk | 34 |
| 26 Feb 2027 — M3 arrives | 977 | 118 kg/wk | 297 kg/wk | 1.98 t/wk | 51 |
| 26 Mar 2027 | 1,117 | 135 kg/wk | 339 kg/wk | 2.26 t/wk | 58 |
| Full adult — 3 modules | 1,197 | 145 kg/wk | 363 kg/wk | 2.42 t/wk | 62 |

\*Active tray surface at 10 kg/m² per 12-day cycle. Range at full scale:
41–91 m² (8–15 kg/m², 10–14 d). Add nursery, prepupae separation, aisles and
waste receiving: roughly 1.5–2× active area in total covered footprint
(~90–130 m² at full scale). Waste range at full scale: 2.0 t/wk (at 18%
conversion) to 3.0 t/wk (at 12%).

Rule of thumb: ~5 m² active tray and ~0.67 t waste per week for every
100 kg of fresh larvae per week.

## Economics check

- Full scale saving: 7.54 t/yr × $13 ≈ **$98,000 MXN/yr**, vs. budgeted
  larvae-plant operation $1,500/month = $18,000/yr → ~$80k/yr before
  substrate transport, labor beyond the fixed payroll, and capex.
- Module-1-only saving: ~$23k/yr now (pullets) to $32k/yr (adult) vs. the
  same $18k/yr cost → marginal until Modules 2–3 are in. BSF pays at scale.

## Measure for one week, then re-size

Record daily, by tray batch: waste in (kg, by source), larvae harvested
(fresh kg), tray m², cycle days. Weekly KPIs for the operator log:

- conversion % = fresh larvae kg ÷ waste kg (target ≥15% to hit the table)
- yield = fresh kg ÷ tray m² ÷ cycle days
- purchased feed kg per feed-equivalent hen-day (should fall ~15% with
  laying rate held constant — the only proof the saving is real)
- feed cost per dozen eggs

## Caveats

- Substrate: vegetable/kitchen/garden and crop waste fits the current
  links ("turns waste into feed"; pigs eat waste, pigs/vegetable boxes are
  fed). Manure- or meat-based substrates raise SENASICA sanitary questions
  for a laying-hen feed chain — Mexican regulation for BSF larvae in
  poultry feed is **not yet investigated** (see
  `regenerative-units-valle-de-bravo.md` §6).
- Fresh larvae fed as-is are ~65% water, so logistics scale fast: at full
  scale the plant moves ~2.4 t/week of waste in and ~0.36 t/week of larvae
  out to the mobiles. A dried-meal route needs only ~141 kg/week of product
  at full scale but adds drying energy/capex.
- Larvae displace feed nutrients, not bulk 1:1 in a formulated ration;
  confirm inclusion rate against laying rate and egg size in the feed trial.
