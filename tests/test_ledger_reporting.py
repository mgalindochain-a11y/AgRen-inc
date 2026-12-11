"""Regressions at the native plan/report boundary with the original SQLite store."""
from datetime import date, timedelta

import pytest

from core.standard_output import to_markdown
from modules.farm import db, demo, ledger_reporting, plan
from modules.farm.report import build_monthly_report


@pytest.fixture(autouse=True)
def ledger(tmp_path, monkeypatch):
    monkeypatch.setenv("AGREN_DB", str(tmp_path / "test.db"))
    db.init()


def test_report_exports_and_weekly_hours_match_operating_ledger():
    ledger_reporting.record_owner_hours({"date": "2026-11-11", "hours": 6})
    ledger_reporting.record_owner_hours({"date": "2026-11-12", "hours": 7.5})
    expected = build_monthly_report("2026-11")
    result = ledger_reporting.monthly_report({"period": "2026-11"})
    assert result["report"] == expected.to_dict()
    assert result["markdown"] == to_markdown(expected)
    assert result["report"]["owner_hours"] == 7.5
    assert result["weeks"] == [{"date": "2026-11-09", "hours": 7.5}]


def test_invalid_inputs_leave_the_plan_intact():
    ledger_reporting.write_settings({"values": {"ramp_weeks": 8, "royalty_pct": 0.04}})
    for change in ({"ramp_weeks": 0}, {"presale_months": 1.5}, {"ronda2_closed": 2},
                   {"plan_lay_rate": 1.01}, {"bogus": 1}, {"payroll_monthly": float("nan")}):
        with pytest.raises(ValueError):
            ledger_reporting.write_settings({"values": {"royalty_pct": .99, **change}})
    assert plan.get_settings()["royalty_pct"] == .04
    assert plan.get_settings()["ramp_weeks"] == 8
    with pytest.raises(ValueError):
        ledger_reporting.record_owner_hours({"date": "2026-11-11", "hours": 200})
    assert db.scalar("SELECT COUNT(*) FROM owner_hours") == 0


def test_sample_cleanup_keeps_real_rows_and_referenced_parents():
    ledger_reporting.change_demo({"action": "load", "confirmed": True})
    customer = db.scalar("SELECT MIN(id) FROM customers")
    db.execute("INSERT INTO sales (sale_date, customer_id, channel, eggs, amount) VALUES (?, ?, 'mayoreo', 10, 60)",
               (date.today().isoformat(), customer))
    db.execute("INSERT INTO daily_log (log_date, module, eggs_collected) VALUES (?, 'Módulo 1', 92)",
               (date.today().isoformat(),))
    with pytest.raises(ValueError):
        ledger_reporting.change_demo({"action": "clear", "confirmed": False})
    assert ledger_reporting.demo_counts()["protected"] == 2
    assert ledger_reporting.change_demo({"action": "clear", "confirmed": True}) == {"total": 2, "protected": 2}
    assert db.scalar("SELECT name FROM customers WHERE id=?", (customer,))
    assert db.scalar("SELECT COUNT(*) FROM flocks WHERE module='Módulo 1'") == 1
    assert db.scalar("SELECT COUNT(*) FROM sales WHERE is_demo=0") == 1
    assert db.scalar("SELECT COUNT(*) FROM daily_log WHERE is_demo=0") == 1
    assert not demo.should_autoseed()


def test_sample_load_collision_rolls_back_every_sample():
    monday = date.today() - timedelta(days=date.today().weekday() + 7)
    ledger_reporting.record_owner_hours({"date": monday.isoformat(), "hours": 3})
    with pytest.raises(ValueError, match="coinciden"):
        ledger_reporting.change_demo({"action": "load", "confirmed": True})
    assert not db.has_demo_data()
    assert db.scalar("SELECT hours FROM owner_hours WHERE week_start=?", (monday.isoformat(),)) == 3
