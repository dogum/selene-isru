from __future__ import annotations

import math
from typing import Any

from ..constants import c
from .site_profile import ground_temperatures
from .soil import feed_soil, soil_sensible_heat_j_per_kg


OXIDES = [
    ("SiO2", "oxideSiO2", 2, "M_SiO2", "oxideEllinghamSiO2A", "oxideEllinghamSiO2B"),
    ("TiO2", "oxideTiO2", 2, "M_TiO2", "oxideEllinghamTiO2A", "oxideEllinghamTiO2B"),
    ("Al2O3", "oxideAl2O3", 3, "M_Al2O3", "oxideEllinghamAl2O3A", "oxideEllinghamAl2O3B"),
    ("FeO", "oxideFeO", 1, "M_FeO", "oxideEllinghamFeOA", "oxideEllinghamFeOB"),
    ("MgO", "oxideMgO", 1, "M_MgO", "oxideEllinghamMgOA", "oxideEllinghamMgOB"),
    ("CaO", "oxideCaO", 1, "M_CaO", "oxideEllinghamCaOA", "oxideEllinghamCaOB"),
]


def sec_elec_j_per_kg(vcell: float, eta_current: float) -> float:
    return (vcell * 4 * c("F")) / (c("M_O2") * eta_current)


def melt_heat_j_per_kg(params: dict[str, Any]) -> float:
    soil = feed_soil(params)
    return soil_sensible_heat_j_per_kg(soil, ground_temperatures(params)[0], params["Tmelt"]) + soil["dHfus"]


def oxide_o2_kg_per_kg(oxygens: int, molar_mass_kg_per_mol: float) -> float:
    return ((oxygens / 2) * c("M_O2")) / molar_mass_kg_per_mol


METALS = ("Si", "Ti", "Al", "Fe", "Mg", "Ca")


def metal_yield(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Metal left at the cathode by the oxygen each oxide gave [kg per kg of regolith]."""
    return [
        {"metal": metal, "kgPerKg": row["o2KgPerKg"] * (1 / oxide_o2_kg_per_kg(oxide[2], c(oxide[3])) - 1)}
        for metal, oxide, row in zip(METALS, OXIDES, rows)
    ]


def oxide_decomposition_voltage(ell_a_j_per_mol_o2: float, ell_b_j_per_mol_o2_k: float, t: float) -> float:
    dgf_j_per_mol_o2 = ell_a_j_per_mol_o2 + ell_b_j_per_mol_o2_k * t
    return -dgf_j_per_mol_o2 / (4 * c("F"))


def mre_voltage_losses(params: dict[str, Any]) -> dict[str, float]:
    j_limit = 4 * c("F") * params["Dox"] * params["Cbulk"] / params["deltaDiff"]
    utilization = min(0.999999, max(0, params["jOperating"] / max(1e-12, j_limit)))
    concentration = c("R") * params["Tmelt"] / (4 * c("F")) * math.log(1 / max(1e-9, 1 - utilization))
    activation = params["mreActivationOverpotentialV"]
    ohmic = params["jOperating"] * params["mreAreaSpecificResistanceOhmM2"]
    return {
        "activationV": activation,
        "ohmicV": ohmic,
        "concentrationV": concentration,
        "availableVoltageV": params["Vcell"] - activation - ohmic - concentration,
        "jLimit_APerM2": j_limit,
    }


def _yield_weighted_voltage(o2_kg_per_kg: list[float], t: float) -> float:
    """Oxygen-weighted decomposition voltage at t; at 0 K, that of the reaction's whole heat, entropy included."""
    weighted = sum(o2 * oxide_decomposition_voltage(c(oxide[4]), c(oxide[5]), t) for o2, oxide in zip(o2_kg_per_kg, OXIDES))
    total = sum(o2_kg_per_kg)
    return weighted / total if total > 0 else 0


def oxide_model_yield(params: dict[str, Any]) -> dict[str, Any]:
    """The cell takes the easiest oxide first.

    A batch that stops at a given yield has reduced the iron, then the titanium, then most of the silicon, and left the
    rest in the slag. Oxides beyond the available voltage stay locked.
    """
    voltage = mre_voltage_losses(params)
    soil = feed_soil(params)
    raw_fractions = [max(0, soil[oxide[1]]) for oxide in OXIDES]
    scale = max(1, sum(raw_fractions))
    oxygen = [
        fraction / scale * oxide_o2_kg_per_kg(oxide[2], c(oxide[3])) for fraction, oxide in zip(raw_fractions, OXIDES)
    ]
    voltages = [oxide_decomposition_voltage(c(oxide[4]), c(oxide[5]), params["Tmelt"]) for oxide in OXIDES]
    total_oxygen = sum(oxygen)
    aggregate = not params["oxideModel"] or total_oxygen <= 0
    if aggregate:
        target = params["xO2"] * params["fExtract"]
    elif soil["yieldKgPerKg"] is None:
        target = total_oxygen * params["fExtract"]
    else:
        target = soil["yieldKgPerKg"]

    remaining = target
    reduced = [0.0 for _ in OXIDES]
    for index in sorted(range(len(OXIDES)), key=lambda i: voltages[i]):
        if not aggregate and voltages[index] > voltage["availableVoltageV"]:
            break
        reduced[index] = min(remaining, oxygen[index])
        remaining -= reduced[index]

    return {
        "xO2Effective": target if aggregate else max(1e-9, sum(reduced)),
        "oxideYield": [
            {
                "oxide": oxide[0],
                "o2KgPerKg": 0 if aggregate else o2,
                "decomposed": not aggregate and o2 > 0,
            }
            for oxide, o2 in zip(OXIDES, reduced)
        ],
        "reversibleVoltageV": _yield_weighted_voltage(reduced, params["Tmelt"]),
        "thermoneutralVoltageV": _yield_weighted_voltage(reduced, 0),
        "availableVoltageV": voltage["availableVoltageV"],
    }


def mre_reactors(params: dict[str, Any]) -> dict[str, float]:
    """Whole reactors for a target: mass grows slower than output, and shell loss levels off."""
    reference = c("mreReferenceKgPerDay")
    half = c("mreShellHalfKgPerDay")
    count = math.ceil(params["targetKgPerDay"] / params["mreReactorKgPerDay"] - 1e-9)
    kg_per_day_each = params["targetKgPerDay"] / count
    size = kg_per_day_each / reference
    shell_loss_w = params["mreShellLossKw"] * feed_soil(params)["shellLossRatio"] * 1000
    return {
        "count": count,
        "kgPerDayEach": kg_per_day_each,
        "massKg": count * params["kReactorMass"] * reference * size ** c("mreMassExponent"),
        "shellLossW": count * shell_loss_w * size * ((reference + half) / (kg_per_day_each + half)),
    }


def simulate_electrolysis(params: dict[str, Any]) -> dict[str, Any]:
    soil = feed_soil(params)
    voltage_losses = mre_voltage_losses(params)
    oxide_model = oxide_model_yield(params)
    r_reg = 1 / oxide_model["xO2Effective"]
    q_melt = melt_heat_j_per_kg(params)
    sec_thermal_j_per_kg = r_reg * q_melt
    mdot_o2_kg_per_s = params["targetKgPerDay"] / 86400
    # The current is the melt's only heater, so the cell runs at whichever voltage is higher:
    # the one set, or the one that pays for the reaction, the feed's melting, and the shell loss.
    reactors = mre_reactors(params)
    sec_elec_j_per_kg_value = sec_elec_j_per_kg(oxide_model["thermoneutralVoltageV"], 1)
    shell_loss_j_per_kg = reactors["shellLossW"] / mdot_o2_kg_per_s
    j_per_kg_per_volt = sec_elec_j_per_kg(1, soil["etaCurrent"])
    heat_balance_voltage = (sec_elec_j_per_kg_value + sec_thermal_j_per_kg + shell_loss_j_per_kg) / j_per_kg_per_volt
    operating_voltage = max(params["Vcell"], heat_balance_voltage)
    # Shell loss, and any heat beyond what the melt needs, which has to be shed too.
    sec_parasitic_j_per_kg = shell_loss_j_per_kg + (operating_voltage - heat_balance_voltage) * j_per_kg_per_volt
    current_a = mdot_o2_kg_per_s * 4 * c("F") / (c("M_O2") * soil["etaCurrent"])
    melt_viscosity_pa_s = soil["Amu"] * params["Tmelt"] * math.exp(soil["Bmu"] / (params["Tmelt"] - soil["T0vft"]))
    drain_velocity_m_per_s = (
        params["rhoSlag"] * c("gL") * params["hMelt"] ** 2 * math.sin(params["thetaDrain"])
    ) / (3 * melt_viscosity_pa_s)
    j_limit_a_per_m2 = voltage_losses["jLimit_APerM2"]
    j_operating_a_per_m2 = params["jOperating"]
    electrode_area_m2 = current_a / j_operating_a_per_m2
    current_utilization = j_operating_a_per_m2 / j_limit_a_per_m2
    modeled_required_voltage = oxide_model["reversibleVoltageV"] + voltage_losses["activationV"] + voltage_losses["ohmicV"] + voltage_losses["concentrationV"]
    voltage_margin = operating_voltage - modeled_required_voltage
    unallocated_voltage = max(0, voltage_margin)
    electrical_input_w = current_a * operating_voltage
    chemical_power_w = current_a * soil["etaCurrent"] * oxide_model["thermoneutralVoltageV"]
    modeled_loss_power_w = max(0, electrical_input_w - chemical_power_w)
    warnings: list[dict[str, Any]] = []

    if j_operating_a_per_m2 > 0.85 * j_limit_a_per_m2:
        warnings.append(
            {
                "id": "anode-current",
                "severity": "alarm",
                "module": "electrolysis",
                "message": "Operating current density exceeds 85% of limiting current density.",
                "value": j_operating_a_per_m2,
                "limit": 0.85 * j_limit_a_per_m2,
            }
        )
    if heat_balance_voltage > params["Vcell"] * 1.02:
        warnings.append(
            {
                "id": "mre-heat-voltage",
                "severity": "info",
                "module": "electrolysis",
                "message": "The reactors run above the voltage set, because the current has to keep the melt hot. "
                "Smaller reactors lose more heat per kilogram.",
                "value": heat_balance_voltage,
                "limit": params["Vcell"],
            }
        )
    if voltage_margin < 0:
        warnings.append({"id": "mre-voltage-shortfall", "severity": "alarm", "module": "electrolysis", "message": "Applied MRE voltage is below the modeled reversible, activation, ohmic, and concentration requirement.", "value": operating_voltage, "limit": modeled_required_voltage})
    if params["oxideModel"] and all(not row["decomposed"] for row in oxide_model["oxideYield"]):
        minimum_voltage = min(oxide_decomposition_voltage(c(oxide[4]), c(oxide[5]), params["Tmelt"]) for oxide in OXIDES)
        warnings.append({"id": "mre-no-oxide-yield", "severity": "alarm", "module": "electrolysis", "message": "No modeled oxide is energetically accessible at the current voltage-loss operating point.", "value": oxide_model["availableVoltageV"], "limit": minimum_voltage})

    return {
        "secElec_JPerKg": sec_elec_j_per_kg_value,
        "secThermal_JPerKg": sec_thermal_j_per_kg,
        "secParasitic_JPerKg": sec_parasitic_j_per_kg,
        "currentA": current_a,
        "cellVoltageV": operating_voltage,
        "jLimit_APerM2": j_limit_a_per_m2,
        "jOperating_APerM2": j_operating_a_per_m2,
        "meltViscosityPaS": melt_viscosity_pa_s,
        "drainVelocityMPerS": drain_velocity_m_per_s,
        "reactorCount": reactors["count"],
        "reactorKgPerDay": reactors["kgPerDayEach"],
        "reactorMassKg": reactors["massKg"],
        "shellLossW": reactors["shellLossW"],
        "heatBalanceVoltageV": heat_balance_voltage,
        "xO2Effective": oxide_model["xO2Effective"],
        "soil": soil["type"],
        "currentEfficiency": soil["etaCurrent"],
        "oxideYield": oxide_model["oxideYield"],
        "reversibleVoltageV": oxide_model["reversibleVoltageV"],
        "activationOverpotentialV": voltage_losses["activationV"],
        "ohmicOverpotentialV": voltage_losses["ohmicV"],
        "concentrationOverpotentialV": voltage_losses["concentrationV"],
        "unallocatedVoltageV": unallocated_voltage,
        "voltageMarginV": voltage_margin,
        "electrodeAreaM2": electrode_area_m2,
        "currentUtilization": current_utilization,
        "electricalInputW": electrical_input_w,
        "chemicalPowerW": chemical_power_w,
        "modeledLossPowerW": modeled_loss_power_w,
        "warnings": warnings,
    }
