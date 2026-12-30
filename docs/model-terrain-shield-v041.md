# A reactor behind terrain, and converters that need cooling v0.41

This continues the audit trail from
[`model-mre-reactor-v040.md`](model-mre-reactor-v040.md). It closes two items left
open since [v0.29](model-siting-horizon-v029.md) and
[v0.30](model-excavation-converters-v030.md).

**What changes:**
- **A fourth reactor siting: behind a hill or in a dip.** Ground that is already
  there hides the reactor from the outpost, so its shield protects only the
  plant's own equipment.
- **It is the lightest siting for every plant tried except the largest.** The
  default plant lands 49.3 t, against 51.3 t on open ground and 51.2 t buried,
  each at its best separation.
- **The converters at both ends of the cable now need radiators.** They cost the
  default plant 1.8 t, and a DC line 5.8 t.
- **The outpost's controls draw 500 W.**
- Four new inputs, all sourced. 85 of 264 are design assumptions.

> **Model boundary:** the dose comes from one NASA geometry, a 3 m deep depression,
> with the reactor's power unstated. This is a comparison between concepts, not a
> dose calculation, and nobody should site a reactor with it.

![The default plant's reactor behind a natural rise](screenshots/terrain-shield/equatorial.jpg)

## Terrain

[Levinsky et al. 2026](https://ntrs.nasa.gov/citations/20260002517) ran Monte Carlo
doses 1 km from a fission reactor on flat ground, behind a 3 m hill, and in a 3 m
deep crater. In the crater with **no shield at all**, a crew member would get
0.093 rem/yr from neutrons and 0.0031 from gamma rays. The limit is 5 rem/yr. The
authors conclude that the shield should then be designed for maintenance and for
the converters and electronics.

**Clear distance.** Taking the dose as proportional to reactor heat and falling as
1/d²:

```
d_clear = 1 km · sqrt(0.0961 / 5 · Q / 175 kWt)
```

139 m for NASA's 175 kWt reactor, 0.35 km for the polar plant, 0.68 km for the
default plant, 2.15 km at 10 t/day.

**Shield.** `MshieldTerrainKg` = 700 kg at 175 kWt, growing with heat as every other
shield does. No source gives a shield for this case, so this is the lightest NASA's
current design uses, at 2 km, where it still protects its own converters
([Mason 2025](https://ntrs.nasa.gov/citations/20250000841)). Inside the clear
distance it grows as a surface shield does. It never exceeds a surface shield.

### Which siting is lightest

Landed mass [t], each siting at its own best separation [km]:

| Plant | Open ground | Behind terrain | Berm | Buried |
|---|---|---|---|---|
| Polar, 1 t/day of water | 22.55 at 1.9 | **21.40 at 0.35** | 23.94 at 0.2 | 23.02 at 0.1 |
| Moon Base, 10 kg/day | 4.22 at 1.9 | **3.51 at 0.15** | 5.02 | 4.50 |
| Moon Base, 1 t/day | 52.00 at 1.55 | **50.05 at 0.7** | 53.39 | 51.89 |
| Equator, 100 kg/day | 7.72 at 1.95 | **6.89 at 0.25** | 8.80 | 8.13 |
| Equator, 1 t/day | 51.26 at 1.55 | **49.35 at 0.7** | 52.66 | 51.18 |
| Equator, 10 t/day | 455.3 at 0.85 | 455.3 at 0.85 | 451.3 | **447.4** |

At 10 t/day the reactor is so strong that terrain alone needs 2.15 km, and the
cable costs more than the shield it saves.

### Is there such ground?

The model does not check. The six named ridges were checked against NASA's 5 m
elevation, using the building spots of [v0.39](model-ridge-sites-v039.md). A pad
counts when at least 34 m of regolith stands between the reactor and every part of
a 120 m wide plant, seen from 10 m up, and its slope is 10° or less.

> **Updated by [v0.50](model-sharper-ground-v050.md):** on sharper ground de Gerlache
> rim's nearest pad is 325 m away. The others do not move.

| Ridge | Nearest pad | Compass hidden at 0.5 / 1 / 2 km |
|---|---|---|
| Connecting ridge | 275 m | 44 / 94 / 100% |
| Shackleton rim | 275 m | 73 / 98 / 92% |
| Peak near Shackleton | 275 m | 43 / 79 / 91% |
| de Gerlache rim | 200 m | 64 / 88 / 93% |
| Leibnitz beta plateau | 200 m | 68 / 72 / 77% |
| Malapert massif | 225 m | 69 / 81 / 95% |

`python/tools/ridge_sites.py` prints these as `hiddenReactorPads`. A ridge falls
away on both sides, so hiding a reactor there is easy. The crater plant's reactor
stands on the rim, out of sight of the floor. Flat mare is different: the
equatorial plant needs a crater or a hill nearby.

## Converters

Each kilowatt lost at the ends of the cable is heat at 333 K
([Mason 2006](https://ntrs.nasa.gov/citations/20060011236)), and electronics that
cool cannot shed much per square metre: about 2.9 m² per kW in 250 K surroundings.
[Oleson 2022](https://ntrs.nasa.gov/citations/20220012395) gives the mass: 218 kg of
radiators, heat pipes, and cold plates for 21.3 m², or 10.2 kg/m².

**Check, not fitted.** For that same 40 kWe plant the model loses 5.4 kW at the
reactor and 2.3 kW at the outpost, before control power. NASA's design rejects 5.1
and 2.0 kW.

| | Lost | Radiator | Mass | Plant lands |
|---|---|---|---|---|
| Default, AC | 61 kW | 177 m² | 1.80 t | 51.7 t |
| DC line | 197 kW | 572 m² | 5.84 t | 58.4 t |
| Stirling | 173 kW | 503 m² | 5.13 t | 58.5 t |
| Polar | 16 kW | 47 m² | 0.48 t | 23.1 t |

**Recalibration.** NASA's whole-system masses already contain this cooling, so the
other terms shrink to keep the totals: reactor 1.91 → 1.69 kg/kWt, Brayton
conversion 7.21 → 6.37 kg/kWe, Stirling 18.17 → 14.64, thermoelectric 11.63 → 9.90.
The marginal masses of Mason 2001 still hold. With its cooling, Stirling conversion
comes to 18.83 kg/kWe, against 18.81 in NASA's FSP design. That is closer than the
old 18.17, and it was not fitted.

**What moves.** The default plant lands 51.7 t, from 51.6 t. The 10 kg/day Moon Base
pilot lands 4.53 t. The Stirling and Brayton cross at 141 kWe rather than 148;
Mason 2025 puts it at 90.

## Tried and dropped

**Converter mass by cable form.** The backlog asked for it. Mason 2006 says the
choice "does not significantly" change power management mass, and two newer NASA
studies ([Csank 2025](https://ntrs.nasa.gov/citations/20250000763),
[Pike 2026](https://ntrs.nasa.gov/citations/20260004025)) also find AC and DC
comparable. AC now wins on lost power and the cooling it needs, not on an
invented mass.

## Limits

- **One geometry.** A deeper dip or wider hill would do better, a gap in the ridge
  much worse. The hill table in the paper repeats the shielded crater's numbers, so
  only the crater's are used.
- **The reactor's side of the hill is closed to people.** Neither the lost ground
  nor the longer drives are counted.
- **Reactor heat is assumed** to be the 175 kWt of NASA's 40 kWe design. If the
  study's was smaller, the clear distance is too short.
- **Hot ground.** Oleson 2022 found no layout that cools its electronics at the
  equator at noon. The model's constant 250 K surroundings hide this.
- **Digging energy** for a buried reactor is still not charged. It is one small,
  early job.
- **Auxiliary loads** beyond the 500 W, and the solar option's own controls.

## Tests

- v0.41 anchors in both regression suites. Older eras pin the new terms to zero.
- `levinsky-2026-terrain-dose` and `oleson-2022-converter-heat` in
  `external-benchmarks.json`, in both suites.
- `fission-terrain-300m` and a seventh of the sampled cases in the parity vectors
  (239 in all).
- `fission-converter.test.tsx`, `bindings.test.ts`, `readme.test.ts`.
- **Size budget:** raised from 272 to 288 KiB; the engine is 283 KB.
