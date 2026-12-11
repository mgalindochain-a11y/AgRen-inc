# Control Maestro 10 Dec 2026 versus 1 Dec 2026: what changed, and how the model follows it

Sources: the final investor workbook `Agren_Control_Maestro_2026-12-10.xlsx` (read only, kept outside the repo) and the earlier spec in `docs/research/control-maestro-spec.md` (workbook of 1 Dec, "2026-12-01c").
All amounts are Mexican pesos (MXN). Year 1 is Nov 2026 to Oct 2027.
The cap-table sheet was not opened beyond its aggregate totals. No names or per-investor amounts are recorded here.

The model definition is `projects/valle-de-bravo.json`, run by `modules/projects/engine.py` (revision `project-r3`).

## 1. What changed from 1 Dec to 10 Dec

### Assumptions (Supuestos)

| Item | 1 Dec | 10 Dec |
|---|---|---|
| Membership share of eggs | 64% | 70% (average egg price 6.92 to 7.10) |
| Spent hen price | 60 | 100 |
| Feed sack, feed per hen, savings, mortality, lay curve, cutoff, 30.4 days | 520, 0.115 kg, 15%, 1%, same | unchanged |
| Delivery fuel | 5,000 a month flat from Jan 2027 | 800 a week per active Egg Mobile (3,467 a month each), from Jan 2027 |
| Sheep and cows | not modelled | new section 7: 2 ewes already bought, 1 ram on 15 Jan 2027, 4,000 each; 2 lambs a year at 2,500 from Nov 2027, spread evenly; care 50 per sheep a month; cows set to 0 |
| Broiler no-intake window | shared with hens (Jul to Oct) | own window, Aug to Sep (hens stay Jul to Oct) |
| Vehicle | credit: 230,000, 30% down, 36 payments of 5,660 | price set to 0: the pickup is a contribution in kind, so no loan and no payments; insurance, tax and service 1,500 a month from Jan 2027 |

### Modules and cohorts

- Three Egg Mobiles instead of four. Module 4 is still in the table but has 0 hens and 0 cost, so the 1 Dec "Eggmobile 4" capex gap is closed by removing the module. Rows for it remain in the budget at 0.
- Modules 1 to 3 are the same: 397, 400 and 400 hens, arriving 24 Nov 2026, 29 Jan 2027 and 26 Feb 2027, restock shifts -4, -3 and 0, a 16 month life, and the Jul to Oct no-intake rule.
- Egg Mobile cost: module 1 is a recovered unit at 63,000 ($13,000 already spent plus 50,000 repair). Modules 2 and 3 are new at 130,000 each. On 1 Dec every module cost 152,300.
- Hen counts (Nov 2026 and Dec 2026 at 397, then 1% a month) work as on 1 Dec.

### Pens and broiler cycle

| Item | 1 Dec | 10 Dec |
|---|---|---|
| Pens | 4 pens of 50 birds (200 per cycle) | 9 pens of 50 in 3 groups of 3 (150 birds per group row, 450 per cycle) |
| First arrivals | 1 Apr, 22 Apr, 13 May, 3 Jun | 1 Apr, 22 Apr and 13 May (one date per group) |
| Cycle | 10 weeks in the pen, 2 weeks rest | 8 weeks in the pen, 1 week rest |
| Postponed cycle | restarts 1 Nov plus the pen's stagger | restarts 1 Oct (month after the window) plus the group's stagger |
| Pen capex | 4 x 12,000 + 15,000 brooder = 63,000, all 15 Mar 2027 | 3 x 36,000 + 20,000 brooder = 128,000, all 15 Mar 2027 |
| Costs | booked at sale; chicks and feed on birds started, slaughter and packing on birds sold | same |

### Pigs and sheep

- Pigs are unchanged: 4 pigs, a 4-pig sale every 4 months (18,000), restock 5,000 per lot, paddock 10,000 and first lot 5,000 in Jan 2027.
- Sheep are new (see above): about 5,000 of lamb sales a year from year 2, and care costs of 1,800 a year. Care starts at 100 a month in Dec 2026 and rises to 150 a month from Feb 2027, because the formula tests the ram's purchase date of 15 Jan against the first of the month.
- Pigs and sheep now share one per-unit result line ("Cerdos, borregos y vacas").

### Fixed costs

| Line | 1 Dec | 10 Dec |
|---|---|---|
| Field payroll (3 workers, formal from Jan 2027) | 37,369.80 | 37,369.80 |
| Administration | 15,000 | 10,000 |
| Supervision | 5,000 | 5,000 |
| Fuel and operating materials | 4,000 | 3,000 |
| Vehicle insurance, tax and service | none | 1,500 (from Jan 2027) |
| Rent, internet, accounting, electricity and water, larvae plant, social media | unchanged | unchanged |
| Mature monthly fixed cost (after the social media window) | 70,219.80 | 65,719.80 |

Fixed costs per year fall from 842,638 (years 2 to 5) to 788,638, and in year 1 from 795,398 to 749,398.
Payroll with administration and supervision is 628,438 a year, as in the investor summary.

### Capex list and timing (cash from 1 Dec, per the Presupuesto)

- Egg Mobile 1: 50,000 in Dec 2026. Egg Mobile 2: 130,000 in Jan 2027. Egg Mobile 3: 130,000 in Feb 2027.
- Premier1 equipment and freight: 69,603 in Dec 2026, signed on credit and unpaid on 10 Dec. The sheep corral from the same order is 15,633, also Dec 2026.
- Initial pullets: module 1 is 49,640, paid Oct and Nov 2026. Modules 2 and 3 are 50,000 each, half at the advance and half on delivery, so Dec 2026 to Feb 2027.
- Egg packer 45,000 (Jan 2027), membership platform 45,000 (Jan 2027), incorporation 30,000 (Dec 2026), greenhouse 15,000 (Dec 2026).
- Beds and forage 3 x 6,920 (Dec 2026 to Feb 2027), seasonal seeds 9,770 (Jan 2027), irrigation 33,976 (Feb 2027).
- Pig paddock 10,000 and first lot 5,000 (Jan 2027).
- Broiler pens and brooder 128,000 (Mar 2027). Sheep: 2 ewes and a corral roll 12,224 (Dec 2026), ram 4,000 (Jan 2027).
- House, lake and fencing are cut from 125,000 to 99,000: lake 34,000 and fencing 25,000 in Oct 2027, house 40,000 in Nov 2027. The lake liner (3,000) was paid in October.
- Restock purchases: 49,640 for module 1 and 50,000 each for modules 2 and 3, dated by the unshifted chain (see gap 3 below).

### Funding and round (aggregate totals only)

- Total committed capital (founders' cash and Round 1) is 1,300,000. Of that, 248,000 was already paid in and 1,052,000 is still to come. Cash left on 1 Dec is 19,336, so about 228,664 was already paid out.
- The Round 1 target (excluding founders' cash) is 1,100,000, rounded. Founders' value is 1,650,000 (1,450,000 in kind plus 200,000).
- The model needs 1,033,464 of new capital to keep a cash minimum of 50,000, against 1,269,795 on 1 Dec. It is raised 1,002,800 in year 1 and 30,664 in Oct 2026.
- The summary's round range stays 1,300,000 to 1,450,000, already in the JSON.

### Five-year annual results

| | Year 1 | Year 2 | Year 3 | Year 4 | Year 5 |
|---|---|---|---|---|---|
| Revenue, 1 Dec | 1,557,952 | 2,387,372 | 2,414,484 | 2,423,887 | 2,422,916 |
| Revenue, 10 Dec | 1,576,222 | 2,341,615 | 2,412,611 | 2,446,945 | 2,443,377 |
| Variable costs, 1 Dec | 820,549 | 1,113,720 | 1,122,303 | 1,124,836 | 1,123,327 |
| Variable costs, 10 Dec | 826,188 | 1,103,773 | 1,119,392 | 1,125,439 | 1,124,811 |
| Fixed costs, 1 Dec | 795,398 | 842,638 | 842,638 | 842,638 | 842,638 |
| Fixed costs, 10 Dec | 749,398 | 788,638 | 788,638 | 788,638 | 788,638 |
| EBITDA, 1 Dec | -57,995 | 431,014 | 449,543 | 456,413 | 456,952 |
| EBITDA, 10 Dec | 636 | 449,204 | 504,581 | 532,868 | 529,928 |
| Investment in cash flow, 1 Dec | 1,072,584 | 392,563 | 217,563 | 166,621 | 100,000 |
| Investment in cash flow, 10 Dec | 768,742 | 189,640 | 149,640 | 99,640 | 50,000 |
| Free cash flow, 1 Dec | -1,009,007 | 176,092 | 381,710 | 439,522 | 506,682 |
| Free cash flow, 10 Dec | -659,616 | 333,880 | 467,171 | 545,458 | 592,158 |
| Closing cash, 1 Dec | 310,787 | 486,879 | 868,589 | 1,308,111 | 1,814,794 |
| Closing cash, 10 Dec | 393,184 | 727,065 | 1,194,236 | 1,739,694 | 2,331,852 |

- Five-year EBITDA moves from 1,735,928 to 2,017,217. Average hens alive in year 1 fall from 1,181 to 986, and in year 2 from 1,481 to 1,124, because module 4 is gone. Eggs fall from 302,652 in year 2 to 213,874.
- Restock lots per year are 0, 3, 2, 2, 2 (before 0, 3, 3, 3, 3). Payback of cumulative free cash flow moves from Nov 2030 to May 2029.
- The 10 Dec annual figures are the same as the investor summary of 10 Dec, to rounding.

### Year-3 results per line

| Line | Revenue | Contribution |
|---|---|---|
| Eggs and hens | 1,695,261 | 838,706 |
| Broilers | 658,350 | 412,313 |
| Pigs, sheep and cows | 59,000 | 42,200 |

The 1 Dec spec gave per-line results for year 1 only (hens 665,590, broilers 45,813, pigs 26,000 contribution). In year 1 the 10 Dec workbook gives 560,659, 164,925 and 24,450.

### Sensitivity table (new in 10 Dec, year 3)

The 1 Dec spec does not mention it. There are four identical copies of the sheet (and of the 5-year model sheet). Year-3 EBITDA moves for:

| Lever | Change in EBITDA |
|---|---|
| Feed sack 20 cheaper | +18,170 |
| Feed sack 50 cheaper | +45,425 |
| Larvae saving +5 points | +27,789 |
| Membership egg +0.50 | +80,190 |
| Wholesale egg +0.50 | +34,367 |
| Membership share +10 points | +68,734 |
| Laying +5 points | +107,398 |
| Packaging -0.05 an egg | +11,456 |
| Replacement pullet -10 | +8,978 |
| Fixed costs -2,000 a month | +24,000 |

The model's scenarios use these figures as `reported_effect`: feed +20 (-18,170), 80% membership (+68,734), laying 77% (+107,398).
The model reproduces the last two exactly in year 3.
The feed lever differs by broiler feed: the workbook's table covers laying-hen feed only, while the model's scenario also reprices broiler feed (an extra 4,781 in year 3, -22,951 in total).
The workbook has no spent-hen lever. The scenario keeps the +20,000 stated earlier; the model gives +13,709 in year 3.

### Cash flow and capex

- Eggmobile 4 gap: closed, because module 4 is unused (cost 0).
- Broiler pens gap: still open and bigger. "Corrales de pollo de engorda" (128,000 in Mar 2027) has no row in the cash-flow calc sheet, so the first 24 months of cash leave it out. A new concept "Borregos" (2 ewes, ram, corral roll) and "Vacas" is also missing from it.
- Months 25 onward take all capex from the budget, as before.
- In the first 24 months the cash flow also follows the budget, not the income statement. Budget OPEX is 20,031 above the income statement's cash costs in Dec 2026 to Oct 2027, and 37,913 above in year 2.
- Items paid before the 1 Dec cutoff (Oct and Nov) sit in the opening cash, not in the cash flow.

## 2. Engine changes (revision project-r3)

All are general and tested in `tests/test_projects.py`:

1. Cohort field `mortality_from` (YYYY-MM): a flock already on the farm is counted as is until that month, then loses 1% a month. Valle uses 2026-12 for module 1, as the workbook counts hens on the cutoff date.
2. Direct costs accept `per` (`modules`, `hens`, `eggs` or `heads_sold`): the amount is charged for each unit of that month's activity. Used for delivery fuel (per active module) and available for any line.
3. Health and bedding follow feed-equivalent hens (hens x feed factor), so pullets cost less.
4. Module maintenance is a full month for every module on the farm, with no pro-rating in the arrival month.
5. The restock provision accrues a full month from the arrival month.
6. Spent hens sold at a restock are the flock alive at the end of the previous month (no extra month of deaths).
7. Broiler feed is charged on the birds started (birds that die still eat), slaughter and packing on the birds sold.
8. A postponed broiler cycle keeps the group's stagger from the earliest group, so groups do not sell on the same day.

None of these copies a workbook error.

## 3. Final reconciliation, model versus workbook

| | Year 1 | Year 2 | Year 3 | Year 4 | Year 5 |
|---|---|---|---|---|---|
| Revenue, model | 1,576,222 | 2,341,615 | 2,412,611 | 2,446,945 | 2,443,377 |
| Revenue, workbook | 1,576,222 | 2,341,615 | 2,412,611 | 2,446,945 | 2,443,377 |
| Gap | 0 | 0 | 0 | 0 | 0 |
| Variable costs, model | 826,188 | 1,103,773 | 1,119,392 | 1,125,439 | 1,124,441 |
| Variable costs, workbook | 826,188 | 1,103,773 | 1,119,392 | 1,125,439 | 1,124,811 |
| Gap | 0 | 0 | 0 | 0 | -370 |
| Fixed costs, model | 749,398 | 788,638 | 788,638 | 788,638 | 788,638 |
| Fixed costs, workbook | 749,398 | 788,638 | 788,638 | 788,638 | 788,638 |
| Gap | 0 | 0 | 0 | 0 | 0 |
| EBITDA, model | 636 | 449,204 | 504,581 | 532,868 | 530,298 |
| EBITDA, workbook | 636 | 449,204 | 504,581 | 532,868 | 529,928 |
| Gap | 0 | 0 | 0 | 0 | +370 |
| Investment, model (all capex) | 967,606 | 189,640 | 99,640 | 99,640 | 100,000 |
| Investment, workbook | 768,742 | 189,640 | 149,640 | 99,640 | 50,000 |
| Gap | +198,864 | 0 | -50,000 | 0 | +50,000 |
| Free cash flow, model | -870,365 | 371,794 | 517,171 | 545,458 | 542,528 |
| Free cash flow, workbook | -659,616 | 333,880 | 467,171 | 545,458 | 592,158 |
| Gap | -210,749 | +37,914 | +50,000 | 0 | -49,630 |
| Closing cash, model (round of 1,300,000 in Jan 2027) | 429,635 | 801,429 | 1,318,600 | 1,864,058 | 2,406,586 |
| Closing cash, workbook | 393,184 | 727,065 | 1,194,236 | 1,739,694 | 2,331,852 |
| Gap | +36,451 | +74,364 | +124,364 | +124,364 | +74,734 |

Per-line results in year 3 match to the peso (eggs 1,695,261 and 838,706, broilers 658,350 and 412,313, pigs and sheep 59,000 and 42,200).

### Remaining gaps and their causes

1. Variable costs and EBITDA, year 5 (-370 and +370): a lot of module 2 arrives in Oct 2030, is moved to November and in the workbook has its day capped at 28. The model keeps day 29, so one month of the new lot is pro-rated by one day less. Not worth modelling.
2. Investment year 1 (+198,864): the model counts all capex from Nov 2026. The workbook cash flow leaves out:
   - broiler pens and brooder, 128,000 (no concept row in its cash-flow calc);
   - sheep purchases, 16,224 (12,224 paid on 3 Dec and 4,000 in Jan 2027; no row for "Borregos");
   - items paid before the cutoff, 54,640 (module 1 pullets 49,640, seeds 2,000, lake liner 3,000), which sit in its opening cash.
   The three add up to 198,864. This is the workbook omitting capex, not a model error, so the model keeps all of it.
3. Investment years 3 and 5 (-50,000 and +50,000): restock timing. The workbook budget dates each purchase from the unshifted 16 month chain, while the lots arrive after the Jul to Oct no-intake shift. In year 3 the workbook buys module 1 (Mar 2029), module 2 (Jun 2029) and module 3 (Oct 2029). The model moves the module 3 lot to Nov 2029, which is year 4. In year 5 the model buys module 2 (Nov 2030, moved from Oct) and module 3 (Mar 2031), while the workbook has only module 3 (Feb 2031). Years 3 to 5 add up to 299,280 in both.
4. Free cash flow years 1 and 2 (-210,749, +37,914): three effects.
   - Capex, as in gap 2: -198,864 in year 1.
   - November 2026 operations: the workbook's cash flow is zero before the cutoff, while the model counts that month's EBITDA and restock provision, -31,917.
   - Budget-based cash in the workbook's first 24 months: its OPEX comes from the budget, 20,031 above the income statement in Dec 2026 to Oct 2027 (+20,032 here) and 37,913 in year 2. Part of it is the budget's packaging and feed formulas, which charge on total poultry revenue (spec gap 4).
5. Free cash flow years 3 to 5: only the restock timing of gap 3 (+50,000, 0, -49,630).
6. Closing cash (+36,451 to +124,364): funding and the items above, not a model error. In year 5 the gap of +74,734 is made of:
   - funding, +247,200: the model raises 1,300,000, the workbook 1,033,464 plus 19,336 of opening cash;
   - cumulative free cash flow, -172,466: capex omitted or pre-cutoff -198,864, November 2026 operations -31,917, and budget-based cash in the workbook +58,316 (20,032 in year 1, 37,914 in year 2, 370 in year 5).

## 4. Peak cash need with full capex, and the round

Peak need is the lowest point of cumulative free cash flow before any funding.

| View | Peak need | Month |
|---|---|---|
| Model, from Nov 2026, all capex | 1,226,531 | Apr 2027 |
| Model, from the 1 Dec cutoff (post-cutoff only) | 1,139,974 | Apr 2027 |
| Workbook, post-cutoff, as published (without pens, sheep) | 1,002,800 of cumulative cash flow, so 1,033,464 of capital after its 19,336 opening cash and the 50,000 minimum | Apr 2027 |
| Workbook plus the capex it omits (144,224 post-cutoff) | about 1,177,688 of capital with the 50,000 minimum | Apr 2027 |

- Model view: the peak of 1,226,531 plus the 50,000 minimum is 1,276,531. The minimum round of 1,300,000 covers it by 23,469, and the range 1,300,000 to 1,450,000 covers it by up to 173,469. The lowest cash after funding is 73,469 (Apr 2027), above the 50,000 minimum. This view ignores money spent before Nov 2026.
- Total capital view, which adds what was paid before the cutoff: about 228,664 already paid out, plus a post-cutoff peak of 1,139,974, plus the 50,000 minimum, is about 1,418,638 in total (248,000 already in plus 1,170,638 still to raise).
  - The minimum round of 1,300,000 does not cover it: it falls short by about 118,638 (the workbook's "still to come" is 1,052,000 against 1,170,638 needed).
  - The top of the range, 1,450,000, covers it with about 31,362 to spare.
  - The workbook alone (no pens, no sheep) says the 1,052,000 still to come covers 1,033,464 with 18,536 to spare. The surplus disappears once the 144,224 of omitted capex is counted.
- The honest reading: with all capex the minimum round is tight to short, depending on whether spending before November is counted, and the range up to 1,450,000 covers it.

## 5. Open points

- Round timing: the model puts the whole 1,300,000 in Jan 2027, so the model's own cash is negative in Dec 2026 (-360,888) before the round arrives. Contributions are in fact staged by need in the workbook.
- The spent-hen scenario keeps a 20,000 effect from the investor summary; the workbook does not test it.
- The setup screens in `src/` may not show or preserve the new `mortality_from` cohort field or the `per` field on direct costs. They are plain JSON keys, but check before saving a definition from the setup screens.
