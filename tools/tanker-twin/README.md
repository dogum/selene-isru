# Ridge tanker fleet study

How many tankers keep a single extractor running? At 1,000 kg/day on the synthetic rolling road, three keep up with nominal service after a pack upgrade. Four cover the illustrative repair case at a 98% delivery threshold. The fourth vehicle cannot fix an undersized battery or an overloaded unloading station.

![Tanker midway between the extractor and the ridge plant, rendered by the offline viewer](fleet.jpg)

This is a standalone engineering experiment. It reads Selene outputs and leaves the main simulator, presets, shared constants and golden vectors unchanged. The operating parameters are hypotheses for sensitivity analysis. No flight hardware or traversable mine route has been demonstrated.

## Run

Open **Selene-Tanker.html** in a current desktop browser if you have the distribution. In a checkout, run these commands from the directory containing this README. Python 3.11 or newer suffices for the standalone study.

```sh
python -B build.py
python -B -m unittest -v
python -B adapters.py --rate 1000 --fleet 4 --ops '{"failure":0.15,"repair":60}' --out output/run
```

The build writes the self-contained viewer and CSVs under `output/`. The HTML source template requires the build step. The viewer replays precomputed Python intervals. Choose a profile, feed rate, operating case and fleet size. Select a vehicle row, follow it, drag to orbit and scrub through filling, travel and service. Export case saves a JSON snapshot. The first six days are available for replay, or 30 days at the lowest rate. Each annual summary covers the full 365 days after a 30-day warm-up. The first frame starts halfway through the first climb. Scrub to zero for cold start.

For a local Selene checkout with Node 22.13+ and Python, run the integration comparison as well. Point SELENE_ROOT to the checkout root. For exact reproduction use commit [95f89369](https://github.com/dogum/selene-isru/tree/95f893693d43dfab3161fd88e1a6573b8bc18fb2), the v0.43 merge. Use only trusted checkouts because the test executes their source.

```sh
SELENE_ROOT="$(cd ../.. && pwd)" python -B -m unittest -v
python -B adapters.py --checkout ../.. --rate 1000 --out output/linked
```

The upstream test skips when SELENE_ROOT is absent. The adapter calls the full Python plant and checks its haul result, including its normalized settings. The Node harness extracts the three pure tanker functions from the actual TypeScript module and supplies its physical constants. It does not execute the other TypeScript plant modules. The optional adapter returns the upstream ridge power and link fields directly. Dynamic loads are separate and do not resize the upstream power system.

## Quantitative results

All long-road examples below use 800 kg batches, 5.2 km along the road, 550 m net ascent, the synthetic rolling profile and seed 43 unless a range is given. The target is available water per Earth day. Annual measurements credit completed unloads only. One batch changes the annual mean by 2.19 kg/day.

| Feed kg/day | v0.43 units | Operating case | Units simulated | Delivered kg/day |
| ---: | ---: | --- | ---: | ---: |
| 1,000 | 3 | Original pack with operating losses | 3 | 0 |
| 1,000 | 3 | Larger pack | 2 | 951.2 |
| 1,000 | 3 | Larger pack | 3 | 999.5 |
| 1,000 | 3 | Repairs | 3 | 927.1 |
| 1,000 | 3 | Repairs | 4 | 992.9 |
| 1,500 | 3 | 110 W ridge plug | 3 | 1,069.6 |
| 2,400 | 4 | One 350 W ridge dock | 4 | 1,920.0 |
| 2,400 | 4 | Two 350 W ridge docks | 4 | 2,400.0 |

The 1,000 kg/day nominal three-unit run captured 365,000 kg and delivered 364,800 kg. The balance increased onboard water from 1,200 to 1,400 kg. One 10-hour dock caps long-run throughput at 800 × 24 / 10 = 1,920 kg/day even with extra tankers. At 110 W the 1,778 Wh climb takes 17.96 h to recharge, extending occupancy beyond the nominal thaw time.

### Sensitivity to downtime

Each vehicle independently enters repair after 15% of returns, uniformly distributed over 30–90 hours. Seeds 43–74 use separate per-vehicle random streams. The decision rule in this study is the smallest fleet delivering at least 980 kg/day. Requiring that result in every sampled year selects four. These scenarios give no measured lunar reliability probability.

| Units | Mean kg/day | Observed range | Runs meeting threshold |
| ---: | ---: | ---: | ---: |
| 2 | 761.5 | 718.9–815.3 | 0 / 32 |
| 3 | 942.7 | 916.2–966.6 | 0 / 32 |
| 4 | 993.4 | 986.3–999.5 | 32 / 32 |
| 5 | 999.5 | 999.5–999.5 | 32 / 32 |

## What comes from Selene

See the [architecture note](https://github.com/dogum/selene-isru/blob/95f893693d43dfab3161fd88e1a6573b8bc18fb2/docs/model-ridge-tankers-v043.md), [TypeScript implementation](https://github.com/dogum/selene-isru/blob/95f893693d43dfab3161fd88e1a6573b8bc18fb2/packages/engine/src/modules/ridgePlant.ts), [Python mirror](https://github.com/dogum/selene-isru/blob/95f893693d43dfab3161fd88e1a6573b8bc18fb2/python/selene_isru/modules/ridge_plant.py) and [constants](https://github.com/dogum/selene-isru/blob/95f893693d43dfab3161fd88e1a6573b8bc18fb2/constants/constants.json). The small v043.json snapshot makes these tanker inputs portable. The upstream test checks every copied value.

- Ice density 917 kg/m³, 50% ullage, 3 mm spherical aluminum wall. Platform mass equals water, wall and cells divided by 1.5. Apply 38% margin to all dry components.
- For loaded mass M, climb energy per kg is 0.085 × 5.2 + 1.62 × 550 / (0.6 × 3600) Wh/kg. Divide by 140 Wh/kg and 80% usable depth to get cell mass per loaded kg. Solve M with cells and their associated margin and platform included. The result is 896.34 kg dry, including 12.94 kg of cells before margin. Climb and return use 1,449.53 and 396.18 Wh. The original return charges distance losses without subtracting potential energy.
- One leg takes 5,200 / 0.27 / 3,600 = 5.3498 h. Time away is 20.6996 h. The complete cycle adds the **larger** of fill time and 10 h. At 1,000 kg/day this is 39.8996 h. Fleet count is max(2, ceil(cycle / fill − 1e-9)).
- Drive power, sensible and latent ice heat and 365 W per tanker sum to 8.5603 kW at 1,000 kg/day. The steady calculation assigns one standing load to the mine and the others to the ridge. At 67.26 kg/day it gives two tankers totaling 1,792.69 kg dry. At 1,000 kg/day with 50 km of road it gives seven.

## Added operating model

The distance coefficient is converted to an effective rolling coefficient using Crr = 3.6 × 0.085 × 0.6 / 1.62 = 0.11333. This recovers the flat input at zero slip. Apollo-derived losses may already include slip. Adding an explicit term here is a stress case. No soil parameter has been fitted to this location.

For each segment of arc length L and rise dz, sin θ = dz/L. Reverse order and sign for the empty return. Wheel force is F = mg(sin θ + Crr cos θ). Utilization is |F| / (μmg cos θ) with μ = 0.42. A value above one blocks dispatch, including infeasible braking. Fractional slip is 0.13 × utilization. Speed is 0.27(1 − slip) m/s. Battery work in Wh is max(F,0)L / [3600 η(1 − slip)] plus 35 W times travel hours. Gravity can offset rolling work downhill and surplus braking energy is dissipated. The model assumes constant segment speed and adequate torque within the traction limit. It omits acceleration, road conflicts, thermal derating, cell aging and regenerative braking.

The original usable pack falls short of the 1,764.5 Wh loaded requirement. Bisection with structural mass feedback gives a continuous minimum multiplier of 1.22149, or 15.81 kg of cells before margin. The operating examples use an illustrative 1.5× pack, 2.718 kWh nameplate and 911.23 kg dry. They require 1,778.2 Wh uphill and 325.6 Wh downhill, taking 5.746 and 5.465 h. The minimum state of charge is 34.6%. Capacity is re-sized to the chosen route in each comparison.

Each unit starts empty and fully charged. A heap orders arrivals with ties broken by unit number. One extractor fills directly into the next tanker. Production that lacks a receiver is curtailed. The mine charger has an independent queue, so fill and charge can overlap. A ridge dock is held until both thaw and charging finish. Water is credited in a batch at thaw completion. Both stations use 350 W grid power per plug at 90% efficiency unless varied. No shared upstream power ceiling is imposed. Parked vehicles draw 365 W from shore, including during queues and repairs. Repair happens before rejoining the mine queue. Queue metrics can overlap and should not be summed. The energy ledger credits the entire thaw at delivery and meters charger input continuously. It excludes extraction, generation, link losses and downstream processing.

### Route evidence

Rolling, uniform and scarp are synthetic. Their 10 equal road lengths share only the aggregate distance and climb constraints. The rolling profile peaks at 22.10% grade. The scarp exceeds available traction. The numbers establish sensitivity to local slope, without identifying a path across the Moon.

Connecting Ridge is a **different, short transect**. Its 49 elevations come from [connecting-ridge.bin](https://github.com/dogum/selene-isru/blob/95f893693d43dfab3161fd88e1a6573b8bc18fb2/packages/app/src/assets/terrain/connecting-ridge.bin), Git blob 280a38a4fbf0d65d092dfcf76218ce209db3b874. The [generator](https://github.com/dogum/selene-isru/blob/95f893693d43dfab3161fd88e1a6573b8bc18fb2/python/tools/ridge_sites.py) samples the [Barker et al. LOLA terrain product](https://doi.org/10.1016/j.pss.2020.105119). We use the center row of the near grid, index 48, columns 0–48 of 97, signed little-endian int16 in 0.02 m units. Horizontal spacing is 5 m, net rise 13.56 m over 240 m horizontally. The outer rings retain skyline maxima and are unsuitable for driving profiles. The endpoints, lighting, soil, scenery and traffic are illustrative. The 3D scene exaggerates height, vehicle size and bends. The profile plot and energy calculation use metric samples.

## Adapters and verification

```python
from twin import Ops, simulate, size_fleet, minimum_pack, read_profile
from adapters import export

ops = Ops(failure=0.15, repair=60, seed=43)
print(size_fleet(1000, ops=ops))
print(minimum_pack())
run = simulate(rate=1000, fleet=4, ops=ops, trace_h=168)
export(run, "output/week")
short = simulate(route=read_profile("connecting.csv"), fleet=2)
```

Use `--profile` with CSV columns horizontal_m,elevation_m in increasing horizontal station order, with the ridge at or above the mine. Use `--params` with a flat JSON dictionary of Selene inputs. In checkout mode targetKgPerDay in that file overrides --rate. In standalone mode --rate sets the water rate directly. To consume an existing Python result, pass the result and corresponding normalized parameters to `adapters.from_selene`. An explicit alternate route changes the twin design, while the upstream field preserves the original plant.

- Run JSON contains parameters, baseline, segment forces, elapsed times, energy and state traces. CSV events give unit, start and end hours, phase, initial and final payload and initial and final battery Wh. Intervals that start before the requested trace cutoff retain their true end. Drive energy varies by segment. The viewer integrates those segments for partial drives.
- The sweep has 600 combinations of four profiles, five operating cases, five rates and six fleets. The reliability table summarizes 128 additional runs. Keep the seed and horizon with any comparison. Small differences above feed are possible when opening inventory is consumed.
- The tests check the original functions across eight input cases, three upstream supply options, terrain decoding, mass feedback, analytical capacity, reserve, exclusivity, continuity, partial intervals, invalid inputs and seeded repeatability. The sweep rejects absolute errors above 1e-5 kg, Wh or vehicle-hours.
- At both boundaries, water in vehicles plus captured feed equals deliveries plus closing inventory. Opening battery energy plus grid charging equals closing energy, motion and charge losses. Traction work minus braking equals rolling work plus potential energy change. Parked and moving hours sum to fleet hours.

The engineering tests establish implementation agreement and accounting. The results depend on assumed soil, electrical, depot and failure behavior. A surveyed route, measured drawbar curves and duty-cycle evidence would be needed for mission sizing.
