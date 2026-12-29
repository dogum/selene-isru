# v0.47: ground as warm as Diviner measured it

The model's ground temperatures were assumptions: 250 K soil everywhere, 400 K
ground under every tank, 40 K in every shadow. The Diviner radiometer on NASA's
Lunar Reconnaissance Orbiter has mapped the real ones since 2009. This release
uses its numbers at each named ridge, in the crater, and at the equator.

This is a conceptual comparison tool. Orbital temperatures are averages over
hundreds of metres, not a survey of a building site.

## Ground at each site

Averages over the ground within 1 km of each ridge's building spot.

| Ridge | Mean, 2 cm down [K] | Warmest [K] | Coldest [K] |
|---|---|---|---|
| Connecting ridge | 129 | 231 | 65 |
| Shackleton rim | 138 | 257 | 75 |
| Peak near Shackleton | 116 | 210 | 58 |
| de Gerlache rim | 140 | 244 | 69 |
| Leibnitz beta plateau | 116 | 213 | 61 |
| Malapert massif | 136 | 243 | 63 |

- **Mean and warmest** come from the Diviner Polar Resource Product, a thermal
  model fitted to the readings
  ([Paige et al. 2010](https://doi.org/10.1126/science.1187726)). **Coldest** is
  the lowest of 144 maps by season and solar longitude
  ([Schorghofer & Williams 2020](https://doi.org/10.3847/PSJ/abb6ff)).
- **Reactors** at a named ridge melt soil that starts at the mean. **Tanks** there
  stand on ground at its warmest. The inputs `Tambient` and `Tsurface` now apply
  at the equator and on a ridge set by hand.
- **The equator** keeps 250 K soil, now sourced: Apollo probes read 252 K at
  0.83 m and 256 K at 1.3 m. Noon falls from 400 to 385 K, and night is 95 K. It
  used to borrow the crater's 40 K. All are from
  [Hayne et al. 2017](https://doi.org/10.1002/2017JE005387), Table A2.
- **The crater** keeps 40 K, now sourced: the median yearly mean is 38 K where
  LCROSS struck, 39 K in Haworth, 43 K in Shoemaker, and 52 K in Shackleton.

![Connecting ridge's measured temperatures in the location panel](screenshots/measured-temperatures/connecting-ridge.png)

`python/tools/ridge_temperatures.py` derives the ridge and crater numbers.

## Two errors found on the way

**Crater tanks stood in the Sun.** A crater plant's tanks were charged with ridge
sunlight and 400 K ground, though the plant sits in permanent shadow. They now
see 40 K ground and no Sun. Liquid hydrogen's heat leak falls from 268 W to 6 W.
Tanks of a polar plant moved up to the ridge still see Shackleton rim's.

**Icy soil was too hard to heat.** It took a fixed 800 J/(kg K), a warm soil's
figure. Apollo soils average 420 between 40 and 263 K. The fit is
[Hayne et al. 2017](https://doi.org/10.1002/2017JE005387), Table A1, and now
serves all soil below 350 K. The heater's efficiency was calibrated to NASA's
16.7 kW water extractor through that heat, so it is refitted from 40% to 29%.
NASA's 5% ice case still matches; leaner ice is cheaper than before. The input
`cpRegCold` is gone.

## What moved

| Case, 1 t/day | Before | After |
|---|---|---|
| Equator | 24.76 kWh/kg, 51.8 t | 24.76 kWh/kg, 51.8 t |
| Moon Base | 24.96 kWh/kg, 52.6 t | 24.98 kWh/kg, 52.7 t |
| Crater, water, 5% ice | 6.48 kWh/kg, 23.1 t | 6.46 kWh/kg, 23.1 t |
| Crater, water, 1% ice | 20.7 kWh/kg, 62.9 t | 16.8 kWh/kg, 58.5 t |
| Crater, propellant | 20.6 kWh/kg, 74.9 t | 19.9 kWh/kg, 74.0 t |

Real ridge temperatures hardly change the Moon Base. Melting soil at 2,200 K
dwarfs the extra 120 K. The crater is where they matter.

## Checks

- **The readings themselves.** The warmest seasonal map at each ridge is within
  15% of the fitted model's yearly maximum. Averaged over the maps, Cabeus's floor reads
  41 K and Shoemaker's 46 K. Same instrument, so this checks the processing.
- **NASA's water extractor** still comes out within 10% of its mass and power.

## Limits

- The fitted model's terrain is coarse, about 500 m between points. A sunny
  building spot is warmer than its surroundings, and a boulder's shadow is colder.
- The radiators' surroundings stay at 250 K at every site. That is Mason 2008's
  figure for a lunar noon at the equator, so it is hard on a polar plant.
- The heat to warm the ice itself, about 6% of the minimum, is still left out.
- Nothing yet follows temperature through the year.

## Saved cases

`cpRegCold` is dropped. A full record saved before this release also drops a 40%
heater and 400 K ground, the defaults that went with it; a value someone chose
stays. At a named ridge, a saved `Tambient` or `Tsurface` no longer acts.
