# v0.53: batteries, and what a fuel cell really weighs

A solar plant can now ride out the dark on lithium-ion batteries instead of hydrogen fuel
cells. The fuel cell's own mass is split in two: stacks that grow with the power, and
tanks that grow with the hours.

This is a conceptual comparison tool. The figures come from published studies, not from
hardware tested on the Moon.

![The night store switch in the rail, beside the power chart](screenshots/batteries/power-panel.jpg)

## What it shows

Mass of the solar option at each site's default load:

| Site | Dark to ride out | With fuel cells | With batteries | Fission |
|---|---|---|---|---|
| Equator | 354 h | 749 t | 3,052 t | 31.9 t |
| Crater floor, by cable | 117 h | 95.5 t | 306 t | 10.8 t |
| Moon Base ridge | 100 h | 321 t | 896 t | 32.9 t |

- **Batteries weigh about three to four times as much at every site.** Lunar darkness runs
  to days or weeks, and a battery's mass is all hours.
- **They win only in a short dark.** For a plant this size, that means under about four and a
  half hours. None of the model's places have one, but an imported light profile can.
- **Wasting less power does not save them.** A battery returns 85% of what it takes in, a
  fuel cell 38%. That shrinks the equatorial array from 3.6 to 2.2 times the load, which
  saves 33 t and costs 2,336 t of extra storage.
- **Fuel cells came out lighter than before,** by 5 to 15%, because the old single figure
  ran heavy. Every default plant still runs on a reactor, so no landed mass moved. The
  size where solar and fission weigh the same rises from 3.3 to 3.9 kW at the equator and
  from 9.4 to 10.1 kW on the ridge.

## Where the numbers come from

**Fuel cells.** NASA Glenn modelled the same system for two places: about 100 hours of
dark at the [pole](https://ntrs.nasa.gov/citations/20220010931) and a full night at the
[equator](https://ntrs.nasa.gov/citations/20210014627). A straight line through the two
gives both parts:

| Size | Pole, Wh/kg | Equator, Wh/kg | Stacks | Tanks and reactants |
|---|---|---|---|---|
| 1 kW | 383 | 455 | 58 kg/kW | 2.0 kg/kWh |
| 10 kW | 488 | 533 | 24 kg/kW | 1.8 kg/kWh |
| 50 kW | 505 | 562 | 28 kg/kW | 1.7 kg/kWh |

The model uses 25 kg/kW and 1.75 kg/kWh. That puts it within 5% of the 10 and 50 kW
designs. The specific energies are read from charts, so they carry a few Wh/kg of error.

**Batteries.** 160 Wh/kg for a packaged system, from a
[2024 NASA Glenn briefing](https://ntrs.nasa.gov/citations/20240009304). Using 80% of it
through a 95% efficient discharge leaves 122. The 85% round trip is
[NREL's figure](https://atb-archive.nrel.gov/electricity/2020/index.php?t=st) for grid
batteries on Earth, because no lunar one was found.

**A check that was not fitted.** The same briefing says to switch from batteries to fuel
cells at about 10 to 18 hours, depending on the energy stored. NASA's 1 kW fuel cell
against that battery crosses at 14 hours. A larger plant spreads its stacks further, so it
crosses sooner.

**A miss that shrank.** NASA's 2020 crew camp study puts a solar camp at 12.8 t. The model
was 1.88 times heavier and is now 1.59 times.

## Round trip by site and size

NASA's fuel cells return 35 to 36% at the pole and 38 to 41% at the equator, once they
are 10 kW or more. Moving the model's 38% across that whole range changes a solar plant's
mass by one to three percent. One value for every site is close enough, so it stays.

## Inputs

| Input | Default | Range |
|---|---|---|
| `storageType` | `fuelCell` | or `battery` |
| `SEreactants` | 750 Wh/kg | 300–2,000 |
| `kFuelCellKgPerKw` | 25 kg/kW | 0–150 |
| `SEbattery` | 160 Wh/kg | 80–350 |
| `etaBattery` | 85% | 70–98% |

`DoD` and `etaDischarge` apply to both stores. `SEstorage` is retired: it lumped the
stacks and tanks into one figure per kWh. Saved cases and links that set it take the new
defaults instead.

New result field: `power.solarStorageKg`. New helper: `nightStore`.

## What stays out

- Spare stacks. NASA's designs have none, and neither does this.
- A larger electrolyzer for a store that must refill faster than NASA's 100 hours.
- Heaters that keep batteries warm through the night, and capacity lost over the years.
- Readiness. NASA rates batteries for space at 9 out of 9 and this kind of fuel cell at 3.
