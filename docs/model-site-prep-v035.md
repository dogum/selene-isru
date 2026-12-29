# Site preparation v0.35

This continues the audit trail from
[`model-reactor-berm-v034.md`](model-reactor-berm-v034.md). Before this the
model built only with slag, which only a molten-regolith plant makes. NASA's
current plans start with plain digging, which any plant with excavators can do.

**What changes:**
- **Landing zones** (`nLandingZones`): each is a cut the lander sits in, with a
  berm that stops its rocket ejecta reaching the neighbours.
- **Habitat cover** (`tHabitatCoverM`, `dHabitatM`): raw regolith over a dome.
- **When** (`sitePrepTiming`): before the first product, or alongside production
  with the capacity mining leaves over.
- **Who digs**: the plant's own fleet, plus any extra excavators you land for it
  (`nPrepExcavators`).
- **The result:** a mining fleet is sized for mining, so a dry equatorial plant
  is slow to build with. One landing zone and 2.5 m of cover take the default
  MRE plant's two excavators 150 days. The polar plant's seventeen need 18.
- All of it is off by default, and nothing moves at the defaults.

> **Model boundary:** this counts regolith moved and days spent. It does not
> model the plume, erosion of the berm, radiation dose, or whether a habitat
> can carry the load. TypeScript/Python parity proves the two implementations
> agree, not that the answer is right.

## The landing zone

The geometry is the industrial area of NASA Kennedy's Lunar Innovation Park site
plan (Gelino et al. 2026, NTRS 20260000624):

- **Zone diameter** = 2 × landing accuracy + lander diameter: 15 m for a 5 m
  lander and 5 m accuracy.
- **Cut** 0.8 m deep.
- **Berm** 2.5 m tall, with a 1 m crest, 52° sides, and 20° end ramps.
- **Protection angle:** the steepest line from the lander's edge that still
  clears the berm. Ejecta flies out at about 3°, so the plan's 12° leaves room.

The plan also states numbers the model does not take as inputs, which makes them
a real check:

| | Model | NASA's plan |
|---|---|---|
| Berm base width | 4.91 m | 4.9 m |
| Zone spacing | 19.91 m | 19.9 m |
| Protection angle | 12.05° | 12.0° |
| Cut against berm fill | 141 m³ against 140 m³ | sized to balance |

`landing-ejecta` warns when the protection angle drops under 6°, twice the
expected ejecta. A 9 m lander at 15 m accuracy gets there with a 2.5 m berm.
`landing-zones-short` notes when the plant's own deliveries need more zones than
the case prepares, because a bare regolith zone is not reused.

## The habitat cover

NASA's 2026 small-business solicitation for softgoods habitats asks for 2–3 m of
raw regolith in a uniform layer. The model covers a hemisphere:

    mass = rho × (2/3) × pi × ((d/2 + t)³ − (d/2)³)

2.5 m over an 8 m dome is 618 t. That is the least regolith that gives the depth
everywhere. Loose regolith slides off a dome's steep flanks, which is why the
solicitation wants bags or straps; those are not modelled, and a free-standing
heap would take several times more.

## What it does

One landing zone and 2.5 m of cover, 814 t moved. The zone's cut supplies its
berm and part of the cover, so the fleet moves the larger of cut and fill, not
both.

| Plant | Fleet | Days | First product | Payback |
|---|---|---|---|---|
| Equatorial MRE, 1 t/day | 2 | 150 | day 30 → 150 | day 241 → 360 |
| … with 4 extra excavators | 2 + 4 | 50 | day 50 | day 261 |
| … with 10 extra excavators | 2 + 10 | 25 | day 30 | day 241 |
| … alongside production | 2 | 818 | day 30 | day 241 |
| Polar ice, 1 t/day | 17 | 18 | day 30 | day 237 |
| Ilmenite, 1 t/day | 121 | 2.5 | day 152 | day 586 |

- **Extra excavators are cheap here.** Ten add 0.66 t to a 51 t plant and win
  back the whole 120 days, because the plant still fits in one landing. They
  stand idle afterwards.
- **Working alongside production suits MRE poorly.** Mining uses 4.4 of the
  fleet's 5.4 t/day.
- **The order of work** is site works, then a buried or bermed reactor, then the
  overburden strip. Extra excavators speed up all three.
- **Energy** is 2.3 MWh, shown but not charged to the power plant. Before
  production the grid is idle.

## What stays out

- Access roads, shared berms, and zone reuse. Reusable pads are next. *(v0.59: haul roads done, see [`model-haul-roads-v059.md`](model-haul-roads-v059.md).)*
- Plume physics, secondary ejecta, and berm erosion by off-centre landings.
- Bags, straps, and the habitat's own structure. The load on it is reported
  (`coverPressurePa`, 6.1 kPa at 2.5 m), not checked.
- Radiation dose behind the cover. *(v0.58: done, see [`model-cover-dose-v058.md`](model-cover-dose-v058.md).)*
- Rework, stuck machines, and boulders.

## Tests

- `nasa-lunar-innovation-park` in `external-benchmarks.json`, checked in both
  suites.
- v0.35 anchors in both regression suites: mass, days, delay, payback, extra
  excavators, alongside mode, and the two warnings.
- Two new golden scenarios (226 vectors). The generator now rounds inputs before
  it simulates them. It used to simulate full precision and store 14 digits,
  which showed up here because spare capacity is a small difference of two
  larger numbers. The parity tolerance is unchanged.
- `site-prep.test.tsx`: rail visibility, timing switch, URL, campaign wording,
  scene mappings, and the berm mesh.

## Screens

![Equatorial site with three landing zones and a covered habitat](screenshots/site-prep/equatorial.png)

![Polar site with three landing zones and a covered habitat](screenshots/site-prep/polar.png)
