# v0.60: an ilmenite plant in Custom Site

The planner can now lay out the hydrogen reduction of ilmenite. It gains a separation plant and a
reduction plant, their ports and required steps, a reference layout, and an importable example.

Custom Site is a TypeScript-only screening layer. Its ratings and routes are design assumptions
and are not checked against the Python mirror. Nothing here is validated hardware performance.

![The ilmenite reference design in the planner](screenshots/custom-site/ilmenite-planner.jpg)

## What it shows

The reference design makes 1,000 kg of oxygen a day.

| | Molten regolith reference | Ilmenite reference |
|---|---|---|
| Grid power required | 1,031 kW | 853 kW |
| Soil moved | 3.8 t/day | 327 t/day |
| Excavators the engine sizes | 2 | 121 |

Separation draws 39% of the ilmenite plant's power, so its cable matters nearly as much as the
reduction plant's.

## What changed

**The equipment decides the process.** A design with ilmenite equipment, and no molten regolith
reactor, is an ilmenite plant. Any other equatorial design is a molten regolith plant, as every
design saved before this release was. The planner overwrites `equatorialProcess` to match, and
says so when the inputs had asked for ilmenite. With both processes enabled, Design Check raises
an error and reports no output.

**Two new kinds.** Existing kind and port IDs are unchanged, and the document stays at version 1.

| Kind | Inputs | Outputs |
|---|---|---|
| `equatorial.ilmenite-separator` | soil, power | ilmenite concentrate, tailings |
| `equatorial.ilmenite-reactor` | concentrate, power | oxygen |

The habitat's shielding port now takes tailings as well as cast shielding. That is a connection
only: no mass or dose follows from it.

**Ratings.** One instance of each is a complete 1,000 kg/day train, the same design assumption as
the rest of the catalog.

**Power routes.** A hub used to divide its output equally over its cables. In an ilmenite plant it
divides by load:

```text
separation share = beneficiation energy / total energy, per kg of oxygen
route share = separation share / separation plants, or (1 − separation share) / reduction plants
```

The engine's result for the same design supplies both energies. Mining, liquefaction, and the
rest are counted at the reduction plant. Molten regolith and polar designs still divide equally.

Each part is also limited by its own cables. Spare power on the reduction plant's cable cannot
reach the separator, so output falls to what the worse-fed of the two allows:

```text
power available = min(separation cables / separation share, reduction cables / (1 − separation share))
```

**Routes.** Soil hauled to the separation plant carries the same rolling-resistance energy as soil
hauled to a reactor. The concentrate and tailings routes report a length only.

**Excavator count.** A new note says how many excavators each design needs, because one placed
rover stands for its train's whole fleet.

**Rail.** The feedstock choice and ilmenite inputs appear once ilmenite equipment is placed. The
separation plant shows its mill only on crushed basalt. Inputs that a plan fixes itself are now
hidden: the process, named mare site, and reactor count.

> Correction in [v0.61](model-planner-moon-base-v061.md): this release changed the rail but the
> planner did not show it, so these inputs could be set only in the design file. v0.61 adds an
> INPUTS panel to the planner, and brings the named mare sites back.

## Limits

- The planner has one power hub, no casting shop, and no tailings heap.
- The engine's own mining energy already includes driving over the haul distance in the rail. The
  planner adds its route's energy on top, a few watts at these lengths. Setting the haul distance
  from the drawn route is on the backlog.
- Conveyors, dust, and the queues of a 121-vehicle fleet are not modelled.
