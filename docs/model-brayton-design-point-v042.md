# A Brayton converter built once, and its radiator v0.42

This continues the audit trail from
[`model-terrain-shield-v041.md`](model-terrain-shield-v041.md). It closes the three
items [v0.24](model-brayton-optimum-v024.md) left open.

**What changes:**
- **A reactor can run cooler than its converters were built for.** Each converter
  then makes less power and the plant needs more of them. Run 100 K cooler, the
  default plant lands 58.4 t instead of 51.7 t. Run 250 K cooler, it lands 85.9 t.
- **Nothing in the radiator's temperature is fitted any more.** NASA's own gas cooler
  design replaces the 50 K approach, and Mason's radiator comes out within 9%.
- **The radiator's mass is split in two:** panels by their area, pumps and ducts by
  the heat they carry.
- **The default plant hardly moves:** 51.7 t, as before. Its radiator shrinks from
  2,787 to 2,032 m².
- Five new inputs replace two. All are sourced.

> **Model boundary:** the cycle is a steady-state ideal gas model with fixed component
> efficiencies. It compares concepts. It does not predict what a real converter would
> do off its design point.

![The power panel with the reactor 100 K below its converters' design](screenshots/brayton-design-point/panel.png)

## Off its design

`dTBraytonDerateK` is how far the reactor runs below the hot side temperature the
converters were built for. The converters keep their pressure ratio, efficiencies, and
gas flow. Only the reactor's temperature changes, so:

```
output fraction = net work at the cooler reactor / net work at design
```

Converters are bought at their design output, so their mass per delivered kilowatt is
divided by that fraction. The reactor and radiator are sized on the heat as run.

| Reactor below design | Each converter makes | Reactor | Radiator | Plant lands | If built for that temperature |
|---|---|---|---|---|---|
| 0 K | 100% | 4.21 MWt | 2,032 m² | **51.7 t** | 51.7 t |
| 50 K | 87% | 4.57 | 2,292 | 54.6 | 53.6 |
| 100 K | 74% | 5.06 | 2,641 | 58.4 | 56.0 |
| 150 K | 62% | 5.75 | 3,133 | 63.8 | 59.4 |
| 200 K | 49% | 6.81 | 3,883 | 72.0 | 64.3 |
| 250 K | 36% | 8.62 | 5,166 | 85.9, two missions | 71.9 |

Most of the cost is the cooler reactor itself. Building for the wrong temperature adds
1 t at 50 K and 14 t at 250 K.

**Check, not fitted.** [Johnson & Mason 2005](https://ntrs.nasa.gov/citations/20050186896)
designed a 100 kWe converter, then swept its turbine inlet from 1,150 K to 900 K with
real compressor and turbine maps:

| At 900 K, of design | NASA | Model |
|---|---|---|
| Power | 25% | 28% |
| Reactor heat | 70% | 76% |

The model errs high because the study's gas flow and pressure ratio also fall a little.
From the study's component efficiencies the model also gives its compressor and turbine
exit temperatures to within 0.2%.

## The gas cooler

v0.24 set the radiator loop 50 K below the gas everywhere, a number fitted to Mason
2006's radiator. Now a counterflow cooler has an effectiveness of 97% and a coolant that
carries 1.39 times the gas's heat capacity flow, both from the same study:

```
cold end = T6 - (T6 - Tsink) / 0.97
hot end  = cold end + (T6 - Tsink) / 1.39
```

The default radiator now runs from 521 K down to 395 K, not 526 to 350 K. It is a
quarter smaller.

**What the fit had been hiding.** Mason sized that radiator for 317 K surroundings at
lunar noon. v0.24 compared it with the model's 250 K. The 50 K approach was standing in
for the hotter ground. At 317 K, with nothing fitted, the model rejects 1,231 W/m²
against Mason's 1,133.

The default surroundings stay at 250 K, which is NASA FSP's figure at the equator with a
reflective sheet on the ground. **Without the sheet, at 317 K, the default plant lands
58.3 t.**

## Radiator mass

| | Heat | Radiating area | Real mass | Model |
|---|---|---|---|---|
| [FSP 2008](https://ntrs.nasa.gov/citations/20080013229) | 127 kWt | 159 m² | 615 kg | fitted |
| [Siamidis 2006](https://ntrs.nasa.gov/citations/20070001076), all but panels | 297 kWt | | 253 kg | fitted |
| [Siamidis et al. 2005](https://ntrs.nasa.gov/citations/20050160234) | 364 kWt | 170 m² | 854 kg | **853 kg** |

- `kHeatTransportKgPerKwt` = 0.85 kg per kW of heat, from Siamidis 2006.
- `kRadiatorPanelKgPerM2` = 3.2 kg/m², what is left of FSP's 615 kg.
- The third design was not used in the fit.

**Read Siamidis 2006 with care.** Its Table 3 gives 3.8 kg/m², but per m² of panel.
The panels radiate from both faces, as its Figs. 12 and 13 show, so that is 1.9 kg/m² of
radiating area.

**No rise above 400 K.** The backlog expected radiators to get heavier there, where heat
pipes change working fluid. NASA's designs say otherwise: water heat pipes in titanium
serve coolant up to 556 K, and were
[life-tested at 500 K](https://ntrs.nasa.gov/citations/20120002929). So the mass stays
flat, and a radiator hotter than 556 K raises a note instead. Only thermoelectrics and
very hot Stirlings reach it.

## What moves

**Recalibration.** NASA's whole-system masses still hold, so the other terms shift:
reactor 1.69 → 1.90 kg/kWt, Brayton conversion 6.37 → 7.16 kg/kWe, Stirling 14.64 →
12.88, thermoelectric 9.90 → 8.77, a Brayton string 262 → 258 kg, a Stirling string
138 → 137 kg.

| | Before | Now | NASA |
|---|---|---|---|
| Lightest Brayton cold end | 420 K | 374 K | 380–400 K |
| Stirling and Brayton cross at | 141 kWe | 116 kWe | 90 kWe |
| Stirling conversion against FSP's | 100% | 91% | |
| Thermoelectric against Stirling, 50 kWe | 1.47 | 1.69 | 1.19 |

The first two move toward NASA, the last two away. Running at 400 K rather than 374 K
costs 1%. A thermoelectric wastes 16 kW for every kW it makes, so it pays most for
plumbing. The figure comes from pumped water at 386 to 512 K, and its own 750 K liquid
metal loop may differ.

## Limits

- **One steady state.** The model does not follow a reactor that cools as it ages, or a
  compressor inlet that warms at noon.
- **Gas cooler and recuperator mass** stay inside the conversion mass. Raising the
  effectiveness looks free.
  [Barrett 2003](https://ntrs.nasa.gov/citations/20030105580) gives targets (163 kg for
  368 kWt), but notes that its own estimates exceed them.
- **Radiating area.** At Siamidis 2006's temperatures the model needs 27% less than that
  study, which counts the panels' view of hot ground. At FSP's it needs 5% less.
- **No optimizer for the design point.** The converters are always built for the hot side
  temperature in the case.

## Tests

- v0.42 anchors in both regression suites. Older eras pin the lumped 3.87 kg/m².
- `johnson-mason-2005-brayton-off-design` and `siamidis-2006-lunar-radiator` in
  `external-benchmarks.json`, in both suites.
- `brayton-derated-250`, `brayton-hot-radiator`, and a third of the sampled cases in the
  parity vectors (241 in all).
- `fission-converter.test.tsx`, `legacy-params.test.ts`, `readme.test.ts`.
