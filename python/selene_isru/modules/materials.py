from __future__ import annotations

import sys
from typing import Any


def _balance(node_id: str, label: str, mass_in: float, mass_out: float) -> dict[str, Any]:
    raw_residual = mass_in - mass_out
    # Roundoff grows with the flow: a lean ilmenite plant mines thousands of
    # tonnes a day.
    tolerance = max(1e-9, 64 * sys.float_info.epsilon * max(abs(mass_in), abs(mass_out)))
    residual = 0 if abs(raw_residual) < tolerance else raw_residual
    return {"id": node_id, "label": label, "massInKgPerDay": mass_in, "massOutKgPerDay": mass_out, "residualKgPerDay": residual}


def material_ledger(
    params: dict[str, Any], production: dict[str, float], ilmenite: dict[str, float] | None = None, metal_kg_per_day: float = 0
) -> dict[str, Any]:
    flows: list[dict[str, Any]] = []
    balances: list[dict[str, Any]] = []
    if ilmenite is not None:
        # Sizing and separation reject most of the soil; the reactor takes the
        # concentrate's oxygen as water, and electrolysis returns its hydrogen.
        # A basalt mine rejects the layer's soil and oversize before the mill, so
        # only the basalt enters beneficiation.
        basalt = ilmenite["basaltFedKgPerDay"] > 0
        beneficiation_feed = ilmenite["basaltFedKgPerDay"] if basalt else ilmenite["soilKgPerDay"]
        layer_reject = ilmenite["soilKgPerDay"] - beneficiation_feed
        flows.append({"material": "regolith", "from": "terrain", "to": "beneficiation", "kgPerDay": beneficiation_feed})
        if basalt:
            flows.append({"material": "layer-rejects", "from": "terrain", "to": "tailings", "kgPerDay": layer_reject})
        flows.extend([
            {"material": "tailings", "from": "beneficiation", "to": "tailings", "kgPerDay": ilmenite["tailingsKgPerDay"] - layer_reject},
            {"material": "ilmenite-concentrate", "from": "beneficiation", "to": "reduction", "kgPerDay": ilmenite["concentrateKgPerDay"]},
            {"material": "hydrogen", "from": "electrolysis", "to": "reduction", "kgPerDay": ilmenite["hydrogenRecycleKgPerDay"]},
            {"material": "water", "from": "reduction", "to": "electrolysis", "kgPerDay": ilmenite["waterKgPerDay"]},
            {"material": "spent-solids", "from": "reduction", "to": "tailings", "kgPerDay": ilmenite["spentSolidsKgPerDay"] - metal_kg_per_day},
            *([{"material": "metal", "from": "reduction", "to": "metal-shop", "kgPerDay": metal_kg_per_day}] if metal_kg_per_day > 0 else []),
            {"material": "oxygen", "from": "electrolysis", "to": "product-storage", "kgPerDay": production["o2KgPerDay"]},
        ])
        balances.extend([
            _balance(
                "ilmenite-beneficiation",
                "Basalt crushing, grinding, and ilmenite separation" if basalt else "Soil sizing and ilmenite separation",
                beneficiation_feed,
                ilmenite["concentrateKgPerDay"] + (ilmenite["tailingsKgPerDay"] - layer_reject),
            ),
            _balance(
                "ilmenite-reduction",
                "Hydrogen reduction of ilmenite",
                ilmenite["concentrateKgPerDay"] + ilmenite["hydrogenRecycleKgPerDay"],
                ilmenite["spentSolidsKgPerDay"] + ilmenite["waterKgPerDay"],
            ),
            _balance("water-electrolysis", "Water electrolysis", ilmenite["waterKgPerDay"], production["o2KgPerDay"] + ilmenite["hydrogenRecycleKgPerDay"]),
        ])
    elif params["site"] != "polar":
        flows.extend([
            {"material": "regolith", "from": "terrain", "to": "mre", "kgPerDay": production["regolithKgPerDay"]},
            {"material": "oxygen", "from": "mre", "to": "product-storage", "kgPerDay": production["o2KgPerDay"]},
            {"material": "deoxygenated-regolith", "from": "mre", "to": "construction", "kgPerDay": production["slagKgPerDay"] - metal_kg_per_day},
            *([{"material": "metal", "from": "mre", "to": "metal-shop", "kgPerDay": metal_kg_per_day}] if metal_kg_per_day > 0 else []),
        ])
        balances.append(_balance("mre-separation", "MRE aggregate material split", production["regolithKgPerDay"], production["o2KgPerDay"] + production["slagKgPerDay"]))
    else:
        mobilized_water = production["regolithKgPerDay"] * params["chiIce"]
        vapor_loss = mobilized_water - production["waterKgPerDay"]
        dry_tailings = production["regolithKgPerDay"] - mobilized_water
        flows.extend([
            {"material": "icy-regolith", "from": "terrain", "to": "sublimation", "kgPerDay": production["regolithKgPerDay"]},
            {"material": "water", "from": "sublimation", "to": "electrolysis" if production["grossH2KgPerDay"] > 0 else "product-storage", "kgPerDay": production["waterKgPerDay"]},
            {"material": "water-vapor", "from": "sublimation", "to": "uncaptured-loss", "kgPerDay": vapor_loss},
            {"material": "dry-tailings", "from": "sublimation", "to": "tailings", "kgPerDay": dry_tailings},
        ])
        balances.append(
            _balance("polar-extraction", "Polar water extraction", production["regolithKgPerDay"], production["waterKgPerDay"] + vapor_loss + dry_tailings)
        )
        if not params["enableSabatier"] and production["grossH2KgPerDay"] > 0:
            # Propellant mode: every kilogram of water becomes stored O2 and H2.
            flows.extend([
                {"material": "oxygen", "from": "electrolysis", "to": "product-storage", "kgPerDay": production["o2KgPerDay"]},
                {"material": "hydrogen", "from": "electrolysis", "to": "product-storage", "kgPerDay": production["h2KgPerDay"]},
            ])
            balances.append(
                _balance("water-electrolysis", "Water electrolysis", production["waterKgPerDay"], production["o2KgPerDay"] + production["h2KgPerDay"])
            )
        if params["enableSabatier"]:
            h2_consumed = production["grossH2KgPerDay"] - production["h2KgPerDay"]
            flows.extend([
                {"material": "oxygen", "from": "electrolysis", "to": "product-storage", "kgPerDay": production["o2KgPerDay"]},
                {"material": "hydrogen", "from": "electrolysis", "to": "sabatier", "kgPerDay": h2_consumed},
                {"material": "hydrogen", "from": "electrolysis", "to": "product-storage", "kgPerDay": production["h2KgPerDay"]},
                {"material": "carbon-dioxide", "from": "imported-feed", "to": "sabatier", "kgPerDay": production["co2ImportedKgPerDay"]},
                {"material": "methane", "from": "sabatier", "to": "product-storage", "kgPerDay": production["ch4KgPerDay"]},
                {"material": "water", "from": "sabatier", "to": "recycle", "kgPerDay": production["waterRecycleKgPerDay"]},
            ])
            balances.extend([
                _balance("water-electrolysis", "Water electrolysis", production["waterKgPerDay"], production["o2KgPerDay"] + production["grossH2KgPerDay"]),
                _balance("sabatier", "Sabatier conversion", h2_consumed + production["co2ImportedKgPerDay"], production["ch4KgPerDay"] + production["waterRecycleKgPerDay"]),
            ])
    return {"flows": flows, "balances": balances, "maxAbsResidualKgPerDay": max((abs(row["residualKgPerDay"]) for row in balances), default=0)}
