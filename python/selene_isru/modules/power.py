from __future__ import annotations

import math
from typing import Any

from ..constants import c
from .dust import array_dust
from .light import RIDGE_SPANS, profile_spans, size_for_light
from .site_profile import mare_cycle, polar_light, resolve_polar_profile


def shield_mass_kg(m_shield_kg: float, ref_kw: float, n_shield: float, kw: float) -> float:
    """Shield mass at a power [kg]: MshieldKg up to its reference power, then a power law above it."""
    return m_shield_kg * max(1.0, kw / ref_kw) ** n_shield


def shield_distance_factor(params: dict[str, Any]) -> float:
    """One reactor's shield relative to a lone one at the reference separation [1]."""
    return (c("dShieldRefKm") / _dose_separation_km(params)) ** params["nShieldDistance"]


def reactor_fleet(params: dict[str, Any]) -> tuple[int, int]:
    """Reactors that share the load, and those landed with the spares [count]."""
    running = max(1, math.floor(params["nReactors"]))
    return running, running + max(0, math.floor(params["nReactorsSpare"]))


def near_term_fission(params: dict[str, Any]) -> bool:
    """Whether the case uses NASA's near-term reactor masses, which cover Brayton and Stirling units."""
    return params["fissionMassBasis"] == "nearTerm" and params["fissionConverter"] != "thermoelectric"


def _dose_separation_km(params: dict[str, Any]) -> float:
    """Separation at which one reactor would give the crew the dose all the running ones give together [km].

    Doses add and fall as 1/d^2 (Colozza 2020, NASA/CR-2020-220368: 1.15, 1.99, and 2.81 km for one, three, and six)."""
    return params["dSeparationKm"] / math.sqrt(reactor_fleet(params)[0])


def terrain_clear_km(params: dict[str, Any], thermal_kw: float) -> float:
    """Separation past which terrain alone keeps a hidden reactor's dose under the crew's limit [km].

    NASA's 0.096 rem/yr at 1 km from an unshielded reactor in a 3 m depression, taken as proportional to reactor
    heat and falling as 1/d^2; the study's reactor is taken at the shield's reference heat."""
    share = c("HTerrainRemPerYr") / c("HCrewLimitRemPerYr")
    return math.sqrt(share * thermal_kw / params["QshieldRefKwt"])


def fission_shield_kg(params: dict[str, Any], thermal_kw: float) -> float:
    """Fission shield at a reactor heat and the case's siting and separation [kg].

    A surface reactor's shield casts the outpost's shadow, so it shrinks with separation. A buried reactor's
    regolith shields the outpost; its Earth-delivered shield protects the equipment above the hole, so it does
    not depend on separation. A bermed reactor's delivered shield is mostly sized by the equipment above it:
    farther than dBermRefKm saves nothing, closer costs what a surface shield would. A reactor hidden behind terrain
    keeps only the shield that protects its own equipment past terrain_clear_km, and never more than a surface one."""

    def sized(reference_kg: float) -> float:
        # A near-term unit's shield shrinks below the reference heat as well.
        if near_term_fission(params):
            return reference_kg * (max(0.0, thermal_kw) / params["QshieldRefKwt"]) ** params["nShield"]
        return shield_mass_kg(reference_kg, params["QshieldRefKwt"], params["nShield"], thermal_kw)

    separation = _dose_separation_km(params)
    if params["fissionSiting"] == "buried":
        return sized(params["MshieldBuriedKg"])
    if params["fissionSiting"] == "berm":
        closer = max(1.0, c("dBermRefKm") / separation) ** params["nShieldDistance"]
        return sized(params["MshieldBermKg"]) * closer
    surface = sized(params["MshieldKg"]) * shield_distance_factor(params)
    if params["fissionSiting"] == "terrain":
        closer = max(1.0, terrain_clear_km(params, thermal_kw) / separation) ** params["nShieldDistance"]
        return min(surface, sized(params["MshieldTerrainKg"]) * closer)
    return surface


def converter_efficiencies(params: dict[str, Any]) -> tuple[float, float]:
    """Efficiencies of the power conversion at the reactor's end and the outpost's end of the cable [1].

    Sending: a Brayton alternator's high-frequency three-phase output feeds an AC line through a step-up
    transformer alone; a Stirling, or any converter feeding a DC line, needs an active rectifier to a DC link
    and one switching stage with a transformer (an inverter for AC, a DC-DC converter for DC). Receiving: an
    AC line steps down through a transformer and a DC line through a DC-DC converter, then the power
    distribution unit."""
    ac = params["cableForm"] == "ac"
    if ac and params["fissionConverter"] == "brayton":
        sending = params["etaTransformer"]
    elif params["fissionConverter"] == "thermoelectric":
        # Thermoelectric output is already DC: one switching stage, an inverter or a DC-DC converter.
        sending = params["etaDcDcConverter"]
    else:
        sending = params["etaRectifier"] * params["etaDcDcConverter"]
    receiving = (params["etaTransformer"] if ac else params["etaDcDcConverter"]) * params["etaPowerDistribution"]
    return sending, receiving


def cable_efficiency(params: dict[str, Any]) -> float:
    """Fraction of the power entering the cable that leaves it at the outpost [1]."""
    return 1 - params["fCableLossPerKm"] * params["dSeparationKm"]


def line_efficiency(params: dict[str, Any]) -> float:
    """Fraction of the fission plant's electrical output delivered to the outpost's loads [1]: the converters
    at both ends and the cable between them."""
    sending, receiving = converter_efficiencies(params)
    return sending * cable_efficiency(params) * receiving


def converter_radiator_flux(params: dict[str, Any]) -> float:
    """Net flux from the converters' radiators, with the main radiator's emissivity and fin efficiency [W/m^2]."""
    k = params["etaRad"] * params["epsRad"] * c("sigma")
    return max(1e-9, k * (params["TConverterK"] ** 4 - params["Tenv"] ** 4))


def _converter_radiator_m2_per_kw(params: dict[str, Any]) -> float:
    """Radiating area for the converters' losses, per kW reaching the outpost's loads and control electronics [m^2/kW].

    Each power string has its own sending converter and radiator, so spare strings carry spare ones."""
    sending, receiving = converter_efficiencies(params)
    loss_kw = power_strings(params)[1] * (1 - sending) / line_efficiency(params) + (1 / receiving - 1)
    return 1000 * loss_kw / converter_radiator_flux(params)


def cable_input_kw(params: dict[str, Any], delivered_kwe: float) -> float:
    """Power entering the cable for a delivered output [kW]: grossed up for the cable and the outpost's converter."""
    return delivered_kwe / (cable_efficiency(params) * converter_efficiencies(params)[1])


def reactor_earthwork_kg(params: dict[str, Any], thermal_kw: float) -> float:
    """Regolith moved to site the reactor [kg]; 0 on the open surface.

    Buried: Mason 2006's 2 m wide, 4 m deep excavation, its cross-section grown with reactor heat as the plug shield
    that covers it (max(1, Q / QshieldRefKwt)^nShield). Berm: a half-round ring (NASA/TM-2010-216772, Fig. 2-4)."""
    if params["fissionSiting"] == "berm":
        section = math.pi / 2 * params["hReactorBermM"] ** 2
        return c("rhoBerm") * section * 2 * math.pi * params["rReactorBermM"]
    if params["fissionSiting"] != "buried":
        return 0.0
    area = math.pi * (params["dReactorHoleM"] / 2) ** 2 * max(1.0, thermal_kw / params["QshieldRefKwt"]) ** params["nShield"]
    return params["rhoReg"] * area * params["zReactorHoleM"]


def reactor_earthwork_at_kwe(params: dict[str, Any], kwe: float) -> float:
    """Regolith moved to site a fission plant that delivers `kwe`, a hole or berm for each reactor [kg]."""
    running, installed = reactor_fleet(params)
    each = (kwe / running + params["PControlKw"]) / line_efficiency(params) / _fission_plant(params)[0]
    return installed * reactor_earthwork_kg(params, each)


CABLE_V_MIN = 10.0
CABLE_BISECTIONS = 80


def cable_design(params: dict[str, Any], sent_kwe: float) -> dict[str, float]:
    """Reactor-to-outpost cable at a sent electrical power: its voltage and its mass per km [V, m^2, m, kg/km].

    Aluminium conductors, each insulated with FEP at a fixed design stress, inside one FEP jacket. DC is a
    bipolar line: two conductors, each at half the line voltage V to ground, A = 2 rho P / (V^2 f). AC is a
    three-phase line at unity power factor: three conductors, each insulated for its peak voltage to ground
    V sqrt(2/3), A = rho P / (V^2 f). Areas are floored at the 16 AWG minimum. A higher voltage shrinks the
    conductor as 1/V^2 and thickens the insulation as V; the voltage (line to line, RMS for AC) is the one
    that minimizes their mass, found by bisection on the sign of the slope, and capped so the peak voltage to
    ground stays within VCableMaxV / 2."""
    rho = c("rhoAluminumOhmM")
    rho_m = c("densityAluminumKgPerM3")
    rho_i = c("densityFEPKgPerM3")
    stress = c("EInsulationVPerM")
    jacket = c("tCableJacketM")
    a_min = c("AConductorMinM2")
    ac = params["cableForm"] == "ac"
    conductors = 3 if ac else 2
    peak_to_ground = math.sqrt(2 / 3) if ac else 0.5
    bundle = 1 + 2 / math.sqrt(3) if ac else 2.0
    loss_per_m = params["fCableLossPerKm"] / 1000
    area_coefficient = (1 if ac else 2) * rho * max(sent_kwe, 0.0) * 1000 / loss_per_m
    v_max = params["VCableMaxV"] * 0.5 / peak_to_ground

    def slope_sign(v: float) -> float:
        area = area_coefficient / v**2
        radius = math.sqrt(area / math.pi)
        thickness = peak_to_ground * v / stress
        return -conductors * rho_m * area + rho_i * math.pi * (
            conductors * thickness**2 + bundle * jacket * (thickness - radius)
        )

    lo = CABLE_V_MIN
    hi = max(lo, min(math.sqrt(area_coefficient / a_min), v_max))
    if hi == lo or slope_sign(hi) < 0:
        voltage = hi
    else:
        for _ in range(CABLE_BISECTIONS):
            mid = math.sqrt(lo * hi)
            if slope_sign(mid) < 0:
                lo = mid
            else:
                hi = mid
        voltage = hi
    area = max(a_min, area_coefficient / voltage**2)
    radius = math.sqrt(area / math.pi)
    thickness = peak_to_ground * voltage / stress
    bundle_radius = bundle * (radius + thickness)
    skin_depth = math.sqrt(rho / (math.pi * params["fAcHz"] * c("mu0")))
    return {
        "voltageV": voltage,
        "radiusToSkinDepth": radius / skin_depth if ac else 0.0,
        "conductorAreaM2": area,
        "insulationM": thickness,
        "conductorKgPerKm": conductors * area * rho_m * 1000,
        "insulationKgPerKm": conductors * math.pi * (2 * radius * thickness + thickness**2) * rho_i * 1000,
        "jacketKgPerKm": math.pi * (2 * bundle_radius * jacket + jacket**2) * rho_i * 1000,
    }


def cable_mass_kg(params: dict[str, Any], sent_kwe: float) -> float:
    """Reactor-to-outpost cable mass at a sent electrical power [kg]: the fixed mass per km plus the designed cable."""
    design = cable_design(params, sent_kwe)
    per_km = params["kCableKgPerKm"] + design["conductorKgPerKm"] + design["insulationKgPerKm"] + design["jacketKgPerKm"]
    return params["dSeparationKm"] * per_km


def horizon_km(params: dict[str, Any]) -> float:
    """Line-of-sight distance over a smooth Moon between the reactor's core and the outpost [km].

    sqrt(2 R h_reactor) + sqrt(2 R h_outpost). A buried reactor's core is at the surface or below it."""
    reactor_m = 0.0 if params["fissionSiting"] == "buried" else params["hReactorM"]
    radius = c("rMoonM")
    return (math.sqrt(2 * radius * reactor_m) + math.sqrt(2 * radius * params["hOutpostM"])) / 1000


def shield_ref_kwe(params: dict[str, Any]) -> float:
    """Delivered output at which the shield reaches its reference heat [kW]."""
    return max(1e-6, params["QshieldRefKwt"] * fission_efficiency(params) * line_efficiency(params) - params["PControlKw"])


def p_crit_kw(m_shield_kg: float, beta: float, alpha: float, shield_ref_kw: float = 1.0, n_shield: float = 0.0) -> float | None:
    """Solar/nuclear crossover [kW]: beta P = Mshield max(1, P / Pref)^n + alpha P."""
    if beta <= alpha:
        return None
    fixed = m_shield_kg / (beta - alpha)
    if fixed <= shield_ref_kw or n_shield == 0:
        return fixed
    return (m_shield_kg / ((beta - alpha) * shield_ref_kw**n_shield)) ** (1 / (1 - n_shield))


def solar_slope_at_year(beta: float, d_solar: float, t_years: float) -> float:
    return beta / (1 - d_solar) ** t_years


def nuclear_slope_at_year(alpha: float, d_nuclear: float, t_years: float) -> float:
    return alpha * (1 + d_nuclear * t_years)


def p_crit_dynamic_kw(
    m_shield_kg: float,
    beta: float,
    alpha: float,
    d_solar: float,
    d_nuclear: float,
    t_years: float,
    shield_ref_kw: float = 1.0,
    n_shield: float = 0.0,
) -> float | None:
    return p_crit_kw(
        m_shield_kg,
        solar_slope_at_year(beta, d_solar, t_years),
        nuclear_slope_at_year(alpha, d_nuclear, t_years),
        shield_ref_kw,
        n_shield,
    )


RP_MIN = 1.05
RP_MAX = 8.0
RP_GRID = 48
RP_BISECTIONS = 60


def brayton_cycle_at(params: dict[str, Any], rp: float) -> dict[str, float]:
    """Recuperated closed Brayton cycle on an ideal monatomic gas at a pressure ratio, per unit heat capacity [K].

    Turbine inlet at Tsource, compressor inlet at Tsink. Returns the net work and the reactor heat per
    unit mass flow and heat capacity, and the cycle's temperatures, including the gas cooler inlet,
    where the recuperator hands the waste heat to the radiator loop."""
    k = (c("gammaHeXe") - 1) / c("gammaHeXe")
    t1 = params["Tsink"]
    t3 = params["Tsource"]
    t2 = t1 * (1 + (rp**k - 1) / params["etaCompressor"])
    expansion = max(1.0, rp * (1 - params["fPressureLoss"]))
    t4 = t3 * (1 - params["etaTurbine"] * (1 - expansion**-k))
    t5 = t2 + params["epsRecuperator"] * max(0.0, t4 - t2)
    return {
        "pressureRatio": rp,
        "compressorExitK": t2,
        "turbineExitK": t4,
        "heaterInletK": t5,
        "coolerInletK": t4 - (t5 - t2),
        "netWorkK": (t3 - t4) - (t2 - t1),
        "heatInK": t3 - t5,
    }


def _brayton_slope(params: dict[str, Any], rp: float) -> float:
    """Sign-carrying numerator of d(netWork / heatIn) / d(pressure ratio), from brayton_cycle_at's own terms."""
    k = (c("gammaHeXe") - 1) / c("gammaHeXe")
    t1 = params["Tsink"]
    t3 = params["Tsource"]
    loss = 1 - params["fPressureLoss"]
    t2 = t1 * (1 + (rp**k - 1) / params["etaCompressor"])
    dt2 = t1 * k * rp ** (k - 1) / params["etaCompressor"]
    expansion = rp * loss
    if expansion > 1:
        t4 = t3 * (1 - params["etaTurbine"] * (1 - expansion**-k))
        dt4 = -t3 * params["etaTurbine"] * k * expansion ** (-k - 1) * loss
    else:
        t4, dt4 = t3, 0.0
    if t4 > t2:
        t5 = t2 + params["epsRecuperator"] * (t4 - t2)
        dt5 = dt2 + params["epsRecuperator"] * (dt4 - dt2)
    else:
        t5, dt5 = t2, dt2
    net_work = (t3 - t4) - (t2 - t1)
    return (-dt4 - dt2) * (t3 - t5) + net_work * dt5


def brayton_cycle(params: dict[str, Any]) -> dict[str, float]:
    """The Brayton cycle at the pressure ratio that maximizes its efficiency.

    A log-spaced grid over RP_MIN..RP_MAX finds the best point; bisection on the sign of the analytic
    slope between its neighbours then finds the optimum. Bisecting a slope, unlike comparing two nearly
    equal efficiencies, converges to the same pressure ratio in any floating-point implementation."""

    def value(rp: float) -> float:
        cycle = brayton_cycle_at(params, rp)
        return cycle["netWorkK"] / cycle["heatInK"] if cycle["heatInK"] > 0 else -1e9

    grid = [RP_MIN * (RP_MAX / RP_MIN) ** (i / (RP_GRID - 1)) for i in range(RP_GRID)]
    best = 0
    best_value = value(grid[0])
    for i in range(1, RP_GRID):
        v = value(grid[i])
        if v > best_value:
            best, best_value = i, v
    lo = grid[max(0, best - 1)]
    hi = grid[min(RP_GRID - 1, best + 1)]
    for _ in range(RP_BISECTIONS):
        mid = (lo + hi) / 2
        cycle = brayton_cycle_at(params, mid)
        if cycle["netWorkK"] > 0 and cycle["heatInK"] > 0:
            rising = _brayton_slope(params, mid) > 0
        else:
            rising = mid < grid[best]
        if rising:
            lo = mid
        else:
            hi = mid
    return brayton_cycle_at(params, (lo + hi) / 2)


def brayton_operating(params: dict[str, Any]) -> tuple[dict[str, float], dict[str, float], float]:
    """The converters' design cycle, the cycle the plant runs, and each converter's share of its design power [1].

    Converters are built once, at the best pressure ratio for Tsource and Tsink. A reactor run
    dTBraytonDerateK cooler keeps their speed, pressure ratio, and gas flow (Johnson & Mason 2005 find the
    pressure ratio and the flow also fall a little, so this errs high)."""
    design = brayton_cycle(params)
    if params["dTBraytonDerateK"] <= 0:
        return design, design, 1.0
    cooler = {**params, "Tsource": params["Tsource"] - params["dTBraytonDerateK"]}
    cycle = brayton_cycle_at(cooler, design["pressureRatio"])
    fraction = max(1e-9, cycle["netWorkK"] / design["netWorkK"]) if design["netWorkK"] > 0 else 1.0
    return design, cycle, fraction


def _cycle_efficiency(params: dict[str, Any], cycle: dict[str, float]) -> float:
    """Net work over heat for a cycle, times the alternator's efficiency [1]."""
    if cycle["netWorkK"] <= 0 or cycle["heatInK"] <= 0:
        return 1e-9
    return max(1e-9, cycle["netWorkK"] / cycle["heatInK"] * params["etaAlternator"])


def fission_efficiency(params: dict[str, Any]) -> float:
    """Fission conversion efficiency, electrical output over reactor heat [1].

    Brayton: the running cycle's net work over its heat input at its pressure ratio, times the alternator
    and power conditioning efficiency. Stirling: a fraction of Carnot that rises with the Carnot efficiency,
    fCarnotStirling at 0.5 and dfCarnotStirling per unit. Thermoelectric: Carnot times
    (sqrt(1 + ZT) - 1) / (sqrt(1 + ZT) + Tcold / Thot)."""
    carnot = 1 - params["Tsink"] / params["Tsource"]
    if params["fissionConverter"] == "stirling":
        # Between nothing and Carnot itself: the line extrapolated past Mason's designs must not beat Carnot.
        fraction = min(1.0, max(0.0, params["fCarnotStirling"] + params["dfCarnotStirling"] * (carnot - 0.5)))
        return max(1e-9, carnot * fraction)
    if params["fissionConverter"] == "thermoelectric":
        root = math.sqrt(1 + params["zTThermoelectric"])
        return max(1e-9, carnot * (root - 1) / (root + params["Tsink"] / params["Tsource"]))
    return _cycle_efficiency(params, brayton_operating(params)[1])


def radiator_temperatures_k(params: dict[str, Any]) -> tuple[float, float]:
    """Radiator coolant's cold and hot ends [K].

    Brayton: a counterflow gas cooler takes the gas from its inlet T6 to the compressor inlet. The coolant
    enters at T6 - (T6 - Tsink) / epsGasCooler and, carrying crGasCooler times the gas's heat capacity flow,
    leaves (T6 - Tsink) / crGasCooler hotter. Stirling and thermoelectric: reject at the cold end."""
    if params["fissionConverter"] in ("stirling", "thermoelectric"):
        return params["Tsink"], params["Tsink"]
    gas = max(0.0, brayton_operating(params)[1]["coolerInletK"] - params["Tsink"])
    cold = params["Tsink"] + gas - gas / params["epsGasCooler"]
    return cold, cold + gas / params["crGasCooler"]


def _inverse_flux_integral(t: float, a: float) -> float:
    """Antiderivative of 1 / (T^4 - a^4) with respect to T, for T > a."""
    return math.log((t - a) / (t + a)) / (4 * a**3) - math.atan(t / a) / (2 * a**3)


def radiator_flux_w_per_m2(params: dict[str, Any]) -> float:
    """Net radiated flux averaged over the radiator, its coolant falling linearly in temperature [W/m^2]."""
    k = params["etaRad"] * params["epsRad"] * c("sigma")
    cold, hot = radiator_temperatures_k(params)
    a = params["Tenv"]
    if cold <= a or hot - cold < 1e-6:
        return k * (cold**4 - a**4)
    return k * (hot - cold) / (_inverse_flux_integral(hot, a) - _inverse_flux_integral(cold, a))


def _radiator_m2_per_kw_at(params: dict[str, Any], eta_therm: float) -> float:
    return (1000 * (1 / eta_therm - 1)) / max(1e-9, radiator_flux_w_per_m2(params))


def radiator_m2_per_kw(params: dict[str, Any]) -> float:
    """Fission radiating area per kW of electrical output [m^2/kW]."""
    return _radiator_m2_per_kw_at(params, fission_efficiency(params))


def _radiator_kg_per_kwe(params: dict[str, Any], eta_therm: float) -> float:
    """Heat rejection mass per kW of electrical output [kg/kW]: panels by area, pumps and ducts by heat."""
    panels = params["kRadiatorPanelKgPerM2"] * _radiator_m2_per_kw_at(params, eta_therm)
    return panels + params["kHeatTransportKgPerKwt"] * (1 / eta_therm - 1)


def _fission_plant(params: dict[str, Any]) -> tuple[float, float, float, float]:
    """The running plant's efficiency and radiator [kg/kWe], and its converters' design efficiency and output share."""
    eta = fission_efficiency(params)
    radiator = _radiator_kg_per_kwe(params, eta)
    if params["fissionConverter"] != "brayton" or params["dTBraytonDerateK"] <= 0:
        return eta, radiator, eta, 1.0
    design, _, fraction = brayton_operating(params)
    return eta, radiator, _cycle_efficiency(params, design), fraction


def fission_scale_factor(params: dict[str, Any], thermal_kw: float) -> float:
    """Reactor and conversion specific-mass factor at a reactor heat: (Q / QscaleRefKwt)^(bFissionScale - 1) [1]."""
    return (max(thermal_kw, 1e-9) / params["QscaleRefKwt"]) ** (params["bFissionScale"] - 1)


def conversion_kg_per_kwe(params: dict[str, Any], thermal_kw: float) -> float:
    """Power conversion and power management mass per kW of electrical output at a reactor heat [kg/kW].

    Brayton scales with the reactor (bFissionScale); Stirling's modular convertors by bStirlingScale."""
    if params["fissionConverter"] == "stirling":
        stirling_scale = (max(thermal_kw, 1e-9) / params["QscaleRefKwt"]) ** (params["bStirlingScale"] - 1)
        return params["kConversionStirlingKgPerKwe"] * stirling_scale
    if params["fissionConverter"] == "thermoelectric":
        # Modular couples, no economy of scale.
        return params["kConversionThermoelectricKgPerKwe"]
    return params["kConversionKgPerKwe"] * fission_scale_factor(params, thermal_kw)


POWER_STRINGS = {"4x25": (4, 1.0), "2x50": (2, 1.0), "4x50": (4, 2.0), "2x100": (2, 2.0), "3x50": (3, 1.5), "1x100": (1, 1.0)}


def power_strings(params: dict[str, Any]) -> tuple[int, float]:
    """The plant's power conversion strings: how many, and the installed capacity over what it needs [1, 1].

    Mason 2025's 4 x 25% carries 100% of the power in four strings; 4 x 50% and 2 x 100% carry 200%, so the plant
    keeps full power after a failure; Mason 2001's three engines, two needed, carry 150%."""
    # NASA's near-term units come with four 25% strings.
    return POWER_STRINGS["4x25" if near_term_fission(params) else params["powerStrings"]]


def string_fixed_kg(params: dict[str, Any]) -> float:
    """Mass each power string carries whatever its power, times the strings [kg]: a Brayton's turbomachinery
    loses its economy of scale in small units, a Stirling's convertors much less."""
    if near_term_fission(params):
        return 0
    per_string = {"brayton": params["mStringBraytonKg"], "stirling": params["mStringStirlingKg"]}.get(
        params["fissionConverter"], 0.0
    )
    return power_strings(params)[0] * per_string


# Delivered power at which the near-term unit masses are quoted: NASA's 40 kWe design [kW].
NEAR_TERM_REF_KWE = 40


def _near_term_unit_kg(params: dict[str, Any], kwe: float) -> float:
    """Reactor, conversion, and radiator of a near-term unit that delivers kwe [kg]: a power law through NASA's
    10 to 100 kWe point designs (Mason 2025, Table V)."""
    name = "Stirling" if params["fissionConverter"] == "stirling" else "Brayton"
    return params[f"mNear{name}Kg"] * (max(0.0, kwe) / NEAR_TERM_REF_KWE) ** params[f"bNear{name}"]


def _stirling_units_per_reactor(params: dict[str, Any], sent_kwe: float) -> int:
    """Stirling converters one reactor needs when none is larger than the biggest built [count]."""
    strings, capacity = power_strings(params)
    return strings * max(1, math.ceil(sent_kwe * capacity / strings / c("PStirlingUnitMaxKwe") - 1e-9))


def _specific_kg_per_kwe(params: dict[str, Any], plant: tuple[float, float, float, float], kwe: float) -> float:
    """Per delivered kW: reactor, conversion, and radiator, all sized on the sent power; conversion and radiator
    on the installed capacity, spare strings included; and the converters' own radiators. Converters run below
    their design temperature are bought at their design output."""
    if near_term_fission(params):
        return _near_term_unit_kg(params, kwe) / max(1e-12, kwe)
    eta, radiator_kg_per_kwe, design_eta, fraction = plant
    line = line_efficiency(params)
    heat_kw = kwe / line / eta
    design_heat_kw = kwe / line / fraction / design_eta
    capacity = power_strings(params)[1]
    per_sent_kwe = params["kReactorKgPerKwt"] / eta * fission_scale_factor(params, heat_kw) + capacity * (
        conversion_kg_per_kwe(params, design_heat_kw) / fraction + radiator_kg_per_kwe
    )
    return per_sent_kwe / line + params["kConverterRadiatorKgPerM2"] * _converter_radiator_m2_per_kw(params)


def nuclear_specific_kg_per_kw(params: dict[str, Any], kwe: float | None = None) -> float:
    """Fission specific mass per kW delivered at an output, excluding the shield and the cable [kg/kW].

    Defaults to the output at the scaling reference heat."""
    plant = _fission_plant(params)
    running, installed = reactor_fleet(params)
    each_kwe = params["QscaleRefKwt"] * plant[0] * line_efficiency(params) if kwe is None else kwe / running
    return _specific_kg_per_kwe(params, plant, each_kwe) * installed / running


def _mass_curve(params: dict[str, Any]):
    """Fission mass against delivered output and age, with the efficiency and radiator evaluated once."""
    plant = _fission_plant(params)
    eta = plant[0]
    line = line_efficiency(params)
    strings = string_fixed_kg(params)

    # The control electronics turn their own power to heat at the outpost.
    control = params["kConverterRadiatorKgPerM2"] * 1000 * params["PControlKw"] / converter_radiator_flux(params)
    if near_term_fission(params):
        control = 0
    running, installed = reactor_fleet(params)

    def mass(kwe: float, t_years: float) -> float:
        load = kwe / running + params["PControlKw"]
        shield = fission_shield_kg(params, load / line / eta)
        cable = cable_mass_kg(params, cable_input_kw(params, load))
        specific = _specific_kg_per_kwe(params, plant, load)
        aged = nuclear_slope_at_year(specific, params["dNuclear"], t_years) * load
        return installed * (shield + cable + strings + control + aged)

    return mass


def nuclear_mass_at_kwe(params: dict[str, Any], kwe: float, t_years: float = 0.0) -> float:
    """Fission system mass at an electrical output after t_years of derating [kg]: the shield plus the aged rest."""
    return _mass_curve(params)(kwe, t_years)


def crater_cabled(params: dict[str, Any]) -> bool:
    """Whether the plant on the crater floor takes its solar power down a cable from the rim."""
    return params["site"] == "polar" and params["polarLayout"] == "crater" and params["craterSupply"] == "cable"


def cable_link(params: dict[str, Any], length_km: float, loss_per_km: float, delivered_w: float) -> dict[str, float]:
    """A cable from a sunlit DC bus to a load in the crater: power sent [W], cable, converters, and radiators [kg], voltage [V]."""
    line = {**params, "dSeparationKm": length_km, "fCableLossPerKm": loss_per_km}
    received = delivered_w / converter_efficiencies(line)[1]
    cable = received / cable_efficiency(line)
    # The bus in the light is DC, so the sending end is one switching stage whichever form the line takes.
    sent = cable / params["etaDcDcConverter"]
    heat = sent - cable + (received - delivered_w)
    mass = (
        cable_mass_kg(line, cable / 1000)
        + params["kPmadKgPerKw"] * (cable + received) / 1000
        + params["kConverterRadiatorKgPerM2"] * heat / converter_radiator_flux(params)
    )
    return {"sentW": sent, "massKg": mass, "voltageV": cable_design(line, cable / 1000)["voltageV"]}


def _crater_cable(params: dict[str, Any], delivered_w: float) -> dict[str, float]:
    return cable_link(params, params["dCraterCableKm"], params["fCraterCableLoss"] / params["dCraterCableKm"], delivered_w)


def solar_mass_at_kwe(params: dict[str, Any], beta: float, kwe: float, t_years: float = 0.0) -> float:
    """Solar system mass at a delivered output [kg]: what scales with it, aged, plus a crater cable."""
    line = _crater_cable(params, kwe * 1000)["massKg"] if crater_cabled(params) else 0
    return solar_slope_at_year(beta, params["dSolar"], t_years) * kwe + line


# Sizes tried across the crossover's 15 decades when solar can only win in the middle.
CROSSOVER_GRID_STEPS = 60


def fission_crossover_kw(params: dict[str, Any], beta: float, t_years: float = 0.0) -> float | None:
    """Electrical output above which fission stays lighter than solar [kW], by bisection on a log scale.

    Fission usually has the larger mass at no output and the smaller slope, so the gap has one root. A crater cable
    can outweigh the smallest fission plant; solar may then win only a band in the middle, and this is that band's
    upper end, or 0 when there is no such band."""
    mass = _mass_curve(params)

    def gap(kw: float) -> float:
        return solar_mass_at_kwe(params, beta, kw, t_years) - mass(kw, t_years)

    lo, hi = 1e-6, 1e9
    if gap(hi) <= 0:
        return None
    if gap(lo) > 0:
        # Fission wins at both ends: look for solar's best size between them.
        step = (hi / lo) ** (1 / CROSSOVER_GRID_STEPS)
        best = min((lo * step**i for i in range(CROSSOVER_GRID_STEPS)), key=gap)
        left, right = best / step, best * step
        for _ in range(25):
            a = left ** (2 / 3) * right ** (1 / 3)
            b = left ** (1 / 3) * right ** (2 / 3)
            if gap(a) < gap(b):
                right = b
            else:
                left = a
        lo = math.sqrt(left * right)
        if gap(lo) > 0:
            return 0
    for _ in range(100):
        mid = math.sqrt(lo * hi)
        if gap(mid) > 0:
            hi = mid
        else:
            lo = mid
    return hi


def site_cycle_hours(params: dict[str, Any], profile: dict[str, Any] | None = None) -> tuple[float, float]:
    if params["site"] == "equatorial":
        return mare_cycle(params)
    fraction, night_hours = polar_light(params)
    if profile is not None:
        fraction, night_hours = profile["averageDeliveredFraction"], profile["longestReceiverOutageHours"]
    cycle = night_hours / (1 - fraction) if profile is None else profile["cycleHours"]
    day_hours = max(1e-6, cycle * fraction)
    return day_hours, night_hours


def beam_capture(params: dict[str, Any]) -> float:
    """Fraction of a laser beam its receiver collects; the spot is focused to fill the receiver until diffraction is wider."""
    focused = params["rReceiver"] / c("fBeamSpotFill")
    diffraction = params["w0Beam"] + params["thetaDivBeam"] * params["zCraterDrop"]
    spot = max(focused, diffraction)
    return 1 - math.exp(-2 * params["rReceiver"] ** 2 / spot**2)


def beam_efficiency(params: dict[str, Any]) -> float:
    """Rim electrical power to crater-floor electrical power, before the floor's wiring."""
    return params["etaEmitter"] * beam_capture(params) * params["etaCellPacking"] * params["etaPvReceiver"]


def beam_hardware(params: dict[str, Any], rim_power_w: float) -> dict[str, float]:
    """Lasers and receivers for a rim array's output: mass [kg], receiver area [m^2], and whole beams."""
    beam_w = rim_power_w * params["etaEmitter"]
    receiver_m2 = beam_w * beam_capture(params) / params["IbeamReceiver"]
    return {
        "massKg": params["kLaserKgPerKw"] * (beam_w / 1000) + params["kBeamReceiverKgPerM2"] * receiver_m2,
        "receiverM2": receiver_m2,
        "links": math.ceil(receiver_m2 / (math.pi * params["rReceiver"] ** 2) - 1e-9),
    }


def night_store(params: dict[str, Any]) -> tuple[float, float, float]:
    """The night store's round trip [1], mass per kWh delivered [kg/kWh], and machinery per kW delivered [kg/kW]."""
    battery = params["storageType"] == "battery"
    specific = params["SEbattery"] if battery else params["SEreactants"]
    return (
        params["etaBattery"] if battery else params["etaRoundTrip"],
        1000 / (params["DoD"] * params["etaDischarge"] * specific),
        0 if battery else params["kFuelCellKgPerKw"],
    )


def _solar_sizing(
    params: dict[str, Any],
    profile: dict[str, Any],
    day_hours: float,
    night_hours: float,
    array_kg_per_kw: float,
) -> tuple[float, float]:
    """Array output over the load and the load-hours stored: closed form for one cycle, a walk for a real order of shadows."""
    round_trip, kg_per_kwh, _ = night_store(params)
    if profile["mode"] == "scalar":
        return 1 + night_hours / (day_hours * round_trip), night_hours
    spans = RIDGE_SPANS[params["ridgeLocation"]] if profile["mode"] == "record" else profile_spans(profile)
    return size_for_light(spans, round_trip, array_kg_per_kw, kg_per_kwh)


def simulate_power(
    params: dict[str, Any],
    grid_power_w: float,
    profile: dict[str, Any] | None = None,
    bus_power_w: float | None = None,
) -> dict[str, Any]:
    # A ridge plant's power system also makes what the link to its mine loses.
    p_grid = grid_power_w if bus_power_w is None else bus_power_w
    beamed = params["site"] == "polar" and params["polarLayout"] == "crater" and params["craterSupply"] == "beam"
    # A cable keeps the store on the rim with the arrays, so it carries only the load and they supply its loss.
    line = _crater_cable(params, p_grid) if crater_cabled(params) else None
    p_rim = p_grid if line is None else line["sentW"]
    active_profile = resolve_polar_profile(params)["profile"] if profile is None else profile
    day_hours, night_hours = site_cycle_hours(params, active_profile)
    beam_transfer = beam_efficiency(params) if beamed else 1
    delivery_efficiency = params["etaWire"] * beam_transfer
    # The array still delivers its load under the dust it has gathered at the mission's end.
    dust = array_dust(params)
    array_kg_per_kw = (params["Rarray"] / dust["transmittance"] + (beam_hardware(params, 1000)["massKg"] if beamed else 0)) / delivery_efficiency
    array_ratio, storage_hours = _solar_sizing(params, active_profile, day_hours, night_hours, array_kg_per_kw)
    p_array = p_rim * array_ratio / delivery_efficiency
    solar_delivered_capacity_w = p_array * delivery_efficiency * (grid_power_w / p_rim)
    solar_denominator = c("ISOLAR") * params["etaCell"] * math.cos(params["thetaSun"]) * params["Fdegrade"]
    array_kw = p_array / 1000 / dust["transmittance"]
    solar_array_m2 = array_kw * 1000 / max(1e-9, solar_denominator)
    _, store_kg_per_kwh, store_kg_per_kw = night_store(params)
    m_storage = p_rim / 1000 * (store_kg_per_kwh * storage_hours + store_kg_per_kw) if storage_hours > 0 else 0
    beam = beam_hardware(params, p_array) if beamed else {"massKg": 0, "receiverM2": 0, "links": 0}
    scaled_solar_kg = params["Rarray"] * array_kw + m_storage + beam["massKg"]
    solar_mass_kg = scaled_solar_kg + (0 if line is None else line["massKg"])
    beta_solar = scaled_solar_kg / (p_grid / 1000)

    plant = _fission_plant(params)
    eta_therm, _, _, output_fraction = plant
    # Each reactor also powers its distribution module's own control electronics.
    running, installed = reactor_fleet(params)
    near_term = near_term_fission(params)
    landed = installed / running
    p_load = p_grid + running * params["PControlKw"] * 1000
    p_sent = p_load / line_efficiency(params)
    q_fission = p_sent / eta_therm
    q_reject = q_fission - p_sent
    radiator_flux = radiator_flux_w_per_m2(params)
    # Spare strings carry their own converters and radiators (Mason 2001: each engine has its own radiator).
    _, capacity = power_strings(params)
    radiator_m2 = landed * capacity * q_reject / max(1e-9, radiator_flux)
    radiator_cold_k, radiator_hot_k = radiator_temperatures_k(params)
    radiator_effective_k = (
        (radiator_flux / (params["etaRad"] * params["epsRad"] * c("sigma")) + params["Tenv"] ** 4) ** 0.25
        if radiator_flux > 0
        else radiator_cold_k
    )
    radiator_mass_kg = params["kRadiatorPanelKgPerM2"] * radiator_m2 + params["kHeatTransportKgPerKwt"] * landed * capacity * q_reject / 1000
    if near_term:
        radiator_mass_kg = 0
    shield_kg = installed * fission_shield_kg(params, q_fission / running / 1000)
    # The cable carries what the reactor's converter sends; the outpost's converter takes what it delivers.
    p_cable = cable_input_kw(params, p_load / 1000) * 1000
    p_cable_out = p_cable * cable_efficiency(params)
    cable_kg = installed * cable_mass_kg(params, p_cable / running / 1000)
    design = cable_design(params, p_cable / running / 1000)
    cable_voltage_v = design["voltageV"]
    converter_radiator_m2 = landed * _converter_radiator_m2_per_kw(params) * (p_load / 1000)
    converter_radiator_m2 += installed * params["PControlKw"] * 1000 / converter_radiator_flux(params)
    converter_radiator_kg = 0 if near_term else params["kConverterRadiatorKgPerM2"] * converter_radiator_m2
    nuclear_mass_kg = nuclear_mass_at_kwe(params, p_grid / 1000)
    unit_kwe = p_grid / 1000 / running
    alpha_with_radiator = nuclear_specific_kg_per_kw(params, p_load / 1000)
    architecture = "solar" if solar_mass_kg <= nuclear_mass_kg else "nuclear"
    selected_power_mass_kg = solar_mass_kg if architecture == "solar" else nuclear_mass_kg
    p_crit = fission_crossover_kw(params, beta_solar)
    p_crit_dynamic = fission_crossover_kw(params, beta_solar, params["missionYears"])
    warnings: list[dict[str, Any]] = []
    if p_crit is None:
        warnings.append({"id": "beta-le-alpha", "severity": "caution", "module": "power", "message": "Solar stays lighter than fission at large sizes, so there is no output above which fission wins.", "value": beta_solar, "limit": alpha_with_radiator})
    if params["Tsource"] <= params["Tsink"]:
        warnings.append({"id": "power-hot-side", "severity": "alarm", "module": "power", "message": "Fission hot-side temperature must exceed sink temperature.", "value": params["Tsource"], "limit": params["Tsink"]})
    cycle = brayton_operating(params)[1]
    if architecture == "nuclear" and radiator_hot_k > c("TWaterHeatPipeMaxK"):
        warnings.append({"id": "radiator-heat-pipes", "severity": "info", "module": "power", "message": "The radiator runs hotter than NASA's water heat pipe designs. It would need cesium or potassium heat pipes; none of their mass is known here.", "value": radiator_hot_k, "limit": c("TWaterHeatPipeMaxK")})
    if params["fissionConverter"] == "stirling" and params["Tsource"] > c("TStirlingMaxK"):
        warnings.append({"id": "stirling-hot-end", "severity": "caution", "module": "power", "message": "Stirling hot end is above NASA's 1,050 K refractory Stirling design.", "value": params["Tsource"], "limit": c("TStirlingMaxK")})
    if params["fissionConverter"] == "brayton" and params["Tsource"] > params["Tsink"] and (cycle["netWorkK"] <= 0 or cycle["heatInK"] <= 0):
        warnings.append({"id": "fission-no-net-work", "severity": "alarm" if architecture == "nuclear" else "caution", "module": "power", "message": "The Brayton cycle makes no net work at these temperatures and component efficiencies.", "value": (params["Tsource"] - params["dTBraytonDerateK"]) / params["Tsink"], "limit": cycle["netWorkK"]})
    if architecture == "nuclear" and near_term and unit_kwe > c("PNearTermMaxKwe"):
        warnings.append({"id": "near-term-range", "severity": "caution", "module": "power", "message": "Each reactor is larger than NASA's biggest near-term design, so its mass is extrapolated; share the load among more reactors.", "value": unit_kwe, "limit": c("PNearTermMaxKwe")})
    if architecture == "nuclear" and design["radiusToSkinDepth"] > 1:
        warnings.append({"id": "cable-skin-effect", "severity": "info", "module": "power", "message": "The AC conductor is thicker than its skin depth; it is taken as stranded (Litz wire or parallel feeds) at no extra mass, so its resistance stays its DC value.", "value": design["radiusToSkinDepth"], "limit": 1})
    if architecture == "solar" and dust["transmittance"] < 0.5:
        warnings.append({"id": "array-dust", "severity": "caution", "module": "power", "message": "Dust blocks more than half the light on the solar arrays; clean them, move them, or build a landing pad.", "value": dust["transmittance"], "limit": 0.5})
    horizon = horizon_km(params)
    terrain_km = terrain_clear_km(params, q_fission / 1000)
    if architecture == "nuclear" and params["fissionSiting"] == "terrain" and params["dSeparationKm"] < terrain_km:
        warnings.append({"id": "terrain-too-close", "severity": "info", "module": "power", "message": "Closer than this, a reactor hidden behind terrain still needs shield mass for the crew.", "value": params["dSeparationKm"], "limit": terrain_km})
    if params["TConverterK"] <= params["Tenv"]:
        warnings.append({"id": "converter-radiator-temperature", "severity": "alarm" if architecture == "nuclear" else "caution", "module": "power", "message": "The power converters' radiators must run hotter than their surroundings.", "value": params["TConverterK"], "limit": params["Tenv"]})
    if architecture == "nuclear" and params["fissionSiting"] != "terrain" and params["dSeparationKm"] > horizon:
        warnings.append({"id": "outpost-beyond-horizon", "severity": "info", "module": "power", "message": "The outpost is beyond the reactor's line-of-sight horizon; the ground blocks direct radiation, which only the behind-terrain siting credits.", "value": params["dSeparationKm"], "limit": horizon})
    if radiator_cold_k <= params["Tenv"]:
        warnings.append({"id": "radiator-temperature", "severity": "alarm", "module": "power", "message": "Radiator cold end must exceed its environment temperature.", "value": radiator_cold_k, "limit": params["Tenv"]})

    beamed_floor_power_w = p_array * beam_efficiency(params) * params["etaWire"] if beamed and architecture == "solar" else None
    beam_delivery_margin_w = None if beamed_floor_power_w is None else beamed_floor_power_w - p_grid
    if beamed_floor_power_w is not None and beam["links"] > 1:
        warnings.append({"id": "beam-links", "severity": "info", "module": "power", "message": "NASA's beaming station design sends one 3 kW beam to a 1 kW user; this plant needs many such beams at once, at no economy of scale.", "value": beam["links"], "limit": 1})
    if beam_delivery_margin_w is not None and beam_delivery_margin_w < -1e-6:
        warnings.append({"id": "beam-power-shortfall", "severity": "alarm", "module": "power", "message": "Delivered beamed power is below the crater-floor load.", "value": beamed_floor_power_w, "limit": p_grid})

    return {
        "architecture": architecture,
        "solarMassKg": solar_mass_kg,
        "nuclearMassKg": nuclear_mass_kg,
        "solarArrayM2": solar_array_m2,
        "arrayDustMgCm2": dust["dustMgCm2"],
        "arrayDustTransmittance": dust["transmittance"],
        "radiatorM2": radiator_m2,
        "radiatorMassKg": radiator_mass_kg,
        "radiatorEffectiveK": radiator_effective_k,
        "radiatorHotK": radiator_hot_k,
        "converterOutputFraction": output_fraction,
        "shieldMassKg": shield_kg,
        "cableMassKg": cable_kg,
        "cableLossW": p_cable - p_cable_out,
        "converterLossW": (p_sent - p_cable) + (p_cable_out - p_grid),
        "converterRadiatorM2": converter_radiator_m2,
        "converterRadiatorKg": converter_radiator_kg,
        "terrainClearKm": terrain_km,
        "cableVoltageV": cable_voltage_v,
        "cableRadiusToSkinDepth": design["radiusToSkinDepth"],
        "reactorEarthworkKg": installed * reactor_earthwork_kg(params, q_fission / running / 1000),
        "stringFixedKg": installed * string_fixed_kg(params),
        "reactorsInstalled": installed,
        "reactorUnitKwe": unit_kwe,
        "outputWithReactorDown": min(1, (installed - 1) / running),
        "stirlingUnits": installed * _stirling_units_per_reactor(params, p_sent / running / 1000)
        if params["fissionConverter"] == "stirling"
        else 0,
        "horizonKm": horizon,
        "fissionThermalW": q_fission,
        "nuclearSpecificKgPerKw": alpha_with_radiator,
        "pCritW": 0 if p_crit is None else p_crit * 1000,
        "pCritDynamicW": 0 if p_crit_dynamic is None else p_crit_dynamic * 1000,
        "solarSlopeKgPerKw": beta_solar,
        "craterCableKg": 0 if line is None else line["massKg"],
        "craterCableLossW": p_rim - p_grid,
        "craterCableV": 0 if line is None else line["voltageV"],
        "beamHardwareKg": beam["massKg"],
        "beamReceiverM2": beam["receiverM2"],
        "beamLinks": beam["links"],
        "beamedFloorPowerW": beamed_floor_power_w,
        "beamDeliveryMarginW": beam_delivery_margin_w,
        "solarDeliveredCapacityW": solar_delivered_capacity_w,
        "solarArrayRatio": array_ratio,
        "solarStorageHours": storage_hours,
        "solarStorageKg": m_storage,
        "siteDayHours": day_hours,
        "siteNightHours": night_hours,
        "siteProfile": active_profile,
        "selectedPowerMassKg": selected_power_mass_kg,
        "warnings": warnings,
    }
