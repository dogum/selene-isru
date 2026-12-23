# Cargo landed on lunar propellant v0.45

This continues the audit trail from
[`model-production-trains-v044.md`](model-production-trains-v044.md). It closes the lander
reuse item left open by [v0.5](model-campaign-v05.md) and [v0.7](model-refuel-v07.md).

**What changes:**
- **Later cargo can come down on the plant's own propellant.** Launch vehicles stop in
  lunar orbit, and a reusable lander refuelled at the plant brings the cargo down. The new
  `deliveryLander` input switches this on.
- **It halves the launch mass of a delivery.** A kilogram landed takes 6.0 kg in low Earth
  orbit (LEO) from an oxygen plant, or 4.9 from an ice plant, against 12.8 on a lander used
  once.
- **It pays when the plant has oxygen to spare.** A Moon Base that refuels one crew lander
  a year goes from never paying back in its campaign to paying back on day 1,855.
- **It loses a little when every kilogram has a buyer.** The ledger credits sold oxygen at
  6 kg in LEO per kilogram. Hauling with it saves 4.9.
- Landers used once stay the default, and no earlier result moves.

> **Model boundary:** this is an ideal rocket-equation and mass account for one conceptual
> lander. It is not a vehicle design, trajectory, or schedule.

![The campaign ledger with later landings and spares hauled down from orbit](screenshots/refuelled-delivery/campaign.jpg)

## One flight

The lander is the reusable one from v0.7, with the same inputs. It leaves the plant empty,
climbs to the staging orbit, takes `McargoDown` of cargo, and lands. All its propellant is
loaded on the surface.

A soil plant makes no hydrogen. Each flight therefore brings down the hydrogen for the next
one, and lands that much less cargo:

```
net cargo  = McargoDown - hydrogen from Earth
burned     = plant's oxygen (and hydrogen, if it makes any) / net cargo
```

At the defaults a flight burns 39.7 t. From a soil plant it lands 24.3 t net and burns
1.40 kg of oxygen per kilogram. From an ice plant it lands 30 t and burns 1.32 kg.

**Getting the cargo to orbit** uses the same launch stage as before, stopped short of the
landing. Its delta-v is `dvTotal - dvDescent`, 3,850 m/s at the defaults. It delivers a
kilogram there for 4.85 kg in LEO.

```
launch mass per kg landed = 4.85 x McargoDown / net cargo
saved per kg burned       = (12.82 - launch mass per kg landed) / burned
```

## What it hauls

- **Spares and imported feed,** at the rate the plant uses them.
- **Plant landings after the first product.** These need production trains
  ([v0.44](model-production-trains-v044.md)); an undivided plant is all down before it makes
  anything. Each landing can use what was made since the one before. A lander used once
  brings the rest.

**With a refuelling demand,** the crew's sorties come first. Hauling uses only the product
they leave, and the lander is already at the plant. While trains are still starting, spares
land the old way until the first sortie after full output.

**Without a demand,** the lander has to be sent. It goes empty, with Earth propellant for
its first descent: 47 t in LEO. It also needs spares, at the plant's own rate. The
propellant it burns is taken off the credited product.

## What it does

| Case | Return, landers used once | Return, refuelled | Payback, day | Net LEO mass |
|---|---|---|---|---|
| Moon Base, 8 trains, 1 crew sortie a year | 0.95x | **1.30x** | 2,585 → **1,855** | +311 t |
| Moon Base, 8 trains, 6 crew sorties a year | 6.28 | 7.43 | 699 → 699 | +177 t |
| Equator, 6 crew sorties a year | 4.56 | 5.22 | 395 → 395 | +181 t |
| Ice plant, 8 trains, 4 crew sorties a year | 3.77 | 4.63 | 943 → 943 | +299 t |
| Default plant, every kilogram sold | 6.89 | 7.28 | 241 → 252 | −130 t |
| Moon Base, 8 trains, every kilogram sold | 9.30 | 11.62 | 636 → 653 | −170 t |
| Ice plant, every kilogram sold | 4.85 | 5.47 | 309 → 323 | −85 t |

The Moon Base and the 8-train ice plant use 12 t landers.

- **Look at net mass, not the return ratio.** With every kilogram sold, the ratio rises
  because less is spent, yet the campaign ends with less saved.
- **The two values are close.** Hauling is worth 4.9 to 6.0 kg in LEO per kilogram burned.
  The default gear ratio is 6. For an ice plant only the cost of sending the lander
  separates them.
- **Small loads waste it.** At 4 t a flight, a soil plant's lander brings mostly its own
  hydrogen, and each kilogram burned saves 0.6.
- **A higher orbit halves the value.** From NRHO, at 2,700 m/s each way, a flight burns
  70 t, more than the default tanks hold, and each kilogram saves 2.4.

## Against NASA's landers

Borowski et al. 2020
([NTRS 20200002038](https://ntrs.nasa.gov/citations/20200002038)) size reusable landers
based at a lunar propellant plant. At their masses, engines, and delta-v:

| Lander | NASA | This model |
|---|---|---|
| Tanker: 10.9 t dry, 30 t up, 5 t down | 39.9 t per flight | 38.6 t (−3%) |
| Crew and cargo: 9.4 t with crew, 5 t down | 22.6 t | 19.2 t (−15%) |

The ideal rocket equation runs light, more so for the smaller lander. The study does not
itemise the difference.

The same study puts a kilogram on the Moon at about 6 kg in LEO with hydrogen rockets.
**That is a source for the default gear ratio,** which had none. This model's own
deployment lander needs 12.8, because it counts a 120 t lander that is used once.

## In the app

- **Cargo after the first product** joins the Campaign inputs, at plants that make lander
  propellant.
- The refuelling group is now called **Reusable lander**. It shows the lander's inputs for
  either use.
- The Campaign panel gains a section with the launch mass per kilogram, the value of the
  propellant against the gear ratio, and whether the campaign gains.
- The study CSV gains the `haul.*` columns.

## Checks

- An hour-by-hour count for seven cases never burns product the plant has not made, and
  reproduces the ledger. It caught spares taking propellant from a sortie while trains were
  still starting; they now wait.
- The reported gain equals the difference from the same campaign on landers used once.
- With a demand, hauling never loses.
- 253 parity vectors, four of them named hauling cases, and two more timelines.

## Not in this pass

- **Tank levels.** The drawdown chart shows the sorties alone. Hauling is assumed to fill
  the lander's own tanks between flights.
- **Whole flights.** Cargo is charged by its share of a flight.
- **Hydrogen taken on in orbit,** as NASA's landers do, which would leave more of each load
  for cargo.
- **Wear, boil-off, reserves, and waiting in orbit.**
- **Sizing the plant for its deliveries.** The size-to-demand button counts sorties only.
