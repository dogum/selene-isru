# v0.54: more than one reactor, and NASA's near-term masses

A plant can now split its load across several reactors, land spares, and use the masses
NASA gives for reactors of 10 to 100 kW. Before this, every plant ran on one large
reactor, and losing it stopped everything.

This is a conceptual comparison tool. The figures come from published studies, not from
hardware tested on the Moon.

![Three running reactors and a spare at the Moon Base](screenshots/reactor-fleet/ridge.jpg)

## What it shows

Mass of the fission option at each site's default load:

| Reactors | Equator | Crater | Moon Base | Power left after one fails |
|---|---|---|---|---|
| 1 (the default, unchanged) | 31.9 t | 10.8 t | 32.9 t | none |
| 2 sharing the load | 38.7 t | 15.4 t | 39.8 t | 50% |
| 4 sharing the load | 52.8 t | 25.1 t | 54.0 t | 75% |
| 1 and a spare | 63.8 t | 21.6 t | 65.8 t | 100% |
| 2 and a spare | 58.0 t | 23.1 t | 59.6 t | 100% |

- **A second reactor is cheap insurance at megawatt size.** At the equator, two half-size
  reactors add 6.8 t and keep half the plant running after a failure.
- **For full power after a failure, two and a spare beat one and a spare** at the equator
  and the Moon Base. The crater plant is small enough that one and a spare is lighter.
- **Shields are what splitting costs.** Doses from every running reactor add up, so each
  one needs a heavier shield. At the equator the shields go from 3.9 t for one reactor to
  19.4 t for four.
- **Near-term reactors do not suit a megawatt.** Eleven of them, each inside NASA's size
  range, weigh 153 t at the equator and take the plant from one landing to three.
- **They suit a small plant.** A 100 kg/day Moon Base plant needs 135 kW, and its fission
  option goes from 7.1 to 12.6 t. Solar is 40.4 t.

![The reactor controls beside the power chart](screenshots/reactor-fleet/power-panel.jpg)

## Where the numbers come from

**Near-term masses.** NASA's [2025 design study](https://ntrs.nasa.gov/citations/20250000841)
gives ten whole systems, from 10 to 100 kW. Its 20% growth allowance, the model's own
shield, and its cable come off first. A power law through what is left gives one reactor
with its converters, radiators, and electronics:

| Converter | At 40 kW | Grows as | Worst miss of five systems |
|---|---|---|---|
| Brayton | 4,210 kg | power^0.72 | 5.0% |
| Stirling | 3,820 kg | power^0.865 | 3.7% |

The model's usual masses come from studies of 100 to 500 kW and up. At 10 kW they
run 7 to 15% heavier than NASA's, but at 40 to 100 kW NASA's systems weigh 1.55 to 1.75
times as much.

**Doses that add.** Radiation from a reactor falls with the square of distance. So N
reactors give the dose of one that stands closer by √N, and each shield is sized for that
distance. A [2020 NASA camp study](https://ntrs.nasa.gov/citations/20200001622) places one,
three, and six 10 kW reactors at 1.15, 1.99, and 2.81 km, which is the same rule.

**A check that was not fitted.** The 2025 study also weighs several small Stirling systems
against one large one:

| Split | NASA | Model |
|---|---|---|
| 2 × 10 kW for 20 kW | 133% | 133% |
| 2 × 20 kW for 40 kW | 119% | 126% |
| 4 × 10 kW for 40 kW | 159% | 167% |
| 2 × 40 kW for 80 kW | 127% | 121% |
| 4 × 20 kW for 80 kW | 152% | 153% |

NASA compares mass alone here. The model adds the heavier shields on top, so its real
penalty for splitting is larger than NASA's.

**Stirling converters come in small sizes.** The largest one the sources describe makes
25 kW, so a 1 MW plant needs 52 of them. The power panel shows the count. It adds no mass,
because the masses the model uses already grow by adding units.

## Behaviour to know about

- Near-term units are fixed designs. Changing the hot or cold temperature, or the string
  layout, moves their heat and shield but not the rest of their mass. The string control
  is hidden while they are in use.
- Past 100 kW each, a near-term reactor is a guess beyond NASA's range, and the case warns.
- NASA gives no near-term thermoelectric, so that converter keeps the usual masses.
- At the crater, a near-term reactor is lighter than solar at every size, because the solar
  plant's cable has a fixed mass. The panel says so instead of giving a crossover of 0 kW.
- That fixed mass also means solar can win only a middle band of sizes, when its arrays and
  tanks are light and the converters heavy. The crossover is then the band's upper end.
- Spares are switched off until needed. They add mass and a cable, and no dose.
- Each reactor has its own shield, cable, and, where buried or bermed, its own earthwork.
- The scene draws up to four reactors. The rest are counted in the panel.

![Four reactors at the equator](screenshots/reactor-fleet/equator.jpg)

## Inputs

| Input | Default | Range |
|---|---|---|
| `nReactors` | 1 | 1–40 |
| `nReactorsSpare` | 0 | 0–4 |
| `fissionMassBasis` | `megawatt` | or `nearTerm` |
| `mNearBraytonKg`, `bNearBrayton` | 4,210 kg, 0.72 | see the rail |
| `mNearStirlingKg`, `bNearStirling` | 3,820 kg, 0.865 | see the rail |

New result fields: `power.reactorsInstalled`, `reactorUnitKwe`, `outputWithReactorDown`,
and `stirlingUnits`. New helpers: `reactorFleet` and `nearTermFission`.

## What stays out

- How often reactors fail, and any effect of a spare on the campaign's downtime.
- Reactors that land one at a time, each starting part of the plant.
- One cable or trench shared by several reactors, and the space between them.
- A second reactor for a ridge plant's mine, which keeps a single one.
- Custom Site, where the planner places its own power units.
