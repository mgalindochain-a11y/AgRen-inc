"""Project engine: reproducible runs, sourced assumptions, data-defined lines,
and agreement with the figures already given to investors."""
import copy
import json
from pathlib import Path

import pytest

from modules.farm import ledger_api
from modules.projects import engine

BASE = engine.load(Path(__file__).resolve().parents[1] / "projects" / "valle-de-bravo.json")


def line(result, line_id):
    return next(item for item in result["lines"] if item["id"] == line_id)


def test_runs_are_reproducible_and_levers_move_ebitda():
    first, again = engine.run(BASE), engine.run(copy.deepcopy(BASE))
    assert first == again
    feed = engine.run(BASE, "feed_plus_20")
    assert feed["hash"] != first["hash"]
    assert feed["effect_vs_base"][1] < 0
    assert engine.run(BASE, "membership_80")["effect_vs_base"][1] > 0


def test_base_case_matches_the_investor_summary():
    rec = engine.run(BASE)["reconciliation"]
    rows = {row["key"]: row for row in rec["years"]}
    for model, reported in zip(rows["revenue"]["model"], rows["revenue"]["reported"]):
        assert model == pytest.approx(reported, rel=0.01)
    for model, reported in zip(rows["ebitda"]["model"][1:], rows["ebitda"]["reported"][1:]):
        assert model == pytest.approx(reported, abs=10_000)
    for unit in rec["lines"]:
        assert unit["model"]["revenue"] == pytest.approx(unit["reported"]["revenue"], rel=0.01)
        assert unit["model"]["contribution"] == pytest.approx(unit["reported"]["contribution"], rel=0.02)


def test_year_two_costs_match_the_summary_cost_table():
    result = engine.run(BASE)
    eggs = {cost["item"]: cost["years"][1] for cost in line(result, "eggs")["costs"]}
    assert eggs["Alimento"] == pytest.approx(463_098, rel=0.01)
    assert eggs["Provisión de reposición"] == pytest.approx(112_230, rel=0.01)
    assert eggs["Combustible de reparto"] == pytest.approx(124_800)
    payroll = sum(item["years"][1] for item in result["fixed_costs"]
                  if item["item"] in ("Nómina de campo con prestaciones", "Administración", "Supervisión"))
    assert payroll == pytest.approx(628_438, abs=1)
    assert result["capex_total"] == pytest.approx(1_007_606)


def test_no_birds_arrive_in_the_rainy_season():
    result = engine.run(BASE)
    restocks = [m["period"] for m in result["months"] if m["restock"]]
    assert restocks and all(int(period[5:]) not in (7, 8, 9, 10) for period in restocks)
    assert engine._allowed(engine.date(2027, 8, 12), [8, 9], "after") == engine.date(2027, 10, 1)
    broilers = line(result, "broilers")
    assert 2_000 < broilers["years"][2]["heads_sold"] < 2_300


def run_template(definition, line_id, template):
    start = engine._month(definition["start_month"])
    target = next(item for item in definition["lines"] if item["id"] == line_id)
    values = {**engine._values(definition["parameters"]), **engine._values(target["parameters"])}
    return template(target, values, engine._months(start, int(definition["horizon_months"])), start)


def test_a_cost_can_be_charged_per_active_module():
    definition = copy.deepcopy(BASE)
    definition["lines"][0]["direct_costs"] = [{"item": "Per module", "value": 1000, "per": "modules", "source": "plan"},
                                              {"item": "Flat", "value": 1000, "source": "plan"}]
    costs = {c["item"]: c["years"] for c in line(engine.run(definition), "eggs")["costs"]}
    # Modules on the farm in year 1: 1 in Nov and Dec, 2 in Jan, 3 from Feb to Oct.
    assert costs["Per module"][0] == pytest.approx(1000 * (1 + 1 + 2 + 9 * 3))
    assert costs["Per module"][1] == pytest.approx(36_000)
    assert costs["Flat"][0] == pytest.approx(12_000)


def test_a_flock_already_on_the_farm_can_be_counted_until_a_date():
    counted = copy.deepcopy(BASE)
    counted["lines"][0]["cohorts"] = counted["lines"][0]["cohorts"][:1]
    assert counted["lines"][0]["cohorts"][0]["mortality_from"] == "2026-12"
    ageing = copy.deepcopy(counted)
    ageing["lines"][0]["cohorts"][0].pop("mortality_from")
    hens = lambda d: [row["stats"].get("hens", 0.0) for row in run_template(d, "eggs", engine.layer_flock)][1:4]
    # December (the counting date) is still the full flock; January loses one month of deaths.
    assert hens(counted)[0] == pytest.approx(397)
    assert hens(counted)[1] == pytest.approx(397 * 0.99)
    assert hens(ageing)[0] == pytest.approx(397 * 0.99)


def test_postponed_broiler_cycles_keep_the_group_stagger():
    definition = copy.deepcopy(BASE)
    broilers = definition["lines"][1]
    broilers["groups"] = [{"label": "A", "units": 1, "first_intake": "2027-04-01"},
                          {"label": "B", "units": 1, "first_intake": "2027-04-22"}]
    rows = run_template(definition, "broilers", engine.batch_growout)
    start = engine._month(definition["start_month"])
    sold = {engine._months(start, 60)[i]["period"]: round(row["stats"]["heads_sold"]) for i, row in enumerate(rows)
            if row["stats"]}
    # Cycle 2 would start in the blocked months (Aug-Sep): group A restarts 1 Oct, group B 21 days later.
    # Sales fall 8 weeks later: A on 26 Nov, B on 17 Dec, so they land in different months.
    assert sold["2027-11"] == 48 and sold["2027-12"] == 48


def test_broiler_feed_follows_birds_started_and_spent_hens_are_last_months_flock():
    definition = copy.deepcopy(BASE)
    definition["lines"][1]["parameters"]["mortality"]["value"] = 0.5
    result = engine.run(definition)
    costs = {c["item"]: c["years"] for c in line(result, "broilers")["costs"]}
    started = line(result, "broilers")["years"][2]["heads_sold"] / 0.5
    assert costs["Alimento"][2] == pytest.approx(started * 5 * 13 * (1 - 0.15))
    rows = run_template(BASE, "eggs", engine.layer_flock)
    restock_month = next(i for i, row in enumerate(rows) if row["restock"])
    previous = rows[restock_month - 1]["stats"]["hens"]
    sold = rows[restock_month]["products"]["Gallinas de desecho"][0]
    assert 0 < sold <= 400 and sold < previous  # one flock of the three, not the whole farm


def test_a_new_line_is_data_only():
    definition = copy.deepcopy(BASE)
    definition["lines"].append({
        "id": "box", "name": "Vegetable box", "template": "seasonal_output", "starts": "2027-03", "parameters": {},
        "products": [{"name": "Box", "unit": "box", "season": [1] * 12,
                      "quantity_per_year": {"value": 1200, "source": "estimate"},
                      "price": {"value": 250, "source": "estimate"},
                      "variable_cost_per_unit": {"value": 120, "source": "estimate"}}],
    })
    base, more = engine.run(BASE), engine.run(definition)
    box = line(more, "box")
    assert box["years"][1]["revenue"] == pytest.approx(300_000)
    assert more["years"][1]["ebitda"] - base["years"][1]["ebitda"] == pytest.approx(1200 * 130)


def test_pending_assumptions_are_listed():
    definition = copy.deepcopy(BASE)
    definition["lines"][0]["parameters"]["pullet_price"] = {"value": None, "source": "pending", "note": "Quote"}
    labels = {(m["where"], m["label"]) for m in engine.run(definition)["missing"]}
    assert ("Huevo de pastoreo", "Pollita") in labels


@pytest.mark.parametrize("change", [
    lambda d: d["lines"][0]["parameters"].pop("mature_lay"),
    lambda d: d["lines"][0]["parameters"]["mature_lay"].update(value=1.2),
    lambda d: d["lines"][0]["parameters"]["mature_lay"].update(value=None),
    lambda d: d["lines"][0]["parameters"]["no_intake_months"].update(value=[13]),
    lambda d: d["lines"][1].update(template="greenhouse"),
    lambda d: d["scenarios"]["base"].update(scale={"eggs.bogus": 2}),
    lambda d: d["lines"][0]["direct_costs"][0].update(per="chickens"),
    lambda d: d["lines"][0]["cohorts"][0].update(mortality_from="soon"),
])
def test_invalid_definitions_are_refused(change):
    definition = copy.deepcopy(BASE)
    change(definition)
    with pytest.raises(ValueError):
        engine.run(definition)


def test_worker_serves_the_project_run():
    response = ledger_api.dispatch({"operation": "read", "name": "project", "payload": {"scenario": "lay_77"}})
    assert response["status"] == 200
    assert response["data"]["hash"] == engine.run(BASE, "lay_77")["hash"]
    json.dumps(response["data"], allow_nan=False, default=str)
    with pytest.raises(ValueError):
        ledger_api.dispatch({"operation": "read", "name": "project", "payload": {"id": "../data/agren"}})


@pytest.fixture
def workspace(tmp_path, monkeypatch):
    from modules.projects import api
    (tmp_path / "valle-de-bravo.json").write_text(json.dumps(BASE), encoding="utf-8")
    monkeypatch.setattr(api, "PROJECTS", tmp_path)
    monkeypatch.setattr(api, "HISTORY", tmp_path / "history")
    return api


def test_setup_saves_with_history_and_refuses_stale_edits(workspace):
    opened = workspace.project_definition({"id": "valle-de-bravo"})
    draft = opened["definition"]
    draft["lines"][0]["parameters"]["mature_lay"]["value"] = 0.75
    saved = workspace.save_project({"definition": draft, "revision": opened["revision"]})
    assert saved["revision"] != opened["revision"]
    assert len(list((workspace.HISTORY / "valle-de-bravo").glob("*.json"))) == 1
    with pytest.raises(ValueError, match="cambió desde"):
        workspace.save_project({"definition": draft, "revision": opened["revision"]})
    assert workspace.project_definition({"id": "valle-de-bravo"})["definition"]["lines"][0]["parameters"]["mature_lay"]["value"] == 0.75


def test_setup_refuses_invalid_drafts_and_drops_broken_scenarios(workspace):
    opened = workspace.project_definition({"id": "valle-de-bravo"})
    bad = copy.deepcopy(opened["definition"])
    bad["lines"][0]["cohorts"][0]["intake"] = "soon"
    with pytest.raises(ValueError, match="fecha"):
        workspace.save_project({"definition": bad, "revision": opened["revision"]})
    zoned = copy.deepcopy(opened["definition"])
    zoned["site"] = {"area_m2": 100, "zones": [{"name": "A", "area_m2": 150}]}
    with pytest.raises(ValueError, match="del terreno"):
        workspace.preview_project({"definition": zoned})
    no_eggs = copy.deepcopy(opened["definition"])
    no_eggs["lines"] = [line for line in no_eggs["lines"] if line["id"] != "eggs"]
    saved = workspace.save_project({"definition": no_eggs, "revision": opened["revision"]})
    assert "80% membresía" in saved["dropped_scenarios"]
    assert "feed_plus_20" in workspace.project_definition({"id": "valle-de-bravo"})["definition"]["scenarios"]


def test_new_projects_start_blank_or_as_a_copy(workspace):
    blank = workspace.create_project({"name": "Rancho Nuevo", "start_month": "2027-06"})
    assert blank["id"] == "rancho-nuevo"
    run = workspace.preview_project({"definition": workspace.project_definition({"id": "rancho-nuevo"})["definition"]})
    assert run["years"][0]["revenue"] == 0
    copy_ = workspace.create_project({"name": "Valle 2", "copy_of": "valle-de-bravo"})
    copied = workspace.project_definition({"id": copy_["id"]})["definition"]
    assert copied["name"] == "Valle 2" and "reported" not in copied
    with pytest.raises(ValueError, match="Ya existe"):
        workspace.create_project({"name": "Rancho Nuevo"})
