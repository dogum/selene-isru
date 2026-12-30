# v0.49: crater ice, and how little is known about it

The crater plant assumed 5% ice with no source. This release takes the number from
the one time anybody dug some up, and carries that measurement's error through
the tool.

This is a conceptual comparison tool. One impact is not a survey.

## What is known

| Evidence | Says | Where |
|---|---|---|
| LCROSS impact ([Colaprete et al. 2010](https://doi.org/10.1126/science.1186986)) | 5.6 ± 2.9% water by mass, one standard error | one spot in Cabeus |
| LRO neutrons ([Sanin et al. 2017, NASA summary](https://science.nasa.gov/wp-content/uploads/2023/05/NuggetHydrogenAtTheLunarPoles20170210.pdf)) | up to 0.54% if spread evenly through the top metre | near the same spot, averaged over kilometres |
| LRO neutrons ([Mitrofanov et al. 2010](https://doi.org/10.1126/science.1185696)) | 0.5 to 4%, depending on how thick the dry cover is | same |
| ShadowCam ([Li et al. 2026](https://doi.org/10.1126/sciadv.aec8211), press release read) | no widespread surface ice above 20 to 30% | the surface of shadowed ground |

They do not contradict each other if the ice is patchy or buried. The LCROSS
authors warn of both.

## What changed

- **Default grade: 5.6%**, up from 5%. The input runs from 0.5% (the neutron
  floor) to 12% (about two standard errors above LCROSS).
- **Spread: ±52%**, up from ±25%, in the uncertainty bands, the Mission Brief, and
  the study export. One shared value, taken from the measurement.
- **What lean ice does to the plant as built.** The fleet digs the same soil
  whatever is in it, so output falls in proportion:
  `share = min(1, (5.6% − 2.9%) ÷ grade the plant was built for)`.
  The Extraction panel says this beside the ice input.
- **The cover is a depth.** `overburdenRatio` (0.667 kg per kg) becomes 20 cm of
  dry soil (`zIceCover`) over a 30 cm icy layer (`zIceMined`), NASA's mine in
  [Kleinhenz & Paz 2020](https://ntrs.nasa.gov/citations/20205007966). A saved ratio
  becomes the same cover.
- **The Mission Brief no longer picks the ice.** It searched four grades, so the
  richest won, as if a crew could order it. It now holds the case's own.
- **Presets** for LCROSS's low (2.7%) and high (8.5%) ends replace one 12% case.

## What it does to a plant

A tonne of water a day, on fission:

| Ice | Power | Landed | Excavators |
|---|---|---|---|
| 1% | 700 kW | 58.5 t | 82 |
| 2.7% (LCROSS low) | 361 kW | 30.7 t | 31 |
| **5.6% (default)** | **257 kW** | **22.1 t** | **15** |
| 8.5% (LCROSS high) | 225 kW | 19.3 t | 10 |

- **The risk is one-sided.** Better ice saves 2.8 t. Worse ice costs 8.6 t.
- **Built for 5.6% and finding 2.7%, the plant makes 48% of its target.** Landing
  the 30.7 t plant instead is the price of not needing to know.
- **Propellant hides it.** Splitting and chilling a tonne of propellant a day takes
  so much power that 2.7% ice adds only 13% to it, against 40% for water.

![The ice range beside the input](screenshots/ice-grade/crater-ice-range.png)

## How deep the ice lies

Cold alone sets a floor. NASA's Diviner product gives the depth at which ice would
lose under 1 kg/m² in a billion years, south of 80°S:

| Yearly mean ground temperature | Median depth |
|---|---|
| under 60 K | under 1 cm |
| 60 to 80 K | 1 cm |
| 80 to 100 K | 7 cm |
| 100 to 110 K | 21 cm |
| 110 to 120 K | 51 cm |

So in a 40 K crater, 20 cm of cover is not there to keep the ice cold. It stands for
soil stirred over it by small impacts, and nobody has measured it. The product gives
no depth for most of the coldest ground, so the first row covers only part of it.
`python/tools/ridge_temperatures.py` prints this table.

The cover matters less than the grade: from none to a metre, the plant grows from
21.6 to 23.8 t.

## Limits

- Ice is spread evenly through the mined layer. Patches, grains, and hard-frozen
  ground are not modelled, and digging costs the same at any grade.
- The spread is drawn as a bell curve and cut off at the input's limits, so about 4%
  of draws sit at 0.5%.
- The lean-ice share assumes the same soil dug and no spare excavator time. Rounding
  up to whole machines leaves a little.
- Frost, carbon dioxide, and the other gases LCROSS saw are not modelled.
