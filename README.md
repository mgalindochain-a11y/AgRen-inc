# Agren: farm module (prototype)

Module 1 of the holding OS. Captures what actually happens at the farm and
compares it with the Sep-2026 plan (Becker 2.0 model). It also produces the
shared-core monthly report that the other businesses will reuse.
Background and open questions: [docs/brief.md](docs/brief.md).

The interface is in Spanish because the farm team will use it. The code is in English.

## Run

```bash
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt -r requirements-dev.txt
.venv/bin/streamlit run app.py
```

Open http://localhost:8501. On a brand-new database the app loads **demo
data**. Clear it in *Plan y ajustes* before entering real data. Once cleared,
it is never loaded again automatically.

Tests: `.venv/bin/python -m pytest`

## Planning workspace

The local browser workspace supports founder, investor and customer planning for the **pre-incorporation** farm project in Valle de Bravo. The Spanish Streamlit app remains the operating ledger. The English planner opens with a fictional diversified farm that illustrates egg and crop sales. The September Becker plan assumes egg sales and zero Huertas revenue.

Start the planner from this repository using Node 22.12+ and npm.

```bash
npm ci
npm run dev -- --port 5173 --strictPort
```

Open [the local planning workspace](http://localhost:5173). Use the same browser and address to return to saved work. Each browser profile keeps its own workspace in local storage.

- **Overview and Operations** track egg collection and harvested weight. Manual planning entries stay in the browser. The buyer brief identifies each quantity's source.
- **Financial model** projects 12 full calendar months under base, downside and upside assumptions. Edit the flock, laying rate, feed, prices, crop yield, variable costs and overhead. Download the monthly CSV or a hashed Calculus model definition.
- **Contacts and Farm brief** track clients, investors, stages and follow-ups. Choose an investor or buyer brief to print or save as PDF. Investor projections assume production sells and exclude financing, tax and capital expenditure. Buyer quantities show recorded production; availability and terms need confirmation.
- **Enterprise plan** records the operating structure, founders, land rights, signing authority, fiscal setup, working capital and a pilot order. Record cash, assets and labour with purpose, date, evidence and proposed treatment. Loan, presale, cash received and proposed ownership each have their own place. Review status records an internal decision. Legal form, tax regime and filings remain open for the founders and their advisers.

### Bring in farm records

1. In Streamlit, open **Negocio → Planeación de escenarios**, choose a cutoff date and download the JSON snapshot.
2. In the planner, open **Operations → Import farm records**. Review the change counts and confirm the import. It covers 90 days of daily gross eggs and total harvested kilograms. Demo rows, customer details and notes are excluded. The planner sets aside its sample records on first import.
3. Optionally apply the five mapped plan values. These use full planned hen capacity, gross laying rate, effective receipts per collected dozen after the planned channel mix and rejects, monthly payroll as overhead, and zero planned crop sales. Feed inputs remain editable scenario assumptions. Ramp-up, flock mortality, presale delivery and financing commitments stay in the operating plan.

The local handoff is one-way. Reimporting the same snapshot is idempotent. Edit imported daily totals in Streamlit, then export again. The planner asks before replacing changed rows or switching ledgers. Manual planning entries survive refreshes; recording the same production in both places would count it twice.

### Run the checks

```bash
npm test
npm run build
.venv/bin/python -m pytest
```

The optional Python adapter registers the same farm equations with Calculus's `EngineRegistry`, canonical definition hash and sensitivity runner. With a local Calculus source checkout, point `PYTHONPATH` at its `src` directory. The browser runs standalone.

```bash
PYTHONPATH=/path/to/calculus/src python3 integrations/calculus_adapter.py --sensitivity
CALCULUS_SRC=/path/to/calculus/src npm test
```

To execute a downloaded definition, add `--definition /path/to/model.json` to the adapter command. Supply the forecast's `--start YYYY-MM` and `--scenario` to reproduce a displayed run.

## What's in it

| Page | What it does |
|---|---|
| Registro diario | Daily per-module capture: eggs, broken/rejected, deaths, feed, notes. Flags missing days. Re-entering a day overwrites it. |
| Tablero vs. plan | Laying rate, sellable eggs, mortality and rejects against the plan, which ramps up over the first weeks after each flock arrives. |
| Huertas | Bed activity log for the 24-bed block. |
| Clientes y ventas | Subscribers and wholesale buyers, one-click weekly delivery, single sales, presale (Tramo B) balance, subscribers still needed. |
| Caja | Cash movements (operations, capex, funding, financing), balance, monthly flows, runway. |
| Reporte mensual | Shared-core v1 report with Markdown and JSON export, plus the weekly owner-hours estimate. |
| Planeación de escenarios | Export a bounded production snapshot and selected assumptions to the local planning workspace. |
| Plan y ajustes | Flock arrivals, plan assumptions, Ronda 2 terms, demo data. |

## Layout

```
app.py                  navigation and first-run setup
core/                   shared across businesses
  standard_output.py    MonthlyReport format (v1), KPI status, Markdown export
  render.py             Streamlit view of any MonthlyReport
modules/farm/           Agren-specific
  db.py                 SQLite schema (data/agren.db, override with AGREN_DB)
  plan.py               plan assumptions and settings
  metrics.py            actual-vs-plan, cash balance, runway
  report.py             builds the farm's MonthlyReport
  demo.py               demo data (is_demo = 1 on every row)
views/                  Streamlit pages
tests/                  page smoke tests and report checks
```

## Rules that keep it honest

- Egg sales create cash. Presale deliveries count as revenue but bring no cash.
- Cost per egg covers non-labor operating costs (everything except payroll) divided by sellable eggs.
- Runway is the cash balance divided by the average operating burn over the last 3 months.
- Ronda 2 terms default to 0 and show as "projected" until marked closed in settings.
- Money is in the model's currency, assumed to be MXN.

## Not yet

Authentication, hosting, offline capture, backups, multiple users. It needs
those before real use on site. See the open questions in the brief.
