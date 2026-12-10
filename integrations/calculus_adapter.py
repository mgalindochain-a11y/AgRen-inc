"""Run the AgRen projection through an installed Calculus engine registry."""

import argparse
import json
import math
from pathlib import Path
import subprocess

from calculus.canonical import content_hash
from calculus.engines import EngineAdapter, EngineRegistry
from calculus.errors import ContractError
from calculus.sensitivity import (
    SensitivityDriver, SensitivityMetric, SensitivityPlan, SensitivityTarget, run_sensitivity,
)

ROOT = Path(__file__).resolve().parents[1]
ENGINE = "agren.farm-projection"
REVISION = "farm-r1"
# Use the same equations and assumption validation as the browser.
BRIDGE = """
import { readFileSync } from 'node:fs';
import { calculusDefinition, calculusProjections, forecast } from './src/model.js';
const { operation, assumptions, parameters } = JSON.parse(readFileSync(0, 'utf8'));
if (operation === 'definition') {
  console.log(JSON.stringify(await calculusDefinition(assumptions)));
} else {
  const prices = { ...assumptions, eggPrice: Math.round(assumptions.eggPrice * parameters.egg_price_index * 100) / 100 };
  const run = forecast(prices, parameters.scenario, parameters.start_month);
  console.log(JSON.stringify({ ...run, projections: calculusProjections(run) }));
}
"""


def engine_call(operation, assumptions, parameters=None):
    command = subprocess.run(
        ["node", "--input-type=module", "-e", BRIDGE], cwd=ROOT, timeout=10,
        input=json.dumps(dict(operation=operation, assumptions=assumptions, parameters=parameters)),
        text=True, capture_output=True,
    )
    if command.returncode:
        detail = next((s for s in command.stderr.splitlines() if s.startswith("RangeError:")), "")
        raise ContractError("invalid_farm_model", detail or "Farm engine run failed")
    return json.loads(command.stdout)


def validate_definition(value):
    envelope = engine_call("definition", value.get("assumptions"))
    if value != envelope["definition"]:
        raise ContractError("unsupported_definition", "Unknown farm model revision or definition fields")
    return value


def validate_parameters(value):
    defaults = {"start_month": "2027-01", "scenario": "base", "egg_price_index": 1}
    if set(value) - defaults.keys():
        raise ContractError("unknown_parameter", "Unexpected farm model parameters")
    params = {**defaults, **value}
    index = params["egg_price_index"]
    if type(index) not in (float, int) or not math.isfinite(index) or not 0 <= index <= 10:
        raise ContractError("price_index", "Egg price index must be a number between 0 and 10")
    return params


def validate_refs(value):
    if value:
        raise ContractError("unsupported_input", "This farm model uses definition assumptions")
    return value


def farm_adapter():
    return EngineAdapter(
        engine_key=ENGINE, engine_revision=REVISION, schema_version=1,
        validate_definition=validate_definition, validate_parameters=validate_parameters,
        validate_input_refs=validate_refs, validation_summary=lambda _: {"currency": "MXN"},
        run=lambda definition, params, _refs, _version: engine_call("run", definition["assumptions"], params),
        summarize_result=lambda result: result["totals"], projections=lambda result: result["projections"],
        estimate_work=lambda *_: 12, max_sync_work_units=12,
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--definition", type=Path, help="Use an exported AgRen model definition")
    parser.add_argument("--scenario", choices=("downside", "base", "upside"), default="base")
    parser.add_argument("--start", default="2027-01", help="First calendar month, YYYY-MM")
    parser.add_argument("--sensitivity", action="store_true", help="Evaluate a 10%% egg price change in each direction")
    args = parser.parse_args()
    if args.definition:
        envelope = json.loads(args.definition.read_text())
        # Reject altered hash, product identity, engine revision and fixed crop/scenario policy.
        expected = engine_call("definition", envelope["definition"]["assumptions"])
        if envelope != expected:
            parser.error("The model envelope does not match this engine revision and its content hash.")
    else:
        envelope = engine_call("definition", {})
    definition = envelope["definition"]
    if content_hash(definition) != envelope["definition_hash"]:
        parser.error("The Calculus definition hash does not match its content.")
    registry = EngineRegistry((farm_adapter(),))
    params = dict(scenario=args.scenario, start_month=args.start, egg_price_index=1)
    version = "farm-projection@" + str(envelope["model_version"])
    if args.sensitivity:
        plan = SensitivityPlan(
            drivers=(SensitivityDriver(
                "egg-price", (SensitivityTarget("parameters", ("egg_price_index",)),),
                (-0.10, 0.10), (("profit", "nondecreasing"),),
            ),),
            metrics=(SensitivityMetric("profit", ("totals", "profit")),),
            maximum_work_units=36,
        )
        result = run_sensitivity(
            engines=registry, engine_key=ENGINE, definition=definition, parameters=params,
            input_refs={}, version_label=version, plan=plan,
        )
    else:
        run = registry.run_definition(ENGINE, definition, params, {}, version)
        result = {"definition_hash": envelope["definition_hash"], "summary": run.summary,
                  "projections": run.projections, "work_units": run.work_units}
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
