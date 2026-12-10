"""Plan assumptions from the Sep-2026 Becker 2.0 model, editable in Ajustes.

Money is in the model's currency (MXN assumed). Ronda 2 terms are not final,
so they default to 0 and the report flags them as pending.
"""
from __future__ import annotations

import json
from typing import Any, Dict

from modules.farm import db

MODULES_PLANNED = 3
HENS_PER_MODULE = 300

# key: (default, label, help)
SETTINGS: Dict[str, tuple] = {
    "plan_lay_rate": (0.72, "Postura objetivo", "Huevos por gallina por día en plena producción."),
    "ramp_weeks": (6, "Semanas para llegar a postura plena", "Subida lineal desde la llegada del lote."),
    "plan_mortality_annual": (0.10, "Mortalidad anual del plan", ""),
    "plan_reject_rate": (0.05, "Huevo roto o rechazado (plan)", ""),
    "plan_sub_share": (0.80, "Participación de suscripción (plan)", "Huevos vendidos por suscripción vs. mayoreo."),
    "price_sub": (8.0, "Precio por huevo, suscripción", ""),
    "price_wholesale": (5.0, "Precio por huevo, mayoreo", ""),
    "plan_cost_per_egg": (2.85, "Costo no laboral por huevo (plan)", "Excluye nómina."),
    "payroll_monthly": (24000.0, "Nómina mensual comprometida", ""),
    "ronda2_closed": (0, "Ronda 2 cerrada (1 = sí)", "Mientras sea 0, los compromisos de Ronda 2 se muestran como proyectados."),
    "loan_principal": (0.0, "Tramo A: monto del préstamo", "Por confirmar."),
    "loan_rate_annual": (0.0, "Tramo A: tasa anual", "Por confirmar."),
    "royalty_pct": (0.0, "Tramo A: regalía sobre margen de contribución", "Por confirmar."),
    "presale_total": (360000.0, "Tramo B: preventa total en producto", "A entregar en 3 años."),
    "presale_months": (36, "Tramo B: meses para entregar", ""),
}

PERCENT_KEYS = {"plan_lay_rate", "plan_mortality_annual", "plan_reject_rate", "plan_sub_share",
                "loan_rate_annual", "royalty_pct"}


def get_settings() -> Dict[str, Any]:
    stored = dict(db.read_df("SELECT key, value FROM settings").itertuples(index=False, name=None))
    out = {}
    for key, (default, _, _) in SETTINGS.items():
        out[key] = json.loads(stored[key]) if key in stored else default
    return out


def save_settings(values: Dict[str, Any]) -> None:
    db.executemany(
        "INSERT INTO settings (key, value) VALUES (?, ?) "
        "ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        [(k, json.dumps(v)) for k, v in values.items() if k in SETTINGS],
    )
