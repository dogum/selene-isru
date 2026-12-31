# A shift on Connecting Ridge

Choose **Visit the finished colony**. Meridian starts in boots beside the
habitat. The map key is **M** and **Enter** does the highlighted job. Use
**Restore colony** on the map to replace only the visit autosave. A manual
visit save survives. Use this after saving an older visit if you want the new
layout. Resuming an older visit preserves the original machines and stocks.
The two survey starts and older games have separate slots. Keep the tab
visible to run the clock. A hidden tab pauses the game.

Use **Map** to jump to a district. Pick a machine for **Show me**, or select a
loaded line and ride its cargo. The coordinates below are metres east and
south of the first dwelling. They describe this one layout. All routes use
building IDs, so moving the workshop means reconnecting it.

In 2.9.1 the overview leads with the eleven places. Select a place or
point at a route for details. A red warning can still break through.
Jumping to a place checks the live installations and freight paths before
placing the camera, including the low crossing at the Machine shop.

## First landing • 3.0

A fresh Meridian has 115 installations of 35 kinds, 109 freight routes and
113 power cables. The greenhouse at (−21, 14) uses a real water line and
power. It supplies the four residents, who eat three times a day and sleep
during shadow. Select the greenhouse to see its crop and stores. Select
the habitat or annex to check the bunks and watch the screens at night.
`npm run soak` now checks meals, harvests and time in both sets of beds
during the final hour. Earlier measurement tables below describe 2.9.1.

The pilot's approach, ladder and sealed freight holds belong to the new
campaign. Meridian already has a crew, so its residents use the same grow
cycle and bunk hardware on their original compressed shadow schedule.
See [LIFE.md](LIFE.md) for the pilot's choices and emergency loop.

## The neighbourhoods

| Map stop | Machines and their jobs |
|---|---|
| Homes | Habitat (0, 0) and crew annex (−16, 0). Each houses two people, draws heater power and consumes piped water and oxygen. One greenhouse (−21, 14) feeds all four. The research lab (−10, 16) sacrifices a 1 kg soil sample every two minutes and reports ilmenite and concentrate yield for the blend that actually arrived. |
| High grid | Substation (0, −48), eighteen solar farms in two rows north of it, one set of solar wings, eighteen storage skids and eight surface fission units. The fuel cell (13, −27) covers shortfalls and returns water to the habitat. The survey relay (15, −8) also carries the only feeder to the ice field. |
| Frost Hollow | Ice bore (960, −10) fills crawler loads. Field solar, ice drill, purifier and field tank form a district on the same feeder. The array in permanent shadow is a powerless tap on the grid. Eight harvesters feed a conveyor (932, −12) and a 924 m trunk back to the ridge. |
| Waterworks | A water station, water main, heat exchanger, two oxygen plants and a return pipe split ice between drinking water, air and process gases. Four refineries share a cryogenic tank (−7, −32). Three melt and split ice directly. One needs both gases. The pipe (−10, −24) can vent surplus oxygen. The storage rack (−32, −15) collects glass, kits and spare solar cells. |
| Foundry | Three drills and seven smelters west of the homes. A warehouse (−72, −37) stacks excess slag as fill. A return pipe (−84, −37) and second cryogenic tank (−40, −15) buffer furnace oxygen for the gas refinery. A relief mast on the pipe releases excess oxygen. |
| Machine shop | One frame press and fifteen assembly cells. The workshop (−22, 31) fabricates kits and receives spare chassis for the second crawler. The test article goes to a teardown cell that returns stages, controls and propellant to the flight line. |
| Motor pool | Warehouse (9, 10) freezes tanker water, splits incoming ice and receives imports and trade goods. A separate warehouse (22, 12) holds ice and metal for road freight. |
| Exchange | Trade depot (60, 50). A belt, truck or hopper can bring 1.2 kg ice for two ingots. The tanker uses the depot’s heat reservoir. |
| Earth landing | Earth landing site (60, −50). Tern brings controls and seals against standing orders. Separate belts run to the warehouse. |
| Cargo apron | Eastern Kite pad (11, 81) exchanges ice by air. The cargo hopper is on its first trip when you arrive. |
| Spaceport | Southern cryogenic tank (−6, 57) feeds both pads and the test article cell. The western pad (−15, 82) has a proven, uncrewed return shuttle. Switch off repeat to take over the pad. |

## The 30 production recipes

Each entry gives the actual machine position. Follow the drill’s **Soil**
belt to the furnace, then follow the ingot outlet to the cutting cell or the
press. The branches decide where that batch ends up.

| Area | Machine | Position and operation |
|---|---|---|
| Frost Hollow | Harvester | (942, −12), (902, −31), (944, −34), (1002, −32), (923, −43), (995, −5), (960, −67), (967, 34) harvest ice |
| Waterworks | Water main | (−10, −14) melt ice |
| Waterworks | O₂ plants | (−20, −15) split melted ice · (−20, −24) split water |
| Waterworks | Refineries | (−18, −32), (−32, −43), (−42, −43) ice to propellant · (−28, −32) liquefy gases |
| Foundry | Drill | (−95, −15), (−110, −32), (−91, −46) dig regolith |
| Foundry | Smelters | (−84, −15) molten electrolysis · (−84, −25) magnetic separation |
| Foundry | Smelters | (−72, −25) hydrogen reduction · (−61, −25) cast recovered iron |
| Foundry | Smelters | (−72, −15) fuse glass · (−61, −15) fuse iron glass · (−51, −15) sinter insulators |
| Machine shop | Frame press | (−60, 4) press frames |
| Machine shop | Assembly cells | (−73, 4) cut blanks · (−61, 14) draw wire · (−51, 4) wind iron coils |
| Machine shop | Assembly cells | (−61, 24) roll plates · (−61, 34) wind servos · (−51, 34) fasteners |
| Machine shop | Assembly cells | (−40, 14) print solar cells · (−39, 4) print controls · (−51, 24) fire metal seals |
| Machine shop | Assembly cells | (−40, 24) weld tank sections · (−40, 34) integrate engine · (−39, 44) crawler chassis |
| Machine shop | Assembly cells | (−28, 44) stack stage · (−18, 44) flight article · (−8, 44) unstack rocket |

## Fleet and flight

| Asset | Job or availability |
|---|---|
| Lunar Cruiser and CLV-1 | Personal transport and prospecting. Drive the ice road. Neither has an unattended delivery route. |
| CC-01 and CC-02 | Cargo crawlers shuttle between the bore and the freight yard. |
| ORBIT-01 and ORBIT-02 | Move kits and metal from workshop and warehouse stock. The two expansion slots are spare. |
| UT-01 | Trades warehouse ice for ingots and takes filter kits to Frost Hollow. |
| WT-01 | Fills the thermal jacket from the exchange, then brings 80 L of purified water per trip from the field to the freight berth. |
| EX-01 | Excavates the borrow pit (115, −139) and feeds the hopper (127, −133). |
| AH-01 | Hauls loose soil from the hopper to the freight berth for earthworks. |
| GR-01 | Graded the long road and has a levelling order east of the freight yard. It waits for orders once finished. |
| M-01 | The stationary harvester at Frost Hollow. Take the controls to cut ice yourself. |
| KT-01 Kite | A local flight from the cargo apron to the exchange and back. Repeats every 15 minutes when stocked and clear. |
| Tern | Earth freight to the landing site, automatically ordered against reserve levels. |
| Return shuttle | One stage, three tanks, one engine, guidance and legs. Flies from the western pad, brakes into landing and waits 14 seconds before reclaim and restacking. A failed flight stops the service. |
| Pad tender | On request through the designer. The scheduled shuttle uses the direct lines. |

**No current job here.** The old BE-01 and DT-01 had a fixed quarry lane.
Their jobs here belong to EX-01 and AH-01. Argo’s crew landing is a campaign
event. The ground-test rocket gets dismantled for its hardware by default.
The pilot can instead route it to a pad. Additional rocket designs belong to
the player.

## Keep the outlets moving

At **Foundry → Show me**, choose **Visit O₂ vent**, then **Visit slag
store**. The mast pulses after the oxygen buffers fill. In the untouched
visit, the first burst begins 4 min 12 s after reset and releases 12.2 kg
over seven valve openings. The warehouse starts banking fill about
18 seconds after reset and reports tonnes on its card. The stack is a ledger at the warehouse, with no
terrain deformation. Both outlets leave a working reserve.

You can set up the same system on either survey map. Connect the machine
to power and route its by-products into storage. Use the receiving
machine's card to enable a reserve and release the surplus.

| Control | What it does |
|---|---|
| Vent O₂ above 24 kg | A pipe or cryogenic tank releases up to 2 kg per half second. The visible jet marks actual releases. |
| Stack slag above 240 kg | A warehouse stacker draws up to 1 kW on a handling step. It moves up to 10 kg per half second out of circulating stock. |
| Ship surplus parts | A powered exchange arranges collection at a warehouse, rack, workshop or pad every 30 seconds. Each keeps six of each part or its larger local ship order. Contractors take up to twelve surplus units of each kind. Their vehicles are off-map and there is no cash payout. |
| Give 3 turns | At a split, let one outlet take up to three packets before the next gets a turn. A blocked line yields. Choose **Share equally** to undo. |
| Work deeper seams | A harvester or regolith drill can reach sixteen finite benches in all. Power demand rises by 2 kW below the first bench. Machines on the same claim share the cuts. |

## Where it slows down

The first ships draw on 650 kg of pad fuel and another 120 kg split
between two stores. Recovery credits the unspent balance. Watch the
southern tank after the first returns. Kite, the test stand and the
shuttle compete for fuel. Follow the ice back to the motor pool to find
the other consumers. At the foundry, recovering enough iron for one
casting can take several quarters of an hour on low-grade polar soil.
Those are good places to improve the plant.

An empty inlet, full buffer or temporary power wait stays on the local
card. Open the long cable from **High grid** to see the Frost Hollow
feeder warning. Follow it to reconnect. An undrained by-product that
holds up a needed output for a minute triggers an inspection of the
outlet path. A closed vent gets the repair action on its own pipe.

## The unattended check

Run `npm run soak` to load the same baked save as **Restore colony**.
The simulation runs for four hours at 60 steps per second without player
orders. Every fifteen minutes it prints which recipes and routes sat out
that interval. The acceptance window runs from hour three to hour four.
The test subtracts the counters at its start, so earlier work cannot
cover a later stoppage. It checks deliveries at the receiver, completed
production, orbital insertions and landings separately. It also checks
four residents’ full water and oxygen demand, the two crawlers, both
working robots, all four service vehicles, lab work, Earth freight,
Kite, trade, both waste outlets, the grid and a final save reload.
It samples the HUD alarm list every ten simulated seconds.

The 2.9 save at `9e646de` reproduced the original stoppage. These
counts measure new production in each window, from the saved arrival.

| Minutes since arrival | Recipes in 2.9 | Recipes in 2.9.1 | Active freight in 2.9.1 | Returns in 2.9.1 |
|---|---:|---:|---:|---:|
| 0–15 | 30 | 30 | 108 | 3 |
| 15–30 | 8 | 30 | 108 | 1 |
| 30–45 | 4 | 29 | 107 | 0 |
| 45–60 | 3 | 29 | 106 | 1 |

Each hour below is the union of its four intervals. A recipe counts only
when a completed batch or continuous output increased at its machine.
A line counts only when goods arrived. Power cables are checked separately.

| Hours since arrival | Recipes out of 30 | Delivering routes out of 108 | Orbital insertions | Touchdowns |
|---|---:|---:|---:|---:|
| 0–1 | 30 | 108 | 5 | 5 |
| 1–2 | 30 | 108 | 2 | 2 |
| 2–3 | 30 | 108 | 2 | 2 |
| **3–4** | **30** | **108** | **2** | **2** |

| Minutes in the fourth hour | Recipes | Delivering routes | Orbital insertions | Touchdowns |
|---|---:|---:|---:|---:|
| 0–15 | 30 | 108 | 1 | 1 |
| 15–30 | 29 | 106 | 0 | 0 |
| 30–45 | 29 | 106 | 1 | 1 |
| 45–60 | 30 | 107 | 0 | 0 |

The iron caster and its belt to the cutter sat out the middle two
intervals. The fuel cell received fuel only in the first interval.
All three lines delivered in the final hour. The four residents consumed
8.424 kg of oxygen and 23.4 L of water in that hour. Both crawlers
delivered ice, the two ORBIT porters finished 38 and 18 jobs, and
WT-01, AH-01, EX-01 and UT-01 recorded 2, 28, 81 and 12 cycles.
The warehouse froze 180 L, with 160 L of fresh deliveries and the
balance drawn from its berth. Kite returned four times. The Foundry
vent released 4.06 tonnes of oxygen and the stacker banked 46.69 tonnes
of slag. These masses use the game's compressed production clock.

The whole run covered 69 shadow passages and eleven orbital returns.
The grid finished with 112 live cables. No unassisted run establishes
how long a different factory will last after reserves run down.

The separate `node faults.test.mjs` opens, removes and repairs real
connections. A second factory built on empty ground closes an oxygen
vent. A hungry press leads back through the smelter to that valve.
The alarm stays quiet at 55 seconds, survives a save boundary as a
pending obstruction and identifies the pipe at 62 seconds. Opening the
valve restores pouring. The shorter `node ridge-works.test.mjs` still
checks construction from bare ground and the first 1,400 seconds.

A pair of automatic drivers meeting on the ice road exposed a duplicate
warning in the first run. The fault test now covers a temporary passing
wait and a sustained obstruction. If two drivers block each other for a
minute, one warning identifies the pair and location. A fixed obstacle
keeps the shorter 15-second threshold.

## Learn by doing

The outpost buttons set you down on foot. **Show me** starts the local job.
At Homes, seal the cabin, reopen it, then find out what closing just the
water line does. At High grid, open the long feeder. The mine loses power
until you restore it. At Earth landing, put your own controls on a real Tern
manifest. At the motor pool, ride the hauler and switch to manual. **Leave
job** stops the instructions. Anything you shut down stays shut down.
Ask again for another turn. The flight and ride lessons leave the controls
with you. There is no grade, timer or losing state.

Use the **Ride** row on the map or select a belt or pipe. The camera follows
a packet on the same draped path the renderer uses. An empty line waits for
the next dispatch. In a mixed store, we assign stock first in, first out and
follow the first fraction used by a recipe. At a split we follow one product.
A full buffer can keep you waiting. The marker has no reserved capacity and
cannot make the plant run. The observation ends at a destination or a changed
route. It does not persist across saves, tag truck loads or track individual
atoms inside a ship.

From reset, an immediate ice ride reaches a refinery, turns into propellant
and reaches a pad within 141 simulation seconds in the test. Ride ore
from the main drill next to follow it into the furnace and out as metal.
Change an order and you may see a different route. At a pad use
**Flight deck** to switch to the flight controls.

## Cost to draw

The visit loads a precomputed ordinary save. It avoids running construction
and setup on the title screen. Leave the close models intact and prioritise
detailed buildings inside the camera view. Cull sections of long lines
against an expanded view, drop small direction arrows beyond 110 m and
update beacons separately from static geometry.

Run `node arrivals.test.mjs` for the saved boots camera at 1407 × 871.
The 2.9.1 construction and route layers at this pose measured 70 mesh
draws and 345,113 triangles, down from 72 and 426,941 before the new
off-camera filtering. The 2.9 layout at this same pose measured 71 and
367,367. The test also checks the target under the reticle and the
foreground for all eleven map jumps at five combinations of zoom and
aspect ratio, and both outlet views at two screen sizes.

For a separate historical comparison, the 2.9 CPU check facing the
habitat from six metres measured 86 draws and 538,157 triangles before those
changes and 61 draws and 308,060 after. Near Frost Hollow the same layers went
from 12 draws and 397,281 triangles to 10 and 45,809. A separate whole-scene
check counted about 216 visible mesh draws and 752k triangles on arrival.
Sampling 36 positions on the six new camera passes gave 44–225 draws and
242k–819k triangles. These are geometry estimates, excluding shadows, GPU
work, pixel cost and browser UI. They cannot establish frame rate.

For an on-device comparison, start at **Map → Restore colony**, keep the
clock at 1×, then open **Field guide → Graphics & credits**. Choose the same
quality and window size each time and run the 36-second graphics test.
Copy its results line including resolution, frame rate, p95 interval, peak
draws and peak triangles. The old survey flyby still runs on bare terrain.

Run **npm test** for the release checks, including the restored colony,
[vehicle runs](TRANSIT.md), both bare sites, 11 lesson starts and the two
live cargo traces. No test requires a human to fix a jam during the soak.
