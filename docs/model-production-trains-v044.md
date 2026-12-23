# Production that starts as the plant lands v0.44

This continues the audit trail from
[`model-ridge-tankers-v043.md`](model-ridge-tankers-v043.md). It closes the phased
start-up item left open by [v0.5](model-campaign-v05.md) and
[v0.15](model-overburden-timing-v015.md).

**What changes:**
- **A plant can be built in production trains.** Each one starts as it lands, instead of
  waiting for the last lander. `nPlantTrains` sets how many, from 1 to 12.
- **It matters when landings are slow.** At the Moon Base with 12 t landers, eight trains
  pay back on day 636 instead of day 789.
- **A reactor limits the gain.** Every train needs it, so it lands first, with the digging
  fleet. At the Moon Base that is 62% of the plant.
- **Digging cannot be hurried.** A plant held up by its overburden strip gains nothing.
- One train is the default, and no earlier result moves.

> **Model boundary:** this is a mass and time account. It does not plan a landing
> manifest, and it adds no mass for splitting a plant up.

![The campaign ledger with eight trains starting between day 395 and day 638](screenshots/production-trains/campaign.jpg)

## What lands first

NASA's 2019 oxygen plant concept ([Linne et al.](https://ntrs.nasa.gov/citations/20190029197))
is built from self-contained modules of 3.5 t of oxygen a year. Its two modules share one
power system, one liquefier, and two excavators.

The model follows that idea. Some equipment has to be down before any train can run:

- the digging fleet
- a fission power system, because the model has one reactor
- a ridge plant's power supply to its mine
- landing pads

Everything else is split evenly: process plant, liquefiers and tanks, tankers, and solar
arrays with their storage. A train is ready once its share has landed too.

**One difference from NASA's concept:** its modules share a liquefier and the lander's own
tanks. Here each train brings its own. A tonne-a-day plant is 30 times larger than
its two modules, and needs tanks from many landers.

## When a train starts

```
train j starts = later of
    its last lander + commissioning
    first train's last lander + site works + reactor's hole + strip for trains 1..j
```

The fleet strips one train's face at a time. Trains that are already running take their
share of the diggers, so a face takes longer once others are producing:

```
days for a face = (whole strip / T) / (1 - running trains / T)
```

A train that has landed but is still commissioning takes none. When commissioning outlasts
the strip, the whole fleet digs every face and the trains start together.

A train commissions like the whole plant does. It then makes its share of the output, and
takes its share of spares and imported feed.

**The ledger** works in days of full output. Two of four trains running for ten days count
as five. Payback is still measured on the whole plant, so it never falls before the last
lander. The campaign ends on the same day whatever the number of trains, so they only add
output at the start.

**With a refuelling demand,** each sortie burns what the running trains made since the
last one, up to its load. Oxygen and hydrogen are counted apart.

## What it does

| Case | Landers | Trains | First product | Full output | Payback | Return |
|---|---|---|---|---|---|---|
| Moon Base, 12 t landers | 6 | 1 | day 638 | 638 | 789 | 8.80x |
| | | 2 | 517 | 638 | 728 | 9.00 |
| | | 4 | 395 | 638 | 667 | 9.20 |
| | | 8 | 395 | 638 | **636** | 9.30 |
| Equator, 10 t/day | 6 | 1 | 638 | 638 | 764 | 10.37 |
| | | 8 | 395 | 638 | **608** | 10.95 |
| Ilmenite, 12 t landers | 10 | 1 | 1,125 | 1,125 | 1,383 | 5.15 |
| | | 8 | 517 | 1,125 | **1,095** | 5.76 |
| Polar pilot on solar, 1 t landers | 6 | 1 | 638 | 638 | 2,311 | 1.06 |
| | | 8 | 152 | 638 | **2,068** | 1.16 |

- **The gain is mostly time.** Payback moves up by months, and the return by 5 to 12%.
- **Smaller trains fit the landers better.** At the Moon Base, going from four trains to
  eight leaves the first start where it was but brings more of the plant on early.
- **Solar starts sooner than fission.** Its arrays come with their trains, so the solar
  pilot's first train runs after two landings. The Moon Base waits for four.
- **The default plant fits on one lander,** so trains change nothing there. The app tags
  the input as having no effect.

## In the app

- **Production trains** joins the Campaign inputs.
- The campaign chart shades the weeks when trains are starting. Its text says what has to
  land first, and when each step begins.
- The timeline export and the refuelling drawdown mark each train's start.
- The study CSV gains `campaign.fullProductionDay`.

## Checks

- An hour-by-hour count of the running trains reproduces the ledger for seven cases,
  three of them with sorties.
- Payback is the first day, or the first sortie, that covers the whole plant.
  That holds even when it comes before full output and spares then outrun the
  sorties: a few trains can fill a small demand while the plant's spares are
  still growing. (The first release reported those cases as never paying back.)
- A long strip can hold the last trains back past the end of the campaign. The
  ledger and its chart stop at the campaign's end.
- 249 parity vectors, two of them named trains, plus a train timeline and drawdown.

There is no published schedule to compare against. The checks show that the arithmetic is
right, not that a real plant would start this way.

## Not in this pass

- **Extra mass for smaller units.** Splitting a plant adds valves, controls, and
  structure that are not charged.
- **More than one reactor.** A second one would let half the plant start without the
  other half's power.
- **Choosing what to land first.** The best order might put storage last or the crew's
  needs first.
- **Failures.** Several trains would also ride out one breaking down. Availability stays
  a constant.
