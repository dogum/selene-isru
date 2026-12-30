import type { SimParams } from "@selene-isru/engine";
import { ICE_SPREAD } from "../lib/ice";

export type EvidenceMaturity =
  | "REFERENCE DATA"
  | "LITERATURE-DERIVED"
  | "SIMPLIFIED CORRELATION"
  | "DESIGN ASSUMPTION";

export interface ParamEvidence {
  maturity: EvidenceMaturity;
  sourceUrl: string;
  sourceSection: string;
  rangeRationale: string;
  validity: string;
  applicability: string;
  defaultUncertainty: number;
}

interface EvidenceInput {
  key: keyof SimParams;
  group: string;
  source: string;
  min: number;
  max: number;
  unit: string;
}

const REPO_CONSTANTS =
  "https://github.com/dogum/selene-isru/blob/main/constants/constants.json";

const SOURCE_LINKS: Array<{ match: RegExp; url: string; section: string }> = [
  {
    match: /Schreiner 2015/,
    url: "https://dspace.mit.edu/handle/1721.1/98589",
    section: "Schreiner 2015, MIT S.M. thesis: molten regolith electrolysis reactor and system sizing"
  },
  {
    match: /Morrison et al\. 2016/,
    url: "https://gsa.confex.com/gsa/2016AM/webprogram/Paper279673.html",
    section: "Morrison et al. 2016, GSA abstract 279673: viscosity of molten lunar simulants"
  },
  {
    match: /^Colozza 2020/,
    url: "https://ntrs.nasa.gov/citations/20200001622",
    section: "Colozza 2020, Small Lunar Base Camp and In Situ Resource Utilization Oxygen Production Facility Power System Comparison (NASA/CR-2020-220368), Section 4.4 and Table 1"
  },
  {
    match: /^NASA Moon Base User's Guide/,
    url: "https://www.nasa.gov/wp-content/uploads/2026/04/moon-base-architecture-users-guide.pdf",
    section: "NASA Moon Base architecture user's guide (2026), cargo lander classes and phase plan"
  },
  {
    match: /^Katzan & Edwards 1991/,
    url: "https://ntrs.nasa.gov/citations/19920002733",
    section: "Katzan & Edwards 1991, Lunar Dust Transport and Potential Interactions With Power System Components (NASA CR-4404)"
  },
  {
    match: /^Li et al\. 2019, Chang'e-3/,
    url: "https://doi.org/10.1029/2019JE006054",
    section: "Li et al. 2019, In Situ Measurements of Lunar Dust at the Chang'E-3 Landing Site (JGR Planets)"
  },
  {
    match: /^(?:model switch; )?Metzger & Autry 2022/,
    url: "https://arxiv.org/abs/2205.00378",
    section: "Metzger & Autry 2022, The Cost of Lunar Landing Pads with a Trade Study of Construction Methods (New Space), Tables 1, 5 and 6"
  },
  {
    match: /^(?:model switch; )?Gelino et al\. 2026/,
    url: "https://ntrs.nasa.gov/citations/20260000624",
    section: "Gelino et al. 2026, Lunar Innovation Park: site preparation with bulk regolith features (NASA KSC, ASCE Earth & Space 2026), Industrial area design"
  },
  {
    match: /^Smith et al\. 2022/,
    url: "https://ntrs.nasa.gov/citations/20220010931",
    section: "Smith et al. 2022, Lunar South Pole Regenerative Fuel Cell System Efficiency Analysis (NASA GRC), Figs. 4 and 5; the equatorial companion is NASA/TM-20210014627"
  },
  {
    match: /^Oleson et al\. 2026/,
    url: "https://ntrs.nasa.gov/citations/20260007688",
    section: "Oleson et al. 2026, Design of a Surface-to-Surface Laser Power Transmission System for a Lunar Base (NASA GRC), slides 9, 13–16 and 21"
  },
  {
    match: /^(?:calibrated to |derived from )?Eagle Engineering 1988/,
    url: "https://ntrs.nasa.gov/citations/19890004515",
    section: "Eagle Engineering 1988, Conceptual Design of a Lunar Oxygen Pilot Plant (EEI 88-182, NASA contract NAS9-17878), Tables 6-1, 6-3 and 6-5, Appendix A"
  },
  {
    match: /^Zhao & Shadman 1991/,
    url: "https://ntrs.nasa.gov/citations/19910015054",
    section: "Zhao & Shadman 1991, Kinetics and mechanism of ilmenite reduction with hydrogen (Ind. Eng. Chem. Res. 30(9); NASA Space Engineering Research Center report)"
  },
  {
    match: /^Guerrero-Gonzalez/,
    url: "https://doi.org/10.1016/j.actaastro.2022.11.050",
    section: "Guerrero-Gonzalez & Zabel 2023, System analysis of an ISRU production plant: extraction of metals and oxygen from lunar regolith (Acta Astronautica 203), Sec. 3.4 and Table 2"
  },
  {
    match: /arXiv:1910\.04265/,
    url: "https://arxiv.org/abs/1910.04265",
    section: "Chen, Sarton du Jonchay, Hou & Ho 2021, Multifidelity Space Mission Planning and Infrastructure Design Framework for Space Resource Logistics (J. Spacecraft & Rockets; arXiv:1910.04265), Tables 1, 2 and 4"
  },
  {
    match: /Merancy/,
    url: "https://www.nasa.gov/wp-content/uploads/2023/10/nrho-artemis-orbit.pdf",
    section: "NASA Architecture Workshop 2023 · Merancy, How: NRHO, The Artemis Orbit (cis-lunar delta-v, slides 6 and 9)"
  },
  {
    match: /^Mason 2001/,
    url: "https://ntrs.nasa.gov/citations/20010016863",
    section: "Mason 2001, A Comparison of Brayton and Stirling Space Nuclear Power Systems for Power Levels from 1 Kilowatt to 10 Megawatts (NASA/TM-2001-210593), Tables 3 (surface) and 4 (spacecraft)"
  },
  {
    match: /^Fuller 2010/,
    url: "https://ntrs.nasa.gov/citations/20100026654",
    section: "Fuller 2010, Closed Brayton Cycle Power Conversion Unit for Fission Surface Power Phase I Final Report (NASA/CR-2010-215673), design decisions"
  },
  {
    match: /^Mason 2025/,
    url: "https://ntrs.nasa.gov/citations/20250000841",
    section: "Mason, Kaldon, Corbisiero & Rao 2025, Key Design Trades for a Near-term Lunar Fission Surface Power System (NETS 2025), Table IV and Sec. VII (separation distance)"
  },
  {
    match: /^Barth & Pike 2022/,
    url: "https://ntrs.nasa.gov/citations/20220002315",
    section: "Barth & Pike 2022, Lunar Power Transmission for Fission Surface Power (NETS 2022), Sec. III.D, metallic conductors"
  },
  {
    match: /^Oleson et al\. 2022/,
    url: "https://ntrs.nasa.gov/citations/20220012395",
    section: "Oleson et al. 2022, 40 kW Fission Surface Power System (FSPS) Deployability (NASA/TM-20220012395), Figs. 4.1 and 4.2, the electrical power system's component efficiencies"
  },
  {
    match: /^Mason 2006/,
    url: "https://ntrs.nasa.gov/citations/20060011236",
    section: "Mason 2006, A Comparison of Fission Power System Options for Lunar and Mars Surface Applications (NASA/TM-2006-214120), Table 1"
  },
  {
    match: /^Mason, Poston & Qualls 2008/,
    url: "https://ntrs.nasa.gov/citations/20080013229",
    section: "Mason, Poston & Qualls 2008, System Concepts for Affordable Fission Surface Power (NASA/TM-2008-215166), Table II and Heat Rejection"
  },
  {
    match: /Kleinhenz/i,
    url: "https://ntrs.nasa.gov/citations/20205007966",
    section: "NASA · Kleinhenz & Paz 2020, Case Studies for Lunar ISRU Systems Utilizing Polar Water (AIAA 2020-4042)"
  },
  {
    match: /CODATA|standard gravity|molar mass/i,
    url: "https://physics.nist.gov/cuu/Constants/",
    section: "NIST Standard Reference Database 121 · 2022 CODATA adjustment"
  },
  {
    match: /RASSOR|excavat/i,
    url: "https://ntrs.nasa.gov/citations/20220005125",
    section: "NASA IPEx / RASSOR excavation development"
  },
  {
    match: /lunar regolith|lunar soil|Terzaghi|McKyes/i,
    url: "https://ntrs.nasa.gov/archive/nasa/casi.ntrs.nasa.gov/20090026015.pdf",
    section: "NASA · The Lunar Regolith"
  },
  {
    match: /PSR|shadow|cold|thermal/i,
    url: "https://ntrs.nasa.gov/citations/20100024437",
    section: "NASA · Polar Lunar Regions thermal environment"
  },
  {
    match: /radiator|solar|irradiance/i,
    url: "https://ntrs.nasa.gov/citations/20240011166",
    section: "NASA · Lunar latitude and terrain radiator sensitivity"
  },
  {
    match: /JANAF|reaction thermodynamics|enthalpy|vaporization|sublimation/i,
    url: "https://janaf.nist.gov/",
    section: "NIST-JANAF thermochemical tables"
  },
  {
    match: /spec|model switch|continuity cal|engineering reference/i,
    url: REPO_CONSTANTS,
    section: "SELENE checked-in design/model assumption"
  }
];

const KEY_OVERRIDES: Partial<Record<keyof SimParams, Partial<ParamEvidence>>> = {
  targetKgPerDay: {
    rangeRationale: "Pilot-to-industrial sweep spanning 10 kg/day through 20 t/day product output.",
    validity: "Sizes the plant at steady state. Deployment, commissioning, downtime, and spares are applied in the campaign ledger, not in sizing.",
    applicability: "Every site · mission-level product target",
    defaultUncertainty: 0.1
  },
  missionYears: {
    rangeRationale: "One-to-twenty-year surface campaign envelope used for degradation and mass-leverage trades.",
    validity: "Years of production after commissioning. Spares are a constant annual mass fraction; replacement schedules and probabilistic mission loss are not modelled.",
    applicability: "Every site · logistics and power lifecycle",
    defaultUncertainty: 0.05
  },
  gearRatio: {
    validity: "Read as low-Earth-orbit mass saved per kg of product, the unit of M0leo, so the campaign ledger compares like with like. For product used on the surface, the lander model itself implies about 12.8 kg/kg at defaults; product sold to an orbiting depot has its own ratio, worked out from the tanker's flight.",
    applicability: "Every site · leverage and campaign ledger"
  },
  mixtureRatio: {
    rangeRationale: "Fuel-rich to near-stoichiometric LOX/LH2 engines; NASA's polar case uses 6, and RL10-class engines run about 5.5–5.9.",
    validity: "Sets usable propellant and splits a hydrogen lander's demand into oxygen and hydrogen. Electrolysis gives O/F 7.94, so without a demand hydrogen limits usable propellant and the surplus oxygen is reported but not credited.",
    applicability: "Polar propellant mode, and the refuelling demand at every site",
    defaultUncertainty: 0.05
  },
  fElectrolysisBop: {
    rangeRationale: "From the stack alone to well past NASA's small lunar design. DOE's PEM targets put large terrestrial systems at 6–8% over the stack; NASA's 67 kg/day polar unit comes to 10.7%.",
    validity: "Pumps, water deionizer, gas dryers, and controls, charged as a fraction of stack power wherever water is split. Calibrated so the model reproduces NASA's 17.5 kW electrolyzer (20% power margin removed) in its polar propellant case; it ends up as waste heat in the energy ledger.",
    applicability: "Polar propellant mode and Sabatier loop, and the equatorial ilmenite plant's water electrolysis",
    defaultUncertainty: 0.3
  },
  kElectrolyzerMass: {
    rangeRationale: "Bounded around the NASA case's PEM electrolyzer and gas dryers.",
    validity: "Derived from one small (67 kg/day) design and scaled linearly with water processed; storage tanks are sized separately in the cryo block.",
    applicability: "Polar propellant mode and Sabatier loop, and the equatorial ilmenite plant's water electrolysis",
    defaultUncertainty: 0.3
  },
  kSabatierMass: {
    rangeRationale: "From the Sabatier reactor alone with its recuperator, about 1–2.3 kg per kg/day of methane in PNNL's human-scale Mars plant, to twice NASA's whole Mars atmosphere-processing block.",
    validity: "Reactor, condenser, water separator, CH₄/H₂ separation, and the methane dryer, scaled linearly with methane made; the methane liquefier is a separate input. The default is NASA's 2017 Mars block with its margins, which also carries a CO₂ freezer that a loop fed from imported CO₂ does not need; the CO₂ feed store is sized separately in the cryo block, so the default errs heavy.",
    applicability: "Polar site · Sabatier loop",
    defaultUncertainty: 0.5
  },
  Vel: {
    applicability: "Polar propellant mode and Sabatier loop, and the equatorial ilmenite plant's water electrolysis"
  },
  etaFaradayEl: {
    applicability: "Polar propellant mode and Sabatier loop, and the equatorial ilmenite plant's water electrolysis"
  },
  Tambient: {
    maturity: "LITERATURE-DERIVED",
    sourceUrl: "https://doi.org/10.1002/2017JE005387",
    sourceSection: "Hayne et al. 2017, Table A2: Apollo 15 and 17 heat-flow probes",
    rangeRationale: "From ground in permanent shadow (100 K) to soil pre-warmed by waste heat (400 K).",
    validity: "Soil a metre down at the Apollo sites holds 252-256 K through the day and night. The top few centimetres average near 215 K at the equator. Each named ridge uses its own measured mean, 116-140 K.",
    applicability: "Equator, and a Moon Base with its ground set by hand · feed temperature for the MRE melt and the ilmenite reactor",
    defaultUncertainty: 0.1
  },
  Tsurface: {
    maturity: "LITERATURE-DERIVED",
    sourceUrl: "https://doi.org/10.1002/2017JE005387",
    sourceSection: "Hayne et al. 2017, Table A2: Diviner, equator at noon",
    rangeRationale: "From shadowed ground (40 K) to the hottest dark mare (400 K).",
    validity: "Tanks are sized for the ground at its hottest, not its daily average. Each named ridge uses its own warmest measured surface, 210-257 K.",
    applicability: "Equator, and a Moon Base with its ground set by hand · heat leak into the tanks",
    defaultUncertainty: 0.05
  },
  Tpsr: {
    maturity: "LITERATURE-DERIVED",
    sourceUrl: "https://pds-geosciences.wustl.edu/missions/lro/diviner.htm",
    sourceSection: "LRO Diviner Polar Resource Product (Paige et al. 2010)",
    rangeRationale: "From the coldest floors measured (25 K) to the warmest ground that keeps ice for a billion years (110 K).",
    validity: "Median yearly means are 38 K where LCROSS struck, 39 K in Haworth, 43 K in Shoemaker, and 52 K in Shackleton. Ground outside permanent shadow can hold buried ice at up to about 110 K.",
    applicability: "Polar site · heat to free the ice, and the ground around the crater plant's tanks",
    defaultUncertainty: 0.1
  },
  fIlmenite: {
    applicability: "Equatorial site · ilmenite reduction · soil feed",
    rangeRationale: "From highland soils near 1 wt% to high-Ti mare soils near 17 wt% (Guerrero-Gonzalez & Zabel 2023, Fig. 10). Eagle's mare soil is 7.5 wt%.",
    validity: "A property of the site, not a design lever. Ilmenite is assumed spread evenly across grain sizes, so the share outside the feed window is lost with that soil, as Eagle assumed.",
    defaultUncertainty: 0.3
  },
  fIlmSized: {
    applicability: "Equatorial site · ilmenite reduction · soil feed",
    rangeRationale: "Eagle's split comes from one Apollo 11 soil (10084); coarser or finer soils move it.",
    validity: "The window is 0.045–0.5 mm, set by fluidization and dust carry-over. Grinding oversize to recover its ilmenite is not modelled.",
    defaultUncertainty: 0.2
  },
  etaIlmRecovery: {
    validity: "Recovery of liberated ilmenite grains. Ilmenite locked in agglutinates or rock fragments is not recovered; lower values stand in for it.",
    defaultUncertainty: 0.1
  },
  ilmConcentrateGrade: {
    rangeRationale: "Down to the soil's own grade, which is no separation at all, through an enrichment factor near 3 measured on simulants (Berggren et al., used by Guerrero-Gonzalez & Zabel), to Eagle's assumed 90 wt% concentrate.",
    validity: "Sets the solids the reactor heats and holds. A grade no richer than the soil's means no separation: the whole sized stream goes to the reactor with all its ilmenite, so magnetic recovery no longer applies. The bed grows with the feed: at Eagle's mare soil, feeding it unseparated adds about half to the reactor's mass, as in Eagle's no-separation trade.",
    defaultUncertainty: 0.3
  },
  tIlmResidenceH: {
    rangeRationale: "From a quarter hour, about the static runs in which Sargeant et al. 2020 reduced a third, to 12 h, past where a longer stay stops paying for its heavier bed. Eagle sized its three-stage bed for 4 h and its single-stage case for 1 h.",
    validity: "Sets conversion with the reactor temperature: each of three well-mixed stages reduces at a rate first order in the ilmenite left, pinned to Eagle's 90% at 1,000 °C and 4 h. A screening form, not a grain model: grain size, product-layer diffusion, and reduction of FeO in other minerals are not modelled. It also sets the bed's hold-up, and so its mass.",
    defaultUncertainty: 0.3
  },
  EaIlmReduction: {
    rangeRationale: "From about 50 kJ/mol, the temperature dependence of a bed held near the reaction's gas equilibrium (Eagle's per-pass 10.5% at 1,000 °C and 7% at 900 °C), through Zhao & Shadman's 93 kJ/mol, to Briggs & Sacco's 181 kJ/mol under reaction control below 750 °C.",
    validity: "Sets only how strongly temperature moves the reduction rate; the rate at Eagle's design point stays fixed, so it has no effect at 1,000 °C. Lab rates on fine powder are 10 to 100 times faster than that design point, whose bed nears gas equilibrium, so a real bed may follow the weaker dependence.",
    defaultUncertainty: 0.3
  },
  TIlmReactor: {
    rangeRationale: "900–1,100 °C, the range of most ilmenite reduction studies.",
    validity: "Sets the feed heat and the reduction rate. The rate follows Zhao & Shadman's 93 kJ/mol, measured on synthetic ilmenite from 807 to 1,014 °C, so the top of the range extrapolates. Reduction of TiO₂ to lower oxides above about 876 °C is not credited.",
    defaultUncertainty: 0.05
  },
  etaIlmHeatRecovery: {
    validity: "Feed heat recovered from discharged solids and gas in a counter-current reactor. Eagle's conceptual design assumed half; no lunar heat-recovery hardware has been demonstrated.",
    defaultUncertainty: 0.3
  },
  fIlmHeatLoss: {
    validity: "Lumps reactor wall loss, heater inefficiency, and the gas recycle compressor. Calibrated so the model reproduces Eagle's 1,160 kW process power at 1,000 t/yr; Eagle's 2 t/month pilot lost about half its heater power.",
    defaultUncertainty: 0.3
  },
  eIlmBeneficiation: {
    applicability: "Equatorial site · ilmenite reduction · soil feed",
    validity: "Fine screening dominates in both studies. Electrostatic separation, which needs the feed heated to about 200 °C, is not modelled.",
    defaultUncertainty: 0.3
  },
  kIlmBeneficiationMass: {
    applicability: "Equatorial site · ilmenite reduction · soil feed",
    validity: "Screens, magnetic separator, hoppers, and conveyors. Guerrero-Gonzalez & Zabel's parametric models give about 2.3 times Eagle's mass per tonne of soil.",
    defaultUncertainty: 0.4
  },
  fissionConverter: {
    validity: "Brayton is a closed gas turbine whose efficiency comes from its cycle; Stirling is a set of free-piston convertors at a fraction of Carnot that rises with the temperature ratio; thermoelectric is static couples whose efficiency follows from a figure of merit ZT. All three share the reactor, shield, radiator, and temperatures; only the chosen converter's own inputs act. NASA finds Stirling lighter below about 90 kWe and Brayton above (Mason 2025); with its strings at Mason's efficiencies the model puts that edge at 148 kWe, since its Stirling radiator is smaller than Mason's. Thermoelectrics convert 5-8% of the reactor's heat, so they need four to six times a Stirling's reactor: at NASA's 1,250/750 K SiGe temperatures the default plant lands 76.9 t, against 51.4 t for the Brayton. Mason 2006 found them 1.2 to 1.6 times as heavy as a Stirling at 50 kWe.",
    applicability: "Every site · nuclear architecture"
  },
  cableForm: {
    validity: "DC: a bipolar line of two conductors, each at half the line voltage to ground. AC: a three-phase line of three conductors at unity power factor, each insulated for its peak voltage to ground, which NASA's current 3 kVac design uses. Both are held to the same peak voltage to ground (VCableMaxV / 2) and the same loss per km, so the AC line runs at 4.9 kVrms where DC runs at 8 kV, and its cable is about 1.5 times heavier: 1,132 kg against 743 kg at the default plant. Barth & Pike find the AC cable heavier for the same reason and lightest at 3,000 Vrms line to neutral; the model gives 3,027 V. Since v0.30 the converters at each end are charged, and they decide the trade: a Brayton feeds an AC line through one transformer, where a DC line needs a rectifier and a DC-DC converter at the reactor and another DC-DC converter at the outpost. DC then loses 197 kW in conversion against AC's 61 kW, needs three times the radiator to cool it (v0.41), and lands the default plant 6.7 t heavier, so AC, NASA's current design, is the default. The 1 kHz skin effect is noted, not charged: an AC conductor thicker than its skin depth is taken as stranded.",
    applicability: "Every site · nuclear architecture"
  },
  fissionSiting: {
    validity: "Behind terrain (v0.41): a hill or a depression hides the reactor from the outpost, so its shield protects only its own equipment. It is the lightest siting for every plant tried except 10 t/day: the default plant lands 49.3 t at 0.7 km, against 51.3 t on the surface and 51.2 t buried, each at its best separation. The model does not check that the ground is there; NASA's elevation maps show it within 325 m of all six named ridges. Surface: the reactor stands on the regolith behind its own directional shield, which must shadow the outpost, so it shrinks with separation (Mason 2025, NASA's current design). Berm: the reactor stands inside a 2 m ring of heaped regolith, with an Earth-delivered shield that no longer shrinks past 200 m (NASA/TM-2010-216772). Buried: the reactor sits in an excavated hole, the regolith shields the outpost, and an Earth-delivered plug shield protects the converters and radiator above it, so separation no longer sizes the shield and the reactor can sit 100 m away (FSP 2008's emplaced design). Burial pays only through the shorter cable. On the AC default (v0.30) a buried reactor at 100 m and a surface reactor at its best separation land within 0.1 t of each other for the default 1 MWe plant (51.18 t against 51.26 t at 1.55 km); a 40 kWe system and the polar plant stay lighter on the surface, and a 10 t/day plant saves about 8 t buried. The plant's own excavation fleet digs the hole (Mason 2006's 2 m by 4 m, widened with the plug shield: 63 t for the default plant, 12 days) before the first product; the energy to dig it and crew-assisted installation are not charged. A berm is never the lightest siting in the model: at 200 m it lands 52.66 t for the default plant, and its fleet needs 102 days to raise the ring. It beats a surface reactor only for plants near 10 t/day, and burial beats both there.",
    applicability: "Every site · nuclear architecture"
  },
  fCarnotStirling: {
    sourceUrl: "https://ntrs.nasa.gov/citations/20060011236",
    sourceSection: "Mason 2006, A Comparison of Fission Power System Options for Lunar and Mars Surface Applications (NASA/TM-2006-214120), Table 1",
    rangeRationale: "From poor convertors (0.3) to the best free-piston Stirling (0.75); NASA's lunar designs run 0.48-0.61.",
    validity: "Stirling efficiency is a fraction of the Carnot efficiency between the hot and cold ends; this is the fraction at a Carnot efficiency of 0.5, and dfCarnotStirling raises it as Carnot widens. The default 0.595 passes through Mason 2006's two Stirling converters (25.9% at 850/460 K, 32.1% at 1,050/500 K). NASA's later designs run lower, 0.51 of Carnot for FSP 2008 and 0.48 for Mason 2025, behind heat-pipe interfaces the model does not charge.",
    applicability: "Every site · nuclear architecture · Stirling",
    defaultUncertainty: 0.08
  },
  dfCarnotStirling: {
    maturity: "SIMPLIFIED CORRELATION",
    sourceUrl: "https://ntrs.nasa.gov/citations/20060011236",
    sourceSection: "Mason 2006, A Comparison of Fission Power System Options for Lunar and Mars Surface Applications (NASA/TM-2006-214120), Table 1 and Fig. 7(a)",
    rangeRationale: "0 holds one fraction of Carnot at every temperature, as v0.23 to v0.31 did; 2 is a steep fall as the cold end warms.",
    validity: "How fast the Stirling's fraction of Carnot rises with the Carnot efficiency. Mason 2006's two converters give 0.75, and his Fig. 7(a) 850 K Stirling, whose reactor heat for 50 kWe rises from about 190 kWt at a 370 K cold end to 410 kWt at 550 K, follows it within 4% without being fitted. With it, the default plant's lightest Stirling radiator runs at 480 K for a 1,050 K hot end and 450 K for 850 K, against Mason's 500 K and 460 K (v0.31: 545 K and 500 K). Evidence spans Carnot efficiencies of 0.35 to 0.57.",
    applicability: "Every site · nuclear architecture · Stirling",
    defaultUncertainty: 0.3
  },
  zTThermoelectric: {
    maturity: "SIMPLIFIED CORRELATION",
    sourceUrl: "https://ntrs.nasa.gov/citations/20060011236",
    sourceSection: "Mason 2006, A Comparison of Fission Power System Options for Lunar and Mars Surface Applications (NASA/TM-2006-214120), Table 1 and Fig. 7(a)",
    rangeRationale: "From poor couples near 0.2 to advanced skutterudite and nanostructured materials near 2.",
    validity: "Thermoelectric efficiency is Carnot times (sqrt(1 + ZT) - 1) / (sqrt(1 + ZT) + Tcold / Thot), the ideal couple at one average figure of merit. 0.62 reproduces Mason 2006's SiGe at 5.8% between 1,250 and 750 K; his PbTe/TAGS at 7.5% between 850 and 530 K needs 0.97. Along Fig. 7(a)'s 850 K curve the model's efficiency moves within 12% of Mason's, flatter than his because a real couple's ZT changes with temperature. Contact and lead losses are taken inside ZT.",
    applicability: "Every site · nuclear architecture · thermoelectric",
    defaultUncertainty: 0.2
  },
  kConversionThermoelectricKgPerKwe: {
    maturity: "SIMPLIFIED CORRELATION",
    sourceUrl: "https://ntrs.nasa.gov/citations/20060011236",
    sourceSection: "Mason 2006, A Comparison of Fission Power System Options for Lunar and Mars Surface Applications (NASA/TM-2006-214120), Fig. 8",
    rangeRationale: "From advanced lightweight couples to heavy early modules.",
    validity: "Thermoelectric converters, power conditioning, and distribution per kW of electrical output, linear in power: couples are added, not enlarged, and there is no fixed mass per string. Set so that, with each one's converter radiators, it is 0.64 of the Stirling's, the ratio of Mason 2006's Fig. 8 bars for both reactors. The model's whole thermoelectric systems against its Stirlings come to 1.47 and 1.34, against Mason's 1.19 and 1.58, because the model charges the reactor per kWt and a thermoelectric needs four to six times a Stirling's heat.",
    applicability: "Every site · nuclear architecture · thermoelectric",
    defaultUncertainty: 0.3
  },
  powerStrings: {
    sourceUrl: "https://ntrs.nasa.gov/citations/20250000841",
    sourceSection: "Mason, Kaldon, Corbisiero & Rao 2025, Key Design Trades for a Near-term Lunar Fission Surface Power System (NETS 2025), Sec. III, power string number and size",
    validity: "How the plant's conversion is split into strings, each a converter with its own radiator loop and power channel. 4 x 25% is NASA's baseline: no less than 75% of the power after any single failure. 2 x 50% is lighter but loses half the power to a failure; 1 x 100% is Mason 2006's single unit. 4 x 50% and 2 x 100% keep full power after a failure by installing twice the conversion and radiator, and 3 x 50% is Mason 2001's three engines with two needed. Each string carries a fixed mass (mStringBraytonKg or mStringStirlingKg), so fewer strings are lighter, the Brayton's most: Mason 2025 finds two 50% strings save 12% of a 40 kWe Brayton system and 7% of a Stirling. Spare capacity costs the default 1 MWe plant about 17 t. Each reactor has its own strings.",
    applicability: "Every site · nuclear architecture"
  },
  fissionMassBasis: {
    maturity: "DESIGN ASSUMPTION",
    sourceUrl: "https://ntrs.nasa.gov/citations/20250000841",
    sourceSection: "Mason, Kaldon, Corbisiero & Rao 2025, Key Design Trades for a Near-term Lunar Fission Surface Power System (NETS 2025), Table V and Fig. 9",
    validity: "Megawatt-class masses come from Mason 2001's 100 to 500 kWe surface studies, whose reactors gain a strong economy of scale and assume hotter, lighter machines. NASA's 2025 near-term designs of 10 to 100 kWe weigh 55 to 75% more than the same model at 40 to 100 kWe. Near-term masses are whole point designs, so temperatures and string layout change the heat and the shield but not the rest; past 100 kWe a reactor is extrapolated and the case says so. A thermoelectric has no near-term design and keeps the megawatt-class masses.",
    applicability: "Every site · nuclear architecture · Brayton and Stirling"
  },
  nReactors: {
    maturity: "DESIGN ASSUMPTION",
    sourceUrl: "https://ntrs.nasa.gov/citations/20250000841",
    sourceSection: "Mason, Kaldon, Corbisiero & Rao 2025, Key Design Trades for a Near-term Lunar Fission Surface Power System (NETS 2025), Sec. VII and Fig. 9: two 20 kWe systems weigh 119% of one 40 kWe system, four 10 kWe systems 159%",
    rangeRationale: "From one large reactor to the forty that split the default plant into 25 kWe units.",
    validity: "Equal reactors share the load, each with its own shield, converters, control electronics, and cable to the outpost, as NASA compares them. The crew's dose from them adds and falls with the square of distance, so each shield is sized as if the reactor stood closer by the square root of the count (Colozza 2020: 1.15 km for one reactor, 1.99 for three, 2.81 for six). NASA's own comparison leaves that out. One shared trench, spacing between reactors, and staggered delivery are not modelled. A ridge plant's mine keeps a single reactor of its own.",
    applicability: "Every site · nuclear architecture"
  },
  nReactorsSpare: {
    maturity: "DESIGN ASSUMPTION",
    sourceUrl: "https://ntrs.nasa.gov/citations/20250000841",
    sourceSection: "Mason, Kaldon, Corbisiero & Rao 2025, Key Design Trades for a Near-term Lunar Fission Surface Power System (NETS 2025), Sec. VII, redundancy of several smaller systems",
    rangeRationale: "From no spare to four.",
    validity: "Extra reactors of the same size, landed with their own shield and cable and kept off, so they add no dose. One spare keeps the whole load after any one reactor fails. How often reactors fail, and what a switchover takes, are not modelled; the campaign's downtime input does not change.",
    applicability: "Every site · nuclear architecture"
  },
  mNearBraytonKg: {
    maturity: "SIMPLIFIED CORRELATION",
    sourceUrl: "https://ntrs.nasa.gov/citations/20250000841",
    sourceSection: "Mason, Kaldon, Corbisiero & Rao 2025, Key Design Trades for a Near-term Lunar Fission Surface Power System (NETS 2025), Table V, less 20% growth allowance, the shield, and the 1 km cable",
    rangeRationale: "From an advanced unit a quarter of NASA's to one more than twice as heavy.",
    validity: "Reactor, converters, radiators, and power electronics of one Brayton unit that delivers 40 kWe. With its exponent it reproduces NASA's five systems from 10 to 100 kWe within 5%.",
    applicability: "Every site · nuclear architecture · Brayton · near-term masses",
    defaultUncertainty: 0.2
  },
  bNearBrayton: {
    maturity: "SIMPLIFIED CORRELATION",
    sourceUrl: "https://ntrs.nasa.gov/citations/20250000841",
    sourceSection: "Mason, Kaldon, Corbisiero & Rao 2025, Key Design Trades for a Near-term Lunar Fission Surface Power System (NETS 2025), Table V, 10 to 100 kWe",
    rangeRationale: "From a strong economy of scale to none.",
    validity: "How the unit's mass grows with its power. Below 1, a larger reactor is lighter per kilowatt. Fitted between 10 and 100 kWe; NASA sized nothing larger.",
    applicability: "Every site · nuclear architecture · Brayton · near-term masses",
    defaultUncertainty: 0.15
  },
  mNearStirlingKg: {
    maturity: "SIMPLIFIED CORRELATION",
    sourceUrl: "https://ntrs.nasa.gov/citations/20250000841",
    sourceSection: "Mason, Kaldon, Corbisiero & Rao 2025, Key Design Trades for a Near-term Lunar Fission Surface Power System (NETS 2025), Table V, less 20% growth allowance, the shield, and the 1 km cable",
    rangeRationale: "From an advanced unit a quarter of NASA's to one more than twice as heavy.",
    validity: "Reactor, converters, radiators, and power electronics of one Stirling unit that delivers 40 kWe. With its exponent it reproduces NASA's five systems from 10 to 100 kWe within 4%.",
    applicability: "Every site · nuclear architecture · Stirling · near-term masses",
    defaultUncertainty: 0.2
  },
  bNearStirling: {
    maturity: "SIMPLIFIED CORRELATION",
    sourceUrl: "https://ntrs.nasa.gov/citations/20250000841",
    sourceSection: "Mason, Kaldon, Corbisiero & Rao 2025, Key Design Trades for a Near-term Lunar Fission Surface Power System (NETS 2025), Table V, 10 to 100 kWe",
    rangeRationale: "From a strong economy of scale to none.",
    validity: "How the unit's mass grows with its power. Below 1, a larger reactor is lighter per kilowatt. Fitted between 10 and 100 kWe; NASA sized nothing larger.",
    applicability: "Every site · nuclear architecture · Stirling · near-term masses",
    defaultUncertainty: 0.15
  },
  mStringBraytonKg: {
    maturity: "SIMPLIFIED CORRELATION",
    sourceSection: "Mason, Kaldon, Corbisiero & Rao 2025, Key Design Trades for a Near-term Lunar Fission Surface Power System (NETS 2025), Sec. III, power string number and size",
    rangeRationale: "From no fixed mass, a converter that scales down freely, to 2 t a string.",
    validity: "The mass each Brayton string carries whatever its power: turbomachinery, recuperator and gas loop that do not shrink in proportion, and the string's radiator loop and power channel. Fitted so two 50% strings save Mason 2025's 12% against four 25% strings at its 40 kWe GC-Brayton design point, run at Mason's own 46.7 kWe gross from 230 kWt; not fitted, the same mass gives 4 x 50% and 2 x 100% +21% and +9%, against Mason's +18% and +7%. Four strings add 1.03 t to the default plant. With the Stirling's lighter strings it makes a Stirling lighter below 116 kWe, against Mason 2025's 90 kWe: the model's Stirling radiator, with no heat-pipe drop, is smaller than Mason's.",
    applicability: "Every site · nuclear architecture · Brayton",
    defaultUncertainty: 0.4
  },
  mStringStirlingKg: {
    maturity: "SIMPLIFIED CORRELATION",
    sourceSection: "Mason, Kaldon, Corbisiero & Rao 2025, Key Design Trades for a Near-term Lunar Fission Surface Power System (NETS 2025), Sec. III, power string number and size",
    rangeRationale: "From no fixed mass to 2 t a string.",
    validity: "The mass each Stirling string carries whatever its power: convertor housings and controllers that do not shrink in proportion, and the string's radiator loop and power channel. Fitted so two 50% strings save Mason 2025's 7% against four 25% strings at its 40 kWe HP-Stirling design point, run at Mason's own 50.4 kWe gross from 175 kWt; not fitted, 4 x 50% and 2 x 100% land at +31% and +24%, against Mason's +30% and +23%. A thermoelectric carries no string mass: its couples scale down without one. Lighter than a Brayton string, since free-piston convertors scale down better than turbomachinery.",
    applicability: "Every site · nuclear architecture · Stirling",
    defaultUncertainty: 0.4
  },
  kConversionStirlingKgPerKwe: {
    rangeRationale: "From advanced convertors to small heavy units; NASA FSP's Stirling design carries 22.6 kg/kW of conversion and power management.",
    validity: "Stirling convertors, power conditioning, and distribution per kW of electrical output, quoted at QscaleRefKwt and scaled by bStirlingScale. Set so the model's Stirling marginal mass from 100 to 500 kWe is Mason 2001's 36.2 kg/kWe at Mason 2006's 1,050/500 K Stirling design point; with the converters' radiators, charged on their own since v0.41, it comes 9% under FSP's own mass per gross kWe, since v0.42 also charges the radiator's pumps and ducts apart.",
    applicability: "Every site · nuclear architecture · Stirling",
    defaultUncertainty: 0.3
  },
  bStirlingScale: {
    maturity: "SIMPLIFIED CORRELATION",
    rangeRationale: "1 is modular convertors with no economy of scale; 0.6 a strong one.",
    validity: "Stirling conversion mass grows as reactor heat to this power. NASA's spacecraft Stirling systems at 0.1, 1 and 10 MWe fit a fixed 1.0 t plus mass growing as power^0.996 (Mason 2001, Table 4): convertors are added, not enlarged. The reactor still scales by bFissionScale.",
    applicability: "Every site · nuclear architecture · Stirling",
    defaultUncertainty: 0.03
  },
  ilmFeed: {
    validity: "Mare soil is scooped, sized, and separated; high-Ti basalt is mined from a layer under the soil, then crushed, ground, and separated. Both follow Eagle Engineering's 1988 designs, and only the chosen feed's inputs act.",
    applicability: "Equatorial site · ilmenite reduction"
  },
  fIlmBasalt: {
    rangeRationale: "From ilmenite-poor basalts near 5 wt% to the richest Apollo 11 and 17 high-Ti basalts near 45 wt%. Eagle used 25 vol%, about 33 wt%.",
    validity: "A property of the deposit, not a design lever. Feeding unseparated basalt becomes worthwhile as the grade rises, as Eagle noted.",
    applicability: "Equatorial site · ilmenite reduction · basalt feed",
    defaultUncertainty: 0.3
  },
  fIlmLiberated: {
    rangeRationale: "From coarse grinding that frees few grains to fine grinding that frees nearly all. Eagle's 64.7% is its own crushing-circuit estimate, not a measurement.",
    validity: "Share of the basalt's ilmenite that leaves the mill as clean grains the magnetic separator can catch; it multiplies the separator's recovery. Grinding finer frees more but feeds more fines out of the reactor window, which this input does not couple.",
    applicability: "Equatorial site · ilmenite reduction · basalt feed",
    defaultUncertainty: 0.2
  },
  fBasaltSized: {
    rangeRationale: "From a mill that makes many fines to a circuit tuned to the reactor window. Eagle's 56.9% follows its grinding flowsheet.",
    validity: "Share of the ground basalt inside the reactor's 0.045–0.5 mm window. Fines below it are lost with their ilmenite.",
    applicability: "Equatorial site · ilmenite reduction · basalt feed",
    defaultUncertainty: 0.2
  },
  fBasaltInMined: {
    rangeRationale: "From a thin, broken flow mixed with regolith to a clean basalt face. Eagle's 47.5% is its own estimate for a mare flow under a few metres of soil.",
    validity: "The rest of the mined layer, soil and oversize, is moved and rejected. No surveyed basalt deposit stands behind the number.",
    applicability: "Equatorial site · ilmenite reduction · basalt feed",
    defaultUncertainty: 0.3
  },
  basaltOverburdenRatio: {
    rangeRationale: "From basalt exposed at the surface to a layer under four times its depth of soil. Eagle stripped 1.1 kg per kg of layer mined.",
    validity: "Stripped at the shared mining energy and fleet mass, as Eagle's mining power implies. Strip timing is not modelled: the overburden is moved at a steady rate with the layer.",
    applicability: "Equatorial site · ilmenite reduction · basalt feed",
    defaultUncertainty: 0.5
  },
  eIlmComminution: {
    rangeRationale: "From about Bond's-law grinding alone (roughly 70 kJ/kg for basalt to the reactor window) to more than twice Eagle's whole circuit.",
    validity: "Eagle's crushing, grinding, screening, and separation power per kg of basalt fed. A Bond's-law estimate covers less than half, so the remainder is conveying, screening, and separation.",
    applicability: "Equatorial site · ilmenite reduction · basalt feed",
    defaultUncertainty: 0.3
  },
  kIlmComminutionMass: {
    rangeRationale: "From a light terrestrial-derived circuit to several times Eagle's estimate.",
    validity: "Crushers, mills, screens, separators, and conveyors per kg/day of basalt fed, from Eagle's design; scaled linearly, with no economy of scale.",
    applicability: "Equatorial site · ilmenite reduction · basalt feed",
    defaultUncertainty: 0.4
  },
  kIlmGasLoopMass: {
    validity: "Heater, cyclones, hoppers, gas handling, piping, and radiators, scaled with oxygen output. The fluidized bed is sized separately from its hold-up, and the electrolyzer, liquefier, and tanks from their own flows. Derived from one design.",
    defaultUncertainty: 0.3
  },
  kIlmBedMass: {
    rangeRationale: "From a thin-walled vessel to several times Eagle's refractory-lined, 10 atm design.",
    validity: "Vessel, refractory lining, and insulation per kg of solids held. Calibrated to Eagle's no-separation trade, which charged the whole increase to a wider, heavier reactor; scaling is linear, with no economy of scale.",
    defaultUncertainty: 0.4
  },
  kLiquefierLox: {
    rangeRationale: "No liquefaction hardware up to several times the NASA case's cryocooler-based O2 liquefier.",
    validity: "Derived from one small design (60 kg/day O2) and scaled linearly; applies to stored liquid-oxygen product only.",
    applicability: "Every site · liquid-oxygen product",
    defaultUncertainty: 0.3
  },
  kLiquefierLh2: {
    rangeRationale: "No liquefaction hardware up to about 2.5× the NASA case's cryocooler-based H2 liquefier, its largest single mass item.",
    validity: "Derived from one small design (7.5 kg/day H2) and scaled linearly, which is conservative for large plants; applies to stored liquid-hydrogen product only.",
    applicability: "Every site · liquid-hydrogen product",
    defaultUncertainty: 0.4
  },
  kLiquefierCh4: {
    rangeRationale: "No liquefaction hardware up to several times the methane liquefier in NASA's 2017 Mars plant.",
    validity: "Derived from one Mars design (14.5 kg/day of methane) with its margins and scaled linearly; applies to stored liquid-methane product, made only by the Sabatier loop.",
    applicability: "Polar site · Sabatier loop · liquid-methane product",
    defaultUncertainty: 0.5
  },
  secCondLox: {
    rangeRationale: "From an efficient large liquefier to a small, poorly integrated one.",
    validity: "Derived from NASA's cryocooler-based O2 liquefier with its 20% power margin removed; earlier versions used an uncited 2.2 kWh/kg.",
    applicability: "Every site · liquid-oxygen product",
    defaultUncertainty: 0.2
  },
  secCondLh2: {
    rangeRationale: "From large terrestrial liquefiers (about 10–12 kWh/kg) to small cryocooler-based units like NASA's polar design (about 54 kWh/kg).",
    validity: "Derived from a 7.5 kg/day design, so it is pessimistic for large plants. Earlier versions used an uncited 12 kWh/kg, a large-terrestrial-plant figure.",
    applicability: "Every site · liquid-hydrogen product",
    defaultUncertainty: 0.3
  },
  landingsPerYear: {
    rangeRationale: "From one landing every two years to monthly cargo service; the source assumes a launch every 120 days.",
    validity: "Landings arrive evenly from day 0, each carrying up to one lander capacity of plant. Matters only when the plant needs more than one lander. No launch failures or schedule slips.",
    applicability: "Every site · deployment campaign",
    defaultUncertainty: 0.3
  },
  stripAheadDays: {
    rangeRationale: "From mining as soon as the face is exposed to two years of cover stripped first. NASA's polar case strips its whole 223-day pit before any ice is delivered; Eagle begins stripping during plant set-up and keeps going alongside mining. The 30-day default is a month of working face.",
    validity: "The whole fleet strips this much cover before the first ore, alongside commissioning: production waits for whichever takes longer. After that, stripping runs at a steady rate with mining. Ramp building and a separate overburden haul route are not modelled.",
    applicability: "Polar pit mine, and an ilmenite plant mining basalt under its soil",
    defaultUncertainty: 0.5
  },
  commissioningDays: {
    rangeRationale: "Immediate start to a full year of checkout. NASA's polar case study assumes 48 hours; the 30-day default allows for a first-of-a-kind plant.",
    validity: "One block of time after the last landing with no output, run alongside the fleet's initial overburden strip; production starts when both are done. A plant built in production trains commissions each one this way as it lands.",
    applicability: "Every site · deployment campaign",
    defaultUncertainty: 0.5
  },
  nPlantTrains: {
    maturity: "DESIGN ASSUMPTION",
    rangeRationale: "One undivided plant, which waits for its last lander, up to twelve equal trains. NASA's 2019 concept uses two self-contained modules on one power system and one liquefier.",
    validity: "Whole trains, rounded down. The digging fleet, a fission power system, a ridge plant's supply to its mine, and landing pads land first, because every train needs them. Splitting a plant adds no mass here, and a train runs as efficiently as the whole plant would. Changes nothing when the plant fits on one lander, or when the last lander completes every train.",
    applicability: "Every site · plants that need more than one lander, or a long overburden strip",
    defaultUncertainty: 0
  },
  deliveryLander: {
    maturity: "DESIGN ASSUMPTION",
    validity: "Launch vehicles stop in the staging orbit, taking the landing's delta-v off the same stage, and a reusable lander brings cargo down on the plant's propellant. It hauls spares first, then each plant landing after the first product, as far as product made since the last one allows. Without a demand it is sent from Earth once and needs spares; with one, it uses only product the sorties leave over. No boil-off, reserves, wear-out, or wait in orbit.",
    applicability: "Oxygen or propellant plants · cargo landed after the first product"
  },
  plantAvailability: {
    rangeRationale: "Half to full uptime after commissioning.",
    validity: "A constant average derate on output for unplanned downtime. Separate from night-time power storage, which plant sizing already covers.",
    applicability: "Every site · operations campaign",
    defaultUncertainty: 0.1
  },
  sparesFracPerYear: {
    rangeRationale: "No resupply up to 30% of plant mass each year; published ISRU logistics studies use 5% and 10%.",
    validity: "Spares ride as a mass share of other cargo at the lander's LEO cost per landed kg. A refuelled delivery lander lands them for less, and needs spares of its own. They do not add capacity or wear out on a schedule.",
    applicability: "Every site · operations campaign",
    defaultUncertainty: 0.5
  },
  sortiesPerYear: {
    rangeRationale: "From a sortie every two years to weekly service; the source campaign flies one crewed mission a year.",
    validity: "Sorties are evenly spaced and each loads its whole propellant on the surface. No missed sorties, vehicle boil-off, or reserves.",
    applicability: "Oxygen or propellant plants · refuelling demand",
    defaultUncertainty: 0.5
  },
  MdryReusable: {
    rangeRationale: "From a small cargo hopper to a large crewed lander; the default is the source's ACES-based stage, and Lockheed Martin's 2018 crewed concept is about 22 t.",
    validity: "Constant over the campaign; the same vehicle flies every sortie.",
    applicability: "Oxygen or propellant plants · refuelling demand or delivery lander",
    defaultUncertainty: 0.2
  },
  MtankReusable: {
    rangeRationale: "Small hopper to large tanker capacity around the source's 68 t ACES-based stage.",
    validity: "Only checked: a sortie that needs more raises a caution, and the demand is computed as if it fit.",
    applicability: "Oxygen or propellant plants · refuelling demand or delivery lander",
    defaultUncertainty: 0.1
  },
  depotLoadKg: {
    maturity: "DESIGN ASSUMPTION",
    sourceUrl: "https://ntrs.nasa.gov/citations/20200002038",
    sourceSection: "Borowski, Ryan, McCurdy & Sauls 2020, Commercial and Human Settlement of the Moon and Cislunar Space, lunar-oxygen supply chain",
    rangeRationale: "From a small tanker to four times the study's 25 t.",
    validity: "A bigger load spreads the tanker's own dry mass, so each kilogram made is worth more. The tanker's dry mass stays its own input, and does not grow with the load.",
    applicability: "Orbiting depot"
  },
  fDepotTank: {
    maturity: "DESIGN ASSUMPTION",
    sourceUrl: "https://ntrs.nasa.gov/citations/20200002038",
    sourceSection: "Borowski, Ryan, McCurdy & Sauls 2020, Commercial and Human Settlement of the Moon and Cislunar Space, lunar-oxygen supply chain",
    rangeRationale: "The study's tank is 5 t for about 25 t of oxygen; hydrogen would need a larger one.",
    validity: "The tank goes up full and comes back empty on every flight.",
    applicability: "Orbiting depot"
  },
  depotFlightsPerTanker: {
    maturity: "DESIGN ASSUMPTION",
    sourceUrl: "https://ntrs.nasa.gov/citations/20200002038",
    sourceSection: "Borowski, Ryan, McCurdy & Sauls 2020, Commercial and Human Settlement of the Moon and Cislunar Space, lunar-oxygen supply chain",
    validity: "Sets how many tankers the plant's output needs, and so what is sent from Earth. It does not limit what is sold.",
    applicability: "Orbiting depot"
  },
  fDepotLoss: {
    maturity: "DESIGN ASSUMPTION",
    sourceUrl: "https://ntrs.nasa.gov/citations/20160012100",
    sourceSection: "Perrin & Casler 2016, Architecture Study for a Fuel Depot Supplied from Lunar Assets, boil-off and chilldown losses",
    rangeRationale: "The study's boil-off is 0.5 to 1.5% of the propellant shipped, with 60 layers of insulation. The top of the range covers poor insulation or long waits.",
    validity: "Taken once per flight. Losses while the propellant waits in the depot are not modelled.",
    applicability: "Orbiting depot"
  },
  landerFuel: {
    maturity: "DESIGN ASSUMPTION",
    sourceUrl: "https://ntrs.nasa.gov/citations/20160006401",
    sourceSection: "Polsgrove, Thomas, Sutherlin, Stephens & Rucker 2015, Mars Ascent Vehicle Design for Human Exploration (AIAA 2015-4416), main propulsion system",
    validity: "Sets the engine's specific impulse and mixture ratio; the lander's dry mass and tank capacity stay the same inputs, though methane's denser tanks would weigh less. A soil plant makes only oxygen, so either fuel comes from Earth, and a methane lander needs about twice as much. At the pole, splitting water makes hydrogen and the Sabatier loop makes methane. The loop's CO2 is landed from Earth, 2.75 kg for each kilogram of methane, so it costs more than landing methane. The payback day credits every kilogram the plant supplies, so a thirstier lander can look better there; compare the propellant still sent from Earth.",
    applicability: "Oxygen or propellant plants · refuelling demand or delivery lander"
  },
  IspMethalox: {
    maturity: "SIMPLIFIED CORRELATION",
    sourceUrl: "https://ntrs.nasa.gov/citations/20160006401",
    sourceSection: "Polsgrove, Thomas, Sutherlin, Stephens & Rucker 2015, Mars Ascent Vehicle Design for Human Exploration (AIAA 2015-4416), main propulsion system",
    rangeRationale: "From pressure-fed methane engines (NASA measured 345 s and expected about 348 s with a full nozzle) up to high-pressure pump-fed ones.",
    validity: "NASA's Mars ascent design takes 360 s from a pump-fed engine that had not been built. Applied to both legs by the ideal rocket equation.",
    applicability: "Methane lander · refuelling demand or delivery lander",
    defaultUncertainty: 0.04
  },
  mixtureRatioMethalox: {
    maturity: "SIMPLIFIED CORRELATION",
    sourceUrl: "https://ntrs.nasa.gov/citations/20160006401",
    sourceSection: "Polsgrove, Thomas, Sutherlin, Stephens & Rucker 2015, Mars Ascent Vehicle Design for Human Exploration (AIAA 2015-4416), main propulsion system",
    rangeRationale: "Fuel-rich to just under the 3.99 that burns methane completely.",
    validity: "Splits a methane lander's load into oxygen and methane. The Sabatier loop makes about 4.2 kg of oxygen per kilogram of methane, so methane runs short first.",
    applicability: "Methane lander · refuelling demand or delivery lander",
    defaultUncertainty: 0.05
  },
  IspReusable: {
    rangeRationale: "Down to 350 s for degraded or heavily throttled engines, up to RL10B-2-class hydrogen engines (about 465 s); the source uses 420 s.",
    validity: "Ideal rocket equation on both legs at this Isp. A methane lander has its own.",
    applicability: "Oxygen or propellant plants · refuelling demand or delivery lander",
    defaultUncertainty: 0.03
  },
  McargoDown: {
    rangeRationale: "Empty return up to 60 t; the source's crewed mission lands 30 t of cabin and equipment.",
    validity: "Cargo is picked up in the staging orbit; delivering it there from Earth is outside the demand's ledger. For a refuelled delivery lander it is the load of each flight, including the hydrogen a soil plant needs from Earth.",
    applicability: "Oxygen or propellant plants · refuelling demand or delivery lander",
    defaultUncertainty: 0.3
  },
  McargoUp: {
    rangeRationale: "Empty climb up to 30 t; the source's crew returns 5 t of cabin and samples.",
    validity: "Carried from the surface to the staging orbit and handed over there.",
    applicability: "Oxygen or propellant plants · refuelling demand",
    defaultUncertainty: 0.3
  },
  dvDescent: {
    rangeRationale: "From low lunar orbit (about 2,050 m/s) through NRHO (about 2,700 m/s) to Constellation's global-access LLO (3,160 m/s).",
    validity: "Covers any orbit transfer and the landing; no losses beyond those already in the figure.",
    applicability: "Oxygen or propellant plants · refuelling demand or delivery lander",
    defaultUncertainty: 0.05
  },
  dvAscent: {
    rangeRationale: "From low lunar orbit (about 1,860 m/s) to NRHO (about 2,700 m/s).",
    validity: "Covers the climb and any orbit transfer; the lander carries the propellant for its return.",
    applicability: "Oxygen or propellant plants · refuelling demand or delivery lander",
    defaultUncertainty: 0.05
  },
  rhoReg: {
    rangeRationale: "Loose-to-compacted lunar bulk-regolith engineering envelope.",
    applicability: "Every site · excavation and feed mass",
    defaultUncertainty: 0.12
  },
  chiIce: {
    rangeRationale: "From the 0.5% that LRO's neutron detector finds near the LCROSS site if the ice is spread evenly through the top metre (Sanin et al. 2017), to about two standard errors above LCROSS.",
    validity: "One impact in one crater: 5.6% with a standard error of 2.9%. The authors warn of patches smaller than 10 km, and that neutron data give about a third as much at the crater scale. ShadowCam finds no widespread surface ice above 20-30% (Li et al. 2026). The model spreads the ice evenly through the mined layer.",
    applicability: "Crater mine · digging, heating, and water captured",
    sourceUrl: "https://doi.org/10.1126/science.1186986",
    sourceSection: "Colaprete et al. 2010 · abstract and Table 2",
    defaultUncertainty: ICE_SPREAD
  },
  Vcell: {
    rangeRationale: "Engineering operating envelope, from just above the oxides' decomposition voltage to the 9-13 V the study's smallest reactors need.",
    validity: "A floor. The current is the melt's only heater, so if this voltage cannot pay for the reaction, the feed's melting, and the shell loss, the cell runs higher and the case says so. Above that balance, the extra heat is shed as loss. Which oxides decompose is judged at this voltage.",
    applicability: "Molten-regolith plants (Equatorial, Moon Base) · electrolysis",
    defaultUncertainty: 0.08
  },
  soilType: {
    maturity: "LITERATURE-DERIVED",
    sourceUrl: "https://dspace.mit.edu/handle/1721.1/98589",
    sourceSection: "Schreiner 2015, MIT S.M. thesis, Figures 2-2, 2-21 and 3-11, Tables 2.2 and 2.5",
    validity: "Average compositions of Apollo and Luna soils, not a sample from any site here. Nobody has sampled the polar ridges; Chandrayaan-3 measured highland soil at 69 degrees south with 26% alumina against 25% here. Yield and current efficiency by temperature are the study's model, not test data. The highland melt's viscosity is a terrestrial anorthosite's, at the thick end.",
    applicability: "Molten-regolith plants (Equatorial, Moon Base) · oxides, melting heat, yield, efficiency, shell loss"
  },
  etaCurrent: {
    rangeRationale: "Around the study's 0.59 to 0.72 for low-titanium mare melts between 1,850 and 2,200 K.",
    validity: "Quoted for low-titanium mare at 2,200 K. Named soils scale from it and follow the melt temperature: highlands reach 82% where this says 72%. Hand-set soil uses it as it stands. The study builds it from one assumed efficiency per oxide.",
    applicability: "Molten-regolith plants (Equatorial, Moon Base) · electrolysis",
    defaultUncertainty: 0.12
  },
  fExtract: {
    rangeRationale: "Around the study's yields: a third of the oxygen at 1,850 K, up to nine tenths above 2,275 K.",
    validity: "Quoted for low-titanium mare at 2,200 K. Named soils scale from it and follow the melt temperature: highlands give 0.37 kg of oxygen per kilogram there, against mare's 0.26. Hand-set soil takes this share of its own oxygen at any temperature.",
    applicability: "Molten-regolith plants (Equatorial, Moon Base) · electrolysis",
    defaultUncertainty: 0.2
  },
  Tmelt: {
    rangeRationale: "From just above mare soil's melting range to the study's 2,300 K limit.",
    validity: "Bulk uniform temperature. It sets the heat to melt the feed, the reaction, and, for a named soil, the yield and current efficiency, which the study gives from 1,850 to about 2,300 K. The shell loss does not follow it. Nothing has run this hot for long.",
    applicability: "Molten-regolith plants (Equatorial, Moon Base) · thermal/electrolysis",
    defaultUncertainty: 0.05
  },
  kReactorMass: {
    rangeRationale: "A quarter of to about four times the study's value.",
    validity: "The reactor is about 8.4 kg per kg/day; the feed system, hopper, and oxygen separator are the rest. Mass grows with size to the power 0.567, fitted to the study's designs from 1,000 to 10,000 kg a year. A model of a design: no reactor this size has been built.",
    applicability: "Molten-regolith plants (Equatorial, Moon Base) · landed mass",
    defaultUncertainty: 0.3
  },
  mreReactorKgPerDay: {
    maturity: "DESIGN ASSUMPTION",
    rangeRationale: "The study's range: 1,000 to 10,000 kg a year at a 50% duty cycle, per running day.",
    validity: "The plant lands as many whole, equal reactors as its target needs. Bigger reactors lose less heat and weigh less per kilogram of oxygen; the study found one large reactor best at every size it modelled, and does not size any larger. NASA's 2024 test reactor made about 0.07 kg an hour.",
    applicability: "Molten-regolith plants (Equatorial, Moon Base) · reactor count, shell loss, landed mass",
    defaultUncertainty: 0.3
  },
  mreShellLossKw: {
    rangeRationale: "A fifth of to twice the study's value.",
    validity: "Heat radiated from a reactor kept hot inside a frozen shell of its own melt. Smaller reactors lose less in total but more per kilogram, on a curve fitted to the study from 3,000 to 10,000 kg a year. Highland soil loses 16% more at the same size, as the study's highland design does. It does not follow the melt temperature.",
    applicability: "Molten-regolith plants (Equatorial, Moon Base) · cell voltage, power",
    defaultUncertainty: 0.3
  },
  Amu: {
    maturity: "SIMPLIFIED CORRELATION",
    validity: "The published fit has no factor of temperature; this one is matched to it at 1,873 K and reads 18% high at 2,200 K. The measurements stop near 1,870 K, so hotter melts are extrapolated. It only sets the drain check, and only on hand-set soil: named soils carry their own.",
    applicability: "Molten-regolith plants (Equatorial, Moon Base) · melt drain check",
    defaultUncertainty: 0.3
  },
  jOperating: {
    rangeRationale: "Design sweep bounded by low-rate operation and the model's diffusion-limit warning region.",
    validity: "Drives electrode area, ohmic loss, concentration overpotential, and the diffusion-limit warning; bubble coverage and three-dimensional geometry remain unresolved.",
    applicability: "Molten-regolith plants (Equatorial, Moon Base) · voltage-loss and electrode-area operating point",
    defaultUncertainty: 0.15
  },
  mreActivationOverpotentialV: {
    rangeRationale: "Bounded aggregate electrode-kinetics sweep used to expose voltage headroom.",
    validity: "A lumped design assumption, not a fitted Butler-Volmer model or electrode-specific measurement.",
    applicability: "Molten-regolith plants (Equatorial, Moon Base) · voltage-loss decomposition",
    defaultUncertainty: 0.25
  },
  mreAreaSpecificResistanceOhmM2: {
    rangeRationale: "Conceptual electrolyte/electrode area-specific resistance envelope.",
    validity: "Uniform effective resistance; temperature gradients, electrode spacing, contacts, bubbles, and aging are not resolved.",
    applicability: "Molten-regolith plants (Equatorial, Moon Base) · ohmic voltage loss",
    defaultUncertainty: 0.3
  },
  reserveDays: {
    rangeRationale: "Operational reserve from one day through a sixty-day contingency stock.",
    validity: "Constant production and withdrawal; transfer campaigns are not scheduled.",
    applicability: "Every site · cryogenic storage",
    defaultUncertainty: 0.1
  },
  Nmli: {
    rangeRationale: "Sparse-to-high-performance multilayer-insulation construction sweep.",
    validity: "Layer performance is lumped; seams, penetrations, compression, and aging are excluded.",
    applicability: "Every site · cryogenic heat leak",
    defaultUncertainty: 0.15
  },
  Nlaydens: {
    rangeRationale: "Layer-density sweep around the checked-in v0.1 thermal anchors.",
    validity: "The current coefficient is calibrated with an internal layers/mm convention. Published NASA optimization examples report layers/cm; absolute heat leak remains benchmark-pending.",
    applicability: "Every site · storage heat-leak sensitivity",
    defaultUncertainty: 0.25
  },
  ridgeLocation: {
    maturity: "LITERATURE-DERIVED",
    sourceUrl: "https://pgda.gsfc.nasa.gov/products/78",
    sourceSection: "NASA Goddard, High-Resolution LOLA Topography for Lunar South Pole Sites (Barker et al. 2021)",
    validity: "Each named ridge carries its own sunlight: the average share of the Sun's disc seen from a 10 m mast over 18.6 years, and the longest spell with less than half the disc in sight, traced against a skyline from NASA's 5 m and 240 m elevation maps. The 5 m map is laser altimetry sharpened from sunlit photographs (Bertone et al. 2026), except at Shackleton rim. At ground level the same calculation matches NASA's average-visibility map to 3-6 points at 25 random spots per site. Laser and sharpened maps disagree by 0.3-1.2 m around the plant, which moves the average by 0.2 points or less. The spot is chosen for its light, so real ground will tend to do a little worse. Arrays lower than 10 m see far less: 23% rather than 86% at Shackleton rim. Arrays and storage are sized to ride out the hardest of 18 traced years, hour by hour, at full load. Light is kept in steps of a fifth of full sun.",
    applicability: "Moon Base solar architecture, storage sizing, and scene terrain"
  },
  mareLocation: {
    maturity: "LITERATURE-DERIVED",
    sourceUrl: "https://trace.tennessee.edu/utk_gradthes/11075",
    sourceSection: "Chambers 1995, Part 3 Table 1: ilmenite in Apollo mare soils by X-ray imaging",
    validity: "Each place has its own terrain from LROC stereo photographs, its returned soil's ilmenite and titanium class, and its longest night, traced for 18.6 years from a 10 m mast. Ilmenite was measured in one to four soils per landing, in 0.09-0.15 mm grains, and varies from 9 to 18% at Apollo 17 alone. The plant stands 2-5 km from where those soils were scooped. The orbital titanium map, which cannot see below 2%, is a check and feeds no number. Ground temperatures stay on the equatorial inputs, though Apollo 15 and 17 are 20-26 degrees north.",
    applicability: "Equatorial soil, ilmenite grade, night storage, and scene terrain"
  },
  polarIlluminationFraction: {
    rangeRationale: "Site-profile envelope rather than a lunar-global constant.",
    validity: "Default reflects a Shackleton-rim study case; mission design requires a location and height-specific illumination trace.",
    applicability: "Polar, and a Moon Base with sunlight set by hand · solar architecture and storage sizing",
    defaultUncertainty: 0.15
  },
  polarLongestShadowHours: {
    rangeRationale: "One-hour favorable access through a full equatorial half-cycle.",
    validity: "One average light and dark cycle, which understates what a real winter's run of shadows needs. Default is a Shackleton-rim study value. NASA reported 62 h for a different favorable reduced-DEM site.",
    applicability: "Polar, and a Moon Base with sunlight set by hand · storage sizing and time-domain display",
    defaultUncertainty: 0.2
  },
  polarProfileMode: {
    validity: "Imported profiles are deterministic user inputs, not validated site ephemerides.",
    applicability: "Polar solar, receiver, storage, thermal display, and time-domain simulation"
  },
  etaCell: {
    rangeRationale: "Commercial-to-advanced photovoltaic conversion-efficiency design envelope.",
    validity: "Uniform array temperature and illumination; dust and pointing are represented separately or omitted.",
    applicability: "Every site · solar architecture",
    defaultUncertainty: 0.08
  },
  kReactorKgPerKwt: {
    rangeRationale: "From an advanced megawatt-class reactor to past NASA's 40 kWe design, whose 913 kg reactor makes 175 kWt (5.2 kg/kWt).",
    validity: "Reactor, reflectors, control drums, and primary heat transport, charged on the heat the reactor makes: electrical output over conversion efficiency. A less efficient cycle needs a bigger reactor. Since v0.19 the reactor and conversion terms, with the radiator, add to NASA's 29.25 kg/kWe marginal mass for 100–500 kWe surface Brayton systems (Mason 2001), split as NASA FSP's reactor is to its conversion and power management. Since v0.21 the shield's growth over that span is part of the 29.25, so the reactor and conversion carry less. Since v0.22 it is the specific mass at QscaleRefKwt (1 MWt), and scales with size by bFissionScale.",
    applicability: "Every site · nuclear architecture",
    defaultUncertainty: 0.3
  },
  kConversionKgPerKwe: {
    rangeRationale: "From advanced megawatt-class conversion to past NASA's 40 kWe design, whose Stirling converters and power management come to 22.6 kg/kW.",
    validity: "Power conversion, power conditioning, and distribution per kW of electrical output, scaled linearly; packaging, redundancy, and minimum unit size are not resolved. Since v0.19 the default is half of NASA's 29.25 kg/kWe surface marginal mass after the radiator (Mason 2001), in FSP's split; since v0.21 also after the shield's growth with power. Since v0.22 it is quoted at QscaleRefKwt (1 MWt) and scales with size by bFissionScale.",
    applicability: "Every site · nuclear architecture",
    defaultUncertainty: 0.3
  },
  Tsource: {
    rangeRationale: "From a stainless-steel reactor's 850–900 K to advanced refractory designs near 1,600 K; NASA's lunar Brayton study used 900 K and 1,150 K reactors.",
    validity: "The converter hot end. The default is Mason 2006's refractory-reactor direct Brayton for a 50 kWe lunar system. NASA's Stirling designs run 850-1,050 K: superalloy heater heads, so a Stirling above 1,050 K raises a caution.",
    applicability: "Every site · nuclear architecture",
    defaultUncertainty: 0.05
  },
  Tsink: {
    rangeRationale: "From a cold radiator near 300 K to 900 K; NASA's lunar studies put the Brayton cold end at 380–400 K and Stirling at 415–460 K.",
    validity: "The converter cold end: the Brayton compressor inlet, or the Stirling cold end. The default is Mason 2006's minimum-mass Brayton design point, 400 K. Since v0.20 the Brayton cycle loses efficiency as its cold end warms; since v0.24, at its best pressure ratio, the model's own lightest radiator ran near 414 K, and since v0.42 near 374 K, though 400 K costs only 1% more; with the default 1,150 K hot end the cycle makes no net work above about 625 K. A Brayton radiator spans the gas cooler, from near the recuperator exit down to just under this temperature; a Stirling radiator still sits at this temperature.",
    applicability: "Every site · nuclear architecture",
    defaultUncertainty: 0.1
  },
  Tenv: {
    sourceUrl: "https://ntrs.nasa.gov/citations/20080013229",
    sourceSection: "Mason, Poston & Qualls 2008, System Concepts for Affordable Fission Surface Power (NASA/TM-2008-215166); Mason 2006 (NASA/TM-2006-214120)",
    rangeRationale: "From deep space to the hot ground of a bad site; NASA's lunar studies use 221 to 318 K for vertical panels.",
    validity: "The one temperature the fission, converter, and other radiators see all month. The default is NASA FSP's equatorial noon with a reflective sheet on the ground. Mason 2006 has 317 K without one, which costs the default plant 6.6 t. At a pole or by night it is lower.",
    applicability: "Every site · radiators",
    defaultUncertainty: 0.1
  },
  epsGasCooler: {
    maturity: "SIMPLIFIED CORRELATION",
    sourceUrl: "https://ntrs.nasa.gov/citations/20050186896",
    sourceSection: "Johnson & Mason 2005, Design and Off-Design Performance of 100 kWe-Class Brayton Power Conversion Systems (NASA/TM-2005-213626), Fig. 1; Barrett 2003 (NASA/TM-2003-212597)",
    rangeRationale: "From a small 80% cooler to a nearly perfect one; two NASA Glenn 100 kWe designs both use 97%.",
    validity: "Sets how far below the compressor inlet the radiator coolant must arrive: 5 K at the default, down to 395 K. A counterflow cooler with the coolant carrying the larger heat capacity flow. Its mass is inside the conversion mass and does not grow with its effectiveness, so raising it looks free here. Brayton only: a Stirling radiator sits at the cold end.",
    applicability: "Every site · nuclear architecture · Brayton",
    defaultUncertainty: 0.02
  },
  crGasCooler: {
    maturity: "SIMPLIFIED CORRELATION",
    sourceUrl: "https://ntrs.nasa.gov/citations/20050186896",
    sourceSection: "Johnson & Mason 2005, Design and Off-Design Performance of 100 kWe-Class Brayton Power Conversion Systems (NASA/TM-2005-213626), Fig. 1",
    rangeRationale: "At 1 the coolant leaves as hot as the gas allows and the radiator is smallest; at 3 three times the flow is pumped and the radiator runs cooler.",
    validity: "Sets how hot the coolant leaves the gas cooler, 521 K at the default. Pump power and pipe size do not change with it here. Brayton only.",
    applicability: "Every site · nuclear architecture · Brayton",
    defaultUncertainty: 0.1
  },
  dTBraytonDerateK: {
    maturity: "SIMPLIFIED CORRELATION",
    sourceUrl: "https://ntrs.nasa.gov/citations/20050186896",
    sourceSection: "Johnson & Mason 2005, Design and Off-Design Performance of 100 kWe-Class Brayton Power Conversion Systems (NASA/TM-2005-213626), turbine inlet temperature sweep",
    rangeRationale: "From converters run at the temperature they were built for to a reactor 300 K cooler.",
    validity: "The converters are built for the hot side temperature and keep their speed, pressure ratio, and gas flow when the reactor runs cooler, to save its fuel cladding for example. Each then makes less power, so the plant lands more of them, with a larger reactor and radiator. At 250 K below, the model gives 28% of the design power from 76% of the heat for NASA's 100 kWe design; NASA's own maps give 25% from 70%. The model runs one steady state: it does not follow a plant whose reactor cools with age.",
    applicability: "Every site · nuclear architecture · Brayton",
    defaultUncertainty: 0.5
  },
  etaCompressor: {
    rangeRationale: "From a poor small radial compressor (0.6) to the best large turbomachinery (0.92); NASA's converter design used 84%.",
    validity: "Isentropic efficiency of a single compression stage on an ideal monatomic gas. Windage and bearing losses are in the alternator term.",
    applicability: "Every site · nuclear architecture",
    defaultUncertainty: 0.03
  },
  etaTurbine: {
    rangeRationale: "From a poor small radial turbine (0.6) to the best large turbomachinery (0.95); NASA's converter design used 87%.",
    validity: "Isentropic efficiency of a single expansion stage on an ideal monatomic gas.",
    applicability: "Every site · nuclear architecture",
    defaultUncertainty: 0.03
  },
  epsRecuperator: {
    rangeRationale: "From no recuperator to 0.98; NASA's converter design used 90%, and space Brayton designs reach about 95% at a mass cost.",
    validity: "Fraction of the turbine exhaust's available heat returned to the compressor exit. The recuperator's own mass is not charged separately: it sits in the conversion mass per kW.",
    applicability: "Every site · nuclear architecture",
    defaultUncertainty: 0.05
  },
  fPressureLoss: {
    maturity: "SIMPLIFIED CORRELATION",
    rangeRationale: "From a lossless loop to 20% of compressor exit pressure lost in ducts and heat exchangers.",
    validity: "Fitted, not sourced: 5.15% makes Fuller 2010's components, at the cycle's best pressure ratio (1.87 here), give Mason 2006's 26.3% at 1,150/400 K. Unfitted, the same cycle gives 16.6% at Mason's 900/380 K point against its 15.6%. Since v0.24 the pressure ratio is not an input: the model takes the one that maximizes efficiency at each pair of temperatures, so it is the best converter these components make, not Fuller's 2:1 design.",
    applicability: "Every site · nuclear architecture",
    defaultUncertainty: 0.3
  },
  etaAlternator: {
    rangeRationale: "From 80% to 99% of shaft power delivered as conditioned electricity.",
    validity: "Alternator efficiency times power conditioning: NASA's converter design's 98% generator and 95% power conversion. Bearing and windage losses are lumped in.",
    applicability: "Every site · nuclear architecture",
    defaultUncertainty: 0.02
  },
  MshieldKg: {
    rangeRationale: "From a reactor buried in regolith to a fully earth-delivered crew-rated shield; NASA finds on-board shielding about four times the excavation shield's mass.",
    validity: "The shield's mass at its reference reactor heat (QshieldRefKwt) with the outpost 1 km away. Since v0.21 it grows with power above that heat (nShield); since v0.25 it shrinks as the outpost moves away (nShieldDistance). The default is NASA's current FSP design: a 1,370 kg directional tungsten, boron carbide, and lithium hydride shield for a 175 kWt reactor, under 5 rem/yr at a habitat boundary 1 km away (Mason 2025). Until v0.24 it was FSP 2008's 1,676 kg shield buried in regolith for 100 m; burial is not modelled.",
    applicability: "Every site · nuclear architecture",
    defaultUncertainty: 0.3
  },
  MshieldBuriedKg: {
    rangeRationale: "From a light plug shield over a deep hole to a heavily shielded converter deck; FSP 2008's 1.2 m boron carbide plug weighs 1,676 kg.",
    validity: "The shield's mass for a buried reactor at its reference heat (QshieldRefKwt), grown with power by nShield. The default is NASA FSP 2008's 1,676 kg boron carbide and stainless plug shield for its 175 kWt emplaced reactor: the regolith limits the dose to under 5 rem/yr at 100 m in every direction, and the plug keeps the Stirling converters under 2 Mrad. It is sized by the converters' dose, not the outpost's, so it does not change with separation. Older NASA studies put an on-board shield at about four times an excavation shield (Mason 2006); the model's surface shield is Mason 2025's lighter directional design, 1,370 kg at 1 km.",
    applicability: "Every site · nuclear architecture · buried",
    defaultUncertainty: 0.3
  },
  MshieldTerrainKg: {
    maturity: "SIMPLIFIED CORRELATION",
    sourceUrl: "https://ntrs.nasa.gov/citations/20250000841",
    sourceSection: "Mason, Kaldon, Corbisiero & Rao 2025, Key Design Trades for a Near-term Lunar Fission Surface Power System (NETS 2025), Sec. VII and Fig. 10; Levinsky et al. 2026, Impact of Terrain on Doses for Fission Surface Power (NETS 2026), Table II",
    rangeRationale: "From a bare gamma shield in front of the converters to a full crew-rated surface shield.",
    validity: "The Earth-delivered shield of a reactor hidden behind a hill or in a depression, at its reference heat (QshieldRefKwt). It protects the plant's own converters and power electronics; the ground protects the crew. NASA's Monte Carlo runs put the dose 1 km away from an unshielded reactor in a 3 m depression at 0.096 rem/yr, against a 5 rem/yr limit. No source gives a shield for this case, so the default is the lightest one NASA's current design uses, 700 kg at 2 km, which still protects its converters. Closer than the plant's clear distance (139 m at 175 kWt, growing with the square root of reactor heat) the shield grows as a surface one does. One geometry was run, with the reactor's power unstated; anyone who walks or lands within sight of the reactor is not protected.",
    applicability: "Every site · nuclear architecture · behind terrain",
    defaultUncertainty: 0.4
  },
  MshieldBermKg: {
    sourceUrl: "https://ntrs.nasa.gov/citations/20100033102",
    sourceSection: "Fission Surface Power Team 2010, Fission Surface Power System Initial Concept Definition (NASA/TM-2010-216772), Sec. 2.3 and Fig. 2-4, case B",
    rangeRationale: "From a thin equipment shield behind a tall berm to an almost self-shielded reactor.",
    validity: "The Earth-delivered shield of a reactor inside a regolith berm, at its reference heat (QshieldRefKwt) and 200 m from the outpost. NASA's 2010 study gives 2,660 kg bermed at 200 m and 2,080 kg buried at 100 m for the same 186 kWt reactor and dose; the model applies that 1.279 ratio to its own buried shield, so the two sitings compare like for like. The study finds the equipment above the reactor, not the crew, sets most of this mass, so moving the outpost past 200 m saves nothing; closer than 200 m it grows as a surface shield does (nShieldDistance).",
    applicability: "Every site · nuclear architecture · berm",
    defaultUncertainty: 0.3
  },
  hReactorBermM: {
    sourceUrl: "https://ntrs.nasa.gov/citations/20100033102",
    sourceSection: "Fission Surface Power Team 2010, Fission Surface Power System Initial Concept Definition (NASA/TM-2010-216772), Sec. 2.3 and Fig. 2-4, case B",
    rangeRationale: "From a low ridge to 5 m; NASA's layout is 2 m, the height that hides its reactor from the outpost.",
    validity: "Sets only the regolith the fleet heaps up: a ring half-round in section, as NASA draws it, at the 1.4 g/cm3 of a compacted berm (Gelino et al. 2026). No source gives the dose against berm height, so a taller or lower berm does not change the shield. The energy to raise it is not charged.",
    applicability: "Every site · nuclear architecture · berm",
    defaultUncertainty: 0.25
  },
  rReactorBermM: {
    sourceUrl: "https://ntrs.nasa.gov/citations/20100033102",
    sourceSection: "Fission Surface Power Team 2010, Fission Surface Power System Initial Concept Definition (NASA/TM-2010-216772), Sec. 2.3 and Fig. 2-4, case B",
    rangeRationale: "From a berm tight around the reactor to one that clears a wide radiator.",
    validity: "Radius of the ring to its crest. The study gives no number; 10 m is measured from its Figure 2-4 at the drawn 2 m height. The ring clears the converters and radiator, so it does not grow with reactor heat in the model. The regolith to move is proportional to it: 553 t at the defaults, against 63 t for the default plant's buried reactor.",
    applicability: "Every site · nuclear architecture · berm",
    defaultUncertainty: 0.3
  },
  nShieldDistance: {
    maturity: "SIMPLIFIED CORRELATION",
    rangeRationale: "0 is a shield that ignores distance; 2 is inverse-square dose with a fixed shadow, an upper bound since attenuation is exponential in thickness.",
    validity: "Shield mass goes as (1 km / separation) to this power. The default 0.97 is fitted to Mason 2025's shields for one 175 kWt reactor: about 2,700 kg at 0.5 km, 1,370 kg at 1 km, and 700 kg at 2 km. Much of that is the shadow the shield must cast over a 1 km wide outpost: its included angle narrows from 52 to 36 to 22 degrees. It is applied at every reactor power, on top of nShield. At the reference 1 km separation the factor is 1 whatever the exponent, so it has no effect until the separation moves.",
    applicability: "Every site · nuclear architecture",
    defaultUncertainty: 0.15
  },
  dSeparationKm: {
    rangeRationale: "From 100 m, Mason 2001's optimized separation for a 500 kWe low-voltage system, to 5 km, past the lunar horizon at 2.4 km that NASA notes a 3 km separation clears.",
    validity: "How far the outpost sits from the reactor, and the length of the cable between them. Closer needs a heavier shield; farther needs more cable and loses more power in it. The default is NASA FSP's 1 km (Mason 2025). The model's lightest separation falls with plant size: about 1.85 km for a 40 kWe system (Mason finds about 1.8 km), about 1.55 km for the default 1 MWe plant on its AC line, and about 0.85 km at 10 t/day, since the cable's conductor grows with power once its voltage reaches VCableMaxV. A buried reactor's shield does not depend on separation, so its lightest separation is the 100 m minimum.",
    applicability: "Every site · nuclear architecture",
    defaultUncertainty: 0.3
  },
  hOutpostM: {
    maturity: "DESIGN ASSUMPTION",
    sourceUrl: "https://ntrs.nasa.gov/citations/20220002315",
    sourceSection: "Barth & Pike 2022, Lunar Power Transmission for Fission Surface Power (NETS 2022), Sec. I, introduction: the 2.4 km lunar horizon",
    rangeRationale: "From the ground to 20 m, a mast or a habitat roof that must not see the reactor.",
    validity: "Sets only the line-of-sight horizon: sqrt(2 R h) for the outpost plus the same for the reactor's core, over a smooth Moon of 1,737.4 km radius. The default 1.7 m, a standing crew member's eyes, reproduces Barth & Pike's 2.4 km lunar horizon. Beyond the horizon the plant notes that terrain blocks direct radiation, but a surface siting's shield is still charged in full; the behind-terrain siting credits the ground. Real topography can put the horizon nearer or farther. No mass depends on it.",
    applicability: "Every site · nuclear architecture",
    defaultUncertainty: 0.5
  },
  hReactorM: {
    maturity: "DESIGN ASSUMPTION",
    sourceUrl: "https://ntrs.nasa.gov/citations/20220002315",
    sourceSection: "Barth & Pike 2022, Lunar Power Transmission for Fission Surface Power (NETS 2022), Sec. I, introduction: the 2.4 km lunar horizon",
    rangeRationale: "From a core at the surface to 10 m, a reactor left high on its lander.",
    validity: "Sets only the line-of-sight horizon, which a raised core pushes out: at 4 m it is 6.2 km rather than 2.4 km. The default 0 m is Barth & Pike's reading, a reactor at the surface. A buried reactor's core sits below the surface whatever this says, so the rail hides it under buried. No mass depends on it; a surface shield is sized for line of sight either way.",
    applicability: "Every site · nuclear architecture · surface",
    defaultUncertainty: 0
  },
  kCableKgPerKm: {
    maturity: "SIMPLIFIED CORRELATION",
    rangeRationale: "From a bare conductor to a heavily armoured, redundant cable; NASA's 40 kWe FSP cable and spool weigh 325 kg for 1 km.",
    validity: "The cable mass beyond what the model designs: data fibre, spool, redundant feeds, and protection. Fitted so the model's 40 kWe cable grows as Mason 2025's user interface pallet does with cable length (670, 872, and 1,250 kg at 0.5, 1, and 2 km: 385 kg/km), less the 146 kg/km of conductor, insulation, and jacket the model designs for 40 kWe delivered through the outpost's converter as Mason's own 3 kVac three-phase cable (since v0.30; v0.28 sized it without the converter, 143 kg/km; v0.27 subtracted a DC line's 74 kg/km). NASA's four redundant 3 kVac feeds use 14 AWG wire, far above what 40 kWe needs.",
    applicability: "Every site · nuclear architecture",
    defaultUncertainty: 0.3
  },
  fCableLossPerKm: {
    maturity: "DESIGN ASSUMPTION",
    rangeRationale: "From 0.2% per km, a heavy conductor, to 5% per km, a light one that wastes power.",
    validity: "The conduction loss per km the cable's aluminium conductor is sized for, at the cable's voltage. A lower loss needs proportionally more conductor; the loss is charged to the fission plant, which sends enough to cover it. The default 1.67% per km is NASA's design choice of 5% at 3 km (Barth & Pike 2022). The optimum trades conductor mass against the fission mass the loss costs, about 25 kg per kW.",
    applicability: "Every site · nuclear architecture",
    defaultUncertainty: 0.3
  },
  VCableMaxV: {
    maturity: "DESIGN ASSUMPTION",
    rangeRationale: "From 1 kV, low-voltage practice, to 30 kV, terrestrial medium-voltage cable; NASA's FSP studies select ±2.8 kV to ±4 kV DC, and 3 to 5 kVac.",
    validity: "The cable runs at the voltage that minimizes its conductor, insulation, and jacket mass for the power it carries: conductor falls as 1/V², FEP insulation at 4.4 kV/mm thickens as V. Below about 50 kW that optimum sits under the cap (±3,969 V for Barth & Pike's 40 kW cable, against their ±4,000 V); a megawatt plant's would be near 18 kV, so the cap sets its voltage. The default 8 kV line to line is Barth & Pike's ±4 kV optimum, the highest NASA's FSP studies select: vacuum-rated high-voltage cable that avoids partial discharge is an open design challenge. The cap applies to the peak voltage to ground, VCableMaxV / 2: a three-phase AC line, the default, runs at up to 4.9 kVrms, Mason 2006's 5,000 Vac cable; a bipolar DC line at up to 8 kV line to line.",
    applicability: "Every site · nuclear architecture",
    defaultUncertainty: 0.5
  },
  etaTransformer: {
    sourceSection: "Mason 2006, A Comparison of Fission Power System Options for Lunar and Mars Surface Applications (NASA/TM-2006-214120), Power Management and Distribution Concept",
    rangeRationale: "From a lossy 90% to an ideal transformer.",
    validity: "One transformer stage. A Brayton alternator's high-frequency three-phase output feeds an AC line through a step-up transformer alone (Mason 2006's 98% boost transformer; Mason 2025's direct coupling to the 3 kVac transformer), and the outpost steps an AC line down through another before the distribution unit. Together with the 98.4% distribution unit the outpost's end is 96.4%, against Mason 2006's 97% Power Distribution Module. A DC line uses no line-frequency transformer, so this has no effect there.",
    applicability: "Every site · nuclear architecture · AC line",
    defaultUncertainty: 0.01
  },
  etaRectifier: {
    rangeRationale: "From 80%, an early-design controller, to an ideal rectifier.",
    validity: "The active rectifier that turns an alternator's AC into a DC link: a Stirling's controller, which also corrects the linear alternator's power factor (Oleson 2022's 92.6%), or a Brayton feeding a DC line, taken at the same efficiency. With one switching stage after it, a Stirling's reactor end is 89%, against a Brayton's 98% on an AC line; Mason 2025 finds 83% against 90% for the whole PMAD. A Brayton on an AC line needs no rectifier, so this has no effect there.",
    applicability: "Every site · nuclear architecture · Stirling or DC line",
    defaultUncertainty: 0.03
  },
  etaDcDcConverter: {
    rangeRationale: "From 80% to an ideal converter.",
    validity: "One switching conversion stage with a transformer: the DC-DC converter that boosts a DC link onto a DC line, or steps a DC line down at the outpost (Oleson 2022's 96.1%, each end), and the inverter that feeds a Stirling's DC link into an AC line, taken at the same efficiency. Barth & Pike note a DC line's converters also need stacked H-bridges built from radiation-tolerant devices limited to about 160 V. A Brayton on an AC line needs no switching stage, so this has no effect there.",
    applicability: "Every site · nuclear architecture · Stirling or DC line",
    defaultUncertainty: 0.03
  },
  etaPowerDistribution: {
    rangeRationale: "From 90% to an ideal distribution unit.",
    validity: "The power distribution unit at the outpost, after the step-down stage (Oleson 2022's 98.4%). Its control power is PControlKw.",
    applicability: "Every site · nuclear architecture",
    defaultUncertainty: 0.01
  },
  PControlKw: {
    sourceUrl: "https://ntrs.nasa.gov/citations/20060011236",
    sourceSection: "Mason 2006, A Comparison of Fission Power System Options for Lunar and Mars Surface Applications (NASA/TM-2006-214120), Power Management and Distribution Concept",
    rangeRationale: "From none to 10 kW, a large plant's switchgear and controls.",
    validity: "Power the outpost's distribution module uses for its own control, made by the reactor on top of the plant's load and shed as heat. Mason's 500 W is for a 50 kWe plant and is held constant here, so it matters only for a pilot: 2.6% of the 10 kg/day plant's load. The solar option is not charged for its own controls.",
    applicability: "Every site · nuclear architecture",
    defaultUncertainty: 0.5
  },
  TConverterK: {
    sourceUrl: "https://ntrs.nasa.gov/citations/20060011236",
    sourceSection: "Mason 2006, A Comparison of Fission Power System Options for Lunar and Mars Surface Applications (NASA/TM-2006-214120), Power Management and Distribution Concept",
    rangeRationale: "From 280 K, near Oleson 2022's 288 to 300 K electronics, to 420 K, past what silicon power electronics tolerate.",
    validity: "The temperature at which the converters' radiators run, far below the reactor's own, so each kilowatt lost in conversion needs about 2.9 m² to shed. The surroundings are Tenv, the same as the main radiator's. Oleson 2022 found no working layout for its electronics radiator at the equator at noon, where the ground is hotter than the electronics; the model's 250 K average hides that.",
    applicability: "Every site · nuclear architecture",
    defaultUncertainty: 0.05
  },
  kConverterRadiatorKgPerM2: {
    sourceUrl: "https://ntrs.nasa.gov/citations/20220012395",
    sourceSection: "Oleson et al. 2022, 40 kW Fission Surface Power System Deployability (NASA/TM-20220012395), Tables 4.14, 4.16, 4.24 and 4.25",
    rangeRationale: "From 0, cooling already inside the conversion mass as before v0.41, to twice NASA's design.",
    validity: "Radiators, heat pipes, and cold plates that keep the converters cool at both ends of the cable, per m² of radiating area, before growth. Heavier than the main radiator's 3.9 kg/m² because the panels are small and deployable. Not fitted: the model's DC Stirling chain at 40 kWe loses 5.4 and 2.3 kW against NASA's 5.1 and 2.0. The refit keeps Mason 2001's marginal masses, so the default plant hardly moves; a line that loses more, such as DC, now pays for it.",
    applicability: "Every site · nuclear architecture",
    defaultUncertainty: 0.3
  },
  fAcHz: {
    rangeRationale: "From 50 Hz, a Stirling alternator's frequency, to 5 kHz, above the 0.8–2.25 kHz Brayton alternators NASA has studied.",
    validity: "Sets only the skin depth of an AC line's aluminium conductors, sqrt(rho / (pi f mu0)): 2.7 mm at Mason 2025's 1 kHz. When a conductor's radius exceeds it, the plant notes it and the conductor is taken as stranded (Litz wire or parallel feeds, as Barth & Pike suggest), at no extra mass, so its resistance stays its DC value. The default 1 MWe plant's 4.8 mm conductor is 1.8 skin depths thick; a 40 kWe or polar plant's is inside its skin depth. No mass depends on it. A DC line has no skin effect, so the rail hides this under DC.",
    applicability: "Every site · nuclear architecture · AC line",
    defaultUncertainty: 0.3
  },
  QscaleRefKwt: {
    maturity: "DESIGN ASSUMPTION",
    rangeRationale: "From a 100 kWt reactor to 10 MWt, Mason 2001's span for the scaling exponent.",
    validity: "The reactor heat at which the reactor and conversion specific masses are quoted. A model convention: changing it with the masses held moves every plant's fission mass by (reference ratio)^(bFissionScale - 1).",
    applicability: "Every site · nuclear architecture",
    defaultUncertainty: 0
  },
  bFissionScale: {
    maturity: "SIMPLIFIED CORRELATION",
    rangeRationale: "1 is no economy of scale, the v0.21 model; 0.6 is a strong one, as in process plants that follow a six-tenths rule.",
    validity: "Reactor and conversion mass grow as reactor heat to this power, so a larger reactor costs less per kW. The default 0.95 fits NASA's Brayton systems at 0.1, 1 and 10 MWe exactly as a fixed 1.3 t plus mass growing as power^0.95 (Mason 2001, Table 4). Those are spacecraft systems, with a lighter shield and a shared radiator; the model applies the exponent to its reactor and conversion only, so its radiator stays linear. The power law extends below 100 kWe, where a small reactor costs more per kW.",
    applicability: "Every site · nuclear architecture",
    defaultUncertainty: 0.03
  },
  dReactorHoleM: {
    sourceSection: "Mason 2006, A Comparison of Fission Power System Options for Lunar and Mars Surface Applications (NASA/TM-2006-214120), Reactor Shielding Options",
    rangeRationale: "From a 1 m shaft to 6 m, a wide pit for a megawatt reactor and its plug shield.",
    validity: "The diameter of the hole a buried reactor is emplaced in, at the shield's reference heat: Mason 2006's 2 m vertical excavation. Its cross-section grows with reactor heat as the plug shield that covers it, max(1, Q / QshieldRefKwt)^nShield, so the default 4 MWt plant digs a 3.4 m hole, 63 t of regolith at the bulk density. The plant's own excavation fleet digs it before it strips the first overburden, and the first product waits if digging and stripping outlast commissioning. The energy to dig it, a berm, and the crew-assisted installation are not charged.",
    applicability: "Every site · nuclear architecture · buried",
    defaultUncertainty: 0.3
  },
  zReactorHoleM: {
    sourceSection: "Mason 2006, A Comparison of Fission Power System Options for Lunar and Mars Surface Applications (NASA/TM-2006-214120), Reactor Shielding Options",
    rangeRationale: "From FSP 2008's 2 m excavation and shallower, to 10 m.",
    validity: "The depth of the hole a buried reactor is emplaced in: Mason 2006's 4 m vertical excavation; FSP 2008 places its reactor at the bottom of a 2 m excavation. The plug shield is held at FSP 2008's design whatever the depth (a deeper hole would need less plug shield; the model does not credit it).",
    applicability: "Every site · nuclear architecture · buried",
    defaultUncertainty: 0.3
  },
  QshieldRefKwt: {
    rangeRationale: "From a kilowatt-class reactor to a multi-megawatt one; set it to the reactor heat of whichever design MshieldKg is taken from.",
    validity: "The reactor heat at which the shield weighs MshieldKg. Below it the shield stays at MshieldKg: a small reactor still needs a crew-rated shield, which Mason 2001 finds dominates a 10 kWe system's mass. The default is the 175 kWt heat-pipe reactor of NASA's current FSP design, whose shield weighs 1,370 kg (Mason 2025).",
    applicability: "Every site · nuclear architecture",
    defaultUncertainty: 0.05
  },
  nShield: {
    maturity: "SIMPLIFIED CORRELATION",
    rangeRationale: "0 is a fixed shield; about 0.06 is thicker material alone, since attenuation is exponential in thickness; 0.67 is a shield whose face grows with the core's cross-section at fixed power density.",
    validity: "Shield mass grows as (reactor heat / QshieldRefKwt) to this power, above the reference. The default 0.33 is fitted to two shields from one NASA study: 1,370 kg for a 175 kWt heat-pipe reactor and 1,500 kg for a 230 kWt gas-cooled one (Mason 2025). That pair also differs in core size, so the exponent carries both the thicker shield and the larger core. At the default plant's 3.8 MWt it extrapolates more than 20 times past the data.",
    applicability: "Every site · nuclear architecture",
    defaultUncertainty: 0.5
  },
  kRadiatorPanelKgPerM2: {
    maturity: "SIMPLIFIED CORRELATION",
    sourceUrl: "https://ntrs.nasa.gov/citations/20080013229",
    sourceSection: "Mason, Poston & Qualls 2008 (NASA/TM-2008-215166), Table II; Siamidis et al. 2005 (NASA/TM-2005-213337)",
    rangeRationale: "Bare lunar panels come to 1.9 kg per m² radiating (Siamidis 2006); 12 covers heavy metal radiators.",
    validity: "Panels, heat pipes, and deployment per m² of radiating area, both faces counted, which the model sizes from the waste heat, the coolant's temperatures, the surroundings, emissivity, and fin efficiency. It is what NASA FSP's 615 kg leaves after pumps and ducts, over 159 m² before margin. With those it gives 853 kg for a second NASA radiator, against 854, not fitted. Water heat pipes serve coolant from about 370 to 556 K, so the figure holds over that span; a hotter radiator needs cesium or potassium, and a note says so. Larger plants add panels rather than lighter ones (Mason 2025; Oleson 2022). Spare power strings carry their own radiators.",
    applicability: "Every site · nuclear architecture",
    defaultUncertainty: 0.3
  },
  kHeatTransportKgPerKwt: {
    maturity: "SIMPLIFIED CORRELATION",
    sourceUrl: "https://ntrs.nasa.gov/citations/20070001076",
    sourceSection: "Siamidis 2006, Heat Rejection Concepts for Lunar Fission Surface Power Applications (NASA/CR-2006-214388), Table 3",
    rangeRationale: "From 0, plumbing inside the panel mass as before v0.42, to 3.5 times NASA's 100 kWe design.",
    validity: "Pumps, ducts, accumulators, and coolant between the converters and the panels, by the heat they carry. A converter that wastes more heat pays more, whatever its radiator's temperature: a thermoelectric rejects about 16 kW for each kW it makes. From one design with 100 kPa of pumped water; the run to the panels does not lengthen with the plant.",
    applicability: "Every site · nuclear architecture",
    defaultUncertainty: 0.3
  },
  etaIceCapture: {
    rangeRationale: "From heavy capture loss (40%) to ideal capture; the NASA polar-water case study assumes 75%.",
    validity: "Lumps sublimation during excavation, line losses, and cold-trap inefficiency into one mass fraction. Uncaptured ice still costs its heating and sublimation energy.",
    applicability: "Polar site · ice extraction yield, regolith throughput, and extractor size",
    defaultUncertainty: 0.15
  },
  etaSubHeater: {
    maturity: "SIMPLIFIED CORRELATION",
    rangeRationale: "Poorly coupled heaters (15%) to an ideal heater with every joule reaching the feed (100%).",
    validity: "Default 0.29 is derived: this model's thermal minimum for the NASA baseline (67 kg/day water, 5 wt%, 75% capture) divided by the study's ~16.7 kW water-extractor power before margin. That extractor is a continuous auger dryer. NASA's later breadboard auger (Collins 2023) would need about 81% by its own thermal model, an upper bound: its soil starts at 257 K and its hopper and motor are left out.",
    applicability: "Polar site · sublimation heater input and parasitic heat loss",
    defaultUncertainty: 0.25
  },
  kIceExtractorMass: {
    maturity: "SIMPLIFIED CORRELATION",
    rangeRationale: "From a third of the default to about five times it, per kg of regolith processed per day.",
    validity: "Default 0.18 is derived from the NASA baseline water extractor, a continuous auger dryer with its hoppers (~330 kg incl. margins at ~1.8 t/day regolith). Scaling is linear in regolith throughput, which is conservative for large plants; the study's own trade is sub-linear.",
    applicability: "Polar site · landed extraction-plant mass",
    defaultUncertainty: 0.3
  },
  // The blade-cutting model is a feasibility diagnostic by design (v0.4): at
  // defaults its work is ~34 J/kg of regolith against the 10.1 kJ/kg fleet
  // figure, and that fleet figure is RASSOR-class, whose counter-rotating
  // drums cancel the reaction force a blade would need traction to resist.
  eMining: {
    rangeRationale: "From a busy RASSOR fleet on 100 m hauls (10.1 kJ/kg) and Eagle's front-end loaders (11.9 kJ/kg) up to the 120 kJ/kg fleet figure this model used before v0.9. NASA's polar mine implies 5–6 kJ/kg, its excavators idling while the extractor hopper is full.",
    validity: "Energy per kg of soil moved, haul to the plant and tailings back included, for every plant: MRE, ilmenite, and the polar mine. It is a fleet's figure on 100 m hauls. The driving in it, about a quarter, follows this plant's haul, speed, and load, using RASSOR 2.0's measured wheel power; the digging stays. RASSOR-class drums have dug icy simulant, but performance near ice saturation is unproven (Kleinhenz & Paz 2020).",
    defaultUncertainty: 0.3
  },
  excavatorMassKg: {
    rangeRationale: "From a lighter RASSOR-class vehicle to a several-hundred-kilogram loader. NASA's polar mine carries its two 66 kg RASSORs with a 20% growth margin.",
    validity: "Landed per whole excavator, with no growth margin and no spare vehicle. Spares are charged plant-wide in the campaign ledger.",
    defaultUncertainty: 0.2
  },
  excavatorPayloadKg: {
    rangeRationale: "From a small prototype bucket to a larger hauler. RASSOR 2.0 carries 80 kg in its two drums.",
    validity: "Soil carried per trip. The fleet is the soil moved divided by what one vehicle carries in its whole trips a day, rounded up to whole vehicles.",
    defaultUncertainty: 0.2
  },
  excavatorSpeedMps: {
    rangeRationale: "From slow driving over rough or icy ground to about 1 m/s. RASSOR averages 0.27 m/s.",
    validity: "Average speed over the loop, loaded and empty. Hazard avoidance is not modelled; NASA's polar study multiplies traverses in the crater by 1.5, which this speed can stand in for. Driving power is NASA's test of RASSOR 2.0 at 0.1 to 0.3 m/s, carried on in a straight line above that. The tests were in Earth's gravity with an empty robot, which puts more weight on the wheels than a loaded one on the Moon.",
    defaultUncertainty: 0.2
  },
  excavatorLoadingMin: {
    rangeRationale: "From quick digging in loose soil to an hour in compacted or icy regolith. Guerrero-Gonzalez & Zabel allow 9 min for digging and dumping.",
    validity: "Digging at the mine plus dumping at the plant and the tailings site, per trip.",
    defaultUncertainty: 0.3
  },
  excavatorHoursPerDay: {
    rangeRationale: "From long recharges to near-continuous work. RASSOR runs 16 h and recharges 8; NASA's polar study recharges for 5 h.",
    validity: "Only whole trips fit in the shift, so the fleet steps as trips drop out.",
    defaultUncertainty: 0.15
  },
  haulDistanceM: {
    rangeRationale: "From a mine beside the plant to a kilometre away. Both Guerrero-Gonzalez & Zabel and NASA's polar study put the mine 100 m from the plant.",
    validity: "Each leg of the loop: mine to plant, plant to tailings site, tailings site back to the mine, all equal. It sets how many trips each excavator makes, and so how many land, and the driving in the mining energy: at 500 m that energy doubles.",
    applicability: "Every plant: MRE, ilmenite, and the polar mine",
    defaultUncertainty: 0.5
  },
  zIceMined: {
    rangeRationale: "From a 10 cm skim to 3 m. NASA's baseline mines 30 cm.",
    validity: "Crater pit mine only. A deeper cut strips less cover per tonne of ice, but nobody has measured how the ice changes with depth, and digging does not get harder with depth in the model.",
    defaultUncertainty: 0.5
  },
  zIceCover: {
    rangeRationale: "From ice at the surface to 1.5 m of dry soil. NASA's baseline strips 20 cm to mine 30 cm.",
    validity: "Crater pit mine only, at the same density as the ice layer. Its true depth at any site is unknown. Cold alone needs little: Diviner's temperatures let ice last within about 1 cm of the surface where the yearly mean is under 60 K, but only below about 20 cm at 100-110 K and 50 cm at 110-120 K. Small impacts bury it deeper. The campaign spreads stripping over time, after an initial strip.",
    defaultUncertainty: 0.5
  },
  ...Object.fromEntries(
    (["c", "Nc", "Nq", "Ngamma", "zDepth", "wBlade", "dBlade", "vCut", "etaDrive"] as const).map((key) => [
      key,
      {
        validity:
          "Blade-cutting force (Terzaghi/McKyes) for the excavation-drive diagnostics. Cutting work is about 0.3% of the fleet-level mining energy at defaults, so excavation energy uses the RASSOR-class fleet figure (eMining) instead; a blade excavator's traction limit in lunar gravity is not applied because RASSOR-class drums cancel the reaction force."
      }
    ])
  ),
  ...Object.fromEntries(
    (["secCondLox", "secCondWaterIce", "secCondLiquidWater", "secCondLh2", "secCondLch4", "secCondCo2"] as const).map((key) => [
      key,
      {
        rangeRationale: "Design sweep around the v0.3 conditioning estimate, which carries no published per-stream source.",
        validity: "Lumped energy to bring the product to its storage state (liquefaction or chilling). Not derived from cryocooler efficiency; treat as an assumption to vary.",
        applicability: "Shown only while the engine stores this stream · product conditioning energy",
        defaultUncertainty: 0.3
      }
    ])
  ),
  storageType: {
    maturity: "DESIGN ASSUMPTION",
    sourceUrl: "https://ntrs.nasa.gov/citations/20240009304",
    sourceSection: "Jakupca 2024, slide 3: use batteries below about 10–18 h, fuel cells above, energy dependent",
    validity: "A fuel cell's tanks grow with the hours and its stacks with the power; a battery's mass is all hours. At plant size the fuel cell is the lighter past about four and a half hours of dark, and the Moon's nights and winter shadows run to days or weeks. NASA rates flight batteries at technology readiness 9 and a regenerative fuel cell at 3, which mass does not show.",
    applicability: "Every site · solar option"
  },
  etaRoundTrip: {
    rangeRationale: "From a kilowatt-class fuel cell carrying its own heaters (NASA models 31.7% at 1 kW) toward NASA's 55% goal and beyond.",
    validity: "Electricity returned over electricity stored for a regenerative fuel cell, balance of plant included. NASA models 35–36% at the pole and 38–41% at the equator for 10–50 kW, and calls 55% its goal. One value serves every site: moving it across NASA's whole spread changes a solar plant's mass by one to three percent. It sizes the extra daytime array that recharges the store, not the store itself.",
    applicability: "Every site · solar architecture · fuel cells",
    defaultUncertainty: 0.15
  },
  SEreactants: {
    sourceUrl: "https://ntrs.nasa.gov/citations/20220010931",
    sourceSection: "Pole Fig. 4 and equator (NASA/TM-20210014627) Fig. 5, 1,500 psi, 10–50 kW",
    rangeRationale: "From cylindrical or heavily margined tanks to cold, lightly built ones.",
    validity: "Tanks, water, and gases only; the stacks are charged per kW. NASA's safety factor of 6 on the vessels and 20% spare reactant are inside it. After DoD and etaDischarge it nets 570 Wh/kg, and with the stacks the whole store comes within 5% of NASA's polar and equatorial designs.",
    applicability: "Every site · solar architecture · fuel cells",
    defaultUncertainty: 0.25
  },
  kFuelCellKgPerKw: {
    sourceUrl: "https://ntrs.nasa.gov/citations/20220010931",
    sourceSection: "What is left of the polar and equatorial designs' mass at zero hours",
    rangeRationale: "From nothing to several spare stacks; NASA's 1 kW design carries about 58.",
    validity: "Fuel cell, electrolyzer, pumps, and heat rejection, with no spare. The electrolyzer is sized as NASA sized it, to recharge in about 100 h; a store that must recharge faster needs a larger one, which is not charged.",
    applicability: "Every site · solar architecture · fuel cells",
    defaultUncertainty: 0.4
  },
  SEbattery: {
    sourceUrl: "https://ntrs.nasa.gov/citations/20240009304",
    sourceSection: "Jakupca 2024, slide 3: packaged Li-ion systems about 160 Wh/kg",
    rangeRationale: "From NASA's 2005 lunar habitat figure of 90 to beyond today's best cells once packaged.",
    validity: "A packaged pack at its rated capacity; DoD and etaDischarge then leave 122 Wh/kg. Heaters for the night and fade over the years are not charged.",
    applicability: "Every site · solar architecture · batteries",
    defaultUncertainty: 0.25
  },
  etaBattery: {
    sourceUrl: "https://atb-archive.nrel.gov/electricity/2020/index.php?t=st",
    sourceSection: "Representative round trip, 85%",
    rangeRationale: "From a cold, hard-driven pack to cells alone with ideal converters.",
    validity: "A figure for grid batteries on Earth, converters included; no lunar system has published one. A battery's better round trip shrinks the array that recharges it, which saves far less than the battery adds.",
    applicability: "Every site · solar architecture · batteries",
    defaultUncertainty: 0.08
  },
  etaEmitter: {
    rangeRationale: "From older diode-pumped lasers to beyond NASA's assumed 50%.",
    validity: "Electricity to beam for a diode-pumped fibre laser at 1.07 µm. Commercial, not space-qualified. Pointing and gimbal power are not charged.",
    applicability: "Polar site · beamed solar power",
    defaultUncertainty: 0.15
  },
  etaPvReceiver: {
    rangeRationale: "From silicon-class cells to the best laser cells reported.",
    validity: "InGaAs cells matched to a 1.07 µm laser, warm at about 90 °C. A solar cell under sunlight is a different device.",
    applicability: "Polar site · beamed solar power",
    defaultUncertainty: 0.1
  },
  etaCellPacking: {
    rangeRationale: "From widely spaced cells to a receiver with no gaps.",
    validity: "Beam light landing between cells is lost as heat. NASA's receiver design assumes 85%.",
    applicability: "Polar site · beamed solar power",
    defaultUncertainty: 0.05
  },
  w0Beam: {
    rangeRationale: "From a 2 cm beam to a half-metre telescope, which trades optics against divergence.",
    validity: "The beam's 1/e² radius as it leaves the optics. Widening it narrows the divergence a perfect beam could reach, but this model holds the two as separate inputs: change thetaDivBeam with it (M²λ/πw₀).",
    applicability: "Polar site · beamed solar power",
    defaultUncertainty: 0.1
  },
  thetaDivBeam: {
    rangeRationale: "From tighter than a 5 cm beam can diffract to a badly diffuse one.",
    validity: "The diffraction limit of a 5 cm beam at 1.07 µm with M² = 1.2. At the 4.2 km default drop the spot stays inside the size NASA spreads it to, so this has no effect; it starts to cost light past about 29 km, close to NASA's 25 km design range. Pointing error is absent.",
    applicability: "Polar site · beamed solar power",
    defaultUncertainty: 0.2
  },
  rReceiver: {
    rangeRationale: "From a rover-sized panel to a 10 m receiver.",
    validity: "Radius of one receiver. The beam is focused to fill it, so size sets how many receivers the plant needs, not how much light they collect, until diffraction makes the spot wider. Their total area follows the plant's power.",
    applicability: "Polar site · beamed solar power",
    defaultUncertainty: 0.05
  },
  IbeamReceiver: {
    rangeRationale: "From a passively cool receiver to one with active cooling well past NASA's design.",
    validity: "NASA holds the average near 3.2 kW/m², about three suns, so passive cells stay near 85 °C. It sets the receiver area; a plant that needs hundreds of kilowatts needs hundreds of square metres.",
    applicability: "Polar site · beamed solar power",
    defaultUncertainty: 0.2
  },
  kLaserKgPerKw: {
    maturity: "SIMPLIFIED CORRELATION",
    rangeRationale: "From a megawatt-class laser far beyond today's to NASA's kilowatt-class design with growth.",
    validity: "NASA's 293.8 kg laser system over its 3 kW beam. That carries two lasers for single-fault tolerance, and is before the study's 20% growth. Scaled linearly: no economy of scale is published. The station's 135 kg of thermal control, its mast, and its electronics are not charged.",
    applicability: "Polar site · beamed solar power",
    defaultUncertainty: 0.4
  },
  kBeamReceiverKgPerM2: {
    maturity: "SIMPLIFIED CORRELATION",
    rangeRationale: "From a bare thin-film blanket to a heavy gimballed panel.",
    validity: "NASA's 25 kg gimballed 1.02 m receiver over its area. The battery that covers beam gaps is the plant's own storage.",
    applicability: "Polar site · beamed solar power",
    defaultUncertainty: 0.3
  },
  IspLander: {
    rangeRationale: "Storable-to-high-performance chemical lander propulsion envelope.",
    validity: "Ideal rocket equation with fixed total delta-v and no reserve policy beyond the explicit residual mass.",
    applicability: "Every site · landed payload",
    defaultUncertainty: 0.05
  },
  sitePrepTiming: {
    maturity: "DESIGN ASSUMPTION",
    validity: "Before: the fleet finishes the site works, then any reactor groundwork and overburden strip, and the first product waits if that outlasts commissioning. Alongside: production starts without waiting and the fleet works with what mining leaves of its capacity, so the days shown run from the first product. Digging energy is reported but not charged to the power plant: before production the grid is idle, and alongside it is a few hundred watts.",
    applicability: "Every site · site preparation"
  },
  fillSource: {
    maturity: "DESIGN ASSUMPTION",
    validity: "Tailings the excavators already haul from the plant are dumped on the berms and the habitat instead of a heap, so only the zones' cuts and any shortfall are dug. They are taken at the berm's own density and need no extra trip: a berm much farther away than the heap would. Only loose solids count, from ilmenite reduction or a crater ice plant with its mine beside it. Molten regolith leaves cast slag, and a plant on the ridge leaves its tailings down at the mine.",
    applicability: "Ilmenite and crater ice plants · site works alongside production"
  },
  haulRoad: {
    maturity: "LITERATURE-DERIVED",
    sourceUrl: "https://ntrs.nasa.gov/citations/19900015143",
    sourceSection: "University of Texas/NASA 1990 road study: 3.0 t of drive unit, grader, and compactor; the saving from the Lunar Sourcebook's account of the Apollo rovers",
    validity: "Round the whole loop, 8 m wide. It saves the 15% of driving energy the Apollo rovers lost to soft soil and roughness; the rest goes to motors and electronics, which a road does not help. A light excavator may lose a different share. Speed stays where it is set: RASSOR's is not limited by the ground, though a faster vehicle's would be. Wear, repair, and dust that settles on the road are left out, and its energy is reported but not charged to the power plant.",
    applicability: "Every site · site preparation"
  },
  metalUsedKgPerYear: {
    maturity: "DESIGN ASSUMPTION",
    rangeRationale: "Zero, the default, credits nothing. A 1,000 kg/day plant leaves several hundred tonnes a year, far more than any published base plan uses, so the need sets the saving rather than the supply.",
    validity: "What the site would otherwise have landed in parts each year. Molten regolith leaves the metals its oxygen came from, easiest first: Colson & Haskin's 0.81 t of iron and 0.65 t of silicon per tonne of oxygen come out within 5%. Ilmenite reduction leaves iron. No alloy, purity, or part is modelled, and iron still has to be separated from spent solids, or silicon from iron. Melting a tonne of iron takes about 0.4 MWh, which is not charged: 20 t a year is under 1 kW.",
    applicability: "Soil plants that model their oxides, and ilmenite plants"
  },
  fMetalSubstitution: {
    maturity: "DESIGN ASSUMPTION",
    rangeRationale: "From a brittle casting made thick to replace a light part, to more than its own mass where a plain weight, rail, or anchor would do.",
    validity: "Kilograms of landed parts each kilogram of plant metal replaces. A quarter is plain iron against aluminium alloy for the same tension; for stiffness the two are equal, near 1. It scales the saving directly.",
    defaultUncertainty: 0.6
  },
  kMetalShopMass: {
    maturity: "DESIGN ASSUMPTION",
    rangeRationale: "Up to 100, a published plant's whole mass per kg/day of metal, reactors, power, and all.",
    validity: "Tapping, separating, casting, and cutting equipment, sized on the metal used rather than all that is made. No study in hand breaks this equipment out; NASA's 2024 molten regolith plant model stops at the reactor because metal handling has no mature model.",
    defaultUncertainty: 0.7
  },
  nLandingZones: {
    maturity: "DESIGN ASSUMPTION",
    rangeRationale: "None to twelve; NASA's site plan prepares six in its first phase, one per lander, because a bare regolith zone is not reused.",
    validity: "Whole zones, rounded down. Each is a cut the lander sits in plus one berm shielding its neighbours, in the geometry of NASA's Lunar Innovation Park. That geometry, rebuilt from the plan's stated dimensions, gives a 140 m3 berm from a 141 m3 cut, the balance the plan says it was sized for. The plume's gas, secondary ejecta, and rocks are not modelled.",
    applicability: "Every site · site preparation",
    defaultUncertainty: 0.2
  },
  dLanderM: {
    rangeRationale: "From a 3 m commercial cargo lander to a 15 m heavy one; NASA's site plan uses 5 m.",
    validity: "Sets the zone's diameter with the landing accuracy: 2 x accuracy + lander diameter, 15 m at the defaults. It does not change the model's delivery lander.",
    defaultUncertainty: 0.2
  },
  aLandingM: {
    rangeRationale: "From 1 m to 50 m; NASA's 5 m assumes landing aids on earlier landers.",
    validity: "The largest miss the zone must hold. It widens the cut with the square of the zone's radius and pushes the berm farther out, so the same berm stops shallower ejecta. The site plan notes that off-centre landings can still erode a berm.",
    defaultUncertainty: 0.5
  },
  zLandingZoneM: {
    rangeRationale: "From a surface zone to 2.5 m, about the deepest cut that holds a vertical wall with a 1.5 safety factor (Lunar Sourcebook, via NASA's site plan).",
    validity: "NASA picks 0.8 m so the cut supplies the berm's fill. The cut wall also stops shallow ejecta; the angle shown counts both.",
    defaultUncertainty: 0.2
  },
  hLandingBermM: {
    rangeRationale: "From 0.5 m to 8 m; NASA's zones use 2.5 m, the height of a stowed solar tower, and 6.1 m for a reusable pad beside deployed towers.",
    validity: "The berm has a 1 m crest, 52 degree sides, and 20 degree end ramps. NASA's figure for its 2.5 m berm is protection to 12.0 degrees; the model gives 12.05. The 52 degree side is stable only to about 2.5 m of dumped regolith, so a taller berm would need flatter sides and more fill than shown.",
    defaultUncertainty: 0.2
  },
  tHabitatCoverM: {
    maturity: "DESIGN ASSUMPTION",
    sourceUrl: "https://www.nasa.gov/sbir_sttr/",
    sourceSection: "NASA SBIR/STTR FY26-27 BAA Appendix 26B-I, softgoods habitats with raw regolith: 2-3 m over the habitat's surface",
    rangeRationale: "NASA's 2026 solicitation asks for 2-3 m; 5 m bounds it.",
    validity: "A uniform layer over the whole dome, the least regolith that gives the depth everywhere. Raw regolith will not stand on a dome's steep flanks by itself: the solicitation asks for bags or straps to hold it, which are not modelled, and a free-standing heap would need several times more. The dose curve stops at 2.9 m and is carried on from there.",
    applicability: "Every site · site preparation",
    defaultUncertainty: 0.3
  },
  hoursOutsidePerWeek: {
    maturity: "LITERATURE-DERIVED",
    sourceUrl: "https://ntrs.nasa.gov/citations/20220004017",
    sourceSection: "NASA 2021 evidence report on spacewalk injuries: suits designed for up to 24 h a week per person",
    rangeRationale: "0 is a crew that never leaves the cover; 168 is one that never enters it.",
    validity: "Time outside counts as the open surface in a space suit, with no credit for a rover's cabin or nearby hills. It sets only the cosmic ray dose. Doses are at solar minimum, when cosmic rays are strongest, and leave out the reactor's own allowance.",
    applicability: "Every site · regolith-covered habitat",
    defaultUncertainty: 0.5
  },
  dHabitatM: {
    maturity: "DESIGN ASSUMPTION",
    rangeRationale: "From a 3 m shelter to a 20 m dome.",
    validity: "Only sizes the regolith cover, as a hemisphere standing on the surface. It is separate from the slag shield's roof area, and the habitat's own mass is not part of the plant.",
    applicability: "Every site · site preparation",
    defaultUncertainty: 0.3
  },
  nPrepExcavators: {
    maturity: "DESIGN ASSUMPTION",
    rangeRationale: "None to fifty more of the plant's own excavator.",
    validity: "Whole machines, rounded down. They speed up everything dug before the first product (site works, a buried or bermed reactor, and the overburden strip), and their mass is landed and charged. Afterwards they stand idle: the model does not count them as spares.",
    applicability: "Every site · site preparation",
    defaultUncertainty: 0
  },
  outpostLoadKw: {
    maturity: "LITERATURE-DERIVED",
    rangeRationale: "From no camp to 200 kW. Colozza 2020 puts a habitat at 5 to 10 kW per person, so 60 kW is a dozen people at the low end or six at the high end.",
    validity: "A constant load, carried through the ridge's hardest year. The whole power system, the camp's share included, is charged to the plant's landed mass and payback; energy per kilogram of oxygen leaves the camp out. The camp's own habitats, rovers, and supplies are not in any mass.",
    applicability: "Moon Base site · power system sizing, storage, and landed mass",
    defaultUncertainty: 0.3
  },
  landerPayloadKg: {
    maturity: "DESIGN ASSUMPTION",
    rangeRationale: "NASA's Moon Base guide plans commercial cargo landers of about 2 t, then 5 t, then 8 t; 0 uses the lander sized by its mass in low Earth orbit.",
    validity: "Sets what one landing delivers. Its launch mass scales with its payload at the larger lander's ratio, which flatters a small lander: real ones carry more structure per kilogram delivered.",
    applicability: "Every site · landing count and campaign payback",
    defaultUncertainty: 0.2
  },
  dustNaturalMgCm2Yr: {
    rangeRationale: "From none to 0.2 mg/cm2 a year. Hollick & O'Brien 2013 read about 0.1 from Apollo's dust detectors, a disputed reading five times this one.",
    validity: "One instrument, 1.9 m above one mare site, over twelve lunar days. The poles are unmeasured. Dust from driving and digging is not included.",
    applicability: "Every site · solar option",
    defaultUncertainty: 4
  },
  nDustLandingsPerYear: {
    maturity: "DESIGN ASSUMPTION",
    rangeRationale: "None to two a month. Count a launch as well as a landing; the study assumes they throw about the same dust.",
    validity: "Off by default, because the number is a traffic plan rather than a property of the plant. A reusable landing pad sets it to nothing. The plant's own deliveries and the refuelled lander's flights are not added for you.",
    applicability: "Every site · solar option",
    defaultUncertainty: 0.5
  },
  dArrayLandingKm: {
    rangeRationale: "From 100 m, about where the most dust lands, to 10 km.",
    validity: "NASA CR-4404's middle model of an Apollo-size lander, fitted to one measurement at 155 m. Its published curve does not thin the dust as it spreads over a wider circle; doing so would cut the 1 km value six times. Bigger landers would throw more.",
    applicability: "Every site · solar option",
    defaultUncertainty: 1
  },
  dustCleanYears: {
    maturity: "DESIGN ASSUMPTION",
    rangeRationale: "From a few weeks to 30 years. At or past the mission's length the arrays are never cleaned.",
    validity: "Each cleaning is assumed to be complete and harmless, with no hardware or crew time charged. NASA CR-4404 doubts arrays could be restored to clean.",
    applicability: "Every site · solar option",
    defaultUncertainty: 0.5
  },
  kDustCm2PerMg: {
    maturity: "SIMPLIFIED CORRELATION",
    rangeRationale: "From half the study's value for spherical grains, 0.198, to twice its value for cubes.",
    validity: "Exponential in dust mass, as the study measured with simulant. It expects real grains to block at least as much as cubes.",
    applicability: "Every site · solar option",
    defaultUncertainty: 0.5
  },
  polarLayout: {
    maturity: "DESIGN ASSUMPTION",
    validity: "In the crater, the whole plant runs in the dark on a reactor or on solar power from the rim. On the ridge, only the mine and extractor stay below; vapor freezes into parked tankers, which drive it up to a plant in sunlight. NASA's 2020 study chose the ridge. This model finds the crater lighter whenever a reactor may stand beside it, and the two within about a tenth of each other on sunlight alone, once the crater is fed by cable and not lasers.",
    applicability: "Polar site"
  },
  craterSupply: {
    maturity: "DESIGN ASSUMPTION",
    validity: "The cable keeps the energy store on the rim beside the arrays, so it carries only the load. Beams charge a store on the floor, so the lasers are sized for the arrays' full output. One cable is charged, with no spare. A 2021 study for NASA lays three, and with much lighter lasers than NASA's 2026 design it finds beams lighter than cables beyond 3 km at 10 to 50 kW. Nothing here lays the cable or checks the slope.",
    applicability: "Polar site · crater layout · solar option"
  },
  dCraterCableKm: {
    sourceUrl: "https://doi.org/10.1038/nature11216",
    sourceSection: "Zuber et al. 2012, Table 1: depth 4.1 km, average wall slope 30.5 degrees; 10% routing from NTRS 20210021603",
    rangeRationale: "From a small, shallow crater to a gentle route twice as long as Shackleton's wall.",
    validity: "Shackleton's own wall, at close to the slope loose soil can hold. A smaller crater would need less cable. Laying one down such a slope has not been demonstrated.",
    applicability: "Polar site · crater layout · cable",
    defaultUncertainty: 0.3
  },
  fCraterCableLoss: {
    sourceUrl: "https://ntrs.nasa.gov/citations/20210021603",
    sourceSection: "Robertson et al. 2021, Sec. III-C: 5% voltage drop allowed",
    rangeRationale: "From a heavy cable that loses 1% to a light one that loses a fifth.",
    validity: "Conductors are sized to lose exactly this. At the default plant the total solar mass is close to its lowest at 5%. The converters at each end lose more on top.",
    applicability: "Polar site · crater layout · cable",
    defaultUncertainty: 0.4
  },
  minePower: {
    maturity: "DESIGN ASSUMPTION",
    validity: "A cable is designed like the reactor's, at the same peak voltage, with a converter and its radiator at each end. Beams are NASA's 2026 beaming station repeated. A reactor of the mine's own takes the site's siting, separation, and converter inputs, and the fleet digs for it too. An imported profile's receiver visibility counts only with beams, and then for the whole plant's arrays, which is conservative. NASA's study sketches solar on the ridge and a small reactor at the mine, and counts neither.",
    applicability: "Polar site · ridge layout"
  },
  tankerWaterKg: {
    rangeRationale: "From a quarter of NASA's tanker to one hauling 10 t.",
    validity: "Vapor freezes straight into the tank, half of it left empty. Bigger tankers make fewer trips and carry less tank per kilogram, but no terrain, slip, or size limit is modelled.",
    defaultUncertainty: 0.3
  },
  dTankerRouteKm: {
    rangeRationale: "From a mine at the ridge's foot to NASA's farthest case; the study finds distance matters only near 50 km.",
    validity: "One route for the whole mission. Route planning, slip, and night driving in the shadowed crater are left out.",
    defaultUncertainty: 0.4
  },
  hTankerClimbM: {
    rangeRationale: "From level ground to a climb out of Shackleton's full depth.",
    validity: "The loaded tanker pays the whole climb through its drive train, and nothing is recovered on the way down.",
    defaultUncertainty: 0.3
  },
  dMineLinkKm: {
    rangeRationale: "From 500 m to 10 km, where one cable already outweighs the plant.",
    validity: "A straight line, although a cable laid down a real slope would be longer. Beams also need an unbroken view of the mine; at their default divergence the spot still fits its receiver at 10 km, so distance costs them nothing.",
    defaultUncertainty: 0.3
  },
  vTankerMps: {
    maturity: "DESIGN ASSUMPTION",
    rangeRationale: "From a cautious crawl to the Apollo rover's pace.",
    validity: "NASA's study does not state a speed. It sets only the hours on the road, so it changes the number of tankers and nothing else.",
    defaultUncertainty: 0.5
  },
  tTankerRechargeH: {
    rangeRationale: "From a battery swap's two hours to three days.",
    validity: "One stop covers recharging, thawing, and pumping out. The thaw's power is averaged over the day instead of peaking in the stop.",
    defaultUncertainty: 0.4
  },
  eTankerWhPerKgKm: {
    maturity: "SIMPLIFIED CORRELATION",
    sourceUrl: "https://ntrs.nasa.gov/citations/19730008090",
    sourceSection: "Costes, Farmer & George 1972, Mobility Performance of the Lunar Roving Vehicle (NASA TR R-401), Table 5",
    rangeRationale: "About a third of to three times the Apollo rover's.",
    validity: "Taken from two Apollo 15 drives at the rover's greatest load, over ground with small climbs. It includes everything the rover's batteries ran, so it is somewhat high for driving alone. Colder, looser crater soil could need more.",
    defaultUncertainty: 0.4
  },
  tankerPayloadRatio: {
    rangeRationale: "From a platform twice its payload's mass to one a fifth of it; NASA's study uses 1.5.",
    validity: "Water, tank, and battery all count as payload. With the study's 38% margins the default tanker weighs 896 kg empty; its chart puts two at about 1,830 kg.",
    defaultUncertainty: 0.25
  },
  PTankerW: {
    rangeRationale: "From nothing to several times NASA's figure.",
    validity: "Drawn by every tanker all day: the one filling draws it from the mine's supply, the rest from the ridge.",
    defaultUncertainty: 0.4
  },
  kPmadKgPerKw: {
    sourceUrl: "https://ntrs.nasa.gov/citations/19900015868",
    sourceSection: "Kenney, Cull & Kankam 1990 (NASA TM-103199), the figure NASA/TM-20210014627 also uses",
    rangeRationale: "From light modern converters to four times the 1990 figure.",
    validity: "Charged at both ends of a cable into the crater. The reactor's own cable carries its converters inside the calibrated conversion mass instead.",
    applicability: "Polar site · cable into the crater",
    defaultUncertainty: 0.4
  },
  padMethod: {
    maturity: "DESIGN ASSUMPTION",
    validity: "The outer ring only stops the plume lifting soil, so it can be sintered 2.5 cm thick, soaked with polymer, or covered in graded rock. The inner disc is always sintered 7.6 cm thick. Pavers are left out: the study gives 55.9 MWh in 21.8 days at no more than 44 kW, which do not agree. A cast-slag pad is under Construction and needs molten-regolith slag.",
    applicability: "Every site · site preparation"
  },
  nLandingPads: {
    maturity: "DESIGN ASSUMPTION",
    rangeRationale: "None to six; the study builds one for an outpost.",
    validity: "Whole pads, built one after another by one set of equipment, after any digging. A pad takes any number of landings: wear, cracking, and repair are not modelled, and no such pad has been built. The study puts these methods at TRL 3-4.",
    defaultUncertainty: 0.5
  },
  rPadInnerM: {
    rangeRationale: "The study's 12 m is 5 m for a 40 t lander's plume plus 7 m for engine offset and landing error. NASA's site plan uses a 7.5 m radius for a 5 m lander.",
    validity: "Not tied to the lander inputs. Set it from the plume of the lander you expect.",
    defaultUncertainty: 0.3
  },
  rPadOuterM: {
    rangeRationale: "The study's 27 m is where a 40 t lander's gas shear falls below the soil's erosion threshold, plus 7 m.",
    validity: "At or inside the inner radius there is no outer ring.",
    defaultUncertainty: 0.3
  },
  padPowerKw: {
    maturity: "DESIGN ASSUMPTION",
    rangeRationale: "From a small rover's few kW to 500 kW; the study caps Artemis-era pads at 50 kW and uses 200 kW unconstrained.",
    validity: "Time is energy over power, and equipment grows with it. That matches the study's 91 kW and 155 kW systems within 3%. Its schedule-limited 18 and 50 kW systems take about 1.3 times longer than their energy implies, so slow pads here are optimistic. The power is reported, not charged to the plant: before production the plant's supply is idle, and a caution appears if it is too small.",
    defaultUncertainty: 0.3
  },
  ePadInnerKwhPerM2: {
    rangeRationale: "A third of to about three times the study's value.",
    validity: "Microwave sintering at about 30% overall. The first centimetres couple poorly while the soil is cold, which is why the thin outer ring costs nearly as much per area.",
    defaultUncertainty: 0.4
  },
  ePadOuterKwhPerM2: {
    rangeRationale: "About a quarter of to three times the study's value.",
    validity: "Only a sintered outer ring uses it.",
    defaultUncertainty: 0.4
  },
  kPadSinterKgPerKw: {
    rangeRationale: "The study's 200, 155, 91, and 18 kW systems all land 23 to 24 kg/kW.",
    validity: "17.5 kg/kW of microwave generators plus the rovers that carry them. It assumes flight microwave hardware that does not exist yet.",
    defaultUncertainty: 0.4
  },
  shieldDesignM: {
    rangeRationale: "Thin demonstration cover through multi-meter bulk shielding design depth.",
    validity: "Mass-balance depth only; radiation transport and structural penetrations are not modeled.",
    applicability: "Equatorial and Moon Base construction and habitat visualization",
    defaultUncertainty: 0.15
  }
};

function maturityFor(source: string): EvidenceMaturity {
  if (/CODATA|standard gravity|molar mass/i.test(source)) {
    return "REFERENCE DATA";
  }
  if (/spec|model switch|continuity cal/i.test(source)) {
    return "DESIGN ASSUMPTION";
  }
  if (/Terzaghi|McKyes|approximation|coefficient|fit|cal/i.test(source)) {
    return "SIMPLIFIED CORRELATION";
  }
  return "LITERATURE-DERIVED";
}

function applicabilityFor(group: string): string {
  const labels: Record<string, string> = {
    global: "Every site · mission definition",
    excavation: "Every site · excavation",
    electrolysis: "Equatorial and Moon Base sites · MRE electrolysis",
    ilmenite: "Equatorial site · ilmenite H₂ reduction",
    thermal: "Polar site · sublimation",
    sabatier: "Polar site · optional Sabatier loop",
    cryo: "Every site · cryogenic storage",
    power: "Every site · surface power",
    logistics: "Every site · landing and logistics",
    campaign: "Every site · deployment and operations campaign",
    refuel: "Oxygen or propellant plants · refuelling demand",
    transport: "Polar site · ridge layout",
    propellant: "Polar site · water electrolysis (propellant mode or Sabatier loop)",
    sitePrep: "Every site · site preparation",
    construction: "Equatorial and Moon Base sites · slag construction"
  };
  return labels[group] ?? `Model group · ${group}`;
}

export function evidenceForParam(input: EvidenceInput): ParamEvidence {
  const link = SOURCE_LINKS.find((entry) => entry.match.test(input.source)) ?? {
    url: REPO_CONSTANTS,
    section: "SELENE model constants and cited source label"
  };
  const maturity = maturityFor(input.source);
  const base: ParamEvidence = {
    maturity,
    sourceUrl: link.url,
    sourceSection: link.section,
    rangeRationale:
      maturity === "DESIGN ASSUMPTION"
        ? `Checked-in design sweep from ${input.min} to ${input.max} ${input.unit === "1" ? "" : input.unit}.`
        : `Bounded literature/model sweep from ${input.min} to ${input.max} ${input.unit === "1" ? "" : input.unit}.`,
    validity: "Use inside the supported range and with the subsystem assumptions shown in the selected-asset inspector.",
    applicability: applicabilityFor(input.group),
    defaultUncertainty: maturity === "REFERENCE DATA" ? 0.005 : maturity === "DESIGN ASSUMPTION" ? 0.15 : 0.1
  };
  return { ...base, ...KEY_OVERRIDES[input.key] };
}
