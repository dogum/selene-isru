# v0.55: landers that burn methane

The reusable lander can now burn methane instead of hydrogen, at every site. A polar plant
with the Sabatier loop, which makes methane, can refuel one for the first time.

This is a conceptual comparison tool. The figures come from published studies, not from
hardware tested on the Moon.

![A Sabatier plant refuelling a methane lander](screenshots/methane-lander/sabatier.jpg)

## What it shows

One crewed sortie a year from the default equatorial plant, and eight 5 t cargo sorties a
year from the crater:

| Plant and lander | Propellant per sortie | From Earth each year | Landed plant | Pays back |
|---|---|---|---|---|
| Equator, hydrogen (the default lander) | 42.6 t | 6.1 t of hydrogen | 53.1 t | day 2,950 |
| Equator, methane | 55.4 t | 12.3 t of methane | 54.4 t | day 2,220 |
| Crater water split, hydrogen | 17.3 t | nothing | 73.1 t | day 578 |
| Crater water split, methane | 22.1 t | 39.3 t of methane | 73.1 t | day 623 |
| Crater Sabatier loop, methane | 22.1 t | 191 t of CO₂ | 54.3 t | never |

- **Methane doubles the fuel a soil plant's lander needs from Earth.** The engine is less
  efficient, so the load grows by 30%, and more of that load is fuel.
- **Making methane on the Moon costs more than landing it.** The model has no lunar carbon,
  so the loop's CO₂ comes from Earth, 2.75 kg for each kilogram of methane. Sized to its
  lander, the plant still lands 108 t of CO₂ a year to save 39 t of methane.
- **The loop's products suit a methane engine.** It stores about 4.2 kg of oxygen per
  kilogram of methane, and the lander burns 3.5, so little is wasted.
- **An earlier payback does not make methane the better lander.** The ledger credits every
  kilogram of plant product burned and does not charge the propellant sent from Earth. A
  thirstier lander therefore looks better at the equator. The rail shows both fuels'
  yearly needs from Earth for that reason.

Hauling cargo down from orbit follows the same pattern. At the equator each flight nets
18.5 t on methane against 24.3 t on hydrogen, because its fuel comes down as cargo.
When a crater Sabatier plant runs short of methane for hauling, the oxygen left over is still
credited.

![A methane lander at the equator](screenshots/methane-lander/equator.jpg)

## Where the numbers come from

NASA's [2015 Mars ascent vehicle](https://ntrs.nasa.gov/citations/20160006401) uses a
pump-fed oxygen and methane engine at 360 s and 3.5 kg of oxygen per kilogram of methane.
That engine was a design, not a built one. A
[pressure-fed engine NASA tested](https://ntrs.nasa.gov/citations/20160006972) averaged
344 s, with about 348 s expected from a full nozzle, so the range starts at 320 s.

**A check.** The study's own masses give 19.4 t of usable first-stage propellant. From its
5,274 m/s ascent, the model's rocket equation gives the same within 2%.

## What changed in the model

- `landerFuel` picks the fuel, and with it the engine's specific impulse and mixture ratio.
  It covers both the refuelling demand and cargo hauled down from orbit.
- A Sabatier plant has a demand only when the lander burns methane. The hydrogen its loop
  does not react counts as surplus.
- Methane has its own store, which must hold at least one sortie's fuel.
- `SIZE PLANT TO DEMAND` can now be limited by methane.
- `refuel.supplyH2KgPerDay` is now `supplyFuelKgPerDay`, and the drawdown timeline's `h2Kg`
  is `fuelKg`, in the engine and in the exported file.

## Inputs

| Input | Default | Range |
|---|---|---|
| `landerFuel` | `hydrogen` | or `methane` |
| `IspMethalox` | 360 s | 320–385 s |
| `mixtureRatioMethalox` | 3.5 | 2.6–3.9 |

New helpers: `landerEngine`, `makesLanderFuel`, and `fuelsLander`.

## What did not move

With the default hydrogen lander, every existing result is the same. The sampled test cases
changed because adding inputs reshuffles the sample; every named case held.

## What stays out

- A lighter lander. Methane is denser than hydrogen and easier to keep cold, so its tanks
  would weigh less. Dry mass and tank capacity stay the same inputs for both fuels.
- Carbon from the Moon. LCROSS saw some carbon compounds in crater ice, but the model does
  not mine them.
- A credit for the Earth fuel a hydrogen lander avoids.
