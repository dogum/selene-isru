# A sourced molten regolith reactor v0.40

This continues the audit trail from
[`model-ridge-sites-v039.md`](model-ridge-sites-v039.md). The default plant melts
soil and splits it with electricity, and most of what it assumed had no source.
This release rebuilds it on the most detailed public study of such a reactor:
Schreiner's 2015 MIT thesis
([hdl:1721.1/98589](https://dspace.mit.edu/handle/1721.1/98589)).

**What changes:**
- **Whole reactors.** The plant lands as many equal reactors as its target needs,
  each making up to 54.8 kg of oxygen a day, the largest the study sizes.
- **The heat has to balance.** Losses were a flat 22.5% of everything else. Now
  each reactor's shell sheds heat, and the cell voltage rises until the current
  covers the reaction, the melting, and that loss.
- **Ten inputs gain a source.** 85 of 260 are now design assumptions, down from
  96 of 259.
- **The default plant barely moves; small ones move a lot.**

> **Model boundary:** the study is an optimization model of a reactor nobody has
> built at this size. Matching it is agreement between models, not proof of
> hardware performance.

## Results

| | v0.39 | v0.40 |
|---|---|---|
| Energy per kg of oxygen | 23.76 kWh | 24.69 kWh |
| Plant power, 1,000 kg/day | 990 kW | 1,029 kW |
| Landed mass | 51.4 t | 51.6 t |
| Payback | day 241 | day 241 |
| Oxygen from a kilogram of soil | 0.225 kg | 0.263 kg |

By plant size:

| Target | Reactors | Cell voltage | Shell loss per kg | Total per kg |
|---|---|---|---|---|
| 10 kg/day | 1 × 10 | 9.6 V | 33.5 kWh | 46.6 kWh |
| 27.4 kg/day | 1 × 27.4 | 6.3 V | 18.4 kWh | 31.3 kWh |
| 54.8 kg/day | 1 × 54.8 | 5.0 V | 10.8 kWh | 24.9 kWh |
| 1,000 kg/day | 19 × 52.6 | 5.0 V | 11.1 kWh | 24.7 kWh |

- **A pilot plant was badly undercharged.** At 10 kg/day one small reactor needs
  about twice the energy per kilogram. NASA's Moon Base Phase 1 pilot goes to
  19.5 kW and three landings, and fission now beats solar for it on every ridge.
- **Reactor size matters more than cell voltage.** Capping reactors at half the
  size takes the default plant to 1,297 kW and 62.4 t.

The inspector lists the reactors, their voltage, and their heat loss. The scene
still draws one:

![Default plant's reactor inspector](screenshots/mre-reactor/reactor.jpg)

## The model

- **Reactors:** `count = ceil(target / mreReactorKgPerDay)`, all the same size.
- **Mass** of one: `kReactorMass x 54.8 x (size / 54.8)^0.567`, with 11.0 kg per
  kg/day for the reactor, its feed system, hopper, and oxygen separator.
- **Shell loss** of one, in kW, with size in kg/day:
  `mreShellLossKw x (size / 54.8) x (54.8 + 11.28) / (size + 11.28)`,
  24.6 kW at 54.8 kg/day.
- **Voltage that keeps the melt hot:** (reaction heat + melting + shell loss) per
  kilogram, divided by the charge per kilogram over the current efficiency. The
  reaction heat is the oxides' decomposition voltage without its entropy term, so
  it includes the heat the reaction absorbs.
- **The cell runs at the higher** of that voltage and `Vcell`, now a floor. Heat
  beyond the balance is shed as loss. A note appears when the balance sets it.

| Input | Was | Now | Source |
|---|---|---|---|
| Cell voltage | 4.2 V | 5.0 V, at least | Thesis p. 123 |
| Current efficiency | 0.90 | 0.72 | Fig. 2-21, low-titanium mare at 2,200 K |
| Oxygen extracted | 0.50 of 0.45 | 0.62 of 0.423 | Fig. 2-21 and p. 90 |
| Melt temperature | 1,873 K | 2,200 K | Fig. 3-12 |
| Heat of fusion | 420 kJ/kg | 457.7 kJ/kg | Table 2.5 |
| Melt density | 3,000 kg/m3 | 2,710 kg/m3 | Eq. 2.1 |
| Reactor mass | 12 kg per kg/day | 11.0 at 54.8 kg/day | Fig. 3-11 |
| Melt viscosity, three inputs | uncited | 1.6 Pa s at 2,200 K | [Morrison et al. 2016](https://gsa.confex.com/gsa/2016AM/webprogram/Paper279673.html), JSC-1A |

## Against the study

Reactors optimized for high-titanium mare soil, read from Figure 3-11:

| kg/yr per reactor | Mass, study / model | Shell loss, study / model | Reactor energy, study / model |
|---|---|---|---|
| 5,000 | 403 / 407 kg | | 30.2 / 29.5 kWh/kg |
| 10,000 | 600 / 603 kg | 24.5 / 24.6 kW | 21.0 / 21.9 kWh/kg |

The mass and loss curves are fitted to that figure, so they only check the fit.
The energy per kilogram is not fitted.

**One tested reactor is far worse.** NASA and Lunar Resources ran a reactor holding
25 kg of soil in 2024 ([NTRS 20260006167](https://ntrs.nasa.gov/citations/20260006167)) at
0.07 kg of oxygen an hour and 0.3 mol per kWh: about 100 kWh per kilogram. It was
a small test article, but it is the only hardware here.

## What stays out

- **Yield, current efficiency, and shell loss do not follow the melt
  temperature.** *(Yield and efficiency do since [v0.46](model-highland-soil-v046.md).)* They are quoted near 2,200 K, and the study's fall steeply below
  it. Running cooler with its lower values (1,873 K, 0.60, and 0.34 extracted)
  gives 29.4 kWh/kg.
- **Small reactors should run cooler.** The study's 1,000 kg/yr reactor is best
  near 1,900 K. Here it stays at 2,200 K.
- **Highland soil.** *(Done in [v0.46](model-highland-soil-v046.md).)* The Moon Base uses the same yield fraction and efficiency as
  mare soil.
- **Electrode area.** The current density, 1,200 A/m2, is far below the study's
  45,000, so the electrodes shown are far too large. The transport limits that
  would allow more have no source here.
- **Duty cycle.** The study runs half the time; the size here is per running day,
  and the plant's own downtime is in the campaign ledger.
- **Wear, start-up, and cooling between batches.**

## Tests

- v0.40 anchors in both regression suites. Every equatorial and Moon Base anchor
  was re-pinned, because the default plant changed.
- `schreiner-2015-mre-reactor` in `external-benchmarks.json`, in both suites.
- `legacy-params.test.ts`: saved cases drop the retired `fParasitic` and keep
  their other reactor inputs.
