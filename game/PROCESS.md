# From the cut to the test stand

Run `npm run tree` from the game directory. It reads the same recipes, lab costs, construction orders and import masses as the game. The fixed point starts with extraction and Earth cargo. An unlock is reachable only if its prerequisite projects and their actual inputs are reachable. A process needs time, power and feed, except for the two ground sources. Each good needs at least two uses. The check rejects broken mass balances in bulk processing and a teardown that returns more parts than assembly spent. It checks the catalogue, not every possible factory layout.

The original rate example below sizes the small rocket recipe. For orbital stages and the new campaign see [Grow the colony](GROW.md). Run `node grow.test.mjs` to exercise both procurement strategies, from landed crates to orbital insertion.

## Designing for one rocket per ten minutes

At 1× the nominal local route averages **660 kg of soil and 9 kg of ice per rocket**. Share leftover blanks, glass and wire between consecutive articles. Run two nominal harvesters, a drill, three smelters, a press, one refinery and one cell for each of the ten fabrication jobs in the printed plan. The mean process load is 22.83 kW. Size the electrical system for overlapping loads, transport, life support and darkness. Add buffers for long routes. Two harvesters on one small patch share the same reserve.

The starting point is an average over repeated production after the relevant research. Fractional cycles are averages. The game finishes whole batches. The independent example in `factory.test.mjs` runs the actual production and transport steps using four harvesters, a full-power bus and prequalified processes. It has no imported parts. From empty lines the first rocket reaches a pad at the 870-second check on seed 2601. The oxygen outlets later fill and the smelter stops. No measured ten-minute launch cadence is implied.

A rocket needs two stages, two controls and 9 kg of propellant. A stage needs an engine, two tank sections and a frame. The same two blanks that drive a servo could buy the first research project. To avoid starving the winder, split the cutter output or add a second cutter. Follow **Colony → Production** back from any product to its inputs. Rates use up to 60 seconds of simulation time and count completed production, consumption and gross spending. Storage sums fixed machines, with shipments on links shown separately. The starter life-support buffers, vehicle holds, district and crew manifests have their own ledgers.

## Where the chemistry comes from

The source of record is the simulator alongside the game, at revision 46f867f9. See `docs/model-mre-reactor-v040.md`, `docs/model-ilmenite-v08.md`, `packages/engine/src/constants.ts` and the engine's `modules/ilmenite.ts` and `modules/materials.ts`. The game copies reference ratios into `recipes.js` to run offline.

| Process | Feed and products | Design choice |
|---|---|---|
| Molten regolith electrolysis | 80 kg × 0.423 bound oxygen × 0.62 recovery = 20.9808 kg oxygen. | Schreiner's low-Ti mare case at 2,200 K. We assign 20 kg of the residual to a mixed ingot and 39.0192 kg to recoverable slag. That metal split is an assumption. |
| Magnetic separation | 100 kg × 7.5% ilmenite × 43.8% sized × 98% recovered ÷ 90% grade = 3.577 kg concentrate. | Screened rejects and gangue remain in the solids stream. Rich pockets change throughput and reserve, with the same chemistry. |
| Hydrogen reduction | FeTiO₃ + H₂ → Fe + TiO₂ + H₂O. React 90% of the concentrate's ilmenite at the simulator's 1,273 K, four-hour reference point. | Oxygen mass is converted mineral mass × 16 / 151.71. Iron is × 55.844 / 151.71. Consume one eighth as much hydrogen as liberated oxygen. Return their combined mass as water. Solids include TiO₂ and unreacted minerals. |
| Electrolysis | 90 g water → 80 g oxygen + 10 g hydrogen. | The simulator's rounded 8 to 1 mass ratio closes the hydrogen loop. The game treats one litre as one kilogram. Industrial outlets stop when full. The landing plant protects breathing air and vents excess hydrogen after its receiver fills. |
| Propellant | Liquefy 0.8 kg oxygen with 0.1 kg hydrogen, or use the legacy integrated refinery to process 9 kg ice with 50 game kWh. | Ideal retention. The mixed resource represents separate cryogenic tanks. A dedicated tank holds 72 kg of fuel. Boil-off and pressure are omitted. |

At this cadence the example still yields **173.0916 kg oxygen and 301.9084 kg slag** after glass and ceramic production. Give both outlets somewhere to go. Fusing low-grade tailings into usable glass, printed controls, part counts and stack integration are game abstractions. No claim of flight qualification, purity, validated equipment sizing or physical manufacturing times is intended. Travel uses the play clock. Plants spend energy on the existing compressed clock of one process minute per play second.

## Free builds on surveyed terrain

The original chapter campaign and Open colony keep the recipes and starter bus above. In the two new settlements there is no permanent source at camp. Choose a factory location from the power and soil you find there.

| Place | What changes the layout |
|---|---|
| Connecting Ridge | Surface miners need permanent shadow. A collector inside the cold trap gets zero sunlight. Wire a harvester to the ridge, bring batteries or generate power locally. Highlands melt yields 0.368 kg oxygen per kg of feed. |
| Near Apollo 17 | Dry basalt is rich in ilmenite. Concentrating and reducing it becomes attractive here. The high-Ti melt yields 0.242 kg oxygen per kg of feed. |

**What a survey means.** Each save has a repeatable set of 40 m cells. The survey shows a range. A core or first cut reveals the local grade. The game anchors ice to 5.6 ± 2.9% water by mass from the single LCROSS impact at Cabeus. Apollo 17's four soils averaged 13.4% ilmenite, spanning 9.1–18.3%. We assume 0.8% for polar soil. The exact deposits, sizes and displayed bounds are game inventions. The Rover's scoop and harvesters share a finite surface reserve. Compact field bores and deep district drills draw from separate finite reserves per beacon. Clustering drills cannot reset them.

**Going deeper.** A surface claim has one bench. Select **Work deeper seams** on a survey drill or harvester to cut up to fifteen more of the same grade and original size. This is a gameplay assumption. All cutters on the claim debit one reserve. Turning the setting off preserves depletion. The extra 2 kW applies below the first bench. A dry cell remains dry.

**Relief and collection.** The [Meridian outlet controls](WORKS.md#keep-the-outlets-moving) are available in both survey starts. Normal dispatch gets first call. Vented oxygen, banked fill and collected parts leave usable stock through the ordinary transfer and consumption ledgers. Read the running totals on the machine responsible. The pale jet uses frost to show flow. No atmospheric plume model is implied.

**What travels.** Belts, stores, workers and hand deliveries preserve the mass-weighted ilmenite content of soil. Magnetic separation uses that blend in place of the 7.5% reference. Each molten batch still makes a 20 kg ingot. For play we count all Fe and Ti in ilmenite as usable metal plus 20% of the other material. Richer feed needs less soil and furnace time. At 2,200 K we use the site oxygen yield above and send the balance to slag. These assumptions simplify the reactor and mineral chemistry. See the simulator's notes in `docs/model-highland-soil-v046.md`, `docs/model-ice-grade-v049.md` and `docs/model-mare-sites-v051.md`.

**Power across the divide.** A new machine plugs into its nearest neighbour within 10 m. Longer runs need a cable. Every wire network has its own sunlight, dispatch and storage. The two end motors of a transport link share the load equally. A district can import power through a wired skid and keeps its own battery. The small portable bore is self-contained. Mobile services can draw on any spare supply. Long cables have no voltage loss. They follow the terrain triangles, including grading, with buried sleeves at crossings.

Run `node moon-industry.test.mjs` for two bare-ground builds, a power cut, district commissioning, assay and mass checks, save and resume, and 58 long wire profiles across both surveys plus two graded banks.

## Deliberate shortcuts

- The starter harvest head has an emergency supply and slow workshop kit printing remains a recovery path. Depletion applies to new harvesters, drills and field bores. Ground reserves remain attached to coordinates across rebuilds.
- A powered construction crew can collect from connected storage and finished outputs immediately. It cannot spend cargo on a line. Basic kit plans remain available to bootstrap a damaged network. Cryogenics, local controls and mobility move more advanced builds to mandatory parts. The free construction switch waives construction and line costs.
- Twelve starter reels cover initial manual connections. Direct couplings and campaign service hookups come with the building. Later routes cost a blank, plate or wire. Higher-speed transport takes a servo and then two wire plus one control. Each paid receipt travels with the installation for refunds and undo.
- Elevations are signed local offsets in metres. Automatic clearances use footprints and sampled paths. Power lines may bundle and routes may meet at a shared terminal. There is no excavation of underground rooms, road traffic physics or structural analysis of long spans.
- Tern carries four controls or eight seals in a 4 kg pod. Indigenous production can replace either. The chassis rebuilds Crawler 02 for faster trips at unchanged payload. A fueled rocket can be unstacked at a cell or expended in a five-second static test at a pad. This 185 kg dry article is the old 9 kg test load. At a launch pad you can strip it into two stages, two controllers and the 9 kg charge. [Flight stacks](FLIGHT.md) pay separately for cargo, landing gear, cabin and any extra engines, sections or propellant. The tree script still audits the stand article. The pad manifest is authoritative for a custom stack.

## Save boundary

The v7 namespace keeps earlier originals intact. Load an occupied 2.5 slot as a free-play copy. Existing stocks, in-flight goods and placements stay put. Previously counted slag lives at West mill. Older shared cell orders become individual orders with their original buffers and progress. A migrated combination order cuts blanks as needed until the player changes its recipe. No past byproducts are awarded retroactively. Installed lines are surveyed for clearance at no charge. Older pre-network copies also get the previous routing migration.
