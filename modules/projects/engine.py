"""Parametric project engine: every farm or project is a self-contained business.

Three levels (see docs/brief.md):
1. Lines (enterprise budgets): each business line has products, seasonality,
   variable and direct costs, capex and resource use. A line is data built on
   one of a few production templates, so new lines need no new code.
2. Farm: lines plus shared fixed costs, capex and funding give the monthly
   income statement and cash flow. (Optimization comes next.)
3. Portfolio: several farms, read through participant access (not yet).

Every assumption carries a source so investors can see which numbers come
from the plan, which were decided, which are estimates and which are missing.
A run is reproducible: the same definition and scenario give the same hash.
"""
from __future__ import annotations

import calendar
import copy
import hashlib
import json
import math
from datetime import date, timedelta
from typing import Any, Dict, List, Optional

ENGINE_REVISION = "project-r3"
# Monthly activity a direct cost can be charged per unit of (see each template's stats).
ACTIVITY = ("modules", "hens", "eggs", "heads_sold")
SOURCES = ("actual", "decided", "plan", "investor", "estimate", "research", "pending")


def _p(label: str, unit: str, kind: str = "number") -> Dict[str, str]:
    return {"label": label, "unit": unit, "kind": kind}


# Parameters every line may read from the project's shared parameters.
SHARED = {
    "feed_price_per_kg": _p("Precio del alimento", "MXN/kg", "money"),
    "feed_savings": _p("Ahorro de alimento por larvas y pastoreo", "%", "percent"),
    "days_per_month": _p("Días por mes", "días"),
}


# ---------------------------------------------------------------- dates

def _month(value: str) -> date:
    year, month = (int(part) for part in value[:7].split("-"))
    return date(year, month, 1)


def _add_months(day: date, months: int) -> date:
    index = day.year * 12 + day.month - 1 + months
    year, month = divmod(index, 12)
    return date(year, month + 1, min(day.day, calendar.monthrange(year, month + 1)[1]))


def _index(start: date, day: date) -> int:
    return (day.year - start.year) * 12 + day.month - start.month


def _allowed(day: date, blocked: List[int], direction: str = "nearest") -> date:
    """Move a bird intake out of blocked months (rainy season)."""
    if day.month not in blocked:
        return day
    if direction == "after":
        probe = day.replace(day=1)
        while probe.month in blocked:
            probe = _add_months(probe, 1)
        return probe
    for step in range(1, 13):
        for candidate in (_add_months(day, -step), _add_months(day, step)):
            if candidate.month not in blocked:
                return candidate
    return day


def _step(curve: List[List[float]], x: float) -> float:
    value = curve[0][1]
    for start, level in curve:
        if x >= start:
            value = level
    return value


# ---------------------------------------------------------------- templates
# Each template returns, per month: products {name: (quantity, revenue)},
# costs {item: amount} (variable, above contribution), restock (cash spent on
# replacement animals) and provision (the non-cash restock share of costs).

def _empty(n):
    return [{"products": {}, "costs": {}, "restock": 0.0, "provision": 0.0, "stats": {}} for _ in range(n)]


def _add(row, group, key, amount, quantity=0.0):
    if group == "products":
        q, r = row["products"].get(key, (0.0, 0.0))
        row["products"][key] = (q + quantity, r + amount)
    else:
        row[group][key] = row[group].get(key, 0.0) + amount


LAYER = {
    "label": "Parvada de postura",
    "parameters": {
        "mature_lay": _p("Postura en madurez", "huevos/gallina/día", "percent"),
        "mortality_monthly": _p("Mortalidad", "% al mes", "percent"),
        "feed_kg_day": _p("Alimento por gallina adulta", "kg/día"),
        "health_per_hen_month": _p("Sanidad y cama", "MXN/gallina/mes", "money"),
        "packaging_per_egg": _p("Empaque", "MXN/huevo", "money"),
        "maintenance_per_module_month": _p("Mantenimiento y energía por módulo activo", "MXN/mes", "money"),
        "pullet_price": _p("Pollita", "MXN/ave", "money"),
        "freight_per_batch": _p("Flete por lote de pollitas", "MXN/lote", "money"),
        "life_months": _p("Meses de llegada a reposición", "meses"),
        "spent_hen_price": _p("Gallina de desecho", "MXN/ave", "money"),
        "membership_share": _p("Huevo vendido por membresía", "%", "percent"),
        "price_membership": _p("Precio de membresía", "MXN/huevo", "money"),
        "price_wholesale": _p("Precio de mayoreo", "MXN/huevo", "money"),
        "no_intake_months": _p("Sin entrada de pollitas", "meses", "months"),
    },
}


def layer_flock(line, v, months, start) -> List[Dict[str, Any]]:
    """Modules of hens: age curves for laying and feed, monthly mortality,
    staggered restocking outside the rainy season, spent hens sold at restock."""
    rows = _empty(len(months))
    days = v["days_per_month"]
    feed_price = v["feed_price_per_kg"] * (1 - v["feed_savings"])
    lay_curve, feed_curve = line["curves"]["lay"], line["curves"]["feed"]
    blocked = [int(m) for m in (v["no_intake_months"] or [])]
    life = int(v["life_months"])
    for cohort in line["cohorts"]:
        hens0, intake = cohort["hens"], date.fromisoformat(cohort["intake"])
        # A flock already on the farm can be counted as is up to a date: deaths accrue from that month.
        counted_from = _index(start, _month(cohort["mortality_from"])) if cohort.get("mortality_from") else None
        batch_cost = hens0 * v["pullet_price"] + v["freight_per_batch"]
        placements = [intake]
        when = _add_months(intake, life + cohort.get("first_restock_shift", 0))
        while life >= 1 and _index(start, when) < len(months):
            when = _allowed(when, blocked)
            placements.append(when)
            when = _add_months(when, life)
        # The restock provision accrues evenly from the arrival month, whatever the flock's age.
        arrival = _index(start, intake)
        for i in range(max(arrival, 0), len(months) if life >= 1 else 0):
            _add(rows[i], "costs", "Provisión de reposición", batch_cost / life)
            rows[i]["provision"] += batch_cost / life
        for n, placed in enumerate(placements):
            first = _index(start, placed)
            last = _index(start, placements[n + 1]) if n + 1 < len(placements) else len(months)
            if n and 0 <= first < len(rows):
                rows[first]["restock"] += batch_cost
            hens = hens0
            deaths_from = max(first, counted_from) if n == 0 and counted_from is not None else first
            for i in range(max(first, 0), min(last, len(months))):
                share = 1.0
                if i == first:
                    share = max(0.0, (months[i]["days"] - placed.day + 1) / months[i]["days"])
                hens = hens0 * (1 - v["mortality_monthly"]) ** max(0, i - deaths_from)
                age = cohort["age_weeks"] + (months[i]["start"] + timedelta(days=14) - placed).days / 7
                eggs = hens * v["mature_lay"] * _step(lay_curve, age) * days * share
                member = eggs * v["membership_share"]
                row = rows[i]
                _add(row, "products", "Huevo · membresía", member * v["price_membership"], member)
                _add(row, "products", "Huevo · mayoreo", (eggs - member) * v["price_wholesale"], eggs - member)
                feed_factor = _step(feed_curve, age)
                _add(row, "costs", "Alimento", hens * v["feed_kg_day"] * feed_factor * days * share * feed_price)
                # Health and bedding follow feed-equivalent hens, so growing pullets cost less.
                _add(row, "costs", "Sanidad y cama", hens * feed_factor * v["health_per_hen_month"] * share)
                _add(row, "costs", "Empaque", eggs * v["packaging_per_egg"])
                # A module on the farm costs a full month of upkeep, whatever day it arrived.
                _add(row, "costs", "Mantenimiento y energía", v["maintenance_per_module_month"])
                row["stats"]["hens"] = row["stats"].get("hens", 0.0) + hens * share
                row["stats"]["modules"] = row["stats"].get("modules", 0.0) + 1
                row["stats"]["eggs"] = row["stats"].get("eggs", 0.0) + eggs
            if n + 1 < len(placements) and last < len(rows):
                # The flock still alive at the end of the previous month goes out in the restock month.
                _add(rows[last], "products", "Gallinas de desecho", hens * v["spent_hen_price"], hens)
    return rows


BATCH = {
    "label": "Engorda por lotes",
    "parameters": {
        "heads_per_unit": _p("Animales por corral o lote", "cabezas"),
        "cycle_weeks": _p("Semanas en granja por ciclo", "semanas"),
        "rest_weeks": _p("Descanso entre ciclos", "semanas"),
        "mortality": _p("Mortalidad por ciclo", "%", "percent"),
        "sale_kg_per_head": _p("Peso de venta", "kg/cabeza"),
        "price_per_kg": _p("Precio de venta", "MXN/kg", "money"),
        "head_cost": _p("Animal joven", "MXN/cabeza", "money"),
        "freight_per_batch": _p("Flete por lote", "MXN/lote", "money"),
        "feed_kg_per_head": _p("Alimento comprado por cabeza por ciclo", "kg/cabeza"),
        "slaughter_per_head": _p("Sacrificio", "MXN/cabeza", "money"),
        "packing_per_head": _p("Empaque y etiqueta", "MXN/cabeza", "money"),
        "no_intake_months": _p("Sin entradas", "meses", "months"),
    },
}


def batch_growout(line, v, months, start) -> List[Dict[str, Any]]:
    """Pens or lots that cycle animals in and out. Costs book in the sale month;
    feed is charged on the animals started, slaughter and packing on those sold."""
    rows = _empty(len(months))
    feed_price = v["feed_price_per_kg"] * (1 - v["feed_savings"])
    blocked = [int(m) for m in (v["no_intake_months"] or [])]
    horizon_end = _add_months(start, len(months))
    product = line.get("product", "Carne")
    if round(v["cycle_weeks"] * 7) + round(v["rest_weeks"] * 7) <= 0:
        return rows  # no cycle length yet (pending)
    firsts = [date.fromisoformat(g["first_intake"]) for g in line["groups"]]
    for group, first_intake in zip(line["groups"], firsts):
        intake = first_intake
        stagger = timedelta(days=(first_intake - min(firsts)).days)
        while intake < horizon_end:
            moved = _allowed(intake, blocked, "after")
            if moved != intake:
                # A postponed cycle keeps the group's stagger so pens do not sell on the same day.
                moved = moved + stagger
                intake = moved if moved.month not in blocked else _allowed(moved, blocked, "after")
            sale = intake + timedelta(days=round(v["cycle_weeks"] * 7))
            i = _index(start, sale)
            if 0 <= i < len(rows):
                heads = group["units"] * v["heads_per_unit"]
                sold = heads * (1 - v["mortality"])
                row = rows[i]
                _add(row, "products", product, sold * v["sale_kg_per_head"] * v["price_per_kg"], sold)
                _add(row, "costs", "Animales jóvenes", heads * v["head_cost"] + v["freight_per_batch"])
                _add(row, "costs", "Alimento", heads * v["feed_kg_per_head"] * feed_price)  # birds that die still ate
                _add(row, "costs", "Sacrificio y empaque", sold * (v["slaughter_per_head"] + v["packing_per_head"]))
                row["stats"]["heads_sold"] = row["stats"].get("heads_sold", 0.0) + sold
            intake = sale + timedelta(days=round(v["rest_weeks"] * 7))
    return rows


def seasonal_output(line, v, months, start) -> List[Dict[str, Any]]:
    """Products with an annual quantity spread over a 12-month calendar.

    Fits lambs, vegetable boxes, compost, workshops: anything sold by season.
    """
    rows = _empty(len(months))
    begins = _month(line.get("starts", months[0]["period"]))
    for product in line.get("products", []):
        season = product["season"]
        total = sum(season) or 1
        for i, m in enumerate(months):
            if m["start"] < begins:
                continue
            quantity = (product["quantity_per_year"]["value"] or 0) * season[m["start"].month - 1] / total
            _add(rows[i], "products", product["name"], quantity * (product["price"]["value"] or 0), quantity)
            cost = (product.get("variable_cost_per_unit") or {}).get("value") or 0
            if cost:
                _add(rows[i], "costs", "Costos de " + product["name"], quantity * cost)
    return rows


TEMPLATES = {
    "layer_flock": {**LAYER, "run": layer_flock},
    "batch_growout": {**BATCH, "run": batch_growout},
    "seasonal_output": {"label": "Producción por temporada", "parameters": {}, "run": seasonal_output},
}


# ---------------------------------------------------------------- validation

def _entry(where: str, entry: Any, kind: str = "number") -> None:
    if not isinstance(entry, dict) or entry.get("source") not in SOURCES:
        raise ValueError(f"{where}: indica un valor y una fuente ({', '.join(SOURCES)}).")
    value = entry.get("value")
    if value is None:
        if entry["source"] != "pending":
            raise ValueError(f"{where}: solo un supuesto pendiente puede quedar vacío.")
        return
    if kind == "months":
        if not isinstance(value, list) or any(type(m) is not int or not 1 <= m <= 12 for m in value):
            raise ValueError(f"{where}: indica los meses como números del 1 al 12.")
        if len(set(value)) == 12:
            raise ValueError(f"{where}: deja al menos un mes abierto.")
        return
    if type(value) not in (int, float) or not math.isfinite(value) or value < 0:
        raise ValueError(f"{where}: usa un número finito y no negativo.")
    if kind == "percent" and value > 1:
        raise ValueError(f"{where}: los porcentajes son fracciones entre 0 y 1.")


def _date(where: str, value: Any, monthly: bool = False) -> None:
    try:
        _month(value) if monthly else date.fromisoformat(value)
    except (TypeError, ValueError, AttributeError):
        raise ValueError(f"{where}: indica la fecha como {'YYYY-MM' if monthly else 'YYYY-MM-DD'}.") from None


def _count(where: str, value: Any, low: float = 1) -> None:
    if type(value) not in (int, float) or not math.isfinite(value) or value < low:
        raise ValueError(f"{where}: indica un número de al menos {low:g}.")


def _units(line: Dict[str, Any]) -> None:
    where = line["id"]
    if line["template"] == "layer_flock":
        curves = line.get("curves", {})
        for name in ("lay", "feed"):
            curve = curves.get(name)
            if not curve or any(not isinstance(p, list) or len(p) != 2 for p in curve):
                raise ValueError(f"{where}: necesita una curva de {name} con pares [edad en semanas, factor].")
        for cohort in line.get("cohorts", []):
            label = f"{where}.{cohort.get('label') or 'módulo'}"
            _count(f"{label} gallinas", cohort.get("hens"))
            _date(f"{label} llegada", cohort.get("intake"))
            _count(f"{label} edad", cohort.get("age_weeks"), 0)
            if type(cohort.get("first_restock_shift", 0)) is not int:
                raise ValueError(f"{label}: el ajuste de la primera reposición es un número entero de meses.")
            if cohort.get("mortality_from"):
                _date(f"{label} mortalidad desde", cohort["mortality_from"], monthly=True)
    if line["template"] == "batch_growout":
        for group in line.get("groups", []):
            label = f"{where}.{group.get('label') or 'grupo'}"
            _count(f"{label} corrales", group.get("units"))
            _date(f"{label} primera entrada", group.get("first_intake"))
    if line.get("starts"):
        _date(f"{where} inicio", line["starts"], monthly=True)


def validate(definition: Dict[str, Any]) -> None:
    for key in ("id", "name", "currency", "start_month", "horizon_months", "parameters", "lines", "fixed_costs"):
        if key not in definition:
            raise ValueError(f"A la definición del proyecto le falta '{key}'.")
    _month(definition["start_month"])
    if not 1 <= int(definition["horizon_months"]) <= 120:
        raise ValueError("El horizonte de proyección debe ser de 1 a 120 meses.")
    if set(definition["parameters"]) != set(SHARED):
        raise ValueError(f"Los parámetros compartidos deben ser exactamente {sorted(SHARED)}.")
    for key, entry in definition["parameters"].items():
        _entry(f"parameters.{key}", entry, SHARED[key]["kind"])
    ids = set()
    for line in definition["lines"]:
        template = TEMPLATES.get(line.get("template"))
        if template is None:
            raise ValueError(f"Plantilla de línea desconocida: {line.get('template')}.")
        if not line.get("id") or line["id"] in ids or line["id"] == "shared":
            raise ValueError(f"Cada línea necesita un id único ({line.get('id')}).")
        ids.add(line["id"])
        params = line.get("parameters", {})
        if set(params) != set(template["parameters"]):
            missing, extra = set(template["parameters"]) - set(params), set(params) - set(template["parameters"])
            raise ValueError(f"{line['id']}: los parámetros deben coincidir con la plantilla"
                             f" (faltan {sorted(missing)}, desconocidos {sorted(extra)}).")
        for key, entry in params.items():
            _entry(f"{line['id']}.{key}", entry, template["parameters"][key]["kind"])
        _units(line)
        for product in line.get("products", []):
            if len(product.get("season", [])) != 12:
                raise ValueError(f"{line['id']}: cada producto necesita 12 pesos mensuales de temporada.")
            _entry(f"{line['id']}.{product.get('name')}.cantidad", product.get("quantity_per_year"))
            _entry(f"{line['id']}.{product.get('name')}.precio", product.get("price"))
        for item in line.get("direct_costs", []) + line.get("capex", []):
            _entry(f"{line['id']}.{item.get('item')}", item)
        for item in line.get("direct_costs", []):
            if item.get("per") and item["per"] not in ACTIVITY:
                raise ValueError(f"{line['id']}.{item.get('item')}: 'per' debe ser uno de {', '.join(ACTIVITY)}.")
        for item in line.get("capex", []):
            _date(f"{line['id']}.{item.get('item')}", item.get("month"), monthly=True)
    for item in definition["fixed_costs"] + definition.get("capex", []):
        _entry(f"{item.get('item')}", item)
    for item in definition["fixed_costs"] + [c for line in definition["lines"] for c in line.get("direct_costs", [])]:
        for edge in ("from", "to"):
            if item.get(edge):
                _date(f"{item.get('item')} {edge}", item[edge], monthly=True)
    for item in definition.get("capex", []) + definition.get("funding", {}).get("cash_in", []):
        _date(f"{item.get('item')}", item.get("month"), monthly=True)


# ---------------------------------------------------------------- scenarios

def apply_scenario(definition: Dict[str, Any], scenario: str) -> Dict[str, Any]:
    """Copy with overrides. Keys are '<line id>.<parameter>' or 'shared.<parameter>'.
    `set` replaces a value and `scale` multiplies it."""
    scenarios = definition.get("scenarios", {})
    if scenario not in scenarios:
        raise ValueError(f"Escenario desconocido: {scenario}.")
    out = copy.deepcopy(definition)
    targets = {line["id"]: line["parameters"] for line in out["lines"]}
    targets["shared"] = out["parameters"]
    for mode in ("set", "scale"):
        for path, amount in scenarios[scenario].get(mode, {}).items():
            owner, _, key = path.partition(".")
            entry = targets.get(owner, {}).get(key)
            if entry is None:
                raise ValueError(f"El escenario {scenario} cambia un supuesto desconocido: {path}.")
            if entry["value"] is not None:
                entry["value"] = amount if mode == "set" else entry["value"] * amount
    return out


def run_hash(definition: Dict[str, Any], scenario: str) -> str:
    canonical = json.dumps({"engine": ENGINE_REVISION, "definition": definition, "scenario": scenario},
                           sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return hashlib.sha256(canonical.encode()).hexdigest()


# ---------------------------------------------------------------- run

def _months(start: date, horizon: int) -> List[Dict[str, Any]]:
    out = []
    for i in range(horizon):
        day = _add_months(start, i)
        out.append({"period": day.strftime("%Y-%m"), "start": day, "days": calendar.monthrange(day.year, day.month)[1]})
    return out


def _active(item: Dict[str, Any], period: str) -> bool:
    return item.get("from", "0000-00") <= period <= item.get("to", "9999-99")


def _values(entries: Dict[str, Dict[str, Any]]) -> Dict[str, Any]:
    return {key: (entry["value"] if entry["value"] is not None else 0) for key, entry in entries.items()}


def _describe(entries, schema, base_entries):
    return [{"key": key, **schema[key], "value": entries[key]["value"], "source": entries[key]["source"],
             "note": entries[key].get("note", ""), "base_value": base_entries[key]["value"]} for key in schema]


def _years(rows: List[Dict[str, Any]], months, fiscal_start: int) -> List[Dict[str, Any]]:
    years: List[Dict[str, Any]] = []
    for row, m in zip(rows, months):
        if not years or m["start"].month == fiscal_start:
            years.append({"label": f"Año {len(years) + 1}", "from": m["period"], "months": 0})
        year = years[-1]
        year["to"], year["months"] = m["period"], year["months"] + 1
        for key, value in row.items():
            if key == "cash_end":
                year[key] = value
            elif isinstance(value, (int, float)):
                year[key] = year.get(key, 0.0) + value
    return years


def _line_months(rows) -> List[Dict[str, float]]:
    out = []
    for row in rows:
        revenue = sum(r for _, r in row["products"].values())
        costs = sum(row["costs"].values())
        out.append({"revenue": revenue, "variable_costs": costs, "contribution": revenue - costs,
                    "restock": row["restock"], "provision": row["provision"], **row["stats"]})
    return out


def run(definition: Dict[str, Any], scenario: str = "base", _compare: bool = True) -> Dict[str, Any]:
    validate(definition)
    scen = apply_scenario(definition, scenario)
    start = _month(definition["start_month"])
    months = _months(start, int(definition["horizon_months"]))
    fiscal_start = int(definition.get("fiscal_year_start_month", start.month))
    shared = _values(scen["parameters"])
    missing: List[Dict[str, str]] = []

    def note_missing(where, label, entry):
        if entry.get("value") is None:
            missing.append({"where": where, "label": label, "note": entry.get("note", "")})

    lines_out = []
    totals = [dict(revenue=0.0, variable_costs=0.0, restock=0.0, provision=0.0) for _ in months]
    capex_rows = [0.0] * len(months)
    for base_line, line in zip(definition["lines"], scen["lines"]):
        template = TEMPLATES[line["template"]]
        for key, entry in line["parameters"].items():
            note_missing(line["name"], template["parameters"][key]["label"], entry)
        values = {**shared, **_values(line["parameters"])}
        rows = template["run"](line, values, months, start)
        for item in line.get("direct_costs", []):
            note_missing(line["name"], item["item"], item)
            for row, m in zip(rows, months):
                if _active(item, m["period"]):
                    # With "per", the amount is charged for each unit of that month's activity.
                    units = row["stats"].get(item["per"], 0.0) if item.get("per") else 1.0
                    _add(row, "costs", item["item"], (item["value"] or 0) * units)
        line_capex = 0.0
        for item in line.get("capex", []):
            note_missing(line["name"], item["item"], item)
            i = _index(start, _month(item["month"]))
            capex_rows[min(max(i, 0), len(months) - 1)] += item["value"] or 0
            line_capex += item["value"] or 0
        monthly = _line_months(rows)
        for total, row in zip(totals, monthly):
            for key in total:
                total[key] += row[key]
        product_years = _years([{n: r for n, (_, r) in row["products"].items()} for row in rows], months, fiscal_start)
        quantity_years = _years([{n: q for n, (q, _) in row["products"].items()} for row in rows], months, fiscal_start)
        cost_years = _years([dict(row["costs"]) for row in rows], months, fiscal_start)
        lines_out.append({
            "id": line["id"], "name": line["name"], "template": line["template"], "template_label": template["label"],
            "description": line.get("description", ""), "links": line.get("links", []),
            "units": line.get("cohorts") or line.get("groups") or [], "product": line.get("product"),
            "parameters": _describe(line["parameters"], template["parameters"], base_line["parameters"]),
            "products": [{"name": name, "years": [{"quantity": q.get(name, 0.0), "revenue": r.get(name, 0.0)}
                                                 for q, r in zip(quantity_years, product_years)]}
                         for name in sorted({n for row in rows for n in row["products"]})],
            "product_inputs": line.get("products", []),
            "costs": [{"item": name, "years": [c.get(name, 0.0) for c in cost_years]}
                      for name in sorted({n for row in rows for n in row["costs"]})],
            "direct_costs": line.get("direct_costs", []), "capex": line.get("capex", []), "capex_total": line_capex,
            "resources": line.get("resources", {}),
            "years": _years(monthly, months, fiscal_start),
        })

    for item in scen["fixed_costs"]:
        note_missing("Costos fijos compartidos", item["item"], item)
    for item in scen.get("capex", []):
        note_missing("Inversión compartida", item["item"], item)
        i = _index(start, _month(item["month"]))
        capex_rows[min(max(i, 0), len(months) - 1)] += item["value"] or 0
    cash_in = [0.0] * len(months)
    for item in scen.get("funding", {}).get("cash_in", []):
        i = _index(start, _month(item["month"]))
        cash_in[min(max(i, 0), len(months) - 1)] += item["value"] or 0

    cash, cumulative, low, low_period = 0.0, 0.0, 0.0, None
    for i, (total, m) in enumerate(zip(totals, months)):
        total["contribution"] = total["revenue"] - total["variable_costs"]
        total["fixed_costs"] = sum(item["value"] or 0 for item in scen["fixed_costs"] if _active(item, m["period"]))
        total["ebitda"] = total["contribution"] - total["fixed_costs"]
        total["capex"] = capex_rows[i]
        # The restock provision sits inside variable costs; cash leaves when a flock is bought.
        total["investment"] = total["capex"] + total["restock"]
        total["free_cash_flow"] = total["ebitda"] + total["provision"] - total["investment"]
        total["funding"] = cash_in[i]
        cumulative += total["free_cash_flow"]
        if cumulative < low:
            low, low_period = cumulative, m["period"]
        cash += total["free_cash_flow"] + cash_in[i]
        total["cash_end"] = cash
    for total, m in zip(totals, months):
        total["period"] = m["period"]

    years = _years(totals, months, fiscal_start)
    fixed_years = _years([{item["item"]: (item["value"] or 0) if _active(item, m["period"]) else 0.0
                           for item in scen["fixed_costs"]} for m in months], months, fiscal_start)
    result = {
        "engine": ENGINE_REVISION, "hash": run_hash(definition, scenario), "scenario": scenario,
        "project": {k: definition.get(k, "") for k in ("id", "name", "description", "status", "currency",
                                                       "start_month", "horizon_months")},
        "scenarios": [{"id": key, "label": s.get("label", key), "description": s.get("description", ""),
                       "reported_effect": s.get("reported_effect")}
                      for key, s in definition.get("scenarios", {}).items()],
        "shared": _describe(scen["parameters"], SHARED, definition["parameters"]),
        "lines": lines_out,
        "fixed_costs": [{**item, "years": [y.get(item["item"], 0.0) for y in fixed_years]} for item in scen["fixed_costs"]],
        "capex": scen.get("capex", []),
        "capex_total": sum(capex_rows),
        "assets": definition.get("assets", []),
        "funding": definition.get("funding", {}),
        "cash_low_point": {"amount": low, "period": low_period},
        "months": totals, "years": years,
        "missing": missing,
        "reconciliation": reconcile(years, lines_out, definition.get("reported")) if scenario == "base" else None,
    }
    if _compare and scenario != "base" and "base" in definition.get("scenarios", {}):
        base_years = run(definition, "base", _compare=False)["years"]
        result["effect_vs_base"] = [y["ebitda"] - b["ebitda"] for y, b in zip(years, base_years)]
    return result


REPORTED_KEYS = ("revenue", "variable_costs", "fixed_costs", "ebitda", "investment", "free_cash_flow", "cash_end")


def reconcile(years, lines, reported) -> Optional[Dict[str, Any]]:
    """Compare the run with the figures already given to investors."""
    if not reported:
        return None
    rows = []
    for key in REPORTED_KEYS:
        target = reported.get("years", {}).get(key)
        if target:
            model = [y.get(key, 0.0) for y in years][:len(target)]
            rows.append({"key": key, "reported": target, "model": model})
    units = []
    for figures in reported.get("lines", []):
        chosen = [item for item in lines if item["id"] in figures["ids"]]
        year = figures["year"] - 1
        if chosen and all(year < len(item["years"]) for item in chosen):
            model = {key: sum(item["years"][year].get(key, 0.0) for item in chosen) for key in ("revenue", "contribution")}
            units.append({"line": figures["label"], "year": figures["year"],
                          "reported": {"revenue": figures.get("revenue"), "contribution": figures.get("contribution")},
                          "model": model})
    return {"source": reported.get("source", ""), "years": rows, "lines": units, "notes": reported.get("notes", [])}


def load(path) -> Dict[str, Any]:
    with open(path, encoding="utf-8") as handle:
        return json.load(handle)
