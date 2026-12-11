# Agren Control Maestro (2026-12-01c) - computation spec for a Python engine

Source: `Agren_Control_Maestro_2026-12-01c.xlsx` (the 1 Dec master Excel, kept outside the repo) (read only).
The 'Capital' sheet was not opened. Where a formula links to it, only the link is mentioned.
Monthly series: `/private/tmp/claude-501/s/510359772615/scratchpad/control_maestro_monthly.csv` (60 rows, Nov-2026 to Oct-2031, plus per-module hens, cost lines, cash lines).

Validation status: I re-implemented in Python (a) hens alive, equivalent hens, eggs, feed, health, restock provision and spent hens, (b) broiler sales, revenue and cost, and (c) fixed costs. All 60 months match the cached Excel values to 1e-6 relative error. Items marked VERIFIED were reproduced that way. The cash-flow rules were read from formulas and checked against cached totals.

## 0. Global conventions

- Timeline: 60 months, Nov-2026 (col C) to Oct-2031 (col BJ). The same C..BJ layout is used in 'Estado de Resultados', 'Gallinas' (row 19 onward), 'Pollos Proyección', 'Proyección 5 Años' (row 40 onward) and 'Modelo 5 Años' (rows 30 onward, with annual total columns O, AB, AO, ... inserted).
- Fiscal year: Nov to Oct. 'Año 1' = nov-26..oct-27, ... 'Año 5' = nov-30..oct-31. This is hard-coded as constants 1..5 in 'Proyección 5 Años'!C41:BJ41 and 'Resultados por Unidad'!B33:BI33. Annual figures are SUMIF/AVERAGEIF on those rows.
- Cutoff date (`Supuestos`!B6 = 2026-12-01, mirrored in 'Supuestos Calc'!B5). It affects (i) mortality start (see 1.2) and (ii) the first 24 months of cash (see 4.5). Everything else ignores it.
- Days per month: `Supuestos`!B10 = 30.4, used for both eggs and feed. Calendar days are NOT used, except for pro-rating the arrival month of a lot.
- 'Supuestos Calc' (hidden) is a mirror of `Supuestos` (same numbers, with F-column aliases) plus a monthly table at rows 41-100 (A=month, F=pigs on farm, G=pig lots sold, H=egg+spent-hen+broiler revenue, I=pig revenue, J=feed+health+maintenance+broiler cost, K=pig feed). Columns B-E of that table (the old "curva lote 1 / lotes 2 y 3") are NOT referenced by any formula, so they are dead.
- 'Calc' (hidden) is only "budget minus actual, still payable" by concept and month. It feeds 'Flujo' (see 4.5).
- Key parameters (all in `Supuestos`):

| Parameter | Cell | Value |
|---|---|---|
| Mature lay rate | B19 | 0.72 |
| Feed per adult hen | B20 | 0.115 kg/day |
| Feed bag price (40 kg) | B29 | 520, so 13.00 MXN/kg |
| Larvae/grazing feed saving | B21 | 0.15 |
| Monthly mortality | B22 | 0.01 |
| Health and bedding | B30 | 4 MXN per feed-equivalent hen per month |
| Packaging | B31 | 0.35 MXN per egg |
| Maintenance and energy | B32 | 500 per active module per month |
| Delivery fuel | B33 | 5,000 per month from Jan-2027 |
| Chick (pullet) freight per lot | B35 | 2,000 |
| Spent-hen price | B17 | 60 per bird |
| Egg price, CSA / wholesale / CSA share | B14 / B15 / B16 | 8 / 5 / 0.64, so average 6.92 |
| Humidity no-intake window | B197 / B198 | months 7 to 10 (Jul-Oct) |

## 1. Laying hens

### 1.1 Module table (`Supuestos`!A172:J176, mirrored in 'Gallinas'!A8:R11)
Per module (up to 4):
- B = initial hens (397, 400, 400, 400)
- C = arrival date (2026-11-24, 2027-01-29, 2027-02-26, 2027-05-15)
- D = age in weeks at arrival (12)
- E = life in months until restock (16)
- F = first-restock shift in months (-4, -3, 0, 0)
- H = price per pullet for restocks (120)
- I = eggmobile cost (152,300)
- J = eggmobile payment date

A module with 0 hens is unused. 'Gallinas'!E8:E11 = hens per lot, P = shift, Q = life, R = restock price.

### 1.2 Lot arrival calendar ('Gallinas'!T8:AA11, 8 lots per module)
- Lot 1 arrival T = C (module entry date).
- Lot 2 arrival U = `shift(EDATE(T, Q+P))`. So the first restock happens Q+P months after entry (16-4 = 12 months for module 1; 16-3 = 13 for module 2).
- Lot n>=3 arrival = `shift(EDATE(previous arrival, Q))`. The chain runs from the already-shifted date, so a humidity shift carries forward permanently.
- `shift(d)` is the July-October no-intake rule. If MONTH(d) is in [B197, B198] = [7, 10]:
  - Let a = month - 7 + 1 (months since window start, inclusive) and b = 10 - month + 1.
  - If a <= b (July, August) the arrival moves BACK to `DATE(year, 6, MIN(day, 28))`.
  - Otherwise (September, October) it moves FORWARD to `DATE(year, 11, MIN(day, 28))`.
  - Dates outside Jul-Oct are untouched, and the day is NOT capped in that case.
  - The day is capped at 28 only on a shifted date. This is why module 2 lot 4 becomes 2030-11-28 and not 11-29.
- The initial arrival date (T) is never shifted, even if it falls in Jul-Oct.
- Results (VERIFIED):
  - Module 1: 2026-11-24, 2027-11-24, 2029-03-24, 2030-06-24 (shifted from July), 2031-11-24.
  - Module 2: 2027-01-29, 2028-02-29, 2029-06-29, 2030-11-28 (shifted from Oct), 2032-03-28.
  - Module 3: 2027-02-26, 2028-06-26, 2029-11-26, 2031-03-26.
  - Module 4: 2027-05-15, 2028-11-15, 2030-03-15, 2031-06-15.
- Any lot arriving in a month replaces the module in that month (see 1.5).

### 1.3 Per module, per month (rows 20-27 for module 1, and +9 rows for each next module)
- r20, months since first lot: -1 if the module is unused or the month is before the entry month, else the month difference.
- r21, current lot n = COUNTIF(arrival dates <= end of month). A lot that arrives on, say, the 29th counts for the whole month.
- r22, months since this lot's arrival month (0 in the arrival month).
- **Hens alive (r23)** = `MAX(0, E - bajas_logged) * (1 - 0.01)^k`
  - `bajas_logged` is the sum of the Bitácora (Gallinas!A69:C420) for the module with date >= lot arrival and <= end of month. The log is empty in this file.
  - `k = MAX(0, monthdiff(month, MAX(first-of-cutoff-month, first-of-lot-arrival-month)))`.
  - So mortality is geometric, applied at the monthly step, compounding from the arrival month. The arrival month itself has k=0, so the full lot is alive.
  - For a lot that arrived before the cutoff (module 1 lot 1), k counts from Dec-2026. Nov-26 and Dec-26 both show 397, and Jan-27 shows 393.03.
  - After a restock, the lot restarts at the full E (400 or 397), not at the surviving count.
  - There are no deaths inside the arrival month and no end-of-life cull month other than the swap.
- **Age (r27)** = `D + MAX(0, DATE(y, m, 15) - lot_arrival_date) / 7` weeks. This is measured at the 15th of the month ("mid-month"), with fractional weeks (days/7). If the lot arrives after the 15th, age = D in that month. Blank when the module is not yet active.
- **Curves** (`Supuestos`!B103:I105) are STEP lookups, not interpolated. `MATCH(age, B103:I103, 1)` picks the largest threshold <= age.

| Age from (weeks) | 0 | 16 | 18 | 20 | 22 | 24 | 65 | 85 |
|---|---|---|---|---|---|---|---|---|
| Feed factor (% of adult) | 0.65 | 0.80 | 1 | 1 | 1 | 1 | 1 | 1 |
| Lay factor (% of 0.72) | 0 | 0 | 0.15 | 0.50 | 0.80 | 1 | 0.90 | 0.75 |

  - Age 17.9 gives the 16-week row (0.80 feed, 0 lay). Age 24.0 gives full lay. Age 85+ stays at 0.75 forever.
- **Arrival-month pro-ration**: if r22 = 0, both factors are multiplied by `(EOMONTH - arrival_date + 1) / days_in_month`. Example: module 1 in Nov-26 has arrival 24-Nov, so 7/30 = 0.2333 times 0.65 = 0.1517 (cell C24).
  - Because this applies to the whole new lot (and the old lot is already gone), a restock month under-counts feed and eggs relative to reality.
  - The initial lot also gets this pro-ration. For restock months the old hens are dropped entirely (no overlap).
- **Spent hens sold (r26)**: if r20 > 0 and r22 = 0 (the month a new lot arrives), spent hens = the previous month's hens alive for that module (`C23`). Revenue = spent hens x 60, booked in the restock month ('Estado de Resultados' r18 = Gallinas r63 x 60). VERIFIED. The initial lot month never produces spent hens (r20 = 0).

### 1.4 Aggregates ('Gallinas' rows 57-63; 'Estado de Resultados' rows 6-14)
- hens alive (r57) = sum of modules.
- active modules (r58) = count of modules with hens alive > 0.
- feed-equivalent hens (r59) = sum of alive x feed factor.
- lay-equivalent hens (r60) = sum of alive x lay factor.
- hens in lay (r61) = alive hens of modules whose lay factor > 0 (informational).
- lots restocked (r62) = count of modules with r20 > 0 and r22 = 0.
- spent hens (r63).

### 1.5 Eggs and income ('Estado de Resultados')
- **Eggs/month (r12)** = lay-equivalent hens x 0.72 x 30.4. Always 30.4, regardless of the calendar month length. VERIFIED.
- Egg revenue (r17) = eggs x 6.92. 6.92 = 0.64 x 8 + 0.36 x 5 (all eggs are assumed sold, with no inventory or breakage).
- Spent-hen revenue (r18) = spent hens x 60.

### 1.6 Variable costs ('Estado de Resultados' rows 22-27; VERIFIED)
- **Feed (r22)** = feed-equivalent hens x 0.115 kg x 30.4 days x 13 MXN/kg x (1 - 0.15). The 15% larvae saving is a flat multiplier on the cost.
- **Health and bedding (r23)** = feed-equivalent hens x 4. Quirk: it is driven by the feed-equivalent hen count (not live hens), so growing pullets cost less.
- **Maintenance (r24)** = 500 x number of active modules.
- **Packaging (r25)** = 0.35 x eggs.
- **Delivery fuel (r26)** = 5,000 per month from Jan-2027 (hard-coded date), else 0.
- **Restock provision (r27)** = sum over modules with hens alive > 0 of `(E_module x R_module + 2000) / Q_module`. For example module 1 = (397 x 120 + 2000) / 16 = 3,102.5 per month, from the module's first month (including the arrival month) until the end of the horizon.
  - It uses the initial lot size E and the full life Q (16). It ignores the first-restock shift P and any mortality.
  - It does not stop in restock months.
  - It runs from month 1 for module 1, so FY1 already accrues 115,355 although no restock happens in FY1.

### 1.7 Restocking: how it is booked (both, but at different places)
1. P&L accrual: the monthly "Reposición de parvada (provisión)" (r27) is a VARIABLE cost inside total variable costs, EBITDA and the per-unit results (it is part of the hens unit costs).
2. Cash: the actual purchase of each restock lot is a CAPEX line in `Presupuesto` (concept "Pollitas (lotes 1, 2 y 3)", type CAPEX via 'Conceptos'). Rows 338-372 (detail "Reposición módulo m: lote n"), amount = E x R + 2000 (49,640 for module 1; 50,000 for the other modules), dated `EDATE(C_module, Q + P + (n-2) x Q)`.
   - These feed the CAPEX line in cash flow ('Flujo' via 'Seguimiento' row 22 and 'Proyección 5 Años' r50).
   - For months 25 onward, free cash flow = EBITDA + provision - CAPEX, so the provision is added back and replaced by the real purchase.
   - So cash and EBITDA are consistent in total, but not in timing, and the amounts differ (see ambiguities).
3. The Presupuesto purchase date IGNORES the Jul-Oct shift (it uses the unshifted EDATE chain), while the arrival date in 'Gallinas' is shifted. Month mismatches (VERIFIED against the cached dates):
   - module 1 lot 4: purchase 2030-07-24 vs arrival 2030-06-24
   - module 2 lot 4: 2030-10-29 vs 2030-11-28
   - module 3 lots 3 and 4: 2029-10-26 vs 2029-11-26, and 2031-02-26 vs 2031-03-26
   - module 4 lots 2, 3 and 4: 2028-09-15 vs 2028-11-15, 2030-01-15 vs 2030-03-15, 2031-05-15 vs 2031-06-15
   - Presupuesto drift comes from computing the nth purchase date from the original date, whereas Gallinas chains from the shifted date.
4. The initial lots are CAPEX too: lot 1 (13,000 advance + 36,640 balance), module 2 (2 x 25,000 on 2026-12-29 and 2027-01-29), module 3 (2 x 25,000 on 2027-01-26 and 2027-02-26) and module 4 (50,000 on 2027-05-15).

## 2. Broilers ('Pollos Proyección'; parameters `Supuestos`!A180:H193)

- Pen table (4 pens): birds per cycle 50, first arrival dates 2027-04-01, 04-22, 05-13, 06-03; weeks in farm E = 10; rest weeks F = 2; chick price G = 18 per bird; pen cost H = 12,000; pen payment date 2027-03-15. Note D (chick age in days) is not used in any calculation.
- Parameters: mortality per cycle 5% (B187); feed per bird 5 kg (B188), which uses the same 13 MXN/kg and the same 15% saving; carcass weight 2.2 kg (B189); price 140 per kg carcass (B190); slaughter 30 per bird (B191); packaging and label 8 per bird (B192); brooder and feeders 15,000 once, booked with pen 1 in `Presupuesto` (B193).
- **Cycle arrival chain** (rows 35-38, 30 cycles in cols C..AF):
  - Cycle 1 arrival = pen first date.
  - Cycle k arrival: `cand = prev_arrival + (E + F) * 7` days (84 days). If MONTH(cand) is in [7, 10] (month of ARRIVAL), then arrival = `DATE(YEAR(cand), 11, 1) + (pen_first_date - pen1_first_date)`, i.e. Nov 1 plus the pen's stagger vs pen 1 (0, 21, 42 or 63 days). Otherwise arrival = cand.
  - There is no repeated check, so the postponed arrival can itself fall in Nov or later. The stagger offset is added after postponement.
  - The first arrival of each pen is never checked against the window.
- **Sale date (rows 40-43)** = arrival + E x 7 days (70 days). A sale CAN fall in Jul-Oct, since only arrivals are restricted. For example pen 1 cycle 2 arrives 2027-06-24 and is sold 2027-09-02.
- **Month of sale**: a cycle is sold in the month containing the sale date (COUNTIFS on the date row). Cycles sold per pen per month (rows 6, 11, 16, 21) x birds per cycle.
- Birds sold (rows 7, 12, ...) = cycles x 50 x (1 - 0.05) = 47.5 per cycle. Fractional birds are kept.
- Revenue = birds sold x 2.2 x 140 = 308 per bird.
- **Cost, all booked in the SALE month** (rows 9, 14, ...) = cycles x 50 x (18 + 5 x 13 x 0.85) + birds sold x (30 + 8).
  - Chicks and feed are charged on the birds STARTED (50), and slaughter plus packaging on birds SOLD (47.5).
  - Cost per cycle = 50 x (18 + 55.25) + 47.5 x 38 = 3,662.5 + 1,805 = 5,467.5. There is no cash timing: chicks and feed are expensed at sale.
- Totals: 'Pollos Proyección' rows 27-29 feed 'Estado de Resultados' rows 62, 60, 61 (revenue 60 is part of total revenue 20; cost 61 is part of total variable costs 30).
- The sheet 'Pollos' is an empty operational log (real batches and deaths) and does not feed the projection.
- Pen CAPEX (`Presupuesto` rows 375-378): 12,000 per pen (+15,000 brooder with pen 1), all dated 2027-03-15 (see the cash-flow gap in 4.5).

## 3. Pigs

- The calendar is typed, not computed: `Supuestos`!A109:C169 (one row per month, Nov-2026..Oct-2031). Column B = pigs on farm, column C = lots sold (1 = 10 pigs, 0.4 = 4 pigs). Mirrored to 'Supuestos Calc' F41:G100.
- Current values: 4 pigs on farm from Jan-2027; a sale of 0.4 lot (4 pigs) every 4 months: May-27, Sep-27, Jan-28, May-28, Sep-28, Jan-29, May-29, Sep-29, Jan-30, May-30, Sep-30, Jan-31, May-31, Sep-31.
- Revenue = lots sold x 45,000 (10 pigs x 100 kg x 45); a 0.4 lot gives 18,000 (ER r19).
- Feed (ER r28) = pigs on farm x 560 x (1-0.25) but gross feed is set to 0, so it is 0.
- Restock cost (ER r29), booked in the same month as the sale:
  - for months <= Oct-2028 (hard-coded `DATE(2028,10,1)`): SUMIFS of `Presupuesto` rows with concept "Reposición lotes de cerdos", status "Activo", dated within the month. These are 5,000 on the 15th of May-27, Sep-27, Jan-28, May-28 and Sep-28. The 12,500 "Lote de 10" rows are "Aplazado" and ignored.
  - for later months: lots sold x 12,500 (`Supuestos Calc`!B33 = 10 x 17 kg x 70 + 600).
  - So the formula switches source in Nov-2028. The result is identical (5,000 per 0.4 lot), but only because the two are in sync.
- Pig capex: pens 10,000 on 2027-01-05, first lot of 4 pigs 5,000 on 2027-01-13.
- Pigs are not in the hens or the per-egg KPIs.

## 4. Fixed costs, CAPEX, EBITDA, cash

### 4.1 Fixed costs ('Estado de Resultados' rows 33-41; VERIFIED)
| Line | Rule |
|---|---|
| Payroll r33 = r55 + r56 + r57 | before 2027-01-01 (informal): field payroll = 2 x 12,000 = 24,000 per month (`Supuestos Calc`!B25 is per fortnight x 2). From the formal start date (`Supuestos`!B69 = 2027-01-01): field = 3 workers x 9,582 x (1 + 0.30) = 37,369.80, plus administration 15,000 plus supervision 5,000 = 57,369.80. Admin and supervision are 0 before the start. |
| Rent r34 | 2,750 every month, from month 1 |
| Internet r35 | 600 every month |
| Accounting r36 | 2,500 from Jan-2027 |
| Electricity + water r37 | 1,000 + 500 = 1,500 from Dec-2026 |
| Fuel and operating materials r38 | 4,000 from Dec-2026 |
| Larvae plant r39 | 1,500 every month |
| Social media r40 | 5,000 for Dec-2026 to May-2027 inclusive (6 months), else 0 |

Totals: Nov-26 = 28,850; Dec-26 = 39,350; Jan-27 = 75,219.80; at maturity 70,219.80 (after the social-media window ends). The director salary is not included (note in A52). All start dates (Jan-2027, Dec-2026, May-2027) are hard-coded in the formulas, not parameters (except the payroll start in B69).

### 4.2 EBITDA (r42)
EBITDA = Total revenue (r20 = eggs + spent hens + pigs + broilers) - total variable costs (r30 = r22..r29 + r61) - total fixed costs (r41).
- The restock provision (r27) and pig restock (r29) are inside variable costs, so they depress EBITDA.
- The delivery fuel (r26) is variable.
- The vehicle payment (r43) is below EBITDA: monthly payment = `-PMT(0.16/12, 36, 230,000 x (1 - 0.30))` = 5,660.28, from Feb-2027 for 36 months (to Jan-2030). Row 44 = EBITDA - vehicle payment ("Resultado despues de financiamiento"), a memo only.
- The vehicle down payment of 69,000 (2027-01-15) and the 36 payments are CAPEX lines in `Presupuesto` ("Vehículo"), so they hit cash through CAPEX, not through EBITDA. There is no interest/principal split, no taxes, no depreciation, no working capital.

### 4.3 'Inversión y reposición' (cash line "Inversión, reposición y mensualidades", 'Proyección 5 Años' r50)
It is the sum of all `Presupuesto` rows whose type is CAPEX (via 'Conceptos'!A:B concept mapping) and status "Activo", dated within the month. It contains:
- eggmobiles: 139,300 (module 1: 152,300 less 13,000 already spent) on 2026-12-15; 152,300 each for modules 2 (2027-01-15), 3 (2027-02-12) and 4 (2027-04-15)
- imported Premier1 equipment and freight (47,103.12 and 22,500 on 2026-12-15; the rest of the 62,735.70 note is booked as other CAPEX 15,632.58)
- pullets, initial and restock (see 1.7)
- egg packing room 45,000 (2027-01-05)
- membership platform 45,000
- company formation 30,000
- greenhouse 15,000
- beds and seeds
- irrigation 33,976
- pig pens and first pig lot
- vehicle down payment and 36 monthly payments
- broiler pens (63,000 total)
- other CAPEX items: lake and canal, fencing, house (125,000)

Rows are dated by individual date cells. Many are formulas linked to `Supuestos` payment dates (eggmobile J173:J176, corral I181:I184). Items with status "Aplazado" are excluded.

### 4.4 Free cash flow and closing cash ('Proyección 5 Años' rows 50-55)
- **Months 1-24 (Nov-26..Oct-28)** all come from 'Flujo' (columns C..Z): r50 = Flujo r23, r51 = Flujo r26, r52 = Flujo r29, r53 = Flujo r33.
- **Months 25-60** (cols AA..BJ):
  - r51 free cash flow = EBITDA + restock provision (r27) - r50 (CAPEX from `Presupuesto`).
  - r52 capital contributions = 0 (constant).
  - r53 closing cash = prior closing cash + r51, with no minimum buffer or sweep applied.
- r54 cumulative free cash flow = running sum of r51. Payback month (r55) = first month where the cumulative becomes >= 0 after having been negative (cached result: Nov-2030).
- Annual cash is taken at months 12, 24, 36, 48 and 60 (INDEX(row53, 12*n)).

### 4.5 'Flujo' (first 24 months) in detail
- Layout: col B = Oct-2026, C = Nov-2026, ... Z = Oct-2028, AA = total.
- Income (r7) = 'Supuestos Calc'!H (egg + spent-hen + broiler revenue) and pigs (r8) = col I, summed for months >= the cutoff month; months before the cutoff are 0. Revenue is accrual-equal-cash (no collection lag).
- OPEX payable (r11-r20) = from 'Calc' rows 6-16 = `MAX(0, budget - actual)` from the 'Seguimiento' sheet per concept and month, for months >= the cutoff month, else 0. Budget = `Presupuesto` "Activo" rows. So Nov-2026 is entirely 0 in Flujo (cash already in the opening balance), and Dec-2026 includes arrears (e.g. rent 24,750 and 'Otros' 5,500).
- CAPEX payable (r23) = 'Calc' rows 17-34, same rule.
- Operating result r25 = income - OPEX; net flow r26 = r25 - CAPEX r23.
- r27 = opening cash + cumulative net flow; opening cash is `Capital!$D$12` (value 46,510 in Flujo!B27 cached; sheet not opened).
- **Minimum cash buffer**: r28 cumulative capital required = `MAX(0, 50,000 - MIN(r27 from start to this month))` where 50,000 = `Supuestos`!B7. r29 = month increment of r28, and r33 closing cash = r27 + r28.
  - So cash is held at exactly 50,000 as long as the model is drawing capital, and any month with positive cash flow in a period with prior capital raised simply builds above 50,000 only after r27 recovers above its prior minimum.
  - The split of contributions by investor (r30-r32) is memo only.
  - In the cached data capital contributions total 1,269,795 in year 1 and 0 afterwards (a cached figure for 'Proyección 5 Años' B17).
- In months 25+ the buffer is not applied. Closing cash is a plain running balance.

### 4.6 Vehicle loan and buffer summary
- Loan: price 230,000, down payment 30% = 69,000 paid 2027-01-15, financed 161,000 at 16% annual over 36 months, constant payment 5,660.28 (Excel PMT, monthly rate = 0.16/12). Payments dated the 15th of Feb-2027..Jan-2030 in `Presupuesto`; in P&L 'Mensualidad del vehículo' ER r43 runs Feb-2027 to Jan-2030 (`EDATE(2027-02-01, 35)`).
- Buffer: `Supuestos`!B7 = 50,000, enforced only in 'Flujo' (months 1-24). After that, no buffer is enforced.

## 5. 'Resultados por Unidad' (per-unit)

Monthly block rows 32-48 (cols B..BI = 60 months), annual in cols B..F via SUMIF on the year row 33.
- **Gallinas y huevo**: revenue = ER r17 + r18 (eggs + spent hens). Variable costs = SUM(ER r22:r27), i.e. feed, health, maintenance, packaging, delivery fuel AND restock provision. All of those go to hens, none to broilers or pigs, even the delivery fuel.
- **Cerdos**: revenue = r19; variable costs = r28 + r29.
- **Pollo de engorda**: revenue = r60; variable costs = r61.
- **Huertas**: constants 0 (no sales projected).
- Total contribution = sum of units; common fixed costs = ER r41; EBITDA total = contribution - fixed costs.
- **Fixed costs are allocated by share of revenue**: unit EBITDA = unit contribution - annual fixed costs x unit revenue / (hens + pigs + broilers + gardens revenue). This is done at the annual level (SUMIF over the year), not monthly.
- Cached FY1: hens contribution 665,590 (margin 45.9%), broilers 45,812.5 (62.6%), pigs 26,000; unit EBITDA after fixed-cost allocation: hens -74,082, broilers 8,466, pigs 7,621.
- 'Modelo 5 Años' r87-89 copy the first month's per-unit contributions.

## 6. Edge cases to reproduce

1. Month index 0 for module 1: Nov-2026 is a partial month (arrival 24-Nov). Feed factor 0.65 x 7/30 = 0.1517; age 12 weeks (arrival after the 15th).
2. Restock month: old lot disappears, the new lot starts at full count with the arrival-month pro-ration, spent hens = last month's alive count of the module.
3. In the restock month the module keeps accruing the same provision (no spike).
4. Health cost uses feed-equivalent hens, maintenance counts modules with alive > 0.
5. Mortality uses an exponent that starts at the later of the cutoff month and the arrival month. If the cutoff date moves, hens alive changes for lot 1 only.
6. Humidity rule: Jul/Aug arrivals move back to June, Sep/Oct forward to Nov, with day capped at 28 and the shifted date feeding the next EDATE. The `Presupuesto` purchase dates do not follow the shift.
7. Broiler sale month is by sale date (arrival + 70 days), which may lie in Jul-Oct, and cost is booked on the sale month.
8. All year-end items use Nov-Oct years; "Gallinas vivas (promedio)" = AVERAGEIF over the year's 12 months.
9. Months 1 (Nov-2026) of free cash flow = 0 even though EBITDA is -35,019.

## 7. Cached annual totals (fiscal years, Nov-Oct)

| metric | FY1 | FY2 | FY3 | FY4 | FY5 | 5y |
|---|---|---|---|---|---|---|
| eggs | 209,364 | 302,652 | 306,874 | 308,173 | 308,010 | 1,435,074 |
| egg_revenue | 1,448,802 | 2,094,355 | 2,123,566 | 2,132,557 | 2,131,430 | 9,930,710 |
| spent_hen_revenue | 0 | 63,457 | 61,359 | 61,770 | 61,926 | 248,512 |
| spent_hens_sold | 0 | 1,058 | 1,023 | 1,029 | 1,032 | 4,142 |
| feed_cost | 476,718 | 628,386 | 634,825 | 636,708 | 635,392 | 3,012,029 |
| broilers_sold | 238 | 570 | 570 | 570 | 570 | 2,518 |
| broiler_revenue | 73,150 | 175,560 | 175,560 | 175,560 | 175,560 | 775,390 |
| pig_revenue | 36,000 | 54,000 | 54,000 | 54,000 | 54,000 | 252,000 |
| total_revenue | 1,557,952 | 2,387,372 | 2,414,484 | 2,423,887 | 2,422,916 | 11,206,612 |
| variable_costs | 820,549 | 1,113,720 | 1,122,303 | 1,124,836 | 1,123,327 | 5,304,736 |
| fixed_costs | 795,398 | 842,638 | 842,638 | 842,638 | 842,638 | 4,165,948 |
| EBITDA | -57,995 | 431,014 | 449,543 | 456,413 | 456,952 | 1,735,928 |
| restock_provision (P&L) | 115,355 | 149,730 | 149,730 | 149,730 | 149,730 | 714,275 |
| restock_purchase (cash, Presupuesto) | 0 | 199,640 | 149,640 | 149,640 | 100,000 | 598,920 |
| lots restocked | 0 | 3 | 3 | 3 | 3 | 12 |
| capex / inversión, reposición y mensualidades (r50) | 1,072,584 | 392,563 | 217,563 | 166,621 | 100,000 | 1,949,332 |
| free cash flow (r51) | -1,009,007 | 176,092 | 381,710 | 439,522 | 506,682 | 494,999 |
| capital contributions | 1,269,795 | 0 | 0 | 0 | 0 | 1,269,795 |
| avg hens alive | 1,181.4 | 1,480.5 | 1,480.2 | 1,482.3 | 1,482.4 | |
| closing cash (month 12/24/36/48/60) | 310,787 | 486,879 | 868,589 | 1,308,111 | 1,814,794 | |

The annual figures match 'Proyección 5 Años'!B6:F19 (EBITDA row 13 totals 1,735,927.79 in G13).

## 8. Ambiguities, quirks and probable model gaps

1. **Cash flow omits some CAPEX in months 1-24.** 'Flujo' reads CAPEX from 'Seguimiento'/'Calc' concepts, which have no row for "Eggmobile 4" (152,300, 2027-04-15) or "Corrales de pollo de engorda" (63,000, 2027-03-15), although these are active in `Presupuesto`. So FY1 cash CAPEX (1,072,584) is 215,300 lower than the Presupuesto total (1,324,524), and the required capital is understated by that amount. From month 25 the SUMIFS in 'Proyección' has no concept filter, so later CAPEX is complete. A faithful Python reproduction should either replicate this gap (to match cached values) or fix it (and flag the difference).
2. **Provision vs real purchase mismatch.** The provision uses lot size x price + 2,000 over a 16-month life per active module from month 1, while purchases occur at the shifted-by-P first interval (12/13 months) and 16-month steps. Totals therefore differ (5y provision 714,275 vs purchases 598,920; the modules add up differently across years).
3. **Presupuesto restock dates ignore the Jul-Oct shift** (see 1.7), so the cash outlay can precede or follow the arrival by 1-2 months.
4. **Packaging in the cash view.** Presupuesto "Gastos de venta" = 5,000 + 0.35 x 7,660.8 x (egg + spent-hen + broiler revenue) / (7,660.8 x 6.92), i.e. packaging is charged on total poultry revenue, not egg count. In the first 24 months this overstates cash costs slightly (0.7-2.5 thousand in months with spent-hen or broiler sales) compared with the P&L. Same for 'Alimento e insumos gallinas' payments, which also include the broiler cost.
5. **Hard-coded dates** inside formulas: fuel from 2027-01-01, accounting from 2027-01-01, electricity/fuel/operations from 2026-12-01, social media 2026-12-01..2027-05-01, vehicle payments from 2027-02-01, pig restock source switch at 2028-10-01. Only the payroll start is parameterised.
6. **Cutoff date dependence**: mortality start and the whole of 'Flujo'/'Calc' depend on `Supuestos`!B6 (2026-12-01). Changing it shifts both. Nov-2026 cash flow is forced to 0 because it is before the cutoff.
7. **Hen counts are fractional** (no rounding), e.g. 393.03; broiler counts are 47.5 per cycle.
8. **Restock-month under-count**: because the new lot is pro-rated from arrival and the old lot vanishes at once, the restock month produces fewer eggs than a calendar-accurate model.
9. **"Aves por lote de reposición" (`Supuestos`!B24 = 399.25 average) and the average life B23** are display values; the engine uses per-module values (E, Q, R) instead. 'Proyección 5 Años'!B27 shows the average life of 16.
10. The Bitácora of deaths (`Gallinas`!A69:C420) is empty, so the model uses 1% monthly mortality only; if entries exist they reduce the lot count before the exponent is applied.
11. The eggmobile/corral payment dates (`Supuestos` J173:J176, I181:I184) are inputs separate from the animal arrival dates; the corral dates (2027-03-15) are all the same even though arrivals are staggered.
12. Cash revenue is accrual (no payment delays), and no VAT, taxes, interest/principal split or working capital exist anywhere in the model.
13. Year 1 average hens includes months of 0 egg production (pullets), so per-egg cost indicators in 'Modelo 5 Años' for year 1 (13.09) are distorted.
