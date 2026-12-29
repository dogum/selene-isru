# A polar plant on the ridge, fed by tankers v0.43

This continues the audit trail from
[`model-brayton-design-point-v042.md`](model-brayton-design-point-v042.md). It closes the
architecture item [v0.4](model-fidelity-v04.md) and [v0.6](model-propellant-v06.md) left
open.

**What changes:**
- **The polar plant can stand on the sunlit ridge.** Only the mine and the ice extractor
  stay in the crater. Tankers drive the water up. This is the layout NASA's 2020 study
  chose.
- **The mine below can be powered three ways:** a cable from the ridge, laser beams, or a
  small reactor of its own.
- **The ridge wins on sunlight and loses on fission.** Without a reactor, a tonne of water
  a day lands 119 t from the ridge against 326 t from the crater. With one, the crater
  lands 23.1 t and the ridge at least 28.8 t.
- **The crater is still the default,** and none of its results move.
- The "NASA baseline" preset now runs on the ridge, as the study does.

> **Model boundary:** this compares two concepts at steady state. It does not plan a
> route, check a slope, or show that a rover could make these drives.

![The ridge plant, its tankers on the road up, and the cable down to the mine](screenshots/ridge-tankers/overview.jpg)

## The layout

[Kleinhenz & Paz 2020](https://ntrs.nasa.gov/citations/20205007966) put the mine in
shadow and the plant 3.5 km away on a ridge, 5.2 km by road and about 550 m higher.
Vapor from the extractor freezes straight into a tanker parked beside it. When the tanker
is full it drives up, thaws, and pumps out, and another takes its place below.

`polarLayout` switches between that and the crater plant. `minePower` picks the mine's
supply.

## The tankers

One tanker is sized by the study's own rules:

```
tank      a 3 mm aluminium sphere, half empty when full of ice
battery   one loaded climb, at 140 Wh/kg and 80% depth of discharge
platform  (water + tank + battery) / 1.5
margin    38% on all three
```

The battery carries itself, so its mass is solved in closed form. The energy for the
climb is

```
Wh per loaded kg = 0.085 x route km + g x climb / drive efficiency
```

The 0.085 comes from the Apollo 15 rover, which used 17.5 and 20.5 A-h at 36 V on its
first two drives ([NASA TR R-401](https://ntrs.nasa.gov/citations/19730008090), Table 5).

The fleet is one tanker filling, plus enough to cover the drive up, a 10 h stop, and the
drive back. It is never fewer than two.

**Check, not fitted:**

| NASA's case, 15 t of water a year | NASA | Model |
|---|---|---|
| Tankers | 2 | 2 |
| Both, empty | 1,833 kg | 1,793 kg |
| Power at the mine, with the study's 20% margin | 22 kW | 21.6 kW |
| Power on the ridge, with the same margin | 46 kW | 46.7 kW |

The two powers check where each load sits, not its size: the heater, electrolysis, and
liquefaction were already calibrated to this study. The ridge figure leaves out 5.8 kW
that cools a stored reserve the study does not keep.

The study does not state a driving speed. The model takes RASSOR's 0.27 m/s, which sets
only the hours on the road.

## What it costs

Landed mass, with the lighter of solar and fission in each case:

| Case | Crater | Ridge, cable | Ridge, mine reactor | Ridge, beams |
|---|---|---|---|---|
| 10 kg/day of water | **3.0 t** | 4.3 | 5.0 | 6.1 |
| 100 kg/day of water | **4.7 t** | 8.5 | 7.2 | 18.5 |
| 1,000 kg/day of water | **23.1 t** | 35.4 | 28.8 | 136.4 |
| 1,000 kg/day made into propellant | **74.9 t** | 87.1 | 81.7 | 187.0 |
| NASA's case, 67 kg/day into propellant | **7.9 t** | 11.4 | 12.3 | 17.8 |

- **The mine is where the power goes.** Heating icy soil takes 262 of the 278 kW in a
  water plant, so moving the rest up saves the crater little. In a propellant plant the
  ridge carries 605 of 868 kW.
- **A cable beats beams everywhere here.** For the 262 kW mine it weighs 8.3 t with its
  converters and loses 13%. NASA's 2026 beaming station would need 245 beams and 78 t.
- **Distance hardly matters, as the study found.** Its own threshold is near 50 km. Here a
  50 km route takes seven tankers instead of three and adds 4.7 t.

The ridge's case is sunlight. The solar plant's own mass, whichever source is lighter:

| | Crater, beamed | Ridge, cable to the mine |
|---|---|---|
| 1,000 kg/day of water | 314 t | 96 t |
| 1,000 kg/day into propellant | 998 t | 274 t |
| NASA's case | 71 t | 20 t |

NASA's study leaves the power source out of its totals. So the two do not disagree: it
chose the ridge to avoid powering a whole plant in the dark, and this model prices the
reactor that would do it.

![The energy panel with the tankers as a stage of their own](screenshots/ridge-tankers/energy.jpg)

## In the app

- **Plant layout** is a new input group at the pole. Inputs that cannot act in the chosen
  layout are hidden.
- The scene moves the plant and the habitat to the rim, cuts a road up the wall, and
  drives up to four tankers on it. The mine's cable, reactor, or beam appears below.
- The stops are shortened and the route is squeezed into one crater wall, so the scene
  does not show the real slope or timing. The inspector says so.
- The power panel marks its load at what the ridge has to make, including the cable's
  loss.
- Custom Site still plans the crater plant only.

![A tanker parked beside the ice extractor, with the mine's substation behind](screenshots/ridge-tankers/mine.jpg)

## Not in this pass

- **Sunlight for the thaw.** Melting the ice takes 7.4 kW at a tonne a day and is charged
  as electric heat. The study lets sunlight do it.
- **Slip, slopes, and route finding.** Cold crater soil could raise the driving energy; at
  3.5 times more, the plant gains 0.1 t.
- **A cable for the crater plant's solar option.** *Shipped in
  [v0.52](model-crater-cable-v052.md): on sunlight alone the crater and the ridge now land
  within 1% of each other.* It still beams. A cable would make it
  much lighter and stays in the [backlog](backlog.md).
- **Beam outages at the mine alone.** With beams, an imported profile's lost sight of
  the receiver is charged to the whole ridge plant's arrays, which is conservative.
- **The mine's own rest.** Its loads run around the clock, and the ridge's storage carries
  them through the dark.
- **A crew's trips** between the two sites, and spares for tankers beyond the fleet-wide
  rate.

## Size and tests

- 247 parity vectors, six of them named ridge plants.
- The engine's size limit rises from 288 to 304 KiB for the new model and its sources.
