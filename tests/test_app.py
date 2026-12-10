"""Smoke tests: every page renders on demo data, and the core numbers add up."""
from __future__ import annotations

import json
from datetime import date
from pathlib import Path

import pytest
from streamlit.testing.v1 import AppTest

PAGES = ["views/registro.py", "views/tablero.py", "views/huertas.py", "views/ventas.py",
         "views/caja.py", "views/reporte.py", "views/ajustes.py", "views/planeacion.py"]


@pytest.fixture(autouse=True)
def temp_db(tmp_path, monkeypatch):
    monkeypatch.setenv("AGREN_DB", str(tmp_path / "test.db"))


def run(page=None):
    at = AppTest.from_file(Path(__file__).resolve().parents[1] / "app.py", default_timeout=30)
    at.run()
    if page:
        at.switch_page(page)
        at.run()
    assert not at.exception, [e.value for e in at.exception]
    return at


@pytest.mark.parametrize("page", PAGES)
def test_page_renders_with_demo_data(page):
    run(page)


def test_pages_render_on_empty_database():
    from modules.farm import db, demo
    db.init()
    demo.clear()  # marks initialized, so no autoseed
    for page in PAGES:
        run(page)


def test_daily_log_form_saves_and_upserts():
    from modules.farm import db
    at = run()
    at.number_input[0].set_value(150)
    at.number_input[1].set_value(6)
    at.button[0].click()
    at.run()
    assert not at.exception
    assert at.success, "expected a success message"
    count_before = db.scalar("SELECT COUNT(*) FROM daily_log WHERE log_date = ?", (date.today().isoformat(),))
    at.number_input[0].set_value(160)
    at.button[0].click()
    at.run()
    rows = db.read_df("SELECT eggs_collected FROM daily_log WHERE log_date = ? AND module = 'Módulo 1'",
                      (date.today().isoformat(),))
    assert db.scalar("SELECT COUNT(*) FROM daily_log WHERE log_date = ?", (date.today().isoformat(),)) == count_before
    assert rows["eggs_collected"].tolist() == [160]


def test_monthly_report_is_consistent():
    from modules.farm import db, demo, metrics
    from modules.farm.report import build_monthly_report
    db.init()
    demo.seed()
    period = date.today().strftime("%Y-%m")
    r = build_monthly_report(period)
    assert len(r.kpis) == 3
    assert r.revenue > 0 and r.operating_costs > 0
    assert r.margin == pytest.approx(r.revenue - r.operating_costs)
    assert 0.3 < r.kpis[0].actual < 0.8  # laying rate in a sane range
    data = json.loads(json.dumps(r.to_dict()))
    assert data["schema_version"] == "1.0" and "margin" in data
    # Cash balance = all movements + paid non-presale sales.
    cash = db.scalar("SELECT SUM(amount) FROM cash_movements")
    paid = db.scalar("SELECT SUM(amount) FROM sales WHERE paid = 1 AND channel != 'preventa'")
    assert metrics.cash_balance(metrics.month_bounds(period)[1]) == pytest.approx(cash + paid)


def test_clearing_demo_keeps_real_rows_and_stops_reseed():
    from modules.farm import db, demo
    db.init()
    demo.seed()
    db.execute("INSERT INTO cash_movements (move_date, kind, category, amount) VALUES ('2026-12-01', 'operacion', 'Otros', -10)")
    demo.clear()
    assert not db.has_demo_data()
    assert db.scalar("SELECT COUNT(*) FROM cash_movements") == 1
    assert not demo.should_autoseed()
