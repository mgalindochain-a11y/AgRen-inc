"""Shared-core standard monthly output, v1.

Every business module (farm, pools, store, brands) reports one of these per
month so the owner layer can compare and combine businesses. Modules only
produce it; the owner layer only reads it.
"""
from __future__ import annotations

from dataclasses import asdict, dataclass, field
from typing import List, Optional

SCHEMA_VERSION = "1.0"


@dataclass
class KPI:
    name: str
    actual: Optional[float]
    plan: Optional[float]
    unit: str = "n"  # "%", "$" or "n"
    higher_is_better: bool = True

    @property
    def gap(self) -> Optional[float]:
        if self.actual is None or self.plan is None:
            return None
        return self.actual - self.plan

    @property
    def status(self) -> str:
        """'ok', 'alerta' or 'sin datos'. Within 5% of plan counts as ok."""
        if self.gap is None:
            return "sin datos"
        tolerance = abs(self.plan) * 0.05 if self.plan else 0
        good = self.gap >= -tolerance if self.higher_is_better else self.gap <= tolerance
        return "ok" if good else "alerta"


@dataclass
class Commitment:
    name: str
    amount: float
    note: str = ""


@dataclass
class MonthlyReport:
    business: str
    period: str  # YYYY-MM
    currency: str
    revenue: float
    operating_costs: float
    capex: float
    funding_received: float
    cash_end: float
    runway_months: Optional[float]  # None = not burning cash
    kpis: List[KPI]  # exactly 3 health KPIs
    plan_vs_actual: List[KPI]
    commitments: List[Commitment]
    owner_hours: Optional[float]
    notes: List[str] = field(default_factory=list)
    schema_version: str = SCHEMA_VERSION

    @property
    def margin(self) -> float:
        return self.revenue - self.operating_costs

    def to_dict(self) -> dict:
        data = asdict(self)
        data["margin"] = self.margin
        for group in ("kpis", "plan_vs_actual"):
            for raw, kpi in zip(data[group], getattr(self, group)):
                raw["status"] = kpi.status
        return data


def fmt_value(value: Optional[float], unit: str, currency: str = "") -> str:
    if value is None:
        return "—"
    if unit == "%":
        return f"{value * 100:,.1f}%"
    if unit == "$":
        sign = "-" if round(value) < 0 else ""
        decimals = 2 if 0 < abs(value) < 100 else 0
        return f"{sign}${abs(value):,.{decimals}f}" + (f" {currency}" if currency else "")
    return f"{value:,.2f}" if abs(value) < 10 and value != int(value) else f"{value:,.0f}"


def to_markdown(r: MonthlyReport) -> str:
    money = lambda v: fmt_value(v, "$", r.currency)  # noqa: E731
    runway = "sin quema de caja" if r.runway_months is None else f"{r.runway_months:,.1f} meses"
    lines = [
        f"# {r.business} — reporte mensual {r.period}",
        "",
        "## Resultado",
        f"- Ingresos: {money(r.revenue)}",
        f"- Costos de operación: {money(r.operating_costs)}",
        f"- Margen: {money(r.margin)}",
        f"- Capex: {money(r.capex)}",
        f"- Fondeo recibido: {money(r.funding_received)}",
        f"- Caja al cierre: {money(r.cash_end)}",
        f"- Pista de caja: {runway}",
        f"- Horas del dueño: {fmt_value(r.owner_hours, 'n')}",
        "",
        "## KPIs de salud",
    ]
    for k in r.kpis + r.plan_vs_actual:
        lines.append(f"- {k.name}: {fmt_value(k.actual, k.unit, r.currency)} vs plan "
                     f"{fmt_value(k.plan, k.unit, r.currency)} ({k.status})")
    lines += ["", "## Compromisos"]
    for c in r.commitments:
        lines.append(f"- {c.name}: {money(c.amount)}" + (f" — {c.note}" if c.note else ""))
    if r.notes:
        lines += ["", "## Notas"] + [f"- {n}" for n in r.notes]
    return "\n".join(lines) + "\n"
