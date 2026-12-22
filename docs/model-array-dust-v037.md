# Dust on the solar arrays v0.37

This continues the audit trail from
[`model-landing-pads-v036.md`](model-landing-pads-v036.md). Lunar dust settles
on solar arrays by itself, and every landing from bare ground throws more. The
solar option carried neither.

**What changes:**
- **The array is sized for the dust it has gathered** by the end of the mission,
  or just before a cleaning (`dustCleanYears`).
- **Natural dust is on by default** at Chang'e-3's measured rate, 21.4 µg/cm² a
  year. Over five years it blocks 4.1% of the light, so the array grows 4.3%.
- **Landings** (`nDustLandingsPerYear`, `dArrayLandingKm`) are off by default. A
  reusable landing pad (v0.36) stops their share.
- **The result: landings matter far more than the Moon does.** Two bare-ground
  landings a year, 1 km away, block 47% of the light in five years. The Moon's
  own dust blocks 4%.
- **No default plant moves.** Fission is lighter at both sites with or without
  dust. The solar option's mass rises 0.4% at the equator and 0.9% at the pole,
  and the solar/fission crossover shifts from 3.28 to 3.26 kWe.

> **Model boundary:** the landing curve is a 1991 model fitted to one
> measurement. Rates of natural dust disagree by a factor of five.
> TypeScript/Python parity proves the two implementations agree, not that the
> answer is right.

## Where the numbers come from

- **Light lost.** NASA CR-4404 (Katzan & Edwards 1991) works out how much light
  a layer of lunar soil blocks: 50% at 3.5 mg/cm² if grains are spheres and 75%
  if they are cubes. It expects real soil to be at least as bad as cubes, so the
  model uses exp(−0.396 m).
- **Natural dust.** Chang'e-3's crystal balance recorded 21.4 µg/cm² a year, 1.9
  m above the ground (Li et al. 2019). Hollick & O'Brien 2013 read about 100
  from Apollo's dust detectors, and that reading is disputed. The higher rate
  would block 18% in five years.
- **Landings.** CR-4404 spreads one Apollo landing's dust by speed (70 ± 100
  m/s) and angle (up to 1°), scaled to the 1 mg/cm² Surveyor III took 155 m from
  Apollo 12.

## Check

I rebuilt the landing curve from the report's formula and table. The report
prints values at 1 km for its three models:

| | Model 1 | Model 2 (used here) | Model 3 |
|---|---|---|---|
| This rebuild | 0.83 | 0.148 | 0.0011 |
| CR-4404 | 0.83 | 0.14 | 0.001 |

**The curve runs high far away.** The rebuild only matches if the dust is not
thinned as it spreads over a wider circle. With that thinning, model 2 at 1 km
would be 0.023 mg/cm², six times less. The report does not mention it. The model
keeps the published curve and says so in the input's notes.

## What it does

Polar ice at 1 t/day, five years, solar option:

| Dust | Light reaching cells | Array | Solar option |
|---|---|---|---|
| None | 100% | 9,850 m² | 310.8 t |
| Natural (default) | 96% | 10,277 m² | 313.7 t |
| Natural at the Apollo rate | 82% | 12,007 m² | 325.3 t |
| 2 bare landings a year at 1 km | 53% | 18,450 m² | 368.5 t |
| … cleaned yearly | 88% | 11,168 m² | 319.7 t |
| 2 bare landings a year at 500 m | 16% | 62,151 m² | 661.5 t |
| 2 landings a year on a pad | 96% | 10,277 m² | 313.7 t |

`array-dust` warns when a plant that runs on solar loses more than half its
light.

## Radiators

**Unchanged, on purpose.** The sources disagree on the sign:

- CR-4404 finds a thin layer on a hot radiator slightly helps, 105% at 1 mg/cm²,
  because soil radiates better than the coating.
- Gaier's NASA tests changed emissivity by −16% on white paint and +11% on
  silvered Teflon.
- The effect Apollo suffered was dust absorbing sunlight, and the model's
  radiators carry no sunlight at all.

`epsRad` is already an input for anyone who wants to test a dirty coating: 16%
off its 0.85 is 0.71.

## What stays out

- Sunlight on radiators, clean or dusty.
- The lander's size: CR-4404 expects a bigger engine to throw more dust farther.
- Berms. The v0.35 berm shades its neighbours, not arrays a kilometre away.
- Cleaning that leaves dust behind, or wears the array. CR-4404 doubts arrays
  can be restored at all; the model assumes they are.
- Dust from driving and digging, and dust on lasers and receivers.

## Tests

- `katzan-edwards-1991-landing-dust` in `external-benchmarks.json`, in both
  suites.
- v0.37 anchors in both regression suites. The v0.33 solar anchors now run with
  no dust, so they still test NASA's storage and beaming designs. The crossover
  anchors moved from 3.278 to 3.265 kWe and from 2.402 to 2.380.
- Two new golden scenarios (230 vectors).

## Screens

![Power panel with bare-ground landings dusting the arrays](screenshots/array-dust/power.png)
