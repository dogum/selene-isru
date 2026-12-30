# A shift on Connecting Ridge

Choose **Visit the finished colony**. Meridian starts in boots beside the
habitat. The map key is **M** and **Enter** does the highlighted job. Use
**Restore colony** on the map to replace only the visit autosave. A manual
visit save survives. The two survey starts and older games have separate slots.

Use **Map** to jump to a district. Pick a machine for **Show me**, or select a
loaded line and ride its cargo. The coordinates below are metres east and
south of the first dwelling. They describe this one layout. All routes use
building IDs, so moving the workshop means reconnecting it.

## The neighbourhoods

| Map stop | Machines and their jobs |
|---|---|
| Homes | Habitat (0, 0) and crew annex (−16, 0). Each houses two people, draws heater power and consumes piped water and oxygen. The research lab (−10, 16) sacrifices a 1 kg soil sample every two minutes and reports ilmenite and concentrate yield for the blend that actually arrived. |
| High grid | Substation (0, −48), twelve solar farms in two rows north of it, one set of solar wings, twelve storage skids and four surface fission units. The fuel cell (13, −27) covers shortfalls and returns water to the habitat. The survey relay (15, −8) also carries the only feeder to the ice field. |
| Frost Hollow | Ice bore (960, −10) fills crawler loads. Field solar, ice drill, purifier and field tank form a district on the same feeder. The array in permanent shadow is a powerless tap on the grid. Four harvesters feed a conveyor (932, −12) and a 924 m trunk back to the ridge. |
| Waterworks | A water station, water main, heat exchanger, two oxygen plants and a return pipe split ice between drinking water, air and process gases. Two refineries share a cryogenic tank (−7, −32). One melts and splits ice directly. The other needs both gases. The storage rack (−32, −15) collects glass, kits and spare solar cells. |
| Foundry | Regolith drill and seven smelters west of the homes. A warehouse (−72, −37) absorbs tailings. A return pipe (−84, −37) and second cryogenic tank (−40, −15) buffer furnace oxygen for the gas refinery. |
| Machine shop | One frame press and fifteen assembly cells. The workshop (−22, 31) fabricates kits and receives spare chassis for the second crawler. The test article goes to a teardown cell that returns stages, controls and propellant to the flight line. |
| Motor pool | Warehouse (9, 10) splits incoming ice and receives imports and trade goods. A separate warehouse (22, 12) holds ice and metal for road freight. |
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
| Frost Hollow | Harvester | (942, −12), (902, −31), (944, −34), (1002, −32) harvest ice |
| Waterworks | Water main | (−10, −14) melt ice |
| Waterworks | O₂ plants | (−20, −15) split melted ice · (−20, −24) split water |
| Waterworks | Refineries | (−18, −32) ice to propellant · (−28, −32) liquefy gases |
| Foundry | Drill | (−95, −15) dig regolith |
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
| UT-01 | Trades warehouse ice for ingots at the exchange and brings them back. |
| WT-01 | Collects thermal ballast at the exchange for delivery to the freight berth. |
| EX-01 | Excavates the borrow pit (115, −139) and feeds the hopper (127, −133). |
| AH-01 | Hauls loose soil from the hopper to the freight berth for earthworks. |
| GR-01 | Graded the long road and has a levelling order east of the freight yard. It waits for orders once finished. |
| M-01 | The stationary harvester at Frost Hollow. Take the controls to cut ice yourself. |
| KT-01 Kite | A local flight from the cargo apron to the exchange and back. Relaunch from the pad when stocked. |
| Tern | Earth freight to the landing site, automatically ordered against reserve levels. |
| Return shuttle | One stage, three tanks, one engine, guidance and legs. Flies from the western pad, brakes into landing and waits 14 seconds before reclaim and restacking. A failed flight stops the service. |
| Pad tender | On request through the designer. The scheduled shuttle uses the direct lines. |

**No current job here.** The old BE-01 and DT-01 had a fixed quarry lane.
Their jobs here belong to EX-01 and AH-01. Argo’s crew landing is a campaign
event. The ground-test rocket gets dismantled for its hardware by default.
The pilot can instead route it to a pad. Additional rocket designs belong to
the player.

## Where it slows down

The first ships burn through earlier shifts’ stock. The pad starts with
650 kg of propellant, the two fuel stores with 120 kg between them. Recovery
returns the unspent balance. After three round trips fuel becomes the hold.
Look at how many consumers share the cold store before adding another
refinery. Polar iron is scarce, and a full tailings warehouse backs up magnetic
separation. Try expanding west or south of the works. Losing the feeder cuts
off the harvesters while the ridge remains powered.

Run `node ridge-works.test.mjs` in the game directory. It builds from bare
ground using placement and connection checks, starts the orders, warms up
19 seconds and reloads a save. Over the next 1,400 simulated seconds it checks
each recipe’s machine and each freight line for fresh output, all power lines
for service, air and water for four people, repeated orbits and touchdowns,
lab tests, both crawler deliveries, worker orders and completed trips by each service truck. The release run saw 17 shadow passages and three return landings. It then isolates and reconnects the
mine. This checks real deliveries over an interval. It does not imply endless
steady production, continuous motion on every line, or a self-fuelling fleet.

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

From reset, an immediate ice ride reached a refinery, turned into propellant
and reached a pad in about 132 simulation seconds. A drill sample followed
through the furnace and cutting cell became kits. A later sample, boarded
100 seconds into the same unattended shift, reached the western pad as a
frame. Change an order and you may see a different route. At a pad use
**Flight deck** to switch to the flight controls.

## Cost to draw

The visit loads a precomputed ordinary save. It avoids running construction
and setup on the title screen. Leave the close models intact and prioritise
detailed buildings inside the camera view. Cull sections of long lines
against an expanded view, drop small direction arrows beyond 110 m and
update beacons separately from static geometry.

At 1407 × 871, a CPU scene check of just the buildings and routes facing the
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
