# v0.57: metal and tailings put to use

Making oxygen leaves metal and waste soil behind. The plant can now cast metal into parts the
site would otherwise land from Earth, and heap its dry tailings as berms and habitat cover.

This is a conceptual comparison tool. The figures come from published studies and disclosed
assumptions, not from hardware tested on the Moon.

![An ilmenite plant with iron billets, and berms and habitat cover from its tailings](screenshots/metal/ilmenite.jpg)

## What it shows

Each plant makes 1,000 kg of oxygen a day.

| Plant | Metal left each year | Mostly |
|---|---|---|
| Equator, molten regolith (the default) | 421 t | silicon 56%, iron 39% |
| Moon Base, molten regolith | 347 t | silicon 54%, aluminium 33% |
| Equator, ilmenite reduction | 1,147 t | iron |

The default uses none of it, so no earlier result moves. If the equatorial site uses 20 t a
year:

| Oxygen is credited for | Launch-mass payback, no metal | 20 t a year, each kg replacing 0.25 kg | 20 t a year, each kg replacing 1 kg |
|---|---|---|---|
| All of it, used on the surface | day 241 | day 234 | day 216 |
| Sales to an orbiting depot | day 1,069 | day 941 | day 692 |
| One lander sortie a year | day 2,950 | day 2,220 | day 1,125 |

- **Supply is not the limit.** 20 t is about 5% of what the default plant leaves. What the
  site can use sets the saving.
- **It matters most when oxygen has few buyers.** With one sortie a year the plant returns
  0.76 of its launch mass over the campaign, and 0.98 with the metal. That still falls short.
- **The substitution matters more than the shop.** A casting shop ten times heavier moves the
  default payback by about a day. Replacing 1 kg rather than 0.25 kg moves it by 18.

Tailings help the site works. These run alongside production, with 2.5 m of cover on the
habitat:

| Plant | Works | Dug regolith | Tailings first |
|---|---|---|---|
| Ilmenite | habitat cover | 332 days | 2 days |
| Ilmenite | cover and two landing zones | 543 days | 273 days |
| Crater ice | habitat cover | 553 days | 29 days |
| Crater ice | cover and two landing zones | 904 days | 455 days |

The landing zones still have to be cut, and that is the fleet's job whatever fills the berms.

![Metal billets beside the Moon Base's casting yard](screenshots/metal/moon-base.jpg)

## How it works

- **Metal made.** Molten regolith electrolysis reduces the easiest oxide first. Each kilogram
  of oxygen an oxide gives leaves its metal behind, in that oxide's proportion. Ilmenite
  reduction leaves the iron the model already counted. A crater ice plant leaves none, and a
  plant on a hand-set yield (`oxideModel` off) cannot say which metals it has.
- **Metal used.** `metalUsedKgPerYear` is the site's need. The plant supplies that or
  everything it makes, whichever is less.
- **What it saves.** Each kilogram replaces `fMetalSubstitution` kilograms of landed parts, at
  the launch mass of the next landed kilogram. If a refuelled lander brings all the spares, that is its lower cost.
  This credit builds daily, so a site that uses a lot of metal can pay back between lander sorties.
- **What it costs.** A casting shop of `kMetalShopMass` per kg/day of metal used is landed
  with the plant and needs spares. Metal cast into parts is no longer slag.
- **Tailings.** `BERM AND COVER FILL` appears when site works run alongside production at an
  ilmenite plant, or at an ice plant beside its mine. Excavators already haul the tailings
  away, so dumping them on a berm is not charged again.
- **No tailings** come from molten regolith, whose slag is cast, or before the plant runs. A
  polar plant on the ridge leaves them down at the mine.

## Where the numbers come from

| Quantity | Value | Source |
|---|---|---|
| Metal per tonne of oxygen, mare soil | 0.81 t iron, 0.65 t silicon, 0.05 t titanium | [Colson & Haskin 1993](https://ntrs.nasa.gov/citations/19930004791), stopping at half the silicon |
| Metal and oxygen, highland soil | 25 t and 23.9 t a year | [Guerrero-Gonzalez & Zabel 2023](https://doi.org/10.1016/j.actaastro.2022.11.050) |
| Landed parts replaced | 0.25 kg per kg | Assumption: plain iron against aluminium alloy, for the same tension |
| Casting shop | 10 kg per kg/day | Assumption, below the 99 kg per kg/day of Guerrero-Gonzalez & Zabel's whole plant |

On Colson & Haskin's own soil and feed rate the model leaves 0.81 t of iron and 0.62 t of
silicon. It leaves 0.10 t of titanium, twice theirs, because it finishes one oxide before
starting the next. The total is within 3%. At the Moon Base the model leaves 1.05 kg of metal
per kilogram of oxygen, as Guerrero-Gonzalez & Zabel's plant does, though theirs is
ferrosilicon and the model's includes aluminium.

## What it leaves out

- **Separation and quality.** Iron has to be parted from spent ilmenite solids, and silicon
  from iron. No alloy, purity, or part is modelled. Silicon counts as metal by mass, though a
  structure could use little of it as it comes.
- **Power for the shop.** Melting a tonne of iron takes about 0.4 MWh, so 20 t a year is under
  1 kW.
- **The need itself.** No study in hand gives a base's yearly metal use.
- **Shielding dose.** Tailings are counted by mass at the berm's density. What a berm or cover
  stops is in the backlog.
- **Custom Site.** The planner has no casting equipment, so it keeps metal use at zero.
