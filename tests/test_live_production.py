from modules.farm import db
from modules.farm.ledger_api import overview_records


def test_overview_switches_from_sample_to_actuals_without_combining_them(tmp_path, monkeypatch):
    monkeypatch.setenv("AGREN_DB", str(tmp_path / "farm.db"))
    db.init()
    day = "2026-12-10"
    insert = "INSERT INTO daily_log (log_date,module,eggs_collected,is_demo) VALUES (?,?,?,?)"
    db.execute(insert, (day, "Example", 200, 1))
    assert overview_records({"date": day})["demo"]

    db.execute(insert, (day, "North", 17, 0))
    for quantity in [5.5, 7]:
        db.execute("INSERT INTO bed_log(log_date,bed,activity,crop,quantity_kg) VALUES (?,?,'Cosecha',?,?)",
                   (day, "Cama 01", "Tomatoes", quantity))
    data = overview_records({"date": day})
    assert data["demo"] is False
    assert [(row["product"], row["location"], row["quantity"], row["origin"]) for row in data["logs"]] == [
        ("Tomatoes", "Cama 01", 12.5, "ledger"), ("Huevos", "North", 17, "ledger"),
    ]
    # A window with no real observations must not fall back to fictional production.
    assert overview_records({"date": "2027-12-10"})["logs"] == []
