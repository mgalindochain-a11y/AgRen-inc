"""Operator capture driven by the project setup."""
import copy
import json
from datetime import date, timedelta
from pathlib import Path

import pytest

from modules.farm import db, ledger_api, metrics
from modules.farm import ledger_operator as operator
from modules.projects import api as projects, engine

VALLE = engine.load(Path(__file__).resolve().parents[1] / "projects" / "valle-de-bravo.json")
TODAY = date.today().isoformat()


@pytest.fixture(autouse=True)
def farm(tmp_path, monkeypatch):
    monkeypatch.setenv("AGREN_DB", str(tmp_path / "farm.db"))
    db.init()
    definition = copy.deepcopy(VALLE)
    cohorts = definition["lines"][0]["cohorts"]
    cohorts[0].update(intake=(date.today() - timedelta(days=20)).isoformat(), hens=100)
    cohorts[1].update(intake=(date.today() + timedelta(days=30)).isoformat())
    definition["site"]["zones"] = [{"name": "Paddock A", "area_m2": 4000, "use": "Hens", "line": "eggs"}]
    folder = tmp_path / "projects"
    folder.mkdir()
    (folder / "valle-de-bravo.json").write_text(json.dumps(definition), encoding="utf-8")
    monkeypatch.setattr(projects, "PROJECTS", folder)


def test_the_setup_decides_what_the_operator_sees():
    day = operator.operator_day({"date": TODAY})
    modules = {m["module"]: m["on_farm"] for m in day["modules"]}
    assert modules == {"Módulo 1": True, "Módulo 2": False, "Módulo 3": False}
    assert [g["group"] for g in day["groups"]][:1] == ["Grupo 1 (3 corrales)"]
    assert day["zones"] == ["Paddock A"]
    assert "Alimento" in day["concepts"]["eggs"] and "Renta del terreno" in day["concepts"]["shared"]


def test_timed_collections_roll_up_into_the_flock_day():
    first = {"date": TODAY, "module": "Módulo 1", "time": "08:15", "eggs": 40, "rejected": 2}
    operator.record_collection(first)
    operator.record_collection({**first, "time": "15:40", "eggs": 25, "rejected": 1})
    operator.record_flock_check({"date": TODAY, "module": "Módulo 1", "deaths": 1, "feed_kg": 11.5})
    day = operator.operator_day({"date": TODAY})
    assert [c["collected_at"][-5:] for c in day["collections"]] == ["08:15", "15:40"]
    assert day["flock_days"] == [{"module": "Módulo 1", "eggs_collected": 65, "eggs_rejected": 3, "deaths": 1, "feed_kg": 11.5}]
    assert db.scalar("SELECT hens_placed FROM flocks WHERE module='Módulo 1'") == 100
    assert metrics.production_daily().iloc[-1]["sellable"] == 62
    with pytest.raises(ValueError, match="gallinas vivas"):
        operator.record_collection({**first, "eggs": 60})
    with pytest.raises(ValueError, match="llega el"):
        operator.record_collection({**first, "module": "Módulo 2"})
    with pytest.raises(ValueError, match="Elige un módulo"):
        operator.record_collection({**first, "module": "Módulo 9"})


def test_batches_harvests_tasks_and_expenses_use_setup_names():
    operator.record_batch_event({"date": TODAY, "line": "broilers", "group": "Grupo 1 (3 corrales)", "event": "intake", "heads": 150})
    with pytest.raises(ValueError, match="grupo de corrales"):
        operator.record_batch_event({"date": TODAY, "line": "broilers", "group": "Group 9", "event": "intake", "heads": 1})
    operator.record_harvest({"date": TODAY, "line": "beds", "product": "Lettuce", "quantity": 12, "unit": "kg", "kg": 12, "zone": "Paddock A"})
    task = operator.add_task({"date": TODAY, "title": "Move Egg Mobile 1", "zone": "Paddock A", "line": "eggs"})
    operator.update_task({"id": task["id"], "status": "done", "hours": 1.5, "report": "Moved 40 m east"})
    operator.record_expense({"date": TODAY, "line": "eggs", "concept": "Alimento", "amount": 2080, "description": "4 sacks"})
    with pytest.raises(ValueError, match="concepto"):
        operator.record_expense({"date": TODAY, "line": "eggs", "concept": "Sacrificio y empaque", "amount": 10})
    day = operator.operator_day({"date": TODAY})
    assert day["batches"][0]["heads"] == 150 and day["harvests"][0]["kg"] == 12
    assert day["tasks"][0]["status"] == "done" and day["tasks"][0]["hours"] == 1.5
    assert day["expenses"] == [{"id": 1, "line": "eggs", "concept": "Alimento", "kind": "operacion", "description": "4 sacks", "amount": 2080.0}]
    assert db.scalar("SELECT SUM(amount) FROM cash_movements") == -2080


def test_future_dates_are_refused_and_worker_serves_the_day():
    tomorrow = (date.today() + timedelta(days=1)).isoformat()
    with pytest.raises(ValueError, match="hoy o anterior"):
        operator.record_collection({"date": tomorrow, "module": "Módulo 1", "time": "08:00", "eggs": 1})
    response = ledger_api.dispatch({"operation": "read", "name": "operator_day", "payload": {"date": TODAY}})
    assert response["status"] == 200 and response["data"]["project"]["id"] == "valle-de-bravo"
