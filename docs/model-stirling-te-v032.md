# Stirling efficiency with temperature, and thermoelectric conversion v0.32

This continues the audit trail from
[`model-power-strings-v031.md`](model-power-strings-v031.md).
v0.23 left two converter items open:
- **Stirling efficiency with temperature:** the model held the Stirling at one
  fraction of Carnot, so its lightest radiator ran about 40 K warmer than
  Mason's design points.
- **Thermoelectric conversion:** Mason 2006's third lunar converter option.

**What changes:**
- **A Stirling whose fraction of Carnot rises with the Carnot efficiency.**
  - **The line:** it passes through Mason 2006's two Stirling converters: 0.595
    of Carnot at a Carnot efficiency of 0.5, rising 0.75 per unit
    (`fCarnotStirling`, new `dfCarnotStirling`).
  - **What it moves:** a warmer cold end now loses more than Carnot's share. The
    default plant's lightest Stirling radiator falls from 545 K to 480 K at a
    1,050 K hot end (Mason: 500 K), and from 500 K to 450 K at 850 K (Mason:
    460 K).
- **A third converter, static thermoelectric** (`fissionConverter=thermoelectric`):
  - **Efficiency:** the ideal couple at one figure of merit, `zTThermoelectric`
    = 0.62, which reproduces Mason's SiGe.
  - **Mass:** conversion at 0.64 of the Stirling's per kWe, with no economy of
    scale and no fixed mass per string.
  - **Output:** DC, so one switching stage at the cable.
- **The Stirling conversion mass is refit** to keep Mason 2001's marginal mass:
  17.74 → 18.17 kg/kWe.
- **The string masses are refit** at Mason 2025's own converter efficiencies:
  - Brayton 234 → 261 kg
  - Stirling 129 → 137 kg
- **At the defaults:**
  - The plant lands 51.43 t, from 51.32 t: the Brayton's heavier strings.
  - The solar/nuclear crossover rises from 3.23 to 3.36 kW at the equator and
    from 7.05 to 7.34 kW at the pole.

> **Model boundary:** the Stirling's line is fitted to two converters and
> checked against one figure; NASA's later designs run lower fractions of
> Carnot. The thermoelectric is an ideal couple at one average ZT, with its
> conversion mass read from one figure's bars. TypeScript/Python parity proves
> the two implementations agree, not that the answer is right.

## Why

- **A Stirling's fraction of Carnot is not constant.** Mason 2006's two
  converters:

  | Converter | Hot / cold end | Efficiency | Carnot | Fraction of Carnot |
  |---|---|---|---|---|
  | NaK Stirling | 850 / 460 K | 25.9% | 0.459 | 0.564 |
  | Lithium Stirling | 1,050 / 500 K | 32.1% | 0.524 | 0.613 |

  The wider temperature ratio converts a larger share of Carnot. A fixed 0.59
  makes a warm cold end look too good, so v0.23 put the optimum about 40 K warm.
- **Fig. 7(a) confirms the slope.** The 850 K Stirling's reactor power for
  50 kWe rises from about 190 kWt at a 370 K cold end, through 263 kWt at 460 K,
  to about 410 kWt at 550 K. The line follows it within 4% without being fitted.
- **Thermoelectrics were NASA's third option.** Mason 2006 studied two:
  - SiGe at 5.8% between 1,250 and 750 K, on a refractory reactor;
  - PbTe/TAGS at 7.5% between 850 and 530 K, on a stainless reactor.

  Both were heavier than the Stirlings they were compared with. They have no
  moving parts, but they convert only a few percent of the reactor's heat.

## What the model computes

```
Stirling:        C  = 1 - Tsink / Tsource
                 f  = fCarnotStirling + dfCarnotStirling · (C - 0.5)    (held between 0 and 1)
                 η  = f · C
Thermoelectric:  η  = C · (sqrt(1 + ZT) - 1) / (sqrt(1 + ZT) + Tsink / Tsource)
                 conversion = kConversionThermoelectricKgPerKwe · kWe   (linear)
                 radiator rejects at the cold end, as a Stirling's does
                 sending converter = etaDcDcConverter                   (DC output)
                 string fixed mass = 0
```

- **The reactor, shield, cable and radiator are shared** by all three
  converters. Only the chosen converter's own inputs act.
- **`fissionEfficiency`** has the new branches in both implementations; no new
  helper is exported.

| Key | Default | Range | Basis |
|---|---|---|---|
| `fCarnotStirling` | 0.595 (was 0.59) | 0.3–0.75 | Mason 2006: the line through both converters, at a Carnot efficiency of 0.5 |
| `dfCarnotStirling` | 0.75 | 0–2 | Mason 2006: (0.613 − 0.564) / (0.524 − 0.459); 0 is v0.23's fixed fraction |
| `zTThermoelectric` | 0.62 | 0.2–2 | Mason 2006: SiGe at 5.8%; PbTe/TAGS needs 0.97 |
| `kConversionThermoelectricKgPerKwe` | 11.63 kg/kW | 2–60 | Mason 2006 Fig. 8: 0.64 of the Stirling's per kWe |
| `kConversionStirlingKgPerKwe` | 18.17 kg/kW (was 17.74) | 2–60 | Refit: Mason 2001's 36.2 kg/kWe marginal mass |
| `mStringBraytonKg` | 261 kg (was 234) | 0–2,000 | Refit: Mason 2025's 12% at its own Brayton efficiency |
| `mStringStirlingKg` | 137 kg (was 129) | 0–2,000 | Refit: Mason 2025's 7% at its own Stirling efficiency |

## The sources

**Mason 2006** (NASA/TM-2006-214120):
- **Table 1:** the 50 kWe design points:
  - the two Stirling converters above
  - SiGe and PbTe/TAGS thermoelectrics
  - system masses: 5,556 kg (SiGe), 4,674 kg (lithium Stirling), 8,364 kg
    (PbTe/TAGS), 5,309 kg (NaK Stirling)
- **Fig. 7(a):** reactor power against radiator temperature for each converter
  at an 850 K hot end.
- **Fig. 8:** mass by subsystem. Thermoelectric power conversion and PMAD are
  about 0.64 of the Stirling's per kWe for both reactors.
- **PMAD:** thermoelectric output is DC, conditioned by a 95% control module.

**Mason 2025** (NETS 2025), Table II, reports reactor heat and gross output for
its 40 kWe designs: 46.7 kWe from 230 kWt for the GC-Brayton and 50.4 kWe from
175 kWt for the HP-Stirling.

## Calibration and cross-checks

- **Fitted** (benchmark `mason-2006-lunar-stirling`): the Stirling's line
  passes through both converters within 0.2%.
- **Not fitted:** Fig. 7(a)'s Stirling cold ends at 370 K and 550 K, within 4%.
- **Fitted** (benchmark `mason-2006-thermoelectric`): ZT 0.62 reproduces SiGe
  exactly, and 0.97 reproduces PbTe/TAGS.
- **Not fitted:**
  - Fig. 7(a)'s 850 K thermoelectric: within 12% at a 420 K cold end and 20% at
    600 K. The model is flatter than Mason because a real couple's ZT changes
    with temperature.
  - The thermoelectric's lightest radiator at an 850 K hot end: 510 K, against
    Mason's 530 K.
- **Disclosed: thermoelectric system masses.**

  | Comparison | Model | Mason 2006 |
  |---|---|---|
  | SiGe / lithium Stirling | 1.53 | 1.19 |
  | PbTe/TAGS / NaK Stirling | 1.37 | 1.58 |

  - **Why:** the model charges the reactor per kWt, and a thermoelectric needs
    four to six times a Stirling's reactor heat. Mason's refractory reactor does
    not grow that fast.
  - **What holds:** the thermoelectric is the heavier option in both pairs, as
    Mason finds.
- **The string masses are refit at Mason 2025's own efficiencies.** The
  Stirling line, extrapolated to Mason 2025's 1,050/420 K, gives 40%, against
  Mason's 28.8%. So the benchmark `mason-2025-power-strings` pins each
  converter at Mason's own gross output over reactor heat, and the fit and its
  cross-checks are evaluated there.

  | Check | Model | Mason |
  |---|---|---|
  | 4 × 50%, Brayton / Stirling | +23% / +32% | +18% / +30% |
  | 2 × 100%, Brayton / Stirling | +11% / +25% | +7% / +23% |
  | Stirling/Brayton at 10 kWe | 0.85 | 0.79 (2025), 0.86 (2001) |
  | Stirling/Brayton crossover | **148 kWe** | about 90 kWe (2025) |

- **Disclosed miss: the crossover.**
  - **The model:** 148 kWe, against v0.31's 93 kWe and Mason's 90.
  - **Why:** the model's Stirling radiator rejects at the cold end with no
    heat-pipe drop, so it comes to 89 m² at 40 kWe, against Mason's 140 m².
  - **Why it moved:** at Mason's own efficiencies, the Stirling's lead is larger
    than v0.31's fixed 0.59 gave it.
- **Mason 2001's marginal masses still hold:**
  - the Stirling's 36.2 kg/kWe, through the refit conversion mass;
  - the Brayton's, unchanged. The model now lands 1.45 t under Mason at 100 and
    500 kWe, against 1.56 t in v0.31.
- **Stirling against Brayton at 500 kWe:** 1.16, against Mason 2001's 1.15
  (v0.31: 1.17).
- **Mason 2006's 50 kWe Brayton,** compared as its single unit: 3.43 t against
  3.49 t before margin, 1.6% light (v0.31: 2.5%).
- **FSP's Stirling conversion per gross kWe:** 18.17 kg/kWe against 18.81, 3%
  under (v0.31: 6%).

## Numbers that moved

Landed mass (t), 1 t/day product unless named:

| Case | v0.31 | v0.32 |
|---|---|---|
| Equatorial MRE | 51.32 | **51.43** |
| MRE, 100 kg/day | 7.94 | 8.05 |
| MRE, 10 t/day | 453.7 | 453.9 |
| Polar ice | 22.96 | 23.07 |
| Polar propellant | 74.72 | 74.83 |
| Stirling, default 1,150/400 K | 60.29 | 57.50 |
| Stirling, 1,050/500 K | 57.89 | 57.91 |
| Stirling, 850/460 K | 62.04 | 63.43 |
| Thermoelectric, default 1,150/400 K | — | 94.80 (2 landings) |
| Thermoelectric, SiGe 1,250/750 K | — | 76.87 |
| Thermoelectric, PbTe 850/530 K | — | 97.83 (2 landings) |

What the table shows:
- **The Brayton default moves 0.11 t,** the refit string masses at four strings.
- **A Stirling at its design points barely moves.** The line passes through
  them, and the refit conversion mass keeps Mason 2001's slope.
- **Off its design points it now moves:**
  - At the default 400 K cold end, the wider temperature ratio converts more,
    so the plant is 2.8 t lighter. That is past the evidence (Carnot 0.65) and
    past the Stirling hot-end caution at 1,150 K.
  - The 850 K Stirling is 1.4 t heavier.
- **A thermoelectric megawatt plant is heavy:**
  - Its reactor and radiator carry four to six times a Stirling's heat.
  - At the default temperatures it needs two landings.
  - At SiGe's 750 K cold end its small, hot radiator saves 18 t against the
    default temperatures, so a thermoelectric wants a hot cold end.
- **Without a string mass,** a thermoelectric's solar/nuclear crossover is
  2.14 kW at SiGe's temperatures, below the Brayton's 3.36 kW.

Regression anchors moved deliberately, each marked "v0.32":
- **Anchors moved:**
  - the default and polar landed masses
  - the fission anchors that carry the default strings
  - the crossover
  - the Stirling efficiency, radiator and optimum anchors from v0.23
  - the fixed-seed uncertainty anchor, 51.225 → 51.331 days
- **The pinned v0.17–v0.21 sets** also pin `dfCarnotStirling` at 0, so what they
  test holds.
- **New tests in both suites:** the thermoelectric efficiency, conversion mass,
  sending converter and system ratios, and the Stirling's line.

Golden vectors were regenerated:
- the Latin hypercube runs one sample in eleven on the thermoelectric
- a named `fission-thermoelectric-sige` scenario brings the parity set to 223
  vectors

## In the app

- **Rail:**
  - the FISSION CONVERTER select gains STATIC THERMOELECTRIC, with a note
  - each converter shows only its own inputs: `dfCarnotStirling` with the
    Stirling, `zTThermoelectric` and `kConversionThermoelectricKgPerKwe` with the
    thermoelectric
- **Evidence:** the new inputs cite Mason 2006's Table 1, Fig. 7(a) and Fig. 8.
  The converter, Stirling and string-mass evidence states the new fits and the
  crossover miss.
- **Analysis:** the frontier, the uncertainty panel and the Brief vary the
  thermoelectric conversion mass on a thermoelectric case.
- **Links:** `fissionConverter=thermoelectric` round-trips through a link.

Screenshots:
- [the thermoelectric converter at SiGe's temperatures](screenshots/stirling-te/thermoelectric-select.png)
- [the Stirling's slope with its evidence](screenshots/stirling-te/stirling-slope.png)

## Verification

- **Regression (v0.32):** in both suites.
- **Benchmarks:**
  - `mason-2006-lunar-stirling` (calibration) checks the line and Fig. 7(a).
  - `mason-2006-thermoelectric` (calibration) checks the ZT fits, Fig. 7(a), the
    conversion mass, the DC sending stage and the disclosed system ratios.
  - `mason-2025-power-strings` checks the refit at Mason's efficiencies and
    discloses the crossover.
- **App:** `fission-converter.test.tsx` covers:
  - the select and its note
  - each converter's inputs, hidden where inert
  - the evidence
  - the link
  - the analysis levers
- **Parity:** 223 golden vectors.
- **Size budget:** the engine is 243,827 B, within 240 KiB.

## Left for later

- **The Stirling's heat-pipe interfaces.** The model's Stirling rejects at the
  cold end with no heat-pipe drop. That makes its radiator smaller than
  Mason 2025's and puts the crossover at 148 kWe against Mason's 90.
- **Later Stirling efficiency levels.** FSP 2008 runs 0.51 of Carnot and
  Mason 2025 0.48, behind heat-pipe interfaces. The line here is Mason 2006's.
- **A thermoelectric reactor.** Charging the reactor per kWt makes the model's
  thermoelectric systems too heavy against a Stirling's for SiGe. Mason's
  refractory reactor does not grow with heat as fast.
- **ZT with temperature,** and the thermoelectric's auxiliary loads.
