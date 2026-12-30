# Night storage and laser beaming at NASA's designs v0.33

This continues the audit trail from
[`model-stirling-te-v032.md`](model-stirling-te-v032.md). It starts a run of
changes taken from NASA's November 2026 small-business awards and the
solicitations and papers behind them. The solar option's storage and its beam to
the crater floor cited only "spec"; both were optimistic, and the beam's
hardware weighed nothing.

**What changes:**
- **Storage round trip:** `etaRoundTrip` falls from 60% to 38%, the middle of
  NASA's regenerative fuel cell analyses.
- **The beam's efficiency chain** is NASA's lunar laser station: 50% laser,
  87.5% of the light on the receiver, 85% of the receiver covered by cells, 48%
  cells. With the receiver's 95% power management it delivers 17% of the rim's
  power, against 24% before.
- **Lasers and receivers are charged** (`kLaserKgPerKw`,
  `kBeamReceiverKgPerM2`), and the receiver's area follows the light its cells
  can take (`IbeamReceiver`).
- **At the defaults:**
  - Both landed plants run on fission and do not move.
  - The polar solar option rises from 107.5 to 310.8 t, 176 t of it lasers and
    receivers. The equatorial one rises from 824.1 to 844.2 t.
    *(v0.37 adds natural dust on the arrays, for 313.7 and 847.5 t; see
    [`model-array-dust-v037.md`](model-array-dust-v037.md).)*
  - The solar/nuclear crossover falls from 3.36 to 3.28 kW at the equator and
    from 7.34 to 2.40 kW at the pole.
  - **The smallest polar plant (10 kg/day) changes from solar to fission.**

> **Model boundary:** NASA's fuel cell figures are system models, not test data,
> and its laser station is a concept study of one 3 kW beam. Scaling that beam
> to hundreds of kilowatts is this model's extrapolation. TypeScript/Python
> parity proves the two implementations agree, not that the answer is right.

## Why

- **NASA calls 55% its goal** for a regenerative fuel cell's round trip and
  models 30–40%. The old 60% was above the goal.
- **No published beam serves a plant.** NASA's station sends 1 kW at a time to
  users 100 m to 25 km away. The model beamed 270 kW to the default polar plant
  and landed nothing to do it.

## What the model computes

```
spot radius   = max(rReceiver / 1.02, w0Beam + thetaDivBeam · zCraterDrop)
capture       = 1 - exp(-2 · rReceiver² / spot²)
beam chain    = etaEmitter · capture · etaCellPacking · etaPvReceiver
beam          = rim power · etaEmitter
receiver area = beam · capture / IbeamReceiver
beam hardware = kLaserKgPerKw · beam + kBeamReceiverKgPerM2 · receiver area
beams         = ceil(receiver area / (π · rReceiver²))
```

- **The optics spread the beam to fill the receiver.** NASA does this on purpose:
  a tight spot would overheat the cells. Diffraction only matters once it is
  wider than that, past about 29 km with the default optics.
- **The rim array and its lasers are sized for the peak:** the load plus the
  power that recharges the store.
- **A plant that needs more than one beam is told so** (`beam-links`, info).

| Key | Default | Range | Basis |
|---|---|---|---|
| `etaRoundTrip` | 0.38 (was 0.6) | 0.2–0.95 | Smith et al. 2022: 34.8–36.6% (pole), 38.1–41.3% (equator), 10–50 kW |
| `etaEmitter` | 0.5 | 0.2–0.8 | Oleson et al. 2026 |
| `etaPvReceiver` | 0.48 (was 0.5) | 0.3–0.7 | Oleson et al. 2026: InGaAs at 1.07 µm |
| `etaCellPacking` (new) | 0.85 | 0.5–1 | Oleson et al. 2026 |
| `w0Beam` | 0.025 m (was 0.05, fixed) | 0.01–0.25 | Oleson et al. 2026: 5 cm beam |
| `thetaDivBeam` | 1.64e-5 rad (was 5e-6) | 1e-6–1e-4 | Diffraction at M² = 1.2; the old value was tighter than its own beam could reach |
| `rReceiver` | 0.51 m (was 0.5) | 0.1–5 | Oleson et al. 2026 |
| `IbeamReceiver` (new) | 3,215 W/m² | 500–20,000 | Oleson et al. 2026: cells near 85 °C |
| `kLaserKgPerKw` (new) | 98 kg/kW | 2–300 | Oleson et al. 2026: 293.8 kg for 3 kW, two lasers |
| `kBeamReceiverKgPerM2` (new) | 30.6 kg/m² | 2–100 | Oleson et al. 2026: 25 kg, gimballed |

New result fields: `beamHardwareKg` (part of `solarMassKg`), `beamReceiverM2`,
`beamLinks`; all 0 at the equator. New helpers: `beamCapture`, `beamHardware`;
`beamEfficiency` now takes the case.

## Calibration and cross-checks

- **Fitted** (benchmark `oleson-2026-laser-beaming`): 6 kW in gives 17.0% out,
  one beam, and 319 kg of laser and receiver, as NASA lists.
- **Not fitted:** the default optics hold the spot out to NASA's 25 km range.
- **Compared** (benchmark `smith-2022-regenerative-fuel-cell`): storage nets 456
  Wh/kg after depth of discharge and discharge loss. NASA's pole figure is
  490–525, so `SEstorage` stays at 600 and errs heavy.
  *Superseded in [v0.53](model-batteries-v053.md): stacks and tanks are charged
  separately, on NASA's own designs, and batteries are a choice.*

## In the app

- **Power trade panel:** a LASER BEAMS line gives the count, mass, and receiver
  area, marked "if solar" when the plant runs on fission.
- **Rim tower inspector:** the beams needed and their hardware.
- **Rail:** the beam inputs show at the pole only.
- **Polar tour:** quotes the new 17% delivery.

Screenshots: [the polar power panel](screenshots/laser-beaming/power-panel.png),
[a small beamed plant with light lasers](screenshots/laser-beaming/rim-towers.png).

## Left for later

- **Rim solar down a cable.** *Shipped in [v0.52](model-crater-cable-v052.md), now the
  default; every beamed crater figure above needs `craterSupply=beam`.* At hundreds of kilowatts a cable from the rim
  should beat hundreds of lasers. The transmission model is there; the crater
  wall's route length and laying are not sourced.
- **Station overheads:** thermal control (135 kg for one station), mast,
  electronics, and NASA's 20% growth.
- **Round trip with scale and site,** and a battery option with its own specific
  energy.
