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

## Product shape: three portals plus contracts

Defined by Mariano on a call (2026-12-10).

| Portal | Who | What they see and do |
|---|---|---|
| **Operator** | Person running each farm | Daily report on the farm: hens' and chicks' condition, feed given, paddock rotations, eggs collected. |
| **Investor** | Investors in a farm or the network | Income statement, current status of each farm, projections. |
| **Investor: contracts** (inside the investor portal) | Investors and the holding | Each farm's lease-to-own contract and how much is left on it, the land value per m² for the zone (depending on the parcel's features), and the growing portfolio of lease-to-own contracts. |
| **Customer** | Subscribers and buyers | Subscriptions available to buy. Customers sign up and manage their own subscriptions. |

How the current prototype maps to this:

- *Registro diario* is the first version of the operator portal. It still lacks
  paddock rotation, a hen/chick condition check and a separate pullet (chick) stage.
- *Reporte mensual*, *Tablero* and *Caja* are the start of the investor portal.
  Missing: projections, a proper income statement, and access limited to each
  investor's farms.
- *Clientes y ventas* is an internal admin screen. There is no self-service
  customer portal yet.
- Contracts and land values don't exist yet.

Implication: the app needs **logins and roles** (operator, investor, customer,
admin), and each role sees only its own farms or its own account.

## Business model: land via lease-to-own contracts

The network grows by acquiring farms' land through **rental contracts with an
option to buy**. The holding needs to track, per farm:

- contract term, rent, option price, and how much of the rent counts toward the purchase
- months and money left on each contract
- the land's market value per m² in its zone, adjusted for the parcel's
  features (water, access, slope, soil, services)
- the portfolio as a whole: total obligations, total option value, and
  estimated equity gained as land values move.

Open: who provides land valuations (appraiser, comparables, an index) and how often.

## The business today (Sep-2026 plan)

- One revenue engine: **pasture-raised eggs sold by subscription (CSA)** in
  Valle de Bravo, plus wholesale.
- 900 hens in 3 modules of 300, paddock rotation.
- One Huertas block (24 beds, 480 m²), first planting Feb 2027, no revenue planned.
- Model assumptions: 72% laying rate, 10% annual mortality, 5% broken/rejected,
  80% subscription at $8 / 20% wholesale at $5, ~$2.85 non-labor cost per egg.
- At full volume: ~18,700 eggs/month → ~140 subscribers at 2 dozen/week.
- Funding (Sep plan, superseded 10 Dec 2026 — see answered questions below):
  Ronda 2 had a loan (Tramo A) with a royalty on hens' contribution margin,
  and a $360k product presale (Tramo B) delivered over 3 years. The live
  round is Round 1 equity, investors committing payments in January 2027
  at incorporation.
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

## Future module: investment platform (idea, not scheduled)

Raised by Mariano on a call (2026-12-10). The platform could let people invest
in a specific farm or project, or in the network as a whole, through units
whose price moves with the farms' performance. Example: a unit starts at
$10 MXN, then its value goes up or down with each farm's cash flow.

How it would fit:

- An **offering** is backed by one farm, a project, or the whole network.
- The **unit price** is recalculated from the monthly standard reports
  (cash flow, margin, plan vs. actual), so it relies on the shared core
  being reliable first.
- Investors hold **positions** (units at a cost) and may receive
  **distributions** when farms pay out.
- The existing Ronda 2 instruments (Tramo A loan with royalty, Tramo B presale)
  are early, private versions of the same idea.

Open before building:

- **Legal:** offering units to the public in Mexico likely falls under the
  Ley Fintech and CNBV supervision (equity crowdfunding / "financiamiento
  colectivo"), unless done privately with a small group. Get a lawyer's view
  before any public offer.
- **Valuation:** the formula (multiple of cash flow, NAV of assets, or
  something else) and how often it updates.
- **Liquidity:** whether, when and how investors can sell units.
- **Data trust:** valuations are only as good as the farm data. It needs
  audited or verified numbers, not just self-reported logs.

Prerequisite: at least 6–12 months of real, clean monthly reports from
more than one farm.

## Rules

- Agren has outside shareholders: its data must stand on its own and be
  reportable to them. The owner layer may read from modules, never the reverse.
  No personal data in this repo.
- No investor names or per-person cap table in the repo.

## Open questions — answered 10 Dec 2026 (founder-confirmed)

1. **Hens: yes.** Module 1 arrived 24 Nov 2026 — 397 pullets at 12 weeks,
   as modelled in `projects/valle-de-bravo.json` (source: actual; Module 2
   due 29 Jan 2027, Module 3 on 26 Feb 2027, 400 each). **Actual count
   10 Dec 2026: 395 alive** — 397 placed, 2 weak birds removed 9 Dec 2026
   (0.5% in the first 16 days, below the modelled 1%/month mortality).
   But there is still **no real daily data anywhere**: the app ledger holds
   demo rows only and the Excel bitácora is empty. First laying ~5 Jan 2027
   (18 wk), full lay ~16 Feb 2027 (24 wk). Immediate need: start the daily
   log (deaths/culls, feed kg) from today.
2. **BSF: alive and growing.** The plant is running; the open work is
   sizing it to actually earn the modelled 15% feed saving. Sizing and
   weekly metrics: `research/bsf-15-percent-sizing.md` — ~0.5 t/week of
   waste now, rising to ~2.4 t/week and ~62 m² of active tray surface at
   3 modules (1,197 hens). Mexican SENASICA regulation for larvae in hen
   feed is still uninvestigated.
3. **Data entry: phone/laptop with reliable signal, plus paper/WhatsApp
   capture transcribed later.** Reliable connectivity at the farm removes
   the offline-PWA emergency, but field capture may start on paper or
   WhatsApp, so the app must support same-day back-entry/transcription by
   date. Who exactly transcribes is still unnamed in the repo.
4. **Funding: Round 1 only.** "Ronda 2" (Tramo A loan + royalty, Tramo B
   $360k presale) is superseded and should be removed from the app's
   defaults. The live instrument is the 10 Dec Control Maestro Round 1:
   $1.3M committed (of which $248k paid in by 10 Dec 2026), investors
   committing their payments in January 2027 when the company (sociedad)
   is created by the cofounders. Entity is still in formation
   (S.A.P.I. de C.V. proposed); no terms are closed until then.
5. **Stack: decided in practice, 10 Dec 2026.** The native Vite + Python
   workspace (`src/`, `modules/farm/ledger_*.py`) replaces Streamlit as
   the main interface; Streamlit (`app.py`, `views/`) remains only as a
   legacy view of the same SQLite ledger. Still open before on-site use:
   serving beyond loopback on the farm LAN, logins/roles, backups, and a
   shared database if a second farm is added (see
   `exploration-portals.md` §4).
