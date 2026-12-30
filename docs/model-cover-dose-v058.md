# v0.58: radiation dose behind the habitat's cover

The plant's excavators can already pile regolith over the habitat. The model now says what that
does for the crew's radiation dose.

This is a conceptual comparison tool. It is not a radiation safety calculation.

![The dose curve and what it means for the crew, in the control rail](screenshots/cover-dose/rail.jpg)

## What it shows

A crew member spends 24 hours a week outside. The equatorial plant's fleet does the digging.

| Cover | Cosmic rays inside, a year | Crew member's year | Reaches NASA's 600 mSv career limit in | October 1989 storms, to the marrow | Digging |
|---|---|---|---|---|---|
| none | 307 mSv | 307 mSv | 2.0 years | 500 mGy-Eq, twice the 30-day limit | – |
| 0.15 m | 219 mSv | 232 mSv | 2.6 years | 54 mGy-Eq | 4 days |
| 0.65 m | 237 mSv | 247 mSv | 2.4 years | at most 54 | 20 days |
| 1.3 m | 198 mSv | 214 mSv | 2.8 years | at most 54 | 46 days |
| 2.5 m | 106 mSv | 135 mSv | 4.5 years | at most 54 | 114 days |
| 5 m | 18 mSv | 59 mSv | 10.1 years | at most 54 | 358 days |

- **Solar storms are the easy part.** 15 cm of regolith takes the 1989 storms from twice NASA's
  30-day limit to about a fifth of it.
- **Cosmic rays are not.** Between 15 and 90 cm, more cover gives slightly more dose: cosmic rays
  break up in it and make neutrons. It takes about 2 m to halve the bare dose.
- **Time outside sets a floor.** 24 hours a week in a suit is 44 mSv a year, whatever the cover.
- **NASA's 2-3 m earns its digging.** Its 2026 habitat solicitation asks for that depth, which is
  where the curve falls fastest.

## How it works

- `galacticDoseMSvPerDay` reads the cosmic ray curve by the cover's mass per area, with straight
  lines between points. The cover weighs 1.4 g/cm³, as in the berms.
- `hoursOutsidePerWeek` splits the crew's week between the open surface and the habitat.
- `stormDoseMGyEq` reads the storm curve. Its source stops at 20 g/cm² (14 cm), so thicker cover
  is held at that value and called "at most".
- The dose changes no other result.

## Where the numbers come from

| Quantity | Value | Source |
|---|---|---|
| Cosmic rays, 0 to 180 g/cm² | 0.84 falling to 0.545 mSv a day | [Matthiä & Berger 2024](https://doi.org/10.1029/2024SW004095), Fig. 4: a crew member in a suit under a regolith dome on the Moon |
| Cosmic rays, 180 to 400 g/cm² | the shape of the curve, joined at 180 | [Horst et al. 2022](https://doi.org/10.17632/khrsvz9238.1), an open dataset for thick regolith in free space |
| October 1989 storms | 500 falling to 54 mGy-Eq | Matthiä & Berger 2024, Fig. 3b |
| Career limit | 600 mSv | [NASA-STD-3001](https://www.nasa.gov/wp-content/uploads/2023/03/radiation-protection-technical-brief-ochmo.pdf) |
| Time outside | 24 hours a week | [NASA 2021](https://ntrs.nasa.gov/citations/20220004017): what lunar suits are being designed for |

The figure points were read by eye: to about 0.005 mSv a day for cosmic rays, and to a few percent
for the storms.

**How sure is the curve?** Not very, and the studies say so.

- The same 2024 study's effective dose, by a second method, is within 10% of the curve.
- Dobynde & Guo 2024, behind the same mass of aluminium, are 39 to 45% higher than the curve.
- NASA's 1991 figures for a covered habitat, 120 and 100 mSv a year, are about half the curve.

## What it leaves out

- **Cover past 2.9 m** follows the curve's last slope. Nothing in hand checks it.
- **Solar maximum**, when cosmic rays are weaker and storms likelier. Everything here is solar
  minimum.
- **The habitat's own walls**, water, and equipment, and the hills or crater walls that hide part
  of the sky.
- **The reactor.** Its shield is sized to a separate allowance at the outpost.
- **Hydrogen-rich liners.** Horst et al. find 10 g/cm² of polyethylene inside the regolith cuts
  the dose by over a third at 400 g/cm².
- **Berms.** A berm shades the side, not the sky. Dose behind a reactor's berm is still open.
