# Reusable landing pads v0.36

This continues the audit trail from
[`model-site-prep-v035.md`](model-site-prep-v035.md). A bare landing zone holds
one lander. This adds pads that can be landed on again, built by any plant with
power. The model's older pad is cast from slag, which only a molten-regolith
plant makes.

**What changes:**
- **`nLandingPads`** pads, each a sintered inner disc and an outer ring by
  method (`padMethod`): `sintered`, `polymer`, or `gravel`.
- **What it costs:** landed equipment and polymer, days of construction, and
  energy, with `padPowerKw` setting how fast the sintering goes.
- **The result:** give the sintering more of the plant's power. Before the first
  product that power is idle. At 200 kW a sintered pad lands 5.2 t and finishes
  inside commissioning. At 50 kW it lands 1.7 t and delays the default plant by
  44 days.
- It is off by default, and nothing moves at the defaults.

> **Model boundary:** no such pad has been built on the Moon. The study behind
> these numbers puts the methods at TRL 3–4. Wear, cracking, and repair are not
> modelled, so a pad here lasts forever. TypeScript/Python parity proves the two
> implementations agree, not that the answer is right.

## Where the numbers come from

Metzger & Autry 2022, *The Cost of Lunar Landing Pads with a Trade Study of
Construction Methods* (arXiv:2205.00378). Its pad has a 12 m radius inner disc
that takes the plume's heat and pressure, and an outer ring to 27 m that only
has to stop soil lifting.

- **Sintering energy:** 19.7 MWh over the 7.6 cm inner disc and 67.8 MWh over
  the 2.5 cm ring, 43.5 and 36.9 kWh/m².
- **Time** is that energy over the power given to it, plus 0.79 days of grading
  and compacting.
- **Equipment** is 23.5 kg per kW: 17.5 of microwave generators and the rovers
  that carry them. Grading and compacting add 0.5 t.
- **Polymer:** 3.92 kg/m² landed from Earth, 7.2 t a pad, with 112 kg of
  equipment; 0.56 days a pad.
- **Gravel:** rock raked and sorted from the regolith; 1 t of equipment and
  35.4 days a pad.

**Pavers are left out.** The study's Table 1 gives the outer ring 55.9 MWh in
21.8 days at no more than 44 kW. That energy in that time needs 107 kW, so at
least one of the three is wrong and I can't tell which.

## Check

The rates above come from Table 1's 200 kW set. The study then sizes other
systems for other economics, which were not used:

| System | Time, model | Time, study | Rovers and generators, model | Study |
|---|---|---|---|---|
| Sintered, 91.4 kW | 40.7 days | 41.6 | 2,148 kg | 2,133 kg |
| Polymer ring, 155 kW | 6.6 days | 6.8 | 3,643 kg | 3,611 kg |
| Sintered, 18 kW, held to 270 days | 203 days | 270 | 423 kg | 416 kg |

The last row misses on time. The study's schedule-limited systems take about 1.3
times longer than their energy and power imply, and it does not say why. Slow
pads here are optimistic by that much.

## What it does

One pad at the default size, built before the first product:

| Method | Power | Landed | Days | MRE payback | Polar ice payback |
|---|---|---|---|---|---|
| None | | | | day 241 | day 237 |
| Sintered | 50 kW | 1.7 t | 74 | day 285 | day 292 |
| Sintered | 200 kW | 5.2 t | 19 | day 241 | day 238 |
| Gravel ring | 50 kW | 2.7 t | 53 | day 264 | day 271 |
| Polymer ring | 50 kW | 9.0 t | 18 | day 242 | day 238 |
| Cast slag, 30 m × 0.3 m (Construction) | | | 185 days of slag | day 241 | not possible |

- **Added mass barely shows in payback** while the plant still fits in one
  dedicated landing. With shared landers every tonne counts.
- **A pad against bare zones:** three zones take the MRE plant's two excavators
  140 days. A pad needs none of the mining fleet.
- **The slag pad waits for the plant**, because its material is the plant's
  waste. The new pads can be ready before the first delivery after the plant.
- `pad-power` warns when the sintering is given more power than the plant's
  supply carries.

## What stays out

- Pavers, for the reason above; fabric mats; solar and infrared sintering.
- Charging the sintering power to the plant. Before production it is idle.
  Alongside production, 50 kW is 5% of the default plant's supply and 19% of the
  polar one's.
- The pad's size from the lander's thrust and plume.
- Wear and repair, the pad's own berm, and roads to it.

## Tests

- `metzger-autry-2022-landing-pads` in `external-benchmarks.json`: the three
  systems in the check above, in both suites.
- v0.36 anchors in both regression suites, and two new golden scenarios (228
  vectors).
- `site-prep.test.tsx`: rail visibility, method switch, URL, campaign wording,
  and the scene's pads and zones sharing its spots.
- The engine's size ratchet rose from 256 to 272 KiB for v0.34–v0.36.

## Screens

![Equatorial site with a sintered pad and a bare zone](screenshots/landing-pads/equatorial.png)

![Polar site with two gravel-ringed pads](screenshots/landing-pads/polar.png)
