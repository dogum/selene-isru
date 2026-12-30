# Backlog

Open items gathered from every "left for later" and "remaining" section in the
audit trail ([`model-audit-v02.md`](model-audit-v02.md) through
[`model-planner-moon-base-v061.md`](model-planner-moon-base-v061.md)), plus the
visual and Custom Site notes. Each item names the doc it came from. When an item
ships, delete it here and annotate the source doc, as the audit trail already
does.

**How to work it:** one item (or one tight cluster) per branch and PR, in the
order below, under the Codex review cap in CLAUDE.md. Each model item follows
the usual chain: sourced constants, TS and Python together, golden vectors,
deliberate anchors, a `docs/model-*-vNNN.md` entry, and screenshots when the UI
changes.

Size: **S** a day or less, **M** a phase like v0.9, **L** more than one phase.
"Sourced" means a primary source is already in hand or named.

## Next up

Empty. Pick from the tables below.

## Model depth, larger

| Item | Size | From |
|---|---|---|
| Beam station overheads | S | v0.33 |
| Night store: spare stacks, a faster electrolyzer, and battery heating and fade | S | v0.53 |
| Crater cable: a spare, cold conductors, and the machine that lays it, once a source prices them | S | v0.52 |
| The Stirling's heat-pipe interfaces and later efficiency levels (FSP 2008's 0.51 and Mason 2025's 0.48 of Carnot), which would bring the Stirling/Brayton crossover from 116 kWe toward Mason's 90; a thermoelectric reactor that does not grow per kWt as fast, ZT with temperature, and thermoelectric auxiliary loads | M | v0.32 |
| Several reactors: failure rates and downtime, landing them one at a time, a shared cable or trench, and a near-term thermoelectric | M | v0.54 |
| Gas cooler and recuperator mass against their effectiveness; a compressor inlet that warms at noon, a reactor that cools with age, and radiators by site and time of day (317 K ground at the equator without a reflective sheet; 210-257 K at a ridge's warmest) | M | v0.42 |
| The auger dryer's own size: heated length, speed, torque, and number of units, once a source gives its geometry and a tested heat transfer rate | S | v0.4 |
| Dust and sunlight on radiators, dust thrown by larger landers, incomplete cleaning and its hardware, and dust from digging and slipping wheels | M | v0.37, v0.59 |
| Landing pads: paver pads once a source's time, energy, and power agree, pad size from the lander's plume, and wear and repair | M | v0.36 |
| Site works: shared berms, bags or straps holding a habitat's cover, and a free-standing heap | M | v0.35 |
| Cover dose: solar maximum, the habitat's walls and a hydrogen-rich liner, terrain that hides part of the sky, and a deep curve from the Moon's surface | S | v0.58 |
| Terrain siting: a dose for the plant's own reactor size and ground instead of one 3 m depression, the exclusion zone on the reactor's open side, which ridge pad to use in the 3D scene, and the solar option's control power | M | v0.41 |
| Dose against berm height and thickness, a lander-mounted reactor with regolith packed around it, and the energy of the reactor's earthworks | S | v0.34 |
| Molten regolith reactor: shell loss that follows the melt temperature; electrodes at the study's current density with sourced transport limits; reactors cooling between batches | S | v0.40, v0.46 |
| Named ridges: arrays lower or taller than 10 m, and a plant that throttles down in the dark; the crater plant's arrays on a real rim instead of one average cycle | M | v0.39, v0.48 |
| Moon Base: the camp's landed mass and its share of the power bill, and making oxygen only in sunlight | M | v0.38 |
| Ridge plant: thawing by sunlight, a mine that rests in the dark, driving energy with slope and slip in cold soil, tanker spares, and planner kinds for Custom Site | M | v0.43 |
| Production trains: the extra mass of smaller units, a reactor for each half of the plant, the best landing order, and riding out a failed train | M | v0.44 |
| Refuelled delivery: tank levels with hauling, whole flights, hydrogen taken on in orbit, lander wear, and sizing the plant for it | M | v0.45 |
| Sizing for return or to fill the landings a plant needs, and a target that follows the demand live | S | v0.16 |
| Depot: its own mass and losses, a tanker dry mass that grows with its load, and surplus oxygen sold alone | S | v0.56 |
| Ilmenite grain size through a shrinking-core rate | M | v0.10 |
| Basalt grind size coupling liberation and fines lost | M | v0.11 |
| Haul roads: a faster vehicle that a road lets speed up, wear and repair, and driving energy in lunar gravity | S | v0.59 |
| Water electrolysis cell voltage from a polarization curve, trading stack mass against power | M | v0.14 |
| Ilmenite stage count as a design input (Eagle's single-stage case) | S | v0.10 |
| Reduction of TiO₂ and of FeO in other minerals | M | v0.8, v0.10 |
| Named mare sites: ground temperature by latitude, the Sun's real height through the day, and more places than four | S | v0.51 |
| Metal: a base's yearly need, separating it from slag or spent solids, the shop's power, and bagged tailings | S | v0.57 |
| Economy of scale in liquefaction and in the ilmenite bed and gas loop | M | v0.6, v0.10 |
| Time-varying spares (infant mortality, wear-out) and probabilistic losses | M | v0.5, v0.3 |
| Vehicle losses between sorties: boil-off, reserves, hover margins | S | v0.7 |
| A lunar carbon source for the Sabatier loop | M | v0.5 |

## Validation and data

| Item | From |
|---|---|
| MLI coefficient and unit pair benchmarked against heat-flux cases (open benchmark `mli-layer-density-units`) | v0.2, v0.3 |
| Stream-specific tanks: pressure vessels, minimum sizes, redundancy | v0.3 |
| Polar purification and water cleanup, heterogeneous assay, transient bed heating | v0.3, v0.6 |
| Site-trace uncertainty and comparison of location and height alternatives | v0.3 |
| Wider runtime instrumentation of intermediate equations and thresholds | v0.3 |
| Digging icy regolith near saturation (parked: no data) | v0.9 |
| Sabatier block without CO₂ acquisition (today's default carries NASA's Mars CO₂ freezer) | v0.13 |
| Conditioning energy for water ice, liquid water, methane, and CO₂ calibrated against a cited source (today's values are uncited) | v0.4 |

## Visual and Custom Site

| Item | Note | From |
|---|---|---|
| Automatic routing and layout optimization, detailed network solvers, terrain and site-profile map layers, construction scheduling and reliability | deliberately future-facing | Custom Site spec |
| Experimental mixed-environment equipment, user-authored equipment definitions, collaborative and cloud projects | deliberately future-facing | Custom Site spec |
| Planner haul distance from the drawn route, in place of the rolling-resistance term added on top of the engine's own driving energy | changes saved designs' power and excavator count | v0.60 |
| Planner benches charged as earthwork, route lengths and haul energy over the real slope, and a warning on ground too steep to build | the benches are drawn but free today | v0.61 |
| Demo films re-recorded | they predate the crew, rovers, and landers, and the planner's fitted ground and INPUTS panel | v0.61 |
| Close-range shadow banding; a real-device GPU and browser matrix | | visual milestone |
