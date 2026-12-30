# v0.51: real places on the mare

The equator was one illustrated mare. The **Location** list now offers ground near
four Apollo landings, each with NASA terrain, the soil the crews brought home, and
its own night. The old one is still there as **Typical mare**, still the default,
and none of its numbers moved.

This is a conceptual comparison tool, not a site survey.

![An ilmenite plant at Taurus-Littrow, under the real massifs](screenshots/mare-sites/taurus-littrow.png)

## What it shows

A tonne of oxygen a day, on nuclear power:

| Location | Ilmenite in soil | Ilmenite plant digs | Ilmenite plant lands | Molten-soil plant lands |
|---|---|---|---|---|
| Typical mare | 7.5% | 327 t/day | 94.7 t | 51.8 t |
| Apollo 11, Mare Tranquillitatis | 9.1% | 270 t/day | 86.2 t | 52.1 t |
| Apollo 12, Oceanus Procellarum | 2.1% | 1,169 t/day | 218.7 t | 51.8 t |
| Apollo 15, Hadley Rille | 2.0% | 1,227 t/day | 227.3 t | 51.8 t |
| Apollo 17, Taurus-Littrow | 13.4% | 183 t/day | 73.3 t | 52.1 t |

- **Location decides an ilmenite plant.** It lands three times more at Hadley than
  at Taurus-Littrow. Melting soil works anywhere on the mare for the same mass.
- **Mountains lengthen the night.** The Sun sets early behind them: 384 h of dark at
  Taurus-Littrow and 380 h at Hadley, against 355 h on open mare. On solar power the
  molten-soil plant's array and storage grow from 883 t to 974 t and 951 t.
- **Apollo's basalts were poorer than the default.** The crushed-basalt feed assumes
  33% ilmenite. Measured basalts held 18.5% at Apollo 11 and 23.4% at Apollo 17,
  where digging soil then takes less work than crushing rock.

## Where the numbers come from

- **Ilmenite:** soil grains mapped by X-ray imaging in
  [Chambers 1995](https://trace.tennessee.edu/utk_gradthes/11075) (University of
  Tennessee thesis), 90 to 150 µm. Apollo 17 is the mean of four soils that run from
  9.1% to 18.3%. Apollo 12 and 15 are means of two, and Apollo 11 is one.
- **Soil:** Apollo 11 and 17 melt the high-titanium mare soil, 12 and 15 the
  low-titanium one, from the Lunar Sourcebook's mean soil chemistry (Table 7.15:
  7.8, 8.4, 3.0, and 1.7% titanium dioxide).
- **Ground:** 2 to 5 m stereo maps from LRO's camera
  ([Henriksen et al. 2017](https://doi.org/10.1016/j.icarus.2016.05.012)), then
  [SLDEM2015](https://doi.org/10.1016/j.icarus.2015.07.039) and laser altimetry to
  the horizon.
- **Titanium from orbit:**
  [Sato et al. 2017](https://doi.org/10.1016/j.icarus.2017.06.013). It is a check
  and feeds no number. At the four spots it reads 7.6%, 7.6%, 2.5%, and below the 2%
  it can detect, in line with the soils.

Picking a place sets the two ilmenite inputs to what was measured there. They stay
free to move, and the note under the list says when a case has moved them. The
place's soil and night apply on their own.

## How it works

`python/tools/mare_sites.py` picks the smoothest gentle 120 m within 6 km of each
lander, outside the 2 km NASA asks new landers to keep, on ground that reads at least
as rich in titanium as the landing site (within 0.5 points). It traces the skyline
from a 10 m mast, follows the Sun for 18.6 years, and keeps the longest spell with
less than half the Sun in view. The day is what remains of the 708 h cycle.

The scene stands on that ground with sunrise in the true east. The first 240 m are to
scale. Beyond that, distance is compressed while every skyline angle stays true, which
makes far slopes look steeper and more fluted than they are. Earth hangs where it
really would, 54 to 66 degrees up, so look up to find it.

![A molten-soil plant at Hadley](screenshots/mare-sites/hadley.png)

## Limits

- **The plant is 2 to 5 km from where the soil was scooped.** Nobody has sampled the
  spots themselves.
- **Ilmenite came from one size of grain** in one to four soils per landing. At Apollo
  17's leanest soil the plant would land about as much as at Apollo 11.
- **Ground temperatures are still the equator's,** though Apollo 15 and 17 are 20 and
  26 degrees north and run cooler.
- **The Sun's height in the scene is illustrative.** Only its rising direction and the
  length of the night are the site's own.
- **Custom Site** keeps its flat ground and the typical mare (until [v0.61](model-planner-moon-base-v061.md)).
- Nothing here weighs the Apollo sites' heritage beyond NASA's 2 km distance.
