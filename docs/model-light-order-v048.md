# v0.48: ridge light and shadow in their real order

Until now a named ridge ran on two numbers: its average sunlight and its longest
shadow. The model gave it one long lit spell and one dark one, with time in
between to refill the storage. A real polar winter is not that kind. Shadows
return every lunar day, sometimes several in a row, before the storage is full
again.

This is a conceptual comparison tool. The light is traced over NASA terrain, not
measured on site.

## What was wrong

At Connecting ridge the average cycle gave an array 1.2 times the load and 101
hours of storage. Carried hour by hour through the 18.6-year trace, that array
needs about 440 hours of storage. The old plant would have gone dark.

## How it works now

- `python/tools/ridge_sites.py` follows the Sun over each ridge's skyline for
  18.6 years, as in [v0.39](model-ridge-sites-v039.md), and keeps the hardest
  year: midsummer to midsummer, whichever of 18 needs the most storage.
- The year is stored as stretches of steady light in `constants.json`, as text
  like `21:0 3:18 31`: 21 hours dark, 3 at 18% sun, 31 in full sun.
- The engine carries the full load through that year and finds the lightest pair
  of array and storage. A bigger array refills the storage sooner, so it needs
  less. The storage must be full again within the year.
- An imported light profile is sized the same way. Sites with one average cycle
  (the equator, the crater plant, and a ridge set by hand) keep the old formula,
  which is exact for them.

## What moved

Solar option for the default Moon Base, a tonne of oxygen a day plus the camp:

> [v0.50](model-sharper-ground-v050.md) re-traces these on sharper ground: Connecting
> ridge 341 t, de Gerlache rim 637 t, Leibnitz beta 877 t.

| Ridge | Before | After | Array over load | Storage |
|---|---|---|---|---|
| Connecting ridge | 265 t | 340 t | 4.6× | 99 h |
| Shackleton rim | 193 t | 295 t | 4.4× | 82 h |
| Peak near Shackleton | 470 t | 588 t | 4.4× | 207 h |
| de Gerlache rim | 382 t | 639 t | 5.6× | 217 h |
| Leibnitz beta plateau | 765 t | 890 t | 3.7× | 342 h |
| Malapert massif | 693 t | 691 t | 2.6× | 269 h |

- **Fission still wins at a tonne a day**, at 33 t, so the default plant does not
  change. It now wins from 9.5 kW at Connecting ridge, down from 12.5 kW.
- **de Gerlache rim suffers most.** Its winter shadows come in runs. It falls
  behind the peak near Shackleton.
- **Malapert massif barely moves.** Its long shadow is one clean block each
  lunar day, close to what the old cycle assumed.

## Earth in view

The same trace follows Earth from the 10 m mast.

| Ridge | Earth in view | Longest gap |
|---|---|---|
| Connecting ridge | 54% | 326 h |
| Shackleton rim | 52% | 334 h |
| Peak near Shackleton | 56% | 332 h |
| de Gerlache rim | 57% | 308 h |
| Leibnitz beta plateau | 74% | 199 h |
| Malapert massif | 78% | 171 h |

Nearest the pole, Earth sinks below the horizon for about two weeks a month, so
those sites need a relay to talk to Earth all the time. The location panel says so in
numbers. The model charges no mass for a relay.

## The scene

- The timeline at a named ridge plays the lunar day that holds the hardest run
  of shadows. It is a real one: Connecting ridge's is in the winter of 2037.
- The Sun now stands at its true bearing, so the ridge's own skyline is what it
  passes behind. It also circles to the left, as it does at the south pole. The
  scene used to turn it the wrong way.

![Shackleton rim in its hardest lunar day](screenshots/light-order/shackleton-rim.png)

## Checks

- **NASA's Earth visibility map**
  ([Mazarico et al. 2011](https://doi.org/10.1016/j.icarus.2010.10.030)): at 2 m
  up, this trace is within 0.04 of the map at all six ridges.
- **The stored year against the whole trace:** storage for an array 2.5 to 8
  times the load is within 8% of what the whole trace needs, and within 4% at the sizes
  chosen.
- **One light and one dark spell**, fed in as a profile, returns the old formula.

Corrected after this release: an imported profile with long dim spells could get weeks of storage
where a larger array was lighter, because the search stopped at 50 times the load. At 1% light it
now finds the array of 100 times the load that needs none. The named ridges are unchanged.

## Limits

- The load is constant. A plant that throttles down in the dark would need less.
- The mast is 10 m and the skyline is LOLA's. Metre-scale rocks and slopes near
  the arrays are not in it.
- Light is rounded to steps of a fifth of full sun.
- The crater plant's rim arrays still use one average cycle. This release shows
  that understates solar mass, so the crater comparison still favours solar.
- The scene draws Earth all the time and lifts the Sun by about 7° so the plant
  can be seen.
