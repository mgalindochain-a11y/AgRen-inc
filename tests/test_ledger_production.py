import json
from datetime import date, timedelta

import pytest

from modules.farm import db, metrics
from modules.farm import ledger_production as service
from modules.farm.workspace_export import build_workspace_snapshot


@pytest.fixture(autouse=True)
def database(tmp_path, monkeypatch):
    monkeypatch.setenv("AGREN_DB", str(tmp_path / "farm.db"))
    db.init()


def new_flock(name="East pasture", age=5, hens=20):
    return service.register_flock({"module": name, "placed_on": (date.today() - timedelta(days=age)).isoformat(),
                                   "hens_placed": hens})


def collection(**changes):
    return {"module": "East pasture", "log_date": date.today().isoformat(), "eggs_collected": 14,
            "eggs_rejected": 1, "deaths": 0, "feed_kg": 2.5, **changes}


def test_flock_day_revision_and_shared_metrics():
    new_flock()
    payload = collection()
    assert service.read_entry(payload) == {"entry": None, "revision": None}
    assert service.record_daily(payload) == {"updated": False}
    read = service.read_entry(payload)
    assert read["entry"]["eggs_collected"] == 14
    with pytest.raises(ValueError, match="cambió"):
        service.record_daily(collection(eggs_collected=12))
    assert service.record_daily(collection(eggs_collected=12, revision=read["revision"])) == {"updated": True}
    with pytest.raises(ValueError, match="cambió"):
        service.record_daily(collection(eggs_collected=10, revision=read["revision"]))
    assert db.scalar("SELECT COUNT(*) FROM daily_log") == 1
    assert metrics.production_daily().iloc[0]["sellable"] == 11
    assert service.production_performance({"window": "all"})["weekly"][0]["eggs"] == 12
    assert build_workspace_snapshot()["actuals"][0]["eggs"] == 12


def test_entry_bounds_include_later_deaths_and_existing_logged_days():
    new_flock()
    service.record_daily(collection(deaths=8))
    previous = (date.today() - timedelta(days=1)).isoformat()
    with pytest.raises(ValueError, match="muertes"):
        service.record_daily(collection(log_date=previous, deaths=13))
    with pytest.raises(ValueError, match="rechazados"):
        service.record_daily(collection(log_date=previous, eggs_rejected=15))
    with pytest.raises(ValueError, match="llegado"):
        service.record_daily(collection(log_date=(date.today() - timedelta(days=8)).isoformat()))
    service.record_daily(collection(log_date=previous, eggs_collected=18))
    result = service.flock_overview({})
    assert result["flocks"][0]["hens_alive"] == 12
    assert len(result["flocks"][0]["missing"]) == 4
    assert previous not in result["flocks"][0]["missing"]
    json.dumps(result, allow_nan=False)


def test_beds_allocate_harvest_once_and_latest_bed_state_is_consistent():
    payload = {"log_date": date.today().isoformat(), "beds": ["Cama 01", "Cama 08"],
               "activity": "Cosecha", "quantity_kg": 10.5, "crop": "Beans"}
    service.record_beds(payload)
    assert db.scalar("SELECT SUM(quantity_kg) FROM bed_log") == 10.5
    assert service.bed_overview({"bed": "Cama 01"})["history"][0]["quantity_kg"] == 5.25
    with pytest.raises(ValueError):
        service.record_beds({**payload, "beds": ["Cama 01", "Cama 01"]})
    service.record_beds({**payload, "beds": ["Cama 01"], "activity": "Riego", "quantity_kg": 0, "crop": ""})
    latest = service.bed_overview({})["latest"][0]
    assert latest["activity"] == "Riego" and latest["crop"] is None
    assert build_workspace_snapshot()["actuals"][0]["cropKg"] == 10.5


def test_empty_and_windowed_performance_use_the_existing_farm_plan():
    json.dumps(service.production_performance({"window": "all"}), allow_nan=False)
    new_flock(age=60)
    old = (date.today() - timedelta(days=20)).isoformat()
    service.record_daily(collection(log_date=old, eggs_collected=17))
    service.record_daily(collection(eggs_collected=16))
    recent = service.production_performance({"window": "7"})
    assert recent["summary"]["eggs"] == 16
    assert recent["modules"][0]["plan_lay_rate"] == pytest.approx(.72)
    assert service.production_performance({"window": "30"})["summary"]["eggs"] == 33
    assert len(service.production_performance({"window": "all"})["chart"]) == 2
