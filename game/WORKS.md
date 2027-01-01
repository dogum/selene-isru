# A shift on Connecting Ridge

Choose **Visit the finished colony**. Meridian starts in boots beside the
habitat. The map key is **M** and **Enter** does the highlighted job. Use
**Restore colony** on the map to replace only the visit autosave. A manual
visit save survives. Use this after saving an older visit if you want the new
layout. Resuming an older visit preserves the original machines and stocks.
The two survey starts and older games have separate slots. Keep the tab
visible to run the clock. A hidden tab pauses the game.

**Try a winter watch.** Press **Y** and select **Standard** for a
four-shadow exercise. Visit High grid, open a feeder in **Grids** and
check which battery still reaches the habitat. Reclose it, reserve the
bunks and use **Heat** to protect the water pump. The **Storms & dust**
page identifies the shelter and the most affected wings. Compare the
low reading in the sunrise log, or return to **Off** for the usual visit.
See the [watch guide](NIGHT.md) for the costs and recovery plan.

Use **Map** to jump to a district. Pick a machine for **Show me**, or select a
loaded line and ride its cargo. The coordinates below are metres east and
south of the first dwelling. They describe this one layout. All routes use
building IDs, so moving the workshop means reconnecting it.

In 2.9.1 the overview leads with the eleven places. Select a place or
point at a route for details. A red warning can still break through.
Jumping to a place checks the live installations and freight paths before
placing the camera, including the low crossing at the Machine shop.

## Grow the colony • 3.2

Open **Technology** to explore the same six columns as a first landing. Visit the Earth landing site and open **Call Earth → Sell**. Trade spare oxygen, parts or slag, watch Tern leave, then spend your earnings on supplies. Meridian keeps its fleet and free construction. In your own campaign you also pay for equipment and recruit people at this desk.

At **Slag works**, take 30 kg from the stacker's heap for a batch of six bricks. A powered press or workshop takes ten seconds. Pave the ground under your boots or insulate the habitat. See [the campaign guide](GROW.md) for the trade and construction rules.

## Walking Meridian • 3.1

A fresh Meridian has 117 installations of 35 kinds, 109 freight routes and
115 power cables. The greenhouse at (−18, 16) uses a real water line and
power. It supplies the four residents, who eat three times a day and sleep
during shadow. Select the greenhouse to see its crop and stores. Select
the habitat or annex to check the bunks and watch the screens at night.
`npm run soak` now checks meals, harvests and time in both sets of beds
during the final hour. Earlier measurement tables below describe 2.9.1.

The pilot's approach, ladder and sealed freight holds belong to the new
campaign. Meridian already has a crew, so its residents use the same grow
cycle and bunk hardware on their original compressed shadow schedule.
See [LIFE.md](LIFE.md) for the pilot's choices and emergency loop.

## The streets

The common is south of the two homes. The path west of the annex has a sight line to Earth. The north service row supplies air and water, the machine shop follows the foundry on the west, and the launch apron is to the south.

| Measured at reset | 3.0 | 3.1 |
|---|---:|---:|
| Central span between outermost machine centres | 170 × 171 m | 206 × 230 m |
| Physical belt runs | 81 | 75 |
| Above 3 m | 51 | 0 |
| Tallest belt, including sockets | 7.60 m | 1.02 m |
| Ice feeds leaving the cold store | 9 | 3 |

The two additional installations are ordinary conveyor sections. One splits the waterworks feed. The other combines five component streams for the pad. There are 81 logical belt orders and 28 pipe orders. A shared conveyor enforces a single packet spacing across its products. The schedule reserves receiving space before dispatch, including incoming loads on other routes. In-flight parcels keep their item, progress and receipt counters. Each order still pays for its own drive and retains independent controls.

The street survey checks oriented foundations, power and fluid connections, crossing heights and support spacing. **N → Preview tidy routes** shows the old and proposed routes and the number of protected or blocked paths. Applying it never moves buildings. A restored original 3.0 visit offered 105 changes and preserved two shaped paths, including the old long ice trunk.

### Same camera, same clock

Use the [interactive comparison](dist/walks.html) on the game server to slide between versions. These views use the same terrain, camera position, lens and orientation 19 seconds into each save. The capture uses Full graphics, 1280 × 760, with the HUD hidden. [Look toward Earth from the west walk](dist/walks/earth-31.jpg).

| View | 3.0 | 3.1 |
|---|---|---|
| Outside the habitat | ![3.0 habitat](dist/walks/home-30.jpg) | ![3.1 habitat](dist/walks/home-31.jpg) |
| Motor pool | ![3.0 motor pool](dist/walks/yard-30.jpg) | ![3.1 motor pool](dist/walks/yard-31.jpg) |
| Straight down | ![3.0 overhead](dist/walks/ridge-30.jpg) | ![3.1 overhead](dist/walks/ridge-31.jpg) |

## The neighbourhoods

| Map stop | Machines and their jobs |
|---|---|
| Homes | Habitat (0, 0) and crew annex (−20, 0). Each houses two people, draws heater power and consumes piped water and oxygen. One greenhouse (−18, 16) feeds all four. Reyes and Park live here alongside Imani and Costa. |
| High grid | Substation (0, −62), eighteen solar farms in two rows north of it, one set of solar wings, eighteen storage skids and eight surface fission units. The fuel cell (21, −31) covers shortfalls and returns water to the habitat. The survey relay (24, −10) also carries the only feeder to the ice field. |
| Frost Hollow | Ice bore (960, −10) fills crawler loads. Field solar, ice drill, purifier and field tank form a district on the same feeder. The array in permanent shadow is a powerless tap on the grid. Eight harvesters feed a conveyor (932, −12) and a long trunk back to the ridge. |
| Waterworks | A water station, water main, heat exchanger, two oxygen plants and a return pipe split ice between drinking water, air and process gases. Four refineries share a cryogenic tank (1, −42). Three melt and split ice directly. One needs both gases. The pipe (−9, −29) can vent surplus oxygen. The ice manifold (4, −28) supplies seven processors. |
| Foundry | Three drills and seven smelters west of the homes. The research lab (−113, −18) assays 1 kg samples. A warehouse (−99, −59) stacks excess slag as fill. A return pipe (−114, −59) and second cryogenic tank (−43, −28) buffer furnace oxygen for the gas refinery. A relief mast on the pipe releases excess oxygen. |
| Machine shop | One frame press and fifteen assembly cells. A rack (−55, 11) stores glass and solar cells. The workshop (−20, 34) fabricates kits and receives spare chassis for the second crawler. The test article goes to a teardown cell that returns stages, controls and propellant to the flight line. |
| Motor pool | Warehouse (9, 10) freezes tanker water, splits incoming ice and receives imports and trade goods. A separate warehouse (22, 12) holds ice and metal for road freight. |
| Exchange | Trade depot (60, 50). A belt, truck or hopper can bring 1.2 kg ice for two ingots. The tanker uses the depot’s heat reservoir. |
| Earth landing | Earth landing site (61, −31). Tern brings controls and seals against standing orders. ORBIT-03 and ORBIT-04 carry them to the warehouse. |
| Cargo apron | Eastern Kite pad (7, 106) exchanges ice by air. The cargo hopper is on its first trip when you arrive. |
| Spaceport | Southern cryogenic tank (−26, 91) feeds both pads and the test article cell. The western pad (−51, 109) has a proven, uncrewed return shuttle. Switch off repeat to take over the pad. |

## The 30 production recipes

Each entry gives the actual machine position. Follow the drill’s **Soil**
belt to the furnace, then follow the ingot outlet to the cutting cell or the
press. The branches decide where that batch ends up.

| Area | Machine | Position and operation |
|---|---|---|
| Frost Hollow | Harvester | (942, −12), (902, −31), (944, −34), (1002, −32), (923, −43), (995, −5), (960, −67), (967, 34) harvest ice |
| Waterworks | Water main | (−6, −16) melt ice |
| Waterworks | O₂ plants | (−19, −16) split melted ice · (−21, −29) split water |
| Waterworks | Refineries | (−13, −41), (−43, −43), (−56, −43) ice to propellant · (−25, −41) liquefy gases |
| Foundry | Drill | (−130, −30), (−145, −43), (−133, −59) dig regolith |
| Foundry | Smelters | (−114, −30) molten electrolysis · (−114, −45) magnetic separation |
| Foundry | Smelters | (−99, −45) hydrogen reduction · (−85, −45) cast recovered iron |
| Foundry | Smelters | (−99, −26) fuse glass · (−85, −26) fuse iron glass · (−69, −26) sinter insulators |
| Machine shop | Frame press | (−60, 12) press frames |
| Machine shop | Assembly cells | (−113, 10) cut blanks · (−98, 10) draw wire · (−83, 10) wind iron coils |
| Machine shop | Assembly cells | (−98, 26) roll plates · (−98, 42) wind servos · (−82, 42) fasteners |
| Machine shop | Assembly cells | (−68, 26) print solar cells · (−53, 26) print controls · (−82, 26) fire metal seals |
| Machine shop | Assembly cells | (−68, 42) weld tank sections · (−53, 42) integrate engine · (−54, 58) crawler chassis |
| Machine shop | Assembly cells | (−68, 58) stack stage · (−53, 70) flight article · (−40, 70) unstack rocket |

## Fleet and flight

| Asset | Job or availability |
|---|---|
| Lunar Cruiser and CLV-1 | Personal transport and prospecting. Drive the ice road. Neither has an unattended delivery route. |
| CC-01 and CC-02 | Cargo crawlers shuttle between the bore and the freight yard. |
| ORBIT-01 and ORBIT-02 | Move kits and metal from workshop and warehouse stock. Two further workers run Earth freight. |
| ORBIT-03 and ORBIT-04 | Carry controls and seals from Tern to storage. |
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
store**. The mast pulses after the oxygen buffers fill. The warehouse banks fill and reports tonnes on its card. The stack is a ledger at the warehouse, with no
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
four residents’ full water and oxygen demand, the two crawlers, all four
working robots, all four service vehicles, lab work, Earth freight,
Kite, trade, both waste outlets, the grid and a final save reload.
It samples the HUD alarm list every ten simulated seconds.

### Walking Meridian · four hours unattended

Measured from the 3.1 reset save in build `7c135c5`, with 864,000 simulation steps and no player orders. The final hour starts after 10,800 seconds. All 115 power links were live at the end. The full evening saw 69 shadow crossings, seven orbital flights, seven landings and no red alarm in 1,440 ten-second samples.

| Final hour only | Result |
|---|---:|
| Recipes with fresh output | 30 of 30 |
| Freight orders with receipts | 109 of 109 |
| Orbital flights / landings | 1 / 1 |
| Kite trips / Tern flights | 4 / 8 |
| CC-01 / CC-02 deliveries | 2 / 3 |
| ORBIT-01 through 04 deliveries | 37 / 18 / 22 / 22 |
| WT / AH / EX / UT cycles | 3 / 18 / 90 / 11 |
| Meals / greenhouse harvests | 24 / 28 |

Reyes, Park, Imani and Costa each inspected equipment, ate six meals and rested at least three times. Park performed 18 brush cleanings across the robot fleet. Imani rode UT-01 twice. Fuel and stage availability still limit the shuttle. In the last fifteen minutes alone 27 recipes ran and 101 routes delivered. A short observation can miss a real but infrequent shipment.

The separate fault tests isolate the Frost Hollow feeder and close the furnace oxygen vent. The fault reports name the disconnected cable or closed vent, then clear on repair. The street checks also reject roofs and missing piers on a player-built base.

### Historical comparison · 2.9 and 2.9.1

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

An immediate ride from the new save reaches the manifold, then the water
main. The ice melts and arrives at a water splitter. A separate propellant
ride reaches the launch pad. Ride ore from the main drill to watch it
enter the furnace and leave as metal.
Change an order and you may see a different route. At a pad use
**Flight deck** to switch to the flight controls.

## Cost to draw

Full-scene WebGL counters from the [matched views](#same-camera-same-clock) include the terrain, vehicles and residents. The motor pool is the one view where the new scene needs more draw calls. These captures used software rendering. To measure frame rate on a physical GPU use the in-game graphics test.

| View | Draw calls 3.0 | Draw calls 3.1 | Triangles 3.0 | Triangles 3.1 |
|---|---:|---:|---:|---:|
| Habitat | 219 | 102 | 791,029 | 588,224 |
| Motor pool | 116 | 137 | 805,919 | 747,496 |
| Overview | 244 | 200 | 863,005 | 772,657 |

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
