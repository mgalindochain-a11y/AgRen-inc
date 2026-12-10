# AgRen app — starting brief

Sources: the "Becker 2.0" Cowork project (Sep-2026 rebuild) and the
direction agreed in `marshals-inc/og.md` after the first sit-down.

## December 2026 status

The founder confirms that the farm project has yet to incorporate. References in the September plan to shareholders or financing describe planning assumptions. Ownership, signatories, fiscal registration and any commitments require their own evidence. The planning workspace keeps a decision register, a contribution ledger and pilot-order terms for this stage.

## Where this app fits

The bigger plan is a holding OS with three layers:

1. **Business modules** (farm, pools, store, brands), each with its own data and KPIs.
2. **Shared core**: cash, people, suppliers, time, and one standard monthly
   output per business.
3. **Owner layer**: goals, capital and time allocation across businesses.

**This repo is module 1: the farm (Agren).** It also defines the first version of
the shared-core standard output, which later modules must reuse.

Feature filter: does it help the business run without the owner, or help the
owner decide where to put time and money? If neither, skip it.

## The business today (Sep-2026 plan)

- One revenue engine: **pasture-raised eggs sold by subscription (CSA)** in
  Valle de Bravo, plus wholesale.
- 900 hens in 3 modules of 300, paddock rotation.
- One Huertas block (24 beds, 480 m²), first planting Feb 2027, no revenue planned.
- Model assumptions: 72% laying rate, 10% annual mortality, 5% broken/rejected,
  80% subscription at $8 / 20% wholesale at $5, ~$2.85 non-labor cost per egg.
- At full volume: ~18,700 eggs/month → ~140 subscribers at 2 dozen/week.
- Funding: Ronda 2 has a loan (Tramo A) with a royalty on hens' contribution
  margin, and a $360k product presale (Tramo B) delivered over 3 years.
- The financial model lives in Excel. Every operating number is still an assumption.

## What to build first (option A)

**Daily log + actual vs. plan.**

- Phone-friendly daily capture: eggs collected, broken/rejected, hen count and
  mortality, feed used, notes; bed activity for Huertas.
- Dashboard comparing actuals to the Sep model: laying rate, cost per egg,
  mortality, and later subscription share.
- Monthly standard output (shared core v1):
  revenue, costs, margin, cash, capex and funding received, commitments
  (Ronda 2 interest/royalty, presale balance owed, payroll), cash runway,
  3 health KPIs, plan vs. actual, owner hours (weekly estimate).

Later, in order: sales (subscribers, deliveries, presale balance) → investor /
finance view (runway, royalty calc, monthly report).

The Excel workbook stays as the plan. The app is where actuals come from.

## Rules

- Agren has outside shareholders: its data must stand on its own and be
  reportable to them. The owner layer may read from modules, never the reverse.
  No personal data in this repo.
- No investor names or per-person cap table in the repo.

## Open questions (they set module 1's scope)

1. Did the module-1 hens arrive in November? Is there any real data yet?
2. Is the BSF (black soldier fly larvae) line alive or dead?
3. Who enters the data, on what device, and is there internet on site?
4. Where does Ronda 2 stand?
5. Stack: reuse Streamlit from `marshals-inc`, or something better for
   phone-first data entry?
