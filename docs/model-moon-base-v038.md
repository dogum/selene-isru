# The Moon Base site v0.38

This continues the audit trail from
[`model-array-dust-v037.md`](model-array-dust-v037.md). NASA plans its Moon Base
near the south pole, where some ridges are sunlit most of the year. SELENE had
an equatorial soil plant and a polar ice plant in a dark crater, and nothing in
between.

**What changes:**
- **A third site, `ridge`,** shown as MOON BASE. It runs the equatorial
  molten-regolith plant in polar light: the Sun is up 71% of the time, the
  longest shadow lasts 117 hours, and arrays see the Sun directly, so there are
  no lasers.
- **A crew camp on the same power system** (`outpostLoadKw`). The default is
  28.05 kW around the clock, NASA CR-2020-220368's six-person base camp.
- **Smaller cargo landers** (`landerPayloadKg`), for NASA's 2 t, 5 t, and 8 t
  commercial classes. It works at every site and is off by default.
- **Presets for NASA's three phases,** and a guided tour through them.
- **The other two sites do not move.**

> **Model boundary:** the phase presets are this model's plants at NASA's
> planned scales, not NASA's designs. TypeScript/Python parity proves the two
> implementations agree, not that the answer is right.

> Since [v0.39](model-ridge-sites-v039.md) the Moon Base stands on a named ridge with its
> own sunlight, and Phase 1 runs on solar there. The table below is the generic ridge
> (`ridgeLocation=manual`), which still gives these numbers.

## The three phases

> Superseded in part by [v0.40](model-mre-reactor-v040.md): Phase 1's plant now needs
> 19.5 kW and three landings, because one small reactor loses far more heat.

*(Superseded: [v0.46](model-highland-soil-v046.md) gives the site its own soil.)*

Highlands regolith in each:

| | Phase 1, to 2029 | Phase 2, 2029–2032 | Phase 3, from 2032 |
|---|---|---|---|
| NASA's planned cargo | ~4 t | ~60 t | ~150 t |
| Lander payload | 2 t | 5 t | 8 t |
| Oxygen (assumed) | 10 kg/day | 100 kg/day | 1,000 kg/day |
| Camp (assumed for Phases 1 and 3) | none | 28 kW | 60 kW |
| Total power | 10.0 kW | 126.6 kW | 1,040 kW |
| Plant and power landed | 3.28 t | 8.93 t | 52.8 t |
| Landings | 2 | 3 | 8 |
| Solar option | 3.03 t | 38.2 t | 316 t |
| Fission option | 3.00 t | 6.81 t | 32.1 t |
| Payback | day 1,116 | day 443 | day 448 |

- **Phase 1 is out of reach at this scale.** The smallest plant the model sizes
  needs twice NASA's planned 5 kW demonstration and most of the phase's cargo.
- **Phase 1 is also a tie between solar and fission.** At 85% sunlight, solar
  wins by 0.1 t.
- **Phase 2 differs from NASA's plan.** The model picks fission; NASA plans solar
  and radioisotope power until Phase 3. A plant that makes oxygen through a
  five-day shadow pays for it in storage. If the longest shadow is 24 hours
  instead of 117, solar falls from 38 t to 10 t, still behind fission's 6.8 t.
- **One power system for camp and plant is cheap.** In Phase 2 the camp adds
  0.91 t. That tips the plant from two landings to three, so its payback slips
  from day 288 to day 443.

## How it counts

- **The camp's power is grid power, not process energy.** `gridPowerW` includes
  it, the energy ledger lists it as its own node, and energy per kilogram of
  oxygen leaves it out.
- **The plant pays for the whole power system,** the camp's share included. That
  makes its payback look worse than a shared bill would.
- **A smaller lander lands the same share of its launch mass** as the large one.
  Real small landers do worse.
- **Ilmenite reduction is not offered.** Polar highlands soil has very little.

## Check

NASA CR-2020-220368 sizes power for the same camp at 30° north:

| | Study | Model |
|---|---|---|
| Fission, camp alone, 1.99 km away | 4,853 kg | 2,864 kg |
| Fission, camp and a 25.8 kW oxygen plant | 8,939 kg | 3,789 kg |
| Solar with fuel cells, camp alone | 12,805 kg | 23,920 kg |

**The ranking agrees and the masses do not.** The study uses 10 kWe Kilopower
units, three for the camp; the model sizes one larger reactor. Its solar option
is heavier because its fuel cells store 600 Wh/kg against the study's 831. Both
differences favour fission, so treat a close call as leaning solar.
*[v0.53](model-batteries-v053.md) puts the fuel cells at NASA's later designs, and the
solar camp falls to 1.59 times the study's mass.*

## What stays out

- The camp itself: habitats, rovers, suits, supplies, and crew landers.
- Where on the ridge (done in [v0.39](model-ridge-sites-v039.md)). NASA's candidate regions differ in light and shadow; the
  defaults are the polar site's Shackleton-rim study values.
- A ridge's own surface temperature (done in [v0.47](model-measured-temperatures-v047.md)). Soil enters the melt, and the tanks see the
  ground, at the same input temperatures as at the other sites.
- Ice from the crater next door, hauled up to the ridge. That stays in the
  backlog.
- A Custom Site catalog for the ridge. Custom Site keeps its two environments.
  (Done in [v0.61](model-planner-moon-base-v061.md).)
- The scene lifts the Sun to about 7° so the plant can be seen; the real one
  stays within about 1.5° of the horizon. The main habitat is drawn even when
  the camp load is zero.

## Tests

- `colozza-2020-base-camp` in `external-benchmarks.json`, in both suites, with
  its misses pinned.
- v0.38 anchors in both regression suites, including that a camp load does
  nothing at the other sites.
- `moon-base.test.tsx`: rail, links, phases, tour, scene counts, exports' names.
- Ridge cases in the golden vectors, a third of the sampled points among them
  (237 vectors), and a ridge time series.

## Screens

![Phase 1 pilot plant on solar arrays](screenshots/moon-base/phase-1-solar.png)
![Phase 3 base with a camp and a fission plant](screenshots/moon-base/phase-3.png)
