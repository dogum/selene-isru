# v0.56: propellant sold to an orbiting depot

The plant can now sell what it makes in orbit. Reusable tankers based at the plant lift its
propellant to a depot in the lander's staging orbit, and the campaign ledger credits what
they leave there instead of a set gear ratio.

This is a conceptual comparison tool. The figures come from published studies, not from
hardware tested on the Moon.

![The equatorial plant selling oxygen to a depot](screenshots/depot/equator.jpg)

## What it shows

Each case makes 1,000 kg of oxygen a day from soil, or splits 1,000 kg of water a day from
crater ice.

| Plant and buyer | LEO mass saved per kg made | Pays back |
|---|---|---|
| Equator, every kilogram used on the surface (the default) | 6 | day 241 |
| Equator, depot in low lunar orbit | 1.67 | day 1,069 |
| Equator, the same depot with methane tankers | 0.87 | day 2,260 |
| Equator, depot at Earth–Moon L1 | 1.07 | day 1,683 |
| Crater ice, every kilogram used on the surface | 6 | day 309 |
| Crater ice, depot in low lunar orbit | 2.12 | day 1,042 |
| Crater ice, depot at Earth–Moon L1 | 1.60 | day 1,517 |

- **More than half of the product is burned getting the rest to orbit.** From the equator,
  a flight takes 56.6 t of oxygen from the plant and leaves 24.8 t in the depot.
- **A kilogram sold in orbit is worth about a third of one used on the surface.** The
  surface credit is the `gearRatio` input, 6 kg in low Earth orbit (LEO) per kilogram.
- **Ice sells better than soil.** An ice plant makes the tanker's hydrogen. A soil plant's
  tanker takes 5.3 t of hydrogen from the depot on each flight, which Earth has to replace.
- **A higher depot is a harder sale.** The tanker burns more to reach it, and Earth can
  supply it more cheaply.

![An ice plant selling propellant to a depot](screenshots/depot/ice.jpg)

## How it works

`PRODUCT DEMAND` has a third option, `ORBITING DEPOT`.

- **The flight.** The tanker goes up with `depotLoadKg` in a cargo tank and comes back with
  the tank empty. Its dry mass, engine, and velocity changes are the reusable lander's.
- **What is sold.** An ice plant sells oxygen and hydrogen in the lander engine's ratio. A
  soil plant sells oxygen alone, and its tanker comes down with the fuel for its next flight.
- **What a kilogram is worth.** A kilogram in the staging orbit takes 4.85 kg in LEO to send
  from Earth, by the same rockets that land the plant. The credit is that, times what a
  flight leaves in orbit less the fuel it takes from there, per kilogram of the plant's
  product it uses.
- **Tankers.** The plant's output sets the flights per year, and `depotFlightsPerTanker` sets
  how many tankers fly them. Sending the tankers is charged when production starts, and
  their dry mass adds spares.
- **Stores.** The plant's tanks must hold at least one flight's cargo and propellant, as they
  do for a refuelled lander. That adds 5.4 t to the equatorial plant.
- **With cargo hauled down.** If spares also come down on lunar propellant, the depot's
  tankers bring them, so no other lander is sent. Those flights count too: the fleet covers
  sales and cargo in its busiest stretch, and `haulTankers` says how many tankers the cargo
  added. Their launch and spares are charged against hauling.
- If a flight would take more from the depot than it leaves, nothing is sold and a caution
  says so.

## Where the numbers come from

NASA's [2020 study of lunar commerce](https://ntrs.nasa.gov/citations/20200002038) flies
tankers from the surface to a station in low lunar orbit. Its oxygen tanker lifts about 25 t
in a 5 t tank, on a 10.9 t lander that makes 4.4 to 5 flights a year. The default load, tank,
and flight rate are that tanker's.

| Tanker, per round trip | NASA burns | This model |
|---|---|---|
| 25 t of oxygen | 39.9 t | 38.5 t |
| 7.5 t of hydrogen | 24.8 t | 24.0 t |

A [2016 depot study](https://ntrs.nasa.gov/citations/20160012100) gives the boil-off: 0.5 to
1.5% of the propellant shipped. It also finds that a depot at L1 takes slightly more
propellant to supply than it receives, and that a depot in LEO cannot be supplied from the
Moon at all.

## Inputs

| Input | Default | Range |
|---|---|---|
| `refuelDemand` | `none` | `lander` or `depot` |
| `depotLoadKg` | 25,000 kg | 5,000–100,000 kg |
| `fDepotTank` | 0.2 | 0.02–0.5 |
| `depotFlightsPerTanker` | 5 a year | 1–52 |
| `fDepotLoss` | 0.01 | 0–0.2 |

For a depot at L1, set `dvDescent` and `dvAscent` to 2,342 m/s, the 2016 study's value.

The engine exports `depotFlight`. Results gain `depot` and `campaign.creditPerProductKg`.

## What did not move

Every named case held. The sampled test cases changed because adding inputs reshuffles the
sample.

## What stays out

- The depot: its launch, its power, and its losses while propellant waits there.
- A buyer. Everything that reaches the depot is assumed to be wanted.
- Surplus oxygen. An ice plant makes more oxygen than its hydrogen can burn, and the rest is
  not sold.
- The mass leverage figure, which still uses the gear ratio.
- A tanker built for the job. Its dry mass does not grow with its load.
