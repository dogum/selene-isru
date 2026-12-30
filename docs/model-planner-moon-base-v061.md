# v0.61: the Moon Base in Custom Site, on its real ground

The planner can now lay out a Moon Base on any of the six named ridges, and an equatorial plant
beside any of the four Apollo landings. Everything it draws follows the ground, and a design's
inputs can be changed without leaving the planner.

Custom Site is a TypeScript-only screening layer, not checked against the Python mirror. Nothing
here is validated hardware performance.

![The Moon Base reference design in the planner, on Connecting Ridge](screenshots/custom-site/moon-base-planner.jpg)

![The same design in Explore, with the ridge's own skyline](screenshots/custom-site/moon-base-explore.jpg)

## What it shows

Both reference designs make 1,000 kg of oxygen a day by molten regolith electrolysis.

| | Equatorial reference | Moon Base reference |
|---|---|---|
| Grid power required | 1,031 kW | 1,069 kW, 28 kW of it for the crew camp |
| Soil moved | 3.8 t/day | 2.7 t/day |
| Excavators the engine sizes | 2 | 1 |

These are the same numbers as the authored Moon Base with the same inputs, and a test holds
them together.

## What changed

**The Moon Base environment.** It takes the molten regolith plant, power hub, tanks, landing
system, casting yard, and habitat already in the equatorial catalog, with the same required steps
and ratings. Their `equatorial.*` kind IDs are unchanged, so every saved design still opens. The
ilmenite kinds stay at the equator, because highland soil holds almost none. The document stays at
version 1; a build from before this release refuses a `ridge` design rather than misreading it.

**Real ground.** The planner stands on the same NASA elevation as the authored sites. Picking a
place also applies its sunlight, temperatures, or soil, as it does there. The polar crater and the
two hand-set locations keep their generated ground.

**Level benches.** Each footprint gets a level bench, 1.5 m wider than the footprint, that slopes
back to natural ground over the next 3 m. It sits at the mean height of the ground it covers, so
cut and fill nearly balance. The grid, planning boundary, clearances, routes, and placement preview
are laid over the drawn ground. Until now they were flat, and bumps cut through them.

**Inputs in the planner.** The left panel now switches between EQUIPMENT and INPUTS. Before this
release a design's inputs could be changed only by editing its file, including the feedstock choice
that [v0.60](model-planner-ilmenite-v060.md) describes. One slider gesture is one undo step.

**Two fixes.** Picking an Apollo landing area used to reset every other input to its default; it
now changes only what belongs to the place. The planner's camera no longer tilts away when a
place's ground finishes loading.

## Limits

- **Grading is drawn, not counted.** The reference layout's benches cut about 400 m³ at Connecting
  Ridge and 980 m³ at Malapert Massif. At the model's soil density that is as much soil as the
  plant mines in about nine and twenty-one months. No energy, time, or fleet is charged for it.
  The volume comes from the drawn benches, partly on generated bumps finer than NASA's 5 m
  samples, so it shows the scale and no more.
- Route lengths are still measured flat, and slopes do not change haul energy or stop a placement.
- The planner's Sun stays fixed at the start of the day.
- Phones can review a design but not change its inputs.
