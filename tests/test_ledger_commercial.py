from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta

import pytest

from modules.farm import db
from modules.farm import ledger_commercial as api
from modules.farm.plan import save_settings
from modules.farm.report import build_monthly_report


@pytest.fixture(autouse=True)
def ledger(tmp_path, monkeypatch):
    monkeypatch.setenv("AGREN_DB", str(tmp_path / "commercial.db"))
    db.init()


def customer(day, **changes):
    payload = dict(name="La Mesa", kind="suscripcion", price_per_egg=7.5, dozens_per_week=1.5,
                   started_on=day, active=True)
    return api.save_customer({**payload, **changes})["id"]


def test_delivery_preview_commit_and_repeat_are_consistent():
    today = date.today().isoformat()
    customer(today)
    customer(today, active=False)
    customer(today, kind="mayoreo")
    customer((date.today() + timedelta(days=1)).isoformat())
    expected = {"customers": 1, "eggs": 18, "amount": 135}
    assert api.delivery_preview({"date": today}) == expected
    payload = {"date": today, "paid": True}
    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(api.deliveries, [payload, payload]))
    assert sorted(r["customers"] for r in results) == [0, 1]
    assert expected in results
    assert api.deliveries(payload)["customers"] == 0
    assert api.cash_data({"date": today})["balance"] == 135


def test_paid_unpaid_and_presale_feed_existing_cash_and_monthly_report():
    day = date.today().isoformat()
    customer_id = customer(day)
    api.record_sale({"date": day, "channel": "mayoreo", "eggs": 12, "price_per_egg": 5, "paid": True})
    api.record_sale({"date": day, "channel": "suscripcion", "customer_id": customer_id, "eggs": 24, "paid": False})
    api.record_sale({"date": day, "channel": "preventa", "eggs": 12, "price_per_egg": 8, "paid": True})
    api.cash_movement({"date": day, "kind": "operacion", "category": "Alimento", "direction": "out", "amount": 20})
    sales = api.sales_data({"date": day})
    assert [r["paid"] for r in sales["sales"]] == [0, 0, 1]
    assert sales["presale"]["delivered"] == 96
    assert sales["deliveries"]["customers"] == 0  # a subscription sale already exists on this day
    assert sales["committed"] == 1.5
    cash = api.cash_data({"date": day})
    assert cash["balance"] == 40 and cash["operatingCash"] == 40
    assert len(cash["movements"]) == 2
    assert cash["months"] == [{"period": day[:7], "inflow": 60, "outflow": 20}]
    report = build_monthly_report(day[:7])
    assert report.revenue == 336 and report.cash_end == 40


def test_customers_and_cash_validation_and_empty_plan():
    day = date.today().isoformat()
    id_ = customer(day)
    api.save_customer(dict(id=id_, name="Updated buyer", zone="North", dozens_per_week=1, price_per_egg=6, active=False))
    assert api.sales_data({})["customers"][0]["name"] == "Updated buyer"
    assert api.sales_data({})["subscribers"] == 0
    with pytest.raises(ValueError):
        customer(day, dozens_per_week=1.01)
    with pytest.raises(ValueError):
        api.cash_movement(dict(date=day, kind="operacion", category="Aves", direction="out", amount=100))
    with pytest.raises(ValueError):
        api.record_sale(dict(date=day, eggs=12, customer_id=9999, channel="mayoreo"))
    assert db.scalar("SELECT COUNT(*) FROM sales") == 0
    save_settings({"presale_total": 0, "plan_sub_share": 0})
    assert api.sales_data({})["needed"] == 0


def test_cash_runway_uses_three_month_burn():
    day = date.today().isoformat()
    api.cash_movement({"date": day, "kind": "fondeo", "category": "Ronda 1", "direction": "in", "amount": 1500})
    api.cash_movement({"date": day, "kind": "operacion", "category": "Nómina", "direction": "out", "amount": 300})
    cash = api.cash_data({"date": day})
    assert cash["balance"] == 1200
    assert cash["runway"] == 12
