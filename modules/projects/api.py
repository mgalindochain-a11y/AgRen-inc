"""Project operations for the workspace's ledger worker.

The setup portal reads a project definition, previews runs of a draft, and
saves it. A save keeps the previous file under projects/history/ and refuses
to overwrite a version the editor never saw.
"""
from __future__ import annotations

import copy
import hashlib
import json
import math
import re
from datetime import datetime, timezone
from pathlib import Path

from modules.projects import engine

PROJECTS = Path(__file__).resolve().parents[2] / "projects"
HISTORY = PROJECTS / "history"
ID = re.compile(r"[a-z0-9][a-z0-9-]{0,60}")
TENURES = ("rented", "owned", "lease-to-own", "other")
PENDING = {"value": None, "source": "pending", "note": ""}


def _path(project_id):
    if not isinstance(project_id, str) or not ID.fullmatch(project_id):
        raise ValueError("Elige un proyecto válido.")
    return PROJECTS / f"{project_id}.json"


def _definition(project_id: str):
    path = _path(project_id)
    if not path.is_file():
        raise ValueError("Este proyecto no existe.")
    return engine.load(path)


def _revision(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()[:16] if path.is_file() else ""


def _schema():
    return {
        "sources": list(engine.SOURCES),
        "shared": engine.SHARED,
        "templates": {key: {"label": t["label"], "parameters": t["parameters"]} for key, t in engine.TEMPLATES.items()},
        "tenures": list(TENURES),
    }


def _check_site(site):
    if site is None:
        return
    if not isinstance(site, dict):
        raise ValueError("El terreno debe ser un conjunto de campos.")
    for key in ("area_m2", "lease_years"):
        value = site.get(key)
        if value is not None and (type(value) not in (int, float) or not math.isfinite(value) or value < 0):
            raise ValueError(f"Terreno ({ {'area_m2': 'superficie', 'lease_years': 'años de renta'}[key] }): usa un número no negativo.")
    if site.get("tenure") not in (None, "", *TENURES):
        raise ValueError("Elige cómo se tiene el terreno.")
    zoned = 0.0
    for zone in site.get("zones", []):
        area = zone.get("area_m2")
        if area is not None and (type(area) not in (int, float) or not math.isfinite(area) or area < 0):
            raise ValueError(f"Zona {zone.get('name') or ''}: usa una superficie no negativa.")
        zoned += area or 0
    if site.get("area_m2") and zoned > site["area_m2"] * 1.0001:
        raise ValueError(f"Las zonas suman {zoned:,.0f} m², más que los {site['area_m2']:,.0f} m² del terreno.")


def _checked(definition):
    """Validate a draft, run it, and drop scenarios that no longer apply."""
    if not isinstance(definition, dict):
        raise ValueError("Envía una definición de proyecto.")
    _path(definition.get("id"))
    _check_site(definition.get("site"))
    definition = copy.deepcopy(definition)
    definition.setdefault("scenarios", {}).setdefault("base", {"label": "Base", "description": "Caso base."})
    dropped = []
    for key in [k for k in definition["scenarios"] if k != "base"]:
        try:
            engine.apply_scenario(definition, key)
        except ValueError:
            dropped.append(definition["scenarios"].pop(key).get("label", key))
    return definition, engine.run(definition), dropped


def list_projects(_payload):
    out = []
    for path in sorted(PROJECTS.glob("*.json")):
        definition = engine.load(path)
        out.append({"id": definition["id"], "name": definition["name"], "status": definition.get("status", "")})
    return {"projects": out}


def run_project(payload):
    definition = _definition(payload.get("id", "valle-de-bravo"))
    scenario = payload.get("scenario", "base")
    if not isinstance(scenario, str):
        raise ValueError("Elige un escenario válido.")
    return engine.run(definition, scenario)


def project_definition(payload):
    project_id = payload.get("id", "valle-de-bravo")
    return {"definition": _definition(project_id), "revision": _revision(_path(project_id)), "schema": _schema()}


def preview_project(payload):
    _definition, result, dropped = _checked(payload.get("definition"))
    return {**result, "dropped_scenarios": dropped}


def blank_project(project_id: str, name: str, start_month: str):
    return {
        "id": project_id, "name": name, "description": "", "status": "Configuración en curso", "currency": "MXN",
        "start_month": start_month, "horizon_months": 60, "fiscal_year_start_month": int(start_month[5:7]),
        "site": {"location": "", "area_m2": None, "tenure": "rented", "lease_years": None, "zones": []},
        "parameters": {key: dict(PENDING) for key in engine.SHARED},
        "lines": [], "fixed_costs": [], "capex": [], "assets": [],
        "funding": {"name": "", "cash_in": []},
        "scenarios": {"base": {"label": "Base", "description": "Caso base."}},
    }


def save_project(payload):
    definition, _result, dropped = _checked(payload.get("definition"))
    path = _path(definition["id"])
    current = _revision(path)
    if payload.get("new"):
        if path.exists():
            raise ValueError("Ya existe un proyecto con ese id. Elige otro nombre.")
    elif current != payload.get("revision"):
        raise ValueError("Este proyecto cambió desde que lo abriste. Vuelve a cargarlo antes de guardar.")
    if current:
        stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
        folder = HISTORY / definition["id"]
        folder.mkdir(parents=True, exist_ok=True)
        (folder / f"{stamp}-{current}.json").write_bytes(path.read_bytes())
    path.write_text(json.dumps(definition, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return {"id": definition["id"], "revision": _revision(path), "dropped_scenarios": dropped}


def create_project(payload):
    name = str(payload.get("name", "")).strip()
    if not name:
        raise ValueError("Ponle nombre al proyecto.")
    slug = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")[:60] or "project"
    start = payload.get("start_month") or datetime.now().strftime("%Y-%m")
    engine._month(start)
    if payload.get("copy_of"):
        definition = _definition(payload["copy_of"])
        definition.pop("reported", None)
        definition.update(id=slug, name=name, status="Configuración en curso")
    else:
        definition = blank_project(slug, name, start[:7])
    return save_project({"definition": definition, "new": True})


READS = {"projects": list_projects, "project": run_project,
         "project_definition": project_definition, "project_preview": preview_project}
WRITES = {"project_save": save_project, "project_create": create_project}
