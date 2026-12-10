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

## What's in it

| Page | What it does |
|---|---|
| Registro diario | Daily per-module capture: eggs, broken/rejected, deaths, feed, notes. Flags missing days. Re-entering a day overwrites it. |
| Tablero vs. plan | Laying rate, sellable eggs, mortality and rejects against the plan, which ramps up over the first weeks after each flock arrives. |
| Huertas | Bed activity log for the 24-bed block. |
| Clientes y ventas | Subscribers and wholesale buyers, one-click weekly delivery, single sales, presale (Tramo B) balance, subscribers still needed. |
| Caja | Cash movements (operations, capex, funding, financing), balance, monthly flows, runway. |
| Reporte mensual | Shared-core v1 report with Markdown and JSON export, plus the weekly owner-hours estimate. |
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
