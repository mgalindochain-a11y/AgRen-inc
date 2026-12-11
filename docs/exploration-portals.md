# Exploration: portals, land contracts and investor value

Working notes (2026-12-10). The ideas here aren't decisions yet. They build on
[brief.md](brief.md) and [system-uml.md](system-uml.md).

## 1. The four ways people use the system

| | Operator | Investor | Customer | Admin / holding |
|---|---|---|---|---|
| Device | Phone, at the farm | Laptop or phone | Phone | Laptop |
| How often | Daily | Monthly, plus alerts | Weekly | Daily |
| Sees | Only their own farm | Only the farms or offerings they invested in | Only their own account | Everything |
| Writes | Daily log, rotations, health, photos | Nothing, read-only | Subscription, address, pauses | Everything else |

The rule that matters most is that **operators write facts and investors read
results**. Investors never edit numbers, and an operator never sees money that
isn't their farm's.

### Operator portal
- **Daily checklist** in under 3 minutes:
  - eggs collected and rejected
  - deaths
  - feed given
  - water OK
  - flock condition (simple 1–5 score)
  - paddock move (yes/no, to which one)
  - optional photo
- **Chicks (pullets)** as their own stage: arrival, weight checks, then moved to laying.
- **Alerts** that come back to the operator, so the app is useful to them and not just a reporting chore:
  - laying rate below plan 3 days in a row
  - a mortality spike
  - paddock overdue for rotation
- **Offline first.** Rural signal is unreliable, so entries save on the phone and sync later. This is the main reason Streamlit won't be enough here.

### Investor portal
- **Per farm:** income statement for the month and year to date, actual vs. plan, cash, runway, and the 3 health indicators.
- **Projections:** base, low and high scenarios, built from the plan's assumptions
  and replaced month by month with actual results. One example: if the laying rate
  stays at what was actually measured, what does next year look like?
- **Contracts tab** (section 2).
- **Documents:** contracts, reports and capital calls.
- **Later:** the unit value (section 3).

### Customer portal
- **Plans:** 1 or 2 dozen a week, the delivery zone and the price.
- **Sign-up and payment.** Card or OXXO through a payment provider (Mercado Pago, Conekta or Stripe MX).
- **Self-service:** pause, skip a week, change quantity, update address.
- **"Where your eggs come from":** the farm and pack date for each delivery. This
  reuses lot tracing (ProductLot) and turns it into a selling point for pasture-raised eggs.
- **Referrals.** About 140 subscribers per 900 hens is the commercial challenge, and referrals are the cheapest way to get there.

## 2. Land: lease-to-own contracts

### What to track per contract
- the parcel: area, zone, and the features that drive its value (water, road access, slope, soil, services, distance to town)
- the term, monthly rent, option price, and the share of rent credited toward the purchase
- payments made, months left, money left, and the deadline to exercise the option
- the land value over time (per m², with source and method)

### Worked example (illustrative numbers)

| | |
|---|---|
| Parcel | 2 ha = 20,000 m² |
| Value at signing | $250/m² → $5.0M |
| Option price | $5.0M, fixed at signing |
| Term | 60 months, rent $25,000/month |
| Rent credited to purchase | 50% → $750,000 after 5 years |
| Land appreciation | 6%/year → value after 5 years about $6.69M |
| Cost to exercise | $5.0M − $0.75M = $4.25M |
| **Equity on exercising** | $6.69M − $4.25M ≈ **$2.44M** |

The portfolio view adds these up across all contracts:
- total rent still owed
- total cost to exercise
- current land value
- estimated equity
- contracts close to their exercise deadline

### Mexico-specific risks to check early
- **Ejido land.** A large share of rural land in Mexico is ejido land. It
  generally can't be sold to outsiders until it has full private ownership
  (*dominio pleno*), and that process takes time. A lease-to-own contract on
  ejido land may not let you actually buy it. Check the land's legal status before signing.
- **Valuation source:** a certified appraiser (*perito valuador*) for each
  contract, comparable sales in the area, or a simple per-zone index we update ourselves.
  Appraisals cost money, so maybe one at signing and an index afterwards.
- **Contract form:** lease with purchase option vs. a promise-to-sell
  agreement, and the tax treatment of credited rent. Needs a notary or lawyer.

## 3. How investor units could be priced

The land idea and the unit idea fit together. Three ways to set a unit's value:

1. **Net asset value:**
   - land equity from the contracts
   - plus equipment and flock value
   - plus cash
   - minus debt and the presale still owed
   - all divided by the number of units

   It's stable, easy to explain, and grows with land equity, but it ignores how well the farm is run.
2. **Cash-flow multiple:** about the last 12 months of cash flow times a multiple. It rewards good operations but swings a lot, and a new farm with no revenue comes out near zero.
3. **Hybrid:** net asset value plus a performance adjustment based on how far actual cash flow is above or below plan. It moves up and down "with the farms' cash flow", as Mariano described, without being wild.

Recommendation: start with the **hybrid**, published monthly with the formula visible
to investors. Whichever we choose, a public offering still needs the CNBV legal review.

## 4. Technology implications

The prototype (Streamlit + SQLite) was right for testing the daily log and
the report. The three portals need more:

| Need | Why |
|---|---|
| Real logins and roles | Every portal shows different data to different people |
| Row-level access | An investor in Farm A must never see Farm B |
| Shared database (e.g. Postgres) | Several farms and users writing at once |
| Offline-capable phone app for operators | Unreliable signal at the farms |
| Payments | Customer portal |
| Audit trail | Investor numbers and unit prices must be traceable to the logs behind them |

A likely shape:
- **Backend:** one database with auth and row-level security, Supabase or similar.
- **Operator:** a phone web app that works offline (PWA).
- **Investors, customers and admin:** one web app with role-based routing.

The current code is useful here: the shared-core report, the plan math and the
metrics can move over as-is.

## 5. Questions this raises

1. Will operators be employees, or partners with their own stake in their farm?
   That changes what they should see.
2. Do investors invest in a farm, a project, or the network? One of these first, or all three?
3. How many farms and contracts do you expect in the next 12–24 months?
   That decides how much of section 4 is needed now.
4. Do any current or target parcels sit on ejido land?
5. Should customers be able to choose which farm their eggs come from, or is
   that just shown on each delivery?
