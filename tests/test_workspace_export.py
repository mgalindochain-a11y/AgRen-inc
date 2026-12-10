import json
from datetime import date

import pytest

from modules.farm import db, demo, plan
from modules.farm.workspace_export import build_workspace_snapshot

CUTOFF = date(2026, 12, 10)


@pytest.fixture(autouse=True)
def isolated_ledger(tmp_path, monkeypatch):
    monkeypatch.setenv("AGREN_DB", str(tmp_path / "private-farm-file.db"))
    db.init()


def test_demo_records_export_no_actuals_and_use_named_plan_assumptions():
    demo.seed(CUTOFF)
    result = build_workspace_snapshot(CUTOFF)
    assert result["schema"] == "agren.workspace-snapshot.v1"
    assert result["source"] == "agren-sqlite"
    assert result["actuals"] == [] and result["demoExcluded"] is True
    assert result["fromDate"] == "2026-09-12"
    assert result["asOf"] == "2026-12-10" and result["currency"] == "MXN"
    assert result["assumptions"] == {
        "hens": 900, "layRate": 72.0, "eggPrice": 84.36, "monthlyOverhead": 24000, "cropYieldKg": 0,
    }
    assert result["savedPlanKeys"] == []


def test_aggregate_window_and_privacy_with_mixed_data():
    daily = ("INSERT INTO daily_log (log_date,module,eggs_collected,entered_by,notes,is_demo) "
             "VALUES (?, ?, ?, 'private-worker', 'private-note', ?)")
    db.executemany(daily, [
        ("2026-09-11", "A", 1000, 0), ("2026-09-12", "A", 0, 0),
        ("2026-12-09", "A", 12, 0), ("2026-12-09", "B", 28, 0),
        ("2026-12-09", "C", 100, 1), ("2026-12-11", "A", 1000, 0),
    ])
    beds = ("INSERT INTO bed_log (log_date,bed,crop,quantity_kg,activity,is_demo) "
            "VALUES (?, 'private-bed', 'private-crop', ?, ?, ?)")
    db.executemany(beds, [
        ("2026-12-09", 2.5, "Cosecha", 0), ("2026-12-09", 0.75, "Cosecha", 0),
        ("2026-12-09", 99, "Cosecha", 1), ("2026-12-09", 80, "Riego", 0),
        ("2026-12-10", 0.0, "Cosecha", 0),
    ])
    db.execute("INSERT INTO customers (name,kind,price_per_egg,started_on) "
               "VALUES ('private-customer','suscripcion',8,'2026-01-01')")
    before = db.db_path().read_bytes()
    result = build_workspace_snapshot(CUTOFF)
    assert build_workspace_snapshot(CUTOFF) == result
    assert db.db_path().read_bytes() == before
    assert result["actuals"] == [
        {"date": "2026-09-12", "eggs": 0, "cropKg": None},
        {"date": "2026-12-09", "eggs": 40, "cropKg": 3.25},
        {"date": "2026-12-10", "eggs": None, "cropKg": 0.0},
    ]
    assert "private-" not in json.dumps(result)
    assert result["sourceId"].startswith("agren-ledger-")


def test_source_settings_and_separate_saved_keys():
    plan.save_settings({"price_sub": 9.0, "plan_sub_share": 0.5, "payroll_monthly": 25002.50,
                        "plan_reject_rate": 0.1, "plan_cost_per_egg": 3.0, "loan_principal": 123456})
    result = build_workspace_snapshot(CUTOFF)
    assert result["assumptions"]["eggPrice"] == 75.6
    assert result["assumptions"]["monthlyOverhead"] == 25003
    assert result["plan"]["nonLaborPerSellableEgg"] == 3
    assert "price_sub" in result["savedPlanKeys"] and "plan_lay_rate" not in result["savedPlanKeys"]
    assert "loan_principal" not in json.dumps(result)


def test_rejects_invalid_setting_before_export():
    plan.save_settings({"plan_reject_rate": 1.1})
    with pytest.raises(ValueError, match="Plan y ajustes"):
        build_workspace_snapshot(CUTOFF)


def test_separate_databases_have_separate_source_ids(tmp_path, monkeypatch):
    source = build_workspace_snapshot(CUTOFF)["sourceId"]
    monkeypatch.setenv("AGREN_DB", str(tmp_path / "separate.db"))
    db.init()
    assert build_workspace_snapshot(CUTOFF)["sourceId"] != source
