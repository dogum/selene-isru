# SELENE-ISRU

[![CI](https://github.com/dogum/selene-isru/actions/workflows/ci.yml/badge.svg)](https://github.com/dogum/selene-isru/actions/workflows/ci.yml)
[![MIT License](https://img.shields.io/badge/license-MIT-4ade80.svg)](LICENSE)

**A simulator for living off the land on the Moon.** Choose a site, ask for a
tonne of oxygen a day, and see what it takes: the soil dug, the power plant, the
landings, and the day the plant repays its own launch. Every slider re-runs the
whole model in under a millisecond and redraws the 3D site with it.

### [Open the simulator](https://dogum.github.io/selene-isru/simulator.html) · [Play First Light](https://dogum.github.io/selene-isru/game/)

The [Selene home page](https://dogum.github.io/selene-isru/) offers both experiences.
The simulator compares engineering designs. In [First Light](game/README.md),
you run a colony, assign work to robots and keep your crew supplied.
The game uses its own rules for time, production and resource consumption.

The simulator runs entirely in your browser, on a desktop or a phone.

[![The simulator: inputs on the left, the equatorial plant in 3D, and headline results along the bottom](docs/screenshots/readme/hero.jpg)](https://dogum.github.io/selene-isru/simulator.html)

> **Model boundary:** SELENE-ISRU is a conceptual systems and comparative trade
> tool, not a flight, hardware, safety, cost, or mission-readiness model.
> TypeScript/Python parity proves implementation agreement, not physical
> validation.

## Three sites

| Equator | Polar crater | Moon Base |
|---|---|---|
| [![Two crew and their rover by the habitat, with the equatorial oxygen plant behind](docs/screenshots/readme/equatorial-plant.jpg)](https://dogum.github.io/selene-isru/simulator.html) | [![Polar crater camp with an ice excavator, a habitat, and cryogenic tanks](docs/screenshots/readme/polar-crater.jpg)](https://dogum.github.io/selene-isru/?site=polar) | [![Moon Base on a sunlit ridge with a crew camp, rovers, a lander, and the oxygen plant](docs/screenshots/readme/moon-base.jpg)](https://dogum.github.io/selene-isru/?site=ridge) |
| Oxygen from molten soil, or from ilmenite, through a 14-day night, on a typical mare or beside four Apollo landings. | Water, LOX/LH₂, or methane from ice in permanent shadow. | Oxygen and a crew camp on one power system, on a choice of six real ridges near the south pole. |

A fourth workspace, **Custom Site**, lets you lay out your own.

## What it shows

Each line is the current model at its default settings unless it says otherwise.
Follow a link and change anything.

- **Oxygen from soil is mostly a power problem.** A tonne a day at the
  [equator](https://dogum.github.io/selene-isru/simulator.html) draws 1031 kW, and the power
  plant is 31.9 t of the 51.8 t landed.
- **Night decides the power source.** For that load, fission weighs 31.9 t.
  Solar with storage weighs 749 t at the equator and 321 t on the
  [Moon Base ridge](https://dogum.github.io/selene-isru/?site=ridge).
- **A second reactor is cheap insurance.** [Two that share the load](https://dogum.github.io/selene-isru/?nReactors=2) weigh 38.7 t against one's 31.9 t, and losing one leaves half the power. ([how](docs/model-reactor-fleet-v054.md))
- **Methane is worth landing, not making.** The Sabatier loop needs 2.75 kg of CO₂ from Earth for each kilogram of methane, so [a plant that refuels a methane lander](https://dogum.github.io/selene-isru/?site=polar&enableSabatier=true&refuelDemand=lander&landerFuel=methane&sortiesPerYear=8&McargoDown=5000) never pays back. ([how](docs/model-methane-landers-v055.md))
- **Selling in orbit burns most of the product.** From the equator, [supplying a depot in lunar orbit](https://dogum.github.io/selene-isru/?refuelDemand=depot) uses 56.6 t of oxygen to leave 24.8 t there, and payback slips from day 241 to day 1,069. ([how](docs/model-depot-export-v056.md))
- **Where on the pole matters.** At 10 m up,
  [Connecting ridge](https://dogum.github.io/selene-isru/?site=ridge) is sunlit
  93% of the time and the
  [Leibnitz beta plateau](https://dogum.github.io/selene-isru/?site=ridge&ridgeLocation=leibnitz-beta)
  79%, so the same solar plant weighs 321 t on one and 745 t on the other.
  ([how](docs/model-ridge-sites-v039.md))
- **Lunar nights are too long for batteries.** With lithium-ion packs in place of
  fuel cells, the equator's solar plant weighs
  [3052 t](https://dogum.github.io/selene-isru/?storageType=battery). They win only
  when the dark lasts under about four and a half hours.
  ([how](docs/model-batteries-v053.md))
- **Short shadows beat bright days.** [Shackleton rim](https://dogum.github.io/selene-isru/?site=ridge&ridgeLocation=shackleton-rim)
  gets less sun than Connecting ridge, 86% to 93%, but its shadows are shorter, so
  its solar plant is lighter: 279 t to 321 t.
  ([how](docs/model-light-order-v048.md))
- **Small molten-soil plants waste most of their heat.** One 10 kg/day reactor
  needs 46 kWh per kilogram of oxygen, twice what 55 kg/day reactors need.
  ([how](docs/model-mre-reactor-v040.md))
- **Highland soil gives more oxygen, for the same power.** The Moon Base stands on
  highlands, whose soil gives 0.37 kg of oxygen per kilogram against 0.26 kg from
  mare. It digs 29% less, and the extra comes from alumina, which takes more to split.
  ([how](docs/model-highland-soil-v046.md))
- **A hill is worth more than a hole.** Put the reactor
  [behind natural ground](https://dogum.github.io/selene-isru/?fissionSiting=terrain&dSeparationKm=0.7)
  and the default plant lands 49.4 t; bury it and it lands 51.2 t. All six named
  ridges have such ground within 325 m.
  ([how](docs/model-terrain-shield-v041.md))
- **Less power does not mean less mass.**
  [Ilmenite](https://dogum.github.io/selene-isru/?equatorialProcess=ilmenite)
  needs 853 kW but lands 94.7 t and a second lander, so its payback slips from
  day 241 to day 586.
- **Ilmenite is worth going to the right place for.** The same plant lands 73.3 t near
  [Apollo 17](https://dogum.github.io/selene-isru/?mareLocation=apollo-17&equatorialProcess=ilmenite&fIlmenite=0.134&fIlmBasalt=0.234),
  whose soils hold 13.4% ilmenite, and 227 t near Apollo 15, at 2%.
  ([how](docs/model-mare-sites-v051.md))
- **Nobody knows how much ice there is.** NASA's one direct test found 5.6%, give
  or take 2.9%. That [middle value](https://dogum.github.io/selene-isru/?site=polar)
  gives a 22.1 t plant for a tonne of water a day; at 2.7% it takes 30.7 t. A plant
  built for 5.6% that finds 2.7% makes 48% of its target. If it
  finds 1%, it needs 700 kW to catch up, up from 257 kW.
  ([how](docs/model-ice-grade-v049.md))
- **A cable beats lasers into the crater.** Solar power for the plant on the floor
  weighs 95.5 t [by cable](https://dogum.github.io/selene-isru/?site=polar) and 292 t
  [by laser](https://dogum.github.io/selene-isru/?site=polar&craterSupply=beam). A 2021
  study for NASA, with much lighter lasers, found the opposite for small loads.
  ([how](docs/model-crater-cable-v052.md))
- **A reactor keeps the plant in the crater.** A plant
  [on the ridge](https://dogum.github.io/selene-isru/?site=polar&polarLayout=ridge), with
  tankers hauling its water up, needs 84 t of solar power against that 95.5 t. Allow a
  reactor and staying down is lighter, 22.1 t to 34.1 t.
  ([how](docs/model-ridge-tankers-v043.md))
- **Landings dust solar arrays more than the Moon does.** Two bare-ground
  landings a year, 1 km away, block 47% of an array's light in five years. The
  Moon's own dust blocks 4%. ([how](docs/model-array-dust-v037.md))

## What you can do

- **Trade one design against another.** Compare cases side by side, sweep any
  input against any output, search a Pareto frontier, and rank what matters most.
- **Ask a question.** **Brief** searches the design space for goals such as the
  lightest plant or a polar water camp, and says what limits the answer.
- **Follow a campaign.** Count launch mass against mass saved, through
  deployment, downtime, spares, and an optional lander to refuel.
- **Plan a site.** Dig landing zones and berms, bury the reactor or the habitat,
  build landing pads, and see how many days it costs.
- **See why.** Every input shows its source, range, maturity, and limits.
  **Learn** labels the machines and traces power and material between them, and
  **Tours** walk through the main ideas, including NASA's Moon Base phases.
- **Take it with you.** Share any case as a link, or export JSON, CSV, and a
  printable report. Each file carries the build and the model boundary.

[![The power panel, plotting solar and fission mass against plant power](docs/screenshots/readme/power.jpg)](https://dogum.github.io/selene-isru/?site=ridge)

*Solar and fission mass against power on the Moon Base ridge. They cross at about 10.1 kW.*

### Build your own site

**Custom Site** starts from blank terrain or a reference layout, at the equator, in
a polar crater, or on a real Moon Base ridge. Place equipment,
connect its ports, and route the links. Design Check compares what you planned
with what the layout can deliver, and holds back output that is not connected.

| Plan | Explore |
|---|---|
| ![A connected custom site in the top-down planner](docs/screenshots/custom-site/reference-planner-desktop.png) | ![The same custom site in 3D](docs/screenshots/custom-site/reference-explore-desktop.png) |

Try importing the [Equatorial First Camp](docs/examples/custom-equatorial-first-camp.v1.json),
the [Mare Ilmenite Plant](docs/examples/custom-mare-ilmenite-plant.v1.json),
the [Connecting Ridge Base](docs/examples/custom-connecting-ridge-base.v1.json),
or the [Shackleton Ice Camp](docs/examples/custom-shackleton-ice-camp.v1.json).
Editing needs a desktop; phones can review a design. Details are in the
[specification](docs/custom-site-sandbox-spec.md) and
[release evidence](docs/custom-site-release.md).

### Watch

| [![Product tour poster](docs/screenshots/video-release/product-poster.png)](docs/media/selene-isru-cinematic-demo.mp4) | [![Custom Site story poster](docs/screenshots/video-release/custom-poster.png)](docs/media/custom-site-cinematic-60s.mp4) |
|---|---|
| [Product tour, 56 s](docs/media/selene-isru-cinematic-demo.mp4) | [Custom Site story, 60 s](docs/media/custom-site-cinematic-60s.mp4) |

Also: the [short Custom Site cut](docs/media/custom-site-cinematic-30s.mp4), the
[Custom Site workflow](docs/media/custom-site-sandbox-demo.mp4), and an
[engineering analysis](docs/media/analysis-sprint-demo.mp4). The product tour visits
all three sites, the Moon Base on two real ridges. The [video showcase](docs/video-showcase.md)
has the storyboards and capture commands.

## What the model covers

| Part | What is modeled | Main sources |
|---|---|---|
| Mining | Soil and overburden moved, whole excavators, haul trips | NASA RASSOR and polar mining studies |
| Oxygen from soil | Molten regolith electrolysis; hydrogen reduction of ilmenite from soil or basalt | MIT's 2015 reactor study for molten regolith; Eagle Engineering 1988 for ilmenite |
| Polar ice | Sublimation, capture, water splitting, methane | NASA polar propellant and Mars plant designs |
| Storage | Liquefaction, boil-off, tanks sized to sorties | NASA polar and Mars plant designs for liquefaction; Lockheed insulation correlation; design assumptions |
| Solar | Arrays, dust, fuel cells or batteries, a cable or lasers into the crater | NASA CR-4404, Chang'e-3, NASA Glenn |
| Fission | Reactor, shield, Brayton, Stirling, or thermoelectric conversion, radiator, cable, siting | NASA Fission Surface Power and Glenn studies |
| Site works | Landing zones, berms, habitat cover, landing pads | NASA Lunar Innovation Park; Metzger & Autry 2022 |
| Campaign | Deployment, spares, downtime, refuelling, payback | [the campaign ledger](docs/model-campaign-v05.md) |

The app gives the exact source, or says there is none, beside each input. Known gaps are in the
[backlog](docs/backlog.md).

<details>
<summary><strong>How the model grew: a note for every version</strong></summary>

Each note gives the sources, the check against them, what changed, and what
stays out. Later notes correct earlier ones.

| Version | What it added | Note |
|---|---|---|
| v0.2 | The original review of the model | [read](docs/model-audit-v02.md) |
| v0.3 | Polar light profiles, energy ledgers, causal tracing | [read](docs/model-depth-v03.md) |
| v0.4 | Polar capture, heater, and extractor terms from NASA's polar water study | [read](docs/model-fidelity-v04.md) |
| v0.5 | The campaign ledger: when the product repays the launch mass | [read](docs/model-campaign-v05.md) |
| v0.6 | LOX/LH₂ propellant from polar ice, and liquefaction | [read](docs/model-propellant-v06.md) |
| v0.7 | A reusable lander's refuelling demand | [read](docs/model-refuel-v07.md) |
| v0.8 | Hydrogen reduction of ilmenite | [read](docs/model-ilmenite-v08.md) |
| v0.9 | Mining energy and fleet sized on the soil moved | [read](docs/model-excavation-v09.md) |
| v0.10 | Ilmenite conversion from temperature and time | [read](docs/model-ilmenite-reactor-v010.md) |
| v0.11 | Crushed basalt as a second ilmenite feed | [read](docs/model-basalt-feed-v011.md) |
| v0.12 | Whole excavators sized from RASSOR's cycle | [read](docs/model-excavators-v012.md) |
| v0.13 | The Sabatier loop's own plant mass | [read](docs/model-sabatier-mass-v013.md) |
| v0.14 | Electrolysis pumps, dryers, and controls | [read](docs/model-electrolysis-bop-v014.md) |
| v0.15 | When the first overburden strip delays production | [read](docs/model-overburden-timing-v015.md) |
| v0.16 | The smallest plant that meets a refuelling demand | [read](docs/model-size-to-demand-v016.md) |
| v0.17 | The fission radiator charged by area | [read](docs/model-radiator-mass-v017.md) |
| v0.18 | Reactor mass on heat, conversion mass on output | [read](docs/model-reactor-per-kwt-v018.md) |
| v0.19 | Fission set to NASA Glenn's surface studies | [read](docs/model-fission-calibration-v019.md) |
| v0.20 | Fission efficiency from a Brayton cycle | [read](docs/model-brayton-cycle-v020.md) |
| v0.21 | Reactor shield that grows with power | [read](docs/model-shield-power-v021.md) |
| v0.22 | Fission economy of scale | [read](docs/model-economy-of-scale-v022.md) |
| v0.23 | Stirling as a converter choice | [read](docs/model-stirling-v023.md) |
| v0.24 | The Brayton cycle at its best pressure ratio | [read](docs/model-brayton-optimum-v024.md) |
| v0.25 | Shield mass against distance, and a cable to pay for it | [read](docs/model-shield-separation-v025.md) |
| v0.26 | A buried reactor | [read](docs/model-shield-burial-v026.md) |
| v0.27 | Cable voltage designed for its power | [read](docs/model-cable-voltage-v027.md) |
| v0.28 | Three-phase AC transmission | [read](docs/model-ac-transmission-v028.md) |
| v0.29 | The reactor's line-of-sight horizon | [read](docs/model-siting-horizon-v029.md) |
| v0.30 | Cable converters, and digging the reactor's hole | [read](docs/model-excavation-converters-v030.md) |
| v0.31 | Conversion split into redundant power strings | [read](docs/model-power-strings-v031.md) |
| v0.32 | Stirling efficiency by temperature, and thermoelectrics | [read](docs/model-stirling-te-v032.md) |
| v0.33 | Fuel cell storage and laser beaming at NASA's designs | [read](docs/model-storage-beaming-v033.md) |
| v0.34 | A reactor inside a regolith berm | [read](docs/model-reactor-berm-v034.md) |
| v0.35 | Landing zones, berms, and habitat cover | [read](docs/model-site-prep-v035.md) |
| v0.36 | Reusable landing pads | [read](docs/model-landing-pads-v036.md) |
| v0.37 | Dust on the solar arrays | [read](docs/model-array-dust-v037.md) |
| v0.38 | The Moon Base site and its crew camp | [read](docs/model-moon-base-v038.md) |
| v0.39 | Real ridges, with NASA terrain and their own sunlight | [read](docs/model-ridge-sites-v039.md) |
| v0.40 | A sourced molten regolith reactor, with its own heat balance | [read](docs/model-mre-reactor-v040.md) |
| v0.41 | A reactor hidden by terrain, and cable converters that need cooling | [read](docs/model-terrain-shield-v041.md) |
| v0.42 | A Brayton converter built once, run cooler, and a radiator in two parts | [read](docs/model-brayton-design-point-v042.md) |
| v0.43 | A polar plant on the sunlit ridge, fed by water tankers | [read](docs/model-ridge-tankers-v043.md) |
| v0.44 | Production that starts as the plant lands, train by train | [read](docs/model-production-trains-v044.md) |
| v0.45 | Spares and later cargo hauled down from orbit on the plant's own propellant | [read](docs/model-refuelled-delivery-v045.md) |
| v0.46 | A soil for each site, highlands at the Moon Base | [read](docs/model-highland-soil-v046.md) |
| v0.47 | Ground temperatures from NASA's Diviner, and crater tanks in shadow | [read](docs/model-measured-temperatures-v047.md) |
| v0.48 | Ridge sunlight and shadow in their real order | [read](docs/model-light-order-v048.md) |
| v0.49 | Crater ice from LCROSS, with its error | [read](docs/model-ice-grade-v049.md) |
| v0.50 | Sharper ridge ground from NASA photographs | [read](docs/model-sharper-ground-v050.md) |
| v0.51 | Real ground, soil, and night near four Apollo landings | [read](docs/model-mare-sites-v051.md) |
| v0.52 | A cable down the crater wall for solar power, instead of lasers | [read](docs/model-crater-cable-v052.md) |
| v0.53 | Batteries as a night store, and fuel cells split into stacks and tanks | [read](docs/model-batteries-v053.md) |
| v0.54 | Several reactors, spares, and NASA's near-term reactor masses | [read](docs/model-reactor-fleet-v054.md) |
| v0.55 | Landers that burn methane | [read](docs/model-methane-landers-v055.md) |
| v0.56 | Propellant sold to an orbiting depot | [read](docs/model-depot-export-v056.md) |
| v0.57 | Metal cast into parts, tailings heaped as berms | [read](docs/model-metal-tailings-v057.md) |
| v0.58 | Radiation dose behind a habitat's regolith cover | [read](docs/model-cover-dose-v058.md) |
| v0.59 | Mining energy by haul distance, haul roads, and wheel dust | [read](docs/model-haul-roads-v059.md) |
| v0.60 | Ilmenite equipment in Custom Site | [read](docs/model-planner-ilmenite-v060.md) |
| v0.61 | The Moon Base in Custom Site, on its real ground | [read](docs/model-planner-moon-base-v061.md) |

</details>

## How far to trust it

- **Two implementations.** The TypeScript engine the app runs and an independent
  Python mirror agree on every number to 1 part in 10⁹, across 277 test cases.
  CI regenerates them on every push.
- **Conservation.** Mass and energy ledgers must close.
- **Outside checks.** Results are compared with published NASA and industry
  designs, kept in
  [`external-benchmarks.json`](packages/engine/test/fixtures/external-benchmarks.json).
- **Misses are written down.** For a crew camp, the model agrees with NASA's 2020
  study that fission is lighter, but its fission option is 41% lighter than the
  study's and its solar option 1.6 times heavier
  ([why](docs/model-moon-base-v038.md)). Tests pin misses like that one so they
  cannot drift unnoticed.
- **Not every input has a source.** 76 of the 309 are design assumptions.
  The default plant's reactor now follows a published study, but of a reactor
  nobody has built at that size. Treat its results as comparisons between
  designs, not predictions.
- **Custom Site is separate.** Its capacity and route checks are screening
  estimates in TypeScript only, outside the Python comparison.

## Run it

You need Node 22, pnpm 10, and, for the Python mirror,
[uv](https://docs.astral.sh/uv/).

```bash
pnpm install
pnpm --filter @selene-isru/engine build   # once, before the first run
pnpm dev                                  # http://localhost:5173

pnpm run ci                               # everything CI runs, in the same order
```

Open `/` for the landing page, `/simulator.html` for the simulator or `/game/`
for the committed playable build. Old scenario links such as `/?site=polar`
still open the simulator. Browser saves stay on the origin where you played.

To change the game, run `npm ci`, `npm test` and `npm run build` inside
`game/`. Refresh the browser and include the updated `game/dist/` files in
the same change. At the repository root, `pnpm build` assembles all three
pages in `packages/app/dist/`. Use `pnpm --filter @selene-isru/app preview`
to check them under `/selene-isru/`.

Capture, evidence, and Blender asset commands are in [CLAUDE.md](CLAUDE.md) and
the [video showcase](docs/video-showcase.md).

### Use the engine on its own

```ts
import { simulate } from "@selene-isru/engine";

const result = simulate({ site: "ridge", targetKgPerDay: 1000 });
result.energy.gridPowerW;              // W
result.logistics.totalInfraMassKg;     // kg
result.campaign.paybackDays;           // days, or null if it never pays back
```

The engine has no runtime dependencies. Result names carry their units, and
out-of-range inputs are clamped with a warning rather than throwing. You can also
import an hour-by-hour polar light profile
([example](docs/examples/polar-site-profile.json),
[details](docs/model-depth-v03.md)).

## How it fits together

```
constants/constants.json      values, units, bounds, and citations: one source
        │ codegen                       │ import
        ▼                               ▼
packages/engine (TypeScript)  ◄─ parity ─►  python/selene_isru
        │ simulate(params) → result
        ▼
packages/app (React + Three.js)
  ├─ state/        change an input → simulate → redraw, with undo and link sharing
  ├─ viewer/       the 3D scenes, driven by results through bindings.ts
  ├─ components/   controls, panels, inspectors, Custom Site
  └─ analysis/     sweeps, frontier, sensitivity, Brief, exports
assets/blender/               generators and sources for the equipment models
```

The app never re-derives physics; it draws what the engine returns. The Moon
Base and the four Apollo sites stand on NASA elevation maps; other terrain, materials, sky, and lighting
are generated in code. The equipment is modeled in
Blender from checked-in scripts, and the
[hardware gallery](docs/visual-milestone.md#in-simulator-hardware-and-landscape-pass)
shows it close up.

## Contributing

Start with [CONTRIBUTING.md](CONTRIBUTING.md) for model changes and the
[backlog](docs/backlog.md) for open work. A model change needs a source, both
implementations, regenerated test vectors, and a note.

[MIT licensed](LICENSE). Model credits are in
[ASSET_LICENSES.md](assets/ASSET_LICENSES.md).
