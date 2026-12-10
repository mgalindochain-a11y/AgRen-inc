# AgRen farm workspace

AgRen brings flock and crop operations, farm finances, enterprise formation and investor planning into one workspace for the Valle de Bravo farm. The native forms use Mariano’s SQLite ledger. Production comparisons, cash runway and monthly reports use the farm’s existing Becker plan and Python calculations. [Project brief](docs/brief.md)

## Run the workspace

Use Python and Node 22.12 or later.

```bash
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt -r requirements-dev.txt
npm ci
npm start
```

Open [the workspace](http://localhost:5173) or go straight to [the farm ledger](http://localhost:5173/#ledger). For another port use `npm start -- --planner-port 5180`. The server runs on loopback and opens its Python ledger worker on the first database request. Development (`npm run dev`) and local build preview (`npm run build && npm run preview`) also serve the API. Static files alone support the browser planning tools; native ledger operations need the local service.

## Farm ledger

| Section | Work you can do |
|---|---|
| Flock log | Register a flock, record eggs, rejects, deaths and feed, correct a day’s entry, and see missing dates by module. |
| Crop beds | Inspect the 24 beds and record soil preparation, planting, care or harvest. Distribute one harvest weight across the selected beds. |
| Actuals vs. plan | Compare recorded yield, laying rate, rejects and mortality with the operating plan. Inspect module and weekly results. |
| Sales & deliveries | Maintain customers and subscriptions, record wholesale sales or presale fulfillment, and book weekly deliveries. |
| Cash & runway | Record operating, capital and funding movements. Paid sales contribute cash. Presale fulfillment reduces the product obligation. |
| Monthly report | Review actual revenue, operating costs, margin, cash, commitments and owner hours. Download the shared-core report as Markdown or JSON. |
| Operating plan | Edit flock, payroll, sales and financing assumptions. Round 2 terms are projected until marked closed. Review or clear sample data here. |
| Planning records | Revisit browser-local production notes, or export and import dated snapshots for offline planning. |

Farm records live in `data/agren.db`. Set `AGREN_DB` to open another ledger. An existing database opens in place. A new database starts with labeled demo records. The original Spanish Streamlit interface can still open the same database directly with `.venv/bin/streamlit run app.py`.

## Overview, forecasts and briefs

- **Overview** reads production directly from SQLite. A saved flock entry or harvest appears the next time you open the overview or farm brief. Demo production is shown until the ledger contains real production entries. The overview and briefs then use real production only.
- **Financial model** projects 12 full months under base, downside and upside assumptions. **Use operating plan** previews five inputs from the saved farm plan and applies them on confirmation. Feed and other scenario inputs stay editable. Download monthly projections as CSV or a hashed Calculus model definition.
- **Contacts and Farm brief** track prospects and follow-ups. Print an investor brief with projected financials or a buyer brief with dated quantities. Gross egg collections include rejects, and saleable availability and delivery terms require confirmation.
- **Enterprise plan** records founder contributions, land rights, signing authority, fiscal setup, working capital and pilot terms for the pre-incorporation farm. Record purpose, date, evidence and proposed treatment. Review status records an internal decision.

Each browser profile stores its own contact pipeline, enterprise plan, forecast assumptions and planning notes. The seeded diversified forecast models egg and crop sales. The September Becker operating plan assumes egg sales and zero Huertas revenue. On a static or disconnected workspace, the overview and briefs identify their fallback to browser records.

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

## Layout

```
src/                    native farm ledger and planning interface
vite.config.js          local API for development and preview
modules/farm/ledger_*   native ledger actions and Python worker
app.py                  standalone Spanish Streamlit entry point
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
