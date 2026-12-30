# Fission power strings v0.31

This continues the audit trail from
[`model-excavation-converters-v030.md`](model-excavation-converters-v030.md).
v0.22 and v0.23 left three items open:
- **Unit size:** the model scaled one continuous converter, so it saw neither
  whole units nor the redundancy a crewed site carries.
- **Small-plant fixed masses:** nothing in a small fission plant failed to
  shrink with power, so the model missed Mason 2001's finding that a Stirling
  is lighter than a Brayton below about 100 kWe.
- **The radiator's economy of scale:** an areal mass that might fall with panel
  size.

**What changes:**
- **A power-string layout switch, `powerStrings`,** from NASA's own trades:

  | Layout | Strings | Installed capacity | Source |
  |---|---|---|---|
  | **4 × 25%** (default) | 4 | 100% | Mason 2025 baseline: no less than 75% power after any single failure |
  | 2 × 50% | 2 | 100% | Mason 2025 |
  | 1 × 100% | 1 | 100% | Mason 2006's single Brayton unit |
  | 3 × 50% | 3 | 150% | Mason 2001: three engines, two needed |
  | 4 × 50% | 4 | 200% | Mason 2025: full power after a failure |
  | 2 × 100% | 2 | 200% | Mason 2025: full power after a failure |

- **A fixed mass per string, by converter:**
  - **What it is:** the mass each string carries whatever its power, fitted to
    Mason 2025's string trade.
  - **Brayton:** 234 kg, for turbomachinery that loses its economy of scale in
    small units.
  - **Stirling:** 129 kg.
- **Spare capacity carries its own conversion and radiator.** As in Mason 2001,
  each engine has its own radiator. `power.radiatorM2` is now the installed
  area.
- **The radiator's areal mass stays constant with size.** Both sources build or
  scale radiators linearly. This item closes without a model change.
- **At the defaults:**
  - The four strings add 0.94 t: the plant lands 51.32 t, from 50.38 t.
  - The solar/nuclear crossover rises from 2.06 to 3.23 kW at the equator and
    from 4.50 to 7.05 kW at the pole.

> **Model boundary:** the per-string mass is one number fitted to one NASA
> trade at 40 kWe, not a design of each converter. One reactor feeds every
> string; a second reactor is not modelled. The model's absolute masses stay
> lighter than NASA's near-term 10–100 kWe systems. TypeScript/Python parity
> proves the two implementations agree, not that the answer is right.

## Why

- **NASA designs in strings.** Mason 2025's 40 kWe FSP baseline runs four
  strings at 25%. Each has its own power conversion unit, heat rejection, and
  power channel, so any single failure leaves at least 75% of the power.
- **Fewer, larger strings are lighter, more so for a Brayton.** Two 50% strings
  in place of four 25% strings save:
  - 12% of the GC-Brayton's system mass, "due to the favorable
    economies-of-scale with the turbomachinery";
  - 7% of the HP-Stirling's.
- **Redundancy costs mass.** 4 × 50% and 2 × 100% keep full power after a
  failure:

  | Layout | GC-Brayton | HP-Stirling |
  |---|---|---|
  | 4 × 50% | +18% | +30% |
  | 2 × 100% | +7% | +23% |

- **Small plants favour the Stirling:**
  - **Mason 2025:** the Stirling is lighter below about 90 kWe (Table V).
  - **Mason 2001:** the Stirling is 14% lighter at 10 kWe (Table 3).
  - **The model before v0.31:** 3% heavier at 10 kWe, since nothing in it
    stopped shrinking with power.

## What the model computes

```
installed capacity c, strings n     from powerStrings
conversion   = c · conversion per kWe · sent kWe
radiator     = c · radiator area per kWe · sent kWe · kRadiatorKgPerM2
strings      = n · mStringBraytonKg   (or mStringStirlingKg)
fission mass = shield + cable + strings + reactor + conversion + radiator
```

- **Unchanged:** the reactor, its shield and the cable, which are sized on
  the power the plant needs, not on spare capacity.
- **`power.stringFixedKg`** reports the strings' fixed mass.
- **New exported helpers:** `powerStrings` and `stringFixedKg`.
- **The crossover follows automatically:** it is found on the engine's mass
  curve, which now includes the strings.

| Key | Default | Range | Basis |
|---|---|---|---|
| `powerStrings` | 4x25 | 4x25, 2x50, 1x100, 3x50, 4x50, 2x100 | Mason 2025's baseline |
| `mStringBraytonKg` | 234 kg | 0–2,000 | Fitted: Mason 2025's 12% two-string saving at 40 kWe |
| `mStringStirlingKg` | 129 kg | 0–2,000 | Fitted: Mason 2025's 7% |

## The sources

**Mason 2025** (NETS 2025):
- **Sec. III:**
  - the power-string trade above
  - the baseline of four 25% strings
- **Table II:** the design points:
  - 1,100/390 K GC-Brayton
  - 1,050/420 K HP-Stirling
  - 3 kVac over 1 km
- **Table V:** 10 to 100 kWe system masses with 20% margin. The GC-Brayton
  becomes lighter than the HP-Stirling around 90 kWe.
- **Heat rejection:** "a common 2 m x 2.5 m radiator panel" for both
  options' radiators, to simplify development and manufacturing.

**Mason 2001** (NASA/TM-2001-210593):
- **Table 3:**
  - surface systems at 10, 100 and 500 kWe
  - three engines, two needed for full power, each with its own two-sided
    radiator
- **At 10 kWe:** 341 kg/kWe Brayton, 295 kg/kWe Stirling.

**Mason 2006** (NASA/TM-2006-214120), Table 1: the 50 kWe Brayton's converter
unit power equals its whole output, one unit.

**Oleson et al. 2022** (NASA/TM-20220012395), Table 4.12: radiator mass scaled
linearly with the required area.

## Calibration and cross-checks

- **Fitted** (benchmark `mason-2025-power-strings`): each converter's string
  mass is set so two 50% strings save Mason's 12% and 7%. Both are evaluated
  at Mason 2025's 40 kWe design points, 3 kVac over 1 km.
- **Not fitted:**

  | Check | Model | Mason |
  |---|---|---|
  | 4 × 50%, Brayton / Stirling | +22% / +31% | +18% / +30% |
  | 2 × 100%, Brayton / Stirling | +10% / +24% | +7% / +23% |
  | Stirling/Brayton crossover | 93 kWe | about 90 kWe (2025) |
  | Stirling/Brayton at 10 kWe | 0.87 | 0.79 (2025), 0.86 (2001) |

- **Mason 2001's marginal masses still hold** at the default layout. A string's
  fixed mass does not change with power, so the reactor and conversion masses
  are not refit.
  - **The offset:** the model now lands 1.56 t under Mason at 100 and 500 kWe,
    against 2.49 t in v0.30. The strings close part of the gap.
- **Disclosed: Mason 2001's own layout.**
  - **Under three engines with two needed,** the model's marginal mass is
    38.1 kg/kWe, 30% above Mason's 29.25.
  - **Why:** the calibration point is Mason 2006's 1,150/400 K Brayton, whose
    radiator is larger than Mason 2001's 1,300 K one. Charging the spare
    engine's radiator at that design point would halve the reactor and
    conversion masses.
  - **What the model does instead:** the calibration stays at the default
    layout and absorbs the spare engine.
- **Disclosed: absolute masses.**
  - **At 40 kWe** the model's system is 3.9 t, against Mason 2025's 6.25 t
    before margin.
  - **Why:** the model's slope is calibrated to Mason 2001's megawatt-class
    marginal masses, and NASA's near-term 10–100 kWe systems are heavier per
    kWe. The ratios between layouts and converters are what this release
    reproduces.
- **Mason 2006's 50 kWe system,** compared as its single unit: 3.41 t against
  3.49 t before margin, 2.5% light (v0.24's continuous model: 3.11 t, 11% light).

## Numbers that moved

Landed mass (t), 1 t/day product unless named, by layout:

| Case | v0.30 | **4 × 25%** | 2 × 50% | 1 × 100% | 3 × 50% | 2 × 100% |
|---|---|---|---|---|---|---|
| Equatorial MRE | 50.38 | **51.32** | 50.85 | 50.62 | 59.85 | 68.39 |
| MRE, 100 kg/day | 7.01 | **7.94** | 7.48 | 7.24 | 8.64 | 9.33 |
| MRE, 10 t/day | 452.8 | **453.8** | 453.3 | 453.1 | 537.1 | 620.5 (8 landings) |
| Polar ice | 22.02 | **22.96** | 22.49 | 22.26 | 25.18 | 27.41 |
| Polar propellant | 73.79 | **74.72** | 74.25 | 74.02 | 82.12 | 89.52 (2 landings) |
| Buried at 100 m | 49.84 | **50.78** | 50.31 | 50.07 | 59.18 | 67.59 |
| Stirling, default temperatures | 59.77 | **60.29** | 60.03 | 59.90 | 74.65 | 89.01 (2 landings) |

What the table shows:
- **The default layout costs the 1 MWe plant 0.94 t**, NASA's price for
  keeping 75% of its power after any single failure. Two strings save 0.47 t;
  a single unit, 0.70 t.
- **Full redundancy is expensive at megawatt scale:**
  - **Why:** doubling the installed conversion and radiator adds 17 t to the
    default plant and 167 t at 10 t/day, two more landings.
  - **What it buys:** the plant keeps full power after a failure, as Mason's
    4 × 50% and 2 × 100% options do.
- **Small plants feel the strings most.** The solar/nuclear crossover rises
  from 2.06 to 3.23 kW at the equator and from 4.50 to 7.05 kW at the pole.
- **Burial against the surface does not change:** both sitings carry the same
  strings.

Regression anchors moved deliberately, each marked "v0.31":
- **Anchors moved:**
  - the default and polar landed masses
  - the fission anchors from v0.22 through v0.30
  - the crossover
  - the fixed-seed uncertainty anchor, 50.306 → 51.225 days
- **The pinned v0.17–v0.21 fission sets** also pin no string mass, so what they
  test holds.
- **New v0.31 anchors in both suites:**
  - the default strings
  - each layout's plant
  - the doubled radiator under 2 × 100%
  - the Stirling's strings
  - the crossovers
  - an unsupported layout resetting to the default

Golden vectors were regenerated:
- the Latin hypercube runs one sample in nine on a non-default layout
- a named `fission-strings-2x100` scenario brings the parity set to 222
  vectors

## In the app

- **Rail:**
  - the power group gains a POWER STRINGS select beside the converter, siting
    and transmission
  - each converter's string mass shows only with that converter
- **Evidence:**
  - the layout and both string masses cite Mason 2025's string trade
  - the radiator's areal mass notes why it stays constant with size
- **Power panel:** a STRINGS line gives the layout and the strings' fixed
  mass.
- **Links:** `powerStrings=2x100` round-trips through a link.

Screenshots:
- [the POWER STRINGS select at 2 × 100%](screenshots/power-strings/strings-select.png)
- [the Brayton string mass's evidence with the power panel's STRINGS line](screenshots/power-strings/power-strings.png)

## Verification

- **Regression (v0.31):** in both suites.
- **Benchmarks:**
  - `mason-2025-power-strings` (calibration) checks the fit and its unfitted
    cross-checks.
  - `mason-2001-surface-brayton-scaling` reports Mason's layout.
  - `mason-2006-lunar-brayton-50kwe` compares the single unit.
- **App:** `fission-converter.test.tsx` covers:
  - the select
  - the link
  - each string mass's visibility, activity and evidence
- **Parity:** 222 golden vectors.
- **Size budget:** the engine is 241,718 B, within 240 KiB.

## Left for later

> v0.54 adds several reactors, spares, a converter count, and NASA's near-term
> masses; see [`model-reactor-fleet-v054.md`](model-reactor-fleet-v054.md).

- **A second reactor.** Every string shares one reactor and shield; a plant
  past one reactor's size, or two reactors for redundancy, is not modelled.
- **Unit size limits.** A Stirling convertor is built at tens of kWe, so a
  megawatt Stirling plant would need many units per string; the model's
  strings grow without limit.
- **Small-system absolute mass.** NASA's near-term 10–100 kWe systems are
  heavier per kWe than the model's megawatt-class calibration.
