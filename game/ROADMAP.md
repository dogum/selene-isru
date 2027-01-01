# Selene development log

First Light runs independently from the trade space simulator. The Pages build serves the game under game/. Saved shifts remain local to each browser origin.

## The road to orbit

**Build a ship out of the Moon and fly it to orbit.** [DESIGN.md](DESIGN.md) sets the direction. Keep First Light and Open colony playable. Phases I and II record the foundation. Phase III is the active work. Ideas under Later are unscheduled.

A milestone counts as shipped when its working loop, feedback, saves and tests ship together. Record partial coverage and open work in the release log.

### Phase I · Establish a foothold

| Release | Delivered |
| --- | --- |
| 0.1 First Light | Harvest ice, produce oxygen and activate the habitat. Preserve the original challenge. |
| 0.2 First Occupation | Land crew, manage reserves, build and scout the first fields. |
| 0.3 Groundbreaking | Site machinery, stake cables and hoses, diagnose and repair connections. |
| 0.4 Beyond the Ridge | Explore Faraday, recover observations and improve field production. |
| 0.5 Heavy Industry | Excavate and haul soil, mill footings and insulate the habitat. |
| 0.6 Automation | Delegate EVA and freight, operate two crawlers and recharge ORBIT. |
| 0.7 Permanent Settlement | Admit the second watch, enter Annex 02 and explore on foot or by drone. |
| 0.8 Industrial Independence | Smelt alloy, haul ingots and manufacture structural frames. |
| 0.9 Spaceport | Refine propellant, launch Kite and exchange cargo. |
| 0.9.1 Motor Pool | Drive CLV-1, inspect equipment and navigate the revised Field Guide. |
| 1.0 First Lunar Colony | Choose campaign or sandbox, sustain four people through shadow and name the colony. |

### Phase II · Build a lunar economy

| Milestone | What the player should be able to do |
| --- | --- |
| 1.1 North Depot | Visit a persistent receiving berth, reserve finite stock and complete the same exchange by flight or surface haul. |
| 1.2 Logistics Network | Store supplies in warehouses and tanks. Route flows through pipes and conveyors. Set distribution rules, see a bottleneck and fix it. |
| 1.3 Robotic Workforce | Expand a humanoid crew. Choose jobs, priorities, work zones and charging reserves. Service worn machines. |
| 1.4 The Factory | Turn raw materials into components and finished goods through linked recipes. Set repeat orders and inspect production statistics. |
| 1.5 Power Authority | Build solar farms, surface fission and substations. Trade transmission losses against storage and microgrid priorities. |
| 1.6 Civil Engineering | Grade terrain, lay roads and landing pads, prepare foundations and build regolith radiation shielding. |
| 1.7 Fleet Operations | Drive or dispatch tankers, articulated haulers, excavators and utility vehicles. Assemble autonomous convoys. |
| 1.8 Supply Windows | Anticipate shortages and plan Earth freight around time, cargo mass and available vehicles. Coordinate local production with resupply. |
| 1.9 Industrial Districts | Connect independent production sites and settlements through regional freight. Diagnose regional shortages. |
| 2.0 The Lunar Economy | Sustain the industrial network under player direction through repeated shadows, failures and changes in demand. |

**Phase II acceptance playthrough.** Find an ice deposit, dispatch a survey worker, establish power, send construction equipment, open extraction, configure a tanker run and assign maintenance. Visit the site in person while the home economy continues to run. Repeat from an older save. Profile the busiest approach, play a continuous 20–30 minute session, and verify that a newcomer can find and recover a stalled line without a developer console. This is the target for review, not a claim of readiness.

### Phase III · Make it a game

Follow [the design rules](DESIGN.md). Work in this order. Each step changes what a player can do in the existing colony. Prove it from a fresh start and a copy of an old shift before moving on. Preserve the original save.

| Order | Work | What the player can do |
| --- | --- | --- |
| 1 | Boots and overview · 2.1 | Move from helmet to shoulder to wide on foot. Rise to a north-up view, send your astronaut across the base and return mid-stride. |
| 2 | Run the base from the world · 2.2 | Point at a machine, see why it stopped, fix it by hand and delegate the job. Inspect it while the rest of the factory runs. |
| 3 | The campaign · 2.3 | Know the orbital goal in minute one. Follow one visible next job, learn each tool when needed and keep playing after the first flight. |
| 4 | Build anything anywhere · 2.4 | Place two of the same machine from the ground or overhead, move one and reload. Each keeps its own stock and connections. Explain any rejected footprint. |
| 5 | Belts, pipes and power · 2.5 | Lay a route between chosen ports. Walk beside a load, spot a blockage and see flow resume after a repair. |
| 6 | Recipes and research · 2.6 | Trace a ship component back to its ore. Choose a process improvement to relieve a bottleneck, then see where the next one forms. |
| 7 | Rockets · 2.7 | Design a ship, have the factory build it and fly it. Learn from a failed attempt, retry quickly and use the return from orbit to dig deeper. |
| 7a | The real Moon · 2.8 | Two independent survey starts on NASA terrain. Drive into darkness for ice, or base a metalworks on mare soil. |
| 7b | Visit Meridian · 2.9 | Drop into a working Connecting ridge colony. Learn in any order and take over its routes. |
| 7c | First landing · 3.0 | Ride down to real terrain, unload the ships and choose a way through the first night. |
| 7d | Walking Meridian · 3.1 | Follow a street, hop a low conveyor, share capacity, watch a resident ride a working truck. |
| 7e | Grow the colony · 3.2 | Shape the climb from first morning to orbit with research, an economy and equipment from Earth. |
| 8 | The long night · 3.3 | See darkness coming, choose what keeps running and recover at dawn. Make that choice from the actual state of the base. |
| 9 | Feel and performance · 3.4 | Walk, drive and change scale in a busy colony without losing control or losing sight of the job. Measure frame times on named hardware and protect the quiet. |
| 10 | Newcomer playthrough | Watch someone play without coaching. Can they state the goal, automate a job, recover a stalled line, fly and explain their next attempt? Record where they needed help. |

### Later

These are the original Phase III and IV proposals. Their numbers identify the old plan and carry no release commitment. Keep broader expansion here while the playable loop takes priority.

#### Make it a living world

| Proposal | Scope |
| --- | --- |
| 2.1 Human Factors | Individual skills, shift schedules, fatigue and morale. |
| 2.2 Inside the Colony | Walkable connected interiors, working airlocks, personal quarters and control rooms. |
| 2.3 Closed Loop | Extend greenhouse crops, waste recycling and atmospheric control. |
| 2.4 The Environment | Dust, thermal cycling, radiation and equipment degradation. |
| 2.5 Emergency Operations | Equipment failures, rescue missions and redundant services. |
| 2.6 Research & Development | Laboratories, technology choices and engineering upgrades. |
| 2.7 Lunar Transportation | Pressurized shuttles, passenger routes, rail and freight. |
| 2.8 Deep Exploration | Permanently shadowed regions, lava tubes and geological prospecting. |
| 2.9 Settlement Planning | Residential districts, public services and population growth. |
| 3.0 A Permanent Presence | A civilization of individually simulated inhabitants. |

#### Beyond the surface

| Proposal | Scope |
| --- | --- |
| 3.1 Heavy Lift | Large crew and cargo landers and landing operations. |
| 3.2 Orbital Logistics | Orbital depots, refueling and surface-to-orbit supply chains. |
| 3.3 Earth Connection | Expand scheduled resupply to multiple launch sites, transfer windows and shared freight capacity. |
| 3.4 Lunar Shipyard | Build and assemble spacecraft with lunar resources. |
| 3.5 Regional Expansion | Geographically distinct lunar regions. |
| 3.6 Competing Interests | Commercial operators, international partnerships and competing settlements. |
| 4.0 Cislunar Civilization | An interconnected Earth–Moon economy. |

### Three commitments for every release

- **Graphics and immersion.** Improve terrain, physically based materials, lighting, shadows and exposure. Hold machinery to the Cruiser standard. Animate crew, robots and instruments. Keep helmet, third-person, cockpit, drone and strategic views connected. Use spatial sound, suit cues and structure-borne vibration. Profile GPU, levels of detail and touch controls before raising budgets.
- **Engineering and simulation.** Account for mass and energy together. Develop soil contact, vehicle dynamics, power, temperature, reliability, resource depletion, routing and scheduling. Explain the consequence first. Make the numbers and simplifying assumptions available for players who want them.
- **Game design.** Protect First Light, optional campaign goals and open-ended construction. Provide alternative solutions, meaningful automation and an economy with reasons to expand. Preserve save slots, checkpoints, recovery and continued play after dedication.

## Current release • 3.4 Lights on the ridge

[Four matched views](dist/feel.html) show the same Packet Bay under both builds. Light follows local dispatch. Cold and wear progress on the machine. Nearby operators can start heat, raise priority and restore a drive from the reticle. Pausing freight no longer creates an incident. The pad camera holds the deck through liftoff, and the orbital view locates the colony by its powered lights.

[Controls](ACCESS.md) cover key swaps, standard gamepad, larger text and reduced motion. [Performance notes](FEEL.md) describe the fixed deep winter trial, local lighting, terrain and route budgets. The initial target is 60 fps on a laptop and 30 on a phone. Physical device numbers are outstanding. The next milestone is an uncoached newcomer run.

## 3.3 The long night

**Y** opens a selectable [shadow calendar and island budget](NIGHT.md). The first morning keeps the landed kit, then two longer shadows compete with the first launch. Orbit schedules four more in close succession. Battery and fuel stay on their wired islands. Feeder breakers, load priorities, hot water loops, masonry, a working electrician, fission and fuel cells give different ways through. Chilled ports can stop transfers. Planned service can prevent drive failures. An evacuation spoils food, costs time and spends the last credits. A spectrum sale still buys food. Older campaigns get the remainder of the current watch plus the preparation period.

[Storms](STORMS.md) send workers to cover and delay Tern. Soil roofs and rescue packs protect people. Port berms, sealed aprons, distance and panel sweeps fight landing dust. The [flight director and chart](FLIGHT.md) agree at first safe insertion. A colony mission patch marks the cut.

The [two orbital pilots](dist/grow.html) reached winter sunrise at 101:50 and 113:42 from the first morning. Both kept all bunks warm and the drinking pump clear through the four-shadow sequence. A third camp lost six meals and 12 credits, recovered and held 1.16 kWh in reserve at the next low point. The pilots use scripted decisions and can move directly between stations. The game compresses the reference year and uses simplified heat, dust and service models. Newcomer pacing and GPU frame times remain open.

## 3.2 Grow the colony

From first sunrise, every new placement draws on landed cargo or parts. The 24 discoveries include six paid lab projects and choices about power, food and freight. A two-way Tern flight sells surplus or brings equipment, supplies and specialists to a prepared camp. A repeatable survey pays for an emergency shipment. Warehouse slag heaps feed brick presses, roads and insulation. The campaign tender carries finished loads. A local stage earns a real flight, with a live track and motor-cut prediction.

[Campaign guide and measured runs](GROW.md) · [Interactive tree and colony plans](dist/grow.html). From identical ridge mornings Packet Bay reached orbit in 54 min 23 s and Faraday in 63 min 54 s. One bought 24 flights and the other used five. Together they earned every discovery. The tests skip player travel and decision time. Existing First landing saves retain their property. Older chapters, open settlements and visits stay separate.

The four-hour Meridian run produced all 30 recipes, delivered on 109 lines and returned one orbital flight during hour four. Full-scene GPU performance and first-time player pacing still need a human pass.

## 3.1 Walking Meridian

The homes face an open common, water and power are behind them, heavy work runs down the west side and ships fly from the southern apron. **M → Restore colony** opens the new layout. Save an old visit manually first if you want both. [Compare the same views](dist/walks.html).

- The same construction survey works in the visit and on player ground. Ground lanes follow turns around oriented footprints. Trench covers, tunnel lips, bridge stringers and piers follow the actual profile. The new Meridian has 75 physical conveyors. No automatic belt exceeds the 1.02 m port height.
- A single cold-store feed reaches the seven-way waterworks manifold. Mix parts on matching belts, use real porters for small deliveries, and inspect old automatic surveys under **N** before applying a change. Legacy routes with bends remain intact.
- Roster, work lights and meal breaks use the existing clock. Reyes tends the greenhouse, Park looks after machinery, Imani rides UT-01 and Costa checks the grid. The service fleet has crossing priority and separate shoulders on the long ice run.
- **Esc** returns to the title through a save-aware pause menu in a visit, on approach, in a camp or in flight. Existing save namespaces and the simulator outside the game are unchanged.
- **Limits.** The collision model uses oriented casings, clearance heights and moving vehicle envelopes. Individual ladder rungs and small fittings do not have separate contact surfaces. Crew inspections and tool handling are distinct from inventory transfers by ORBIT. Frequent crossings can join up into a longer buried run. Tire marks accumulate while the scene is active and are visual only. Old hand-routed bridges can still be taller than the new limit.

## 3.0 First landing

A new campaign begins with a guided, steerable descent to either real site. Guidance slews through pitch and bank with finite acceleration. Rehearsal and flight use the same attitude dynamics. Final approaches resolve local relief, slope, rocks and structures. See [FLIGHT.md](FLIGHT.md) for the boundary between planar flight and the local landing model.

The ladder leads to a crew lander and three prelanded freighters. There are no placed machines, wires or active robots. Every folded machine has a serial number, a location and a carrier. The pilot and each awakened ORBIT can carry a case. Seven reusable foundations force tradeoffs. A short watch shows air, water, food and sleep in days. Local air and four warm beds, food security and minimum stores call Argo. Rest advances the live simulation. Heat loss or depleted reserves interrupt sleep. Rescue costs time and the next relief slot. See [LIFE.md](LIFE.md).

In 3.0, sunrise opened free construction. Version 3.2 replaces that handoff with paid expansion. Incoming vehicles search for clear parking. The original chapters, open settlements and visits use their previous slots. Restore Meridian for the greenhouse and sleeping crew. Its evening test now requires fresh food and occupied bunks in the final hour as well as production, deliveries and flights.

The two automated first nights use different sites and different equipment. A third watch withholds food for six days, exercises rescue and then lands Argo. The tests move the pilot between stops directly. They do not measure how quickly a newcomer understands the choices. Grow the colony remains open, including sustained research, Earth procurement and the economy through orbit.

## 2.9.1 Keep Meridian running

**The visit.** The new layout uses 114 installations of the same 34 kinds, 108 freight routes and 112 power connections. Older visits keep their layout. Make a manual save before using **M → Restore colony** to get the new one. The next campaign remains ahead.

**Keep pouring.** Visit the Foundry’s oxygen mast and slag store. Industrial outlets, fixed reserves, surplus collection through the exchange, weighted freight splits and deeper cuts work on both survey sites. Field water comes back by tanker to a warehouse freezer. Filter deliveries, porter jobs, excavation and local Kite flights have follow-on work. The shuttle still waits on propellant. Recovered iron comes in slow batches. Deposits and borrow faces run down.

**Read the colony.** The overview starts with places. Select a machine or a route for detail. The arrival camera checks the live routes before choosing a position. A cut feeder raises one warning at Frost Hollow. Waiting for a load stays quiet. A persistent blockage with demand leads back to the offending outlet.

**Release check.** The fourth unattended hour saw all 30 recipes produce, all 108 routes deliver and two shuttles reach orbit and land. Eleven round trips completed in four hours. See [the measured intervals and limits](WORKS.md#the-unattended-check) and [fleet operations](TRANSIT.md). The scene test covers 59 viewpoints, including the two outlet stops. Browser rendering and frame rate remain unverified.

## 2.9 Visit Meridian

**Two ways to play.** The original campaign stays in place until its replacement. The second title choice opens a separate live save with eleven outposts. Bare ridge and valley starts, original Open colony and protected saves remain accessible. Reset on the map restores only the visit. Every new feature needs a working example here in the same release.

**Life on real terrain.** Both survey maps accept homes, local crew consumption, Earth landing pads, supply orders, a trade depot and freight destinations. Meridian has 90 installations across 34 build types. The Frost Hollow road, feeder and ice belt serve the ridge. Select a machine for Show me or ride an actual parcel through the network. The flight pad and Kite apron operate independently. [The roster](WORKS.md) and [vehicle log](TRANSIT.md) include exceptions.

**Evidence.** A 1,400 s unattended reload covers 17 shadow passages, fresh output from all 30 recipes, 93 freight lines, 88 powered connections, working crews and cargo vehicles, and three recovered flights. Player prospecting vehicles do separate round trips. The graphics test now flies six passes over Meridian and prints peak draw calls and triangles.

**Still open.** The expedition and historical crew landing stay on old ground. Some service berths are fixed relative to camp. Flight repetition eventually stalls on fuel. The visit has a working exterior household and the annex interior. It has no separate walkable habitat shell. The next campaign and off-pad landings are separate work.

## 2.8 The real Moon

Two free builds now sit alongside the original campaign. Choose a landscape at the title and drive immediately. Each has an independent save, a bare construction grid, a local survey layer, a field map and a six-pass graphics test.

- **Ground.** A 2.4 km square per site combines NASA elevation posts, the high-detail centre from main and an angular skyline. Terrain tiles follow construction, wheels, cables and graded ground. The original world stays available. See [survey notes](SURVEY.md).
- **Factory.** Assay ranges narrow to an exact grade on coring. Ice and ilmenite vary with location and run down. Local horizon masks affect wired generation. Districts can import power down a real line. Survey storage accepts returned samples.
- **Checks.** Two fresh factory builds, round trips with reloads, road and off-road travel, long utilities, marker batches on an empty map, source checksums, the full light record and independent saves. Compare desktop performance with the copyable graphics test result.
- **Limits.** The ice field, resource map and local temperatures are scenarios. No new crew survival pressure. Some service equipment and long-distance contracts still use legacy locations. Underground work, simultaneous remote colonies, the next campaign and the long night remain open.

## 2.7 Rockets

**Phase III · 7 of 10.** Chapter 8 ends with a factory-built cabin in lunar orbit. More engines improve lift but cost hardware and dry mass. Extra propellant might get the pilot home or pin the ship to the pad. [Flight notes](FLIGHT.md) give the worked examples.

- **Utilities first.** Cables and pipes seek a surface route around machines, under belts and across roads. Raised waypoints are explicit. Older automatic spans are recalculated when loading a copy. Twin flex and clips distinguish power from the larger silver pipes and blue couplings.
- **At each pad.** Design and rehearse, load from lines or order a tender, assemble, test on clamps, launch and recover. Forecast and flight use the same integrator. The first assisted proof needs a pitch-over command. The exact configuration earns a reusable blueprint across pads. Only a proven guided cabin can take crew. Repeating freighters exchange alloy for controls and seals.
- **In flight.** Countdown, manual pitch and throttle, flight director, automatic staging, chase, cab, pad, habitat and base views. Target a powered return along the ground track. Crash scars and salvage persist. Save a tender with its pallet or a ship in flight. The colony runs throughout.
- **Checks.** Two fresh campaign layouts reach the pad. The first continues through paid assembly, ballast orbit, a second stack, piloted insertion and continued play. Regression tests cover independent repeats, return, trade, rehearsal isolation, three failures, migration, line heights and the 3D rig. The cloud preview lacks WebGL, so visual quality, sound and frame timing still need a device pass.
- **Limits.** The short Kite depot service still uses its own shared ferry. Flight is planar. Touchdown uses a spherical datum and skips obstacles. Booster debris, excavation from impacts, relief crew travel and the exchange vehicle are abstracted. See the flight notes for the tender and energy shortcuts.

## 2.6 Recipes and research

**Phase III · 6 of 10.** Keep the player one component short of the next machine. See [PROCESS.md](PROCESS.md) for the engineering, balance choices, and production plan.

- **Physical lines.** Signed heights, overpasses around structures and roads, separate moving loads, shared terminals and recipe-aware endpoint choices. Both ends of the campaign belt stay in view. Keep the objective during construction. Empty through-stations point upstream.
- **Factory.** Thirty processes handle 26 goods. Cells, smelters and gas processors have local settings. Electrolysis retains hydrogen, and both metal routes account for oxygen and remaining solids. Slag feeds glass and ceramics. Six projects consume actual lab deliveries. Earn faster belts, local controls, seals, chassis, stages and a rocket on a static stand. Tern carries imports against the mass limit.
- **Layout.** Connected stores and finished output racks can fund construction. A new vessel adds 72 kg of fuel storage. Surface reserves persist by location. Eight surveyable pockets per seed offer deeper deposits. Production in the Colony dock traces shortages to equipment.
- **Campaign.** Three ingots delivered by line, three frames, two independent assembly recipes, a servo and a research delivery. Two campaign layouts reach Orbit with different study paths. The opening shadow, kit printing and refueling remain the main pauses between jobs.
- **Checks.** The tree audit covers independent uses, paid input, technology reachability and extraction balances. A working line delivers a rocket without imports on a pre-researched full-power bus, then chokes on oxygen. Crossing loads, pricing, refunds, depletion, save migration, dense scenes, Tern and shift continuity have regression tests.
- **Continuity.** Browser namespace v7 protects original saves. Each cell inherits the old order, cargo stays local, and existing routes receive a free survey. Old colonies continue in free play.
- **Limits.** Automatic service links, kit recovery and the starter emergency ice head remain concessions. Grid and reserve policy still operate by group. Part counts and plant timing are gameplay choices. A stand firing is the endpoint here. Player-designed flight and orbital physics are next.

## 2.5 Belts, pipes and power

**Phase III · 5 of 10.** Place the same machines in two different layouts and compare the first delivery. A 51 m gap now leaves the ice in the harvester. Wire both ends and lay a belt to make the trip. Pause it with cargo aboard, reconnect it from either machine and follow the load into storage.

- **Routes and custody.** flow.js owns stable endpoints, ports, stakes, switches, speed tiers, local inventories and finite queues. The Hab store holds the former cold stock and header tanks. The original workshop holds construction stock. West mill holds finished ingots. Free construction waives building costs only. Hand and ORBIT transfers name their source and destination. Crawlers replan around obstructions and motor crews report blocked stops.
- **Simulation.** Fixed 100 ms exchanges run inside the colony clock. Each receipt precedes dispatch, outlets rotate through eligible branches and blocked receivers stop the queue. Route length sets transit time. Tier 1 belts run at 2.8 m/s, pipes at 5.6 m/s. Each tier doubles speed. The route renderer interpolates real packets and batches the decks, cargo and sockets. Stations show waits by cause and fraction of sampled operating time.
- **Progression and repairs.** The first haul now leads to two crawler deliveries. A worker can bring the first ingot before a belt takes over. A separate drill, smelter and press can also earn Kite. E and the highlighted action use the nearby gold target. Card actions put maintenance ahead of copying. Rows skip blocked sites and suggested sites keep the player on foot.
- **Continuity.** The v6 namespace leaves older browser slots intact. Occupied saves open as free-play copies. Conversion adds power trunks and compatible supply routes, converts old hopper loads to kilograms and unpacks legacy work in progress. An old pooled surplus stays available at Hab until drawn down. Existing district stores and vehicles retain their own custody.
- **What is simplified.** Routes are free and may cross scenery or one another. A belt tap creates a separate branch following the shared path. It does not reserve slots on a single shared upstream belt. Nearby service drops and campaign hookups reduce early wiring. The DC graph checks reachability to one bus. Generation and demand share a budget, with no per-span voltage drop or separate island dispatch. The existing ridge feeder model retains its own losses. Pipe packets model transit and volume, without pressure transients. A live Hab fuel umbilical draws directly from its header tank. The original life-support skid retains a dedicated internal path.
- **Remaining limits.** Construction uses parts and frames at the original workshop without a simulated last trip to the site. Industrial recipes and service policies still have shared switches. ORBIT carries one ordered load at a time within local reach. Freight vehicles and flights retain mission destinations. Field equipment uses the district ledger. The next milestone is Recipes and research.

## 2.4 Build anywhere

- **In the world.** B opens a live bar with 29 plans, placeable from Boots or Overview. A model ghost shows clearance and slope. Rotate, snap, request a suggestion, order a foundation, place repeatedly or Shift-drag a row. Copy and removal are on the card too. Group undo rechecks the site and stores. Open colony has an optional Free build toggle.
- **Instances.** layout.js defines footprints, costs, identities and transactions. layout-flow.js shares the available bus and stores. Multiple electrolysers split power fairly. Extra Kite pads set departure and return coordinates. Custom field skids use the live district ledger in field-build.js. Automatic district construction fills missing functions. The main bar and district assembler still use different delivery rules.
- **Campaign.** The highlighted button locates after training. The player completes orders, chooses sites and tunes radar. Dusk energy depends on installed generation and stored charge. Initial experiences run at 1× and repeat activities offer up to 4×. Two campaign pilots take different construction routes to Orbit. A 100-press test checks that Locate alone cannot advance the first post-training job.
- **Continuity and checks.** Established saves through v4 open as free-play copies. Existing installations retain their coordinates. The v5 save stores IDs, poses, costs and working state. Tests cover three simultaneous refineries, one disabled unit, stock conservation, field infill, refunds, undo and a 200-building save replay. The scene regression measures instance batches, geometry and static uploads. It does not measure frame rate on a hardware GPU.
- **Shortcuts and outstanding work.** A shared DC bus and material stores keep the factory usable before route editing. New machines start processing during the assembly animation. Original starter fixtures, mission locations, service berths and three deposit beacons remain fixed. One Kite and one crew roster serve all pads and annexes. Several legacy controllers still use a primary machine. Placeable machinery covers production roles, not duplication of the entire quarry or fleet. Autonomous traffic does not reroute around arbitrary player walls. A custom alignment may be necessary.
- **Next** is Belts, pipes and power. Replace implicit handoffs with player-chosen ports. Keep this release’s IDs, mass balance tests and live worksite checks.

## 2.3.1 Boots controls

A controls pass between the campaign and open construction. The next milestone is still Build anything anywhere.

- Boots starts in Pointing. Tab switches between pointer and mouse look. The dot requires browser capture. Click open ground to look, drag to turn, click equipment to inspect. Cards, docks and the existing overhead placement view return the previous state when closed. If lock fails, the cursor stays free.
- On foot the control strip shows live keys. Enter runs the highlighted step, E stays with the target. Selene Label ships with the game, derived from the bundled Space Grotesk with tabular digits and subscripts.
- All three optional sorties use the same gold bearings as the campaign. The next order walks to the actual pickup or delivery point and becomes a separate handoff inside 3.6 m. Accepting a job leaves the operator in place. No save format changes.
- Browser checks covered fresh First Light, a saved Open colony, Lander salvage through the 3 kWh reward, a second route and cancellation, equipment cards, Colony and a storage skid preview. The managed browser declined pointer lock. Capture, restoration and Esc are covered by simulated browser events. Confirm feel and native capture on desktop hardware.

## 2.3 From Ice to Orbit

**Phase III · 3 of 10.** One continuous shift from a 45 g sample to the Orbit invitation. First Light, Boots Down, The Long Haul, Made Here, Kite, Night Watch and Open for Business are playable. The original design goal stays in view. Kite flies a surface route. Orbital design and flight belong to the Rockets milestone.

- **World play.** Carry the first sample, latch the return at Hab 01 and switch to continuous production. Commission storage and water in person. Give the unloading job to ORBIT-01, drive the first return trip and hand it to a crawler. The factory opens up from Overview. Optional walking routes use boot collisions. Fixed starter trunks remain unchanged.
- **Production.** Dig, tip, smelt, dispatch, press, refine and fly. Supply four people, run industry in shadow, name the colony, connect East Ridge and heat the shelter through three consecutive crossings. Ice districts enter during Night Watch because one field can leave the rack short. Reuse their surplus during Tern, freight, road building and trade in chapter 7.
- **Information.** A chapter query reads real station state. Field deliveries count even when they arrive by another route. Gold bearings, context actions, short crew hints, a chapter finish and earned dock sections share that query. Use the nearby selector on a crowded card. High views sample a uniform soil texture in metres, preserving physical terrain and wheel contact.
- **Time and saves.** Routes and orders recheck at use. Accelerated tracking advances the real simulation. The v4 slots preserve both earlier namespaces as protected originals. Established saves open as free-play copies. The opening of a pre-occupation save can still be completed under its original rules. Choosing Keep building at the Orbit invitation retains the campaign slot.
- **Playtest.** Completed First Light through Open for Business via browser controls, registered Far Lantern, then continued with four aboard, 16 hauls and one Kite flight. Resumed a 2.2 colony and watched its Grid through the first shadow. The browser used software rendering. A final polish pass clarified the worker charge, Tern camera speed and post-flight return to Overview.

### Timing the seven chapters

Run npm run build and npm test. The 63 suites include campaign.test.mjs. This driver reads the unlocked marked action, uses the terrain, walking and Cruiser controls, accepts suggested placements and runs the production and logistics simulation at 60 ticks per 1× second. It validates chapter saves and requires delivered goods, a road, actual night power use, no blackouts and successful continuation. The test uses control adapters and does not render WebGL. These are elapsed estimates with 12× tracking where offered. The two runs choose orders after one or six seconds. A different arrival time changes lighting, crew and deliveries.

| Chapter | 1 s decisions | 6 s decisions |
| --- | ---: | ---: |
| First Light | 0:37 | 1:19 |
| Boots Down | 1:12 | 1:55 |
| The Long Haul | 0:58 | 1:32 |
| Made Here | 0:36 | 2:00 |
| Kite | 0:40 | 1:27 |
| Night Watch | 2:45 | 5:19 |
| Open for Business | 1:16 | 2:19 |
| **Total** | **8:04** | **15:51** |

The fast run covers 49:38 of simulated time. Tern's final approach, worker charging before the second ingot, fuel in shadow and the last heat cassettes are the longest stretches with little input. Hands-on timing with a new player, physical touch and hardware GPU image quality remain unmeasured. Next is Build anything anywhere.

## 2.2 Surface Operations

**Phase III · 2 of 10.** Start First Light with **E**. In Boots, aim and press **E**. In Overview click equipment or its name, or click clear ground to walk. Read the cause, use the highlighted order and expand **Details** for numbers. Select an alert to visit a fault. Try Dispatch on WT-01 and open Colony while it drives.

- **World controls.** stations.js reads the same production, crew, logistics, district and circuit state as the simulation. surface.js handles picking, sight lines and alerts. interact.js presents the card. Starter trunks have fixed connections. Installed lines have their own selectable routes and sockets. Status words and symbols survive loss of color. The shader now measures true camera distance for soil detail.
- **Time.** Build, Map, Colony and Missions share one live dock. Inventory keeps its gallery. The shift advances while placing, reading and watching the descent. Only explicit Pause holds an active foreground shift. Background tabs have no offline catch-up. Live orders recheck resources, job ownership, occupancy, connection state and resupply timing at confirmation. See README for the old shortcuts.
- **Checks.** Run npm run build and npm test. The 59 suites include station orders, label gestures, routed line hits, live order validation, docks, placement, protected saves and landing continuity. Browser checks included a fresh campaign through installing storage, an older Open colony, WT-01 driving beside Grid, reconnecting a hose, ORBIT delivering an ingot for a frame and using a reserve pack during a blackout.
- **Limits.** The picker uses volumes and line segments. Packed sites can hide a label until you zoom. Shared jobs, hand routing and planning still use their specialist controls within the docks. Physical touch and hardware GPU performance need a device pass. **Next** is the campaign. Reconcile the regional delivery objective before building the opening around orbit.

## Previous release • 2.1 Boots and overview

**Phase III · 1 of 10.** Start First Light on foot. Look with the mouse and scroll between helmet and wide shoulder views. In Open colony drive with **R**, press **V** for Overview, scroll into a distant worksite and click clear ground. Press **V** to return to your moving astronaut. The camera icon holds the free drone and Flyby.

- **What changed.** Weighted steps, lunar jumps, a retracting shoulder camera and a continuous move into and out of the rover. Overview keeps north up, zooms under the pointer and labels the operator, sites, machines and selected stalls. Camera position and walking orders survive a reload. Log → Saves opens protected v2 bases as separate free-play copies. A fresh shift after a second crawler no longer freezes at First Breath.
- **Checks.** Built the tracked bundle and ran 55 suites. Coverage includes terrain projection at four screen sizes, label placement, simulated touch, gait, routing, seat transitions, independent saves and the reused crawler. Played a legacy Meridian colony and a fresh campaign through battery installation in the same browser tab.
- **Limits and next priority.** Routes can miss narrow gaps or cross moving traffic. Touch hardware and GPU frame times still need a device pass. Next, run the base from the world. Many actions still require panels that pause production.

## Previous release • 2.0 The Lunar Economy

**Phase II feature stop.** Start a three-shadow run on the existing Map after returning the first tanker. Use delivered water and measured power to heat 40 L cassettes for three increasing loads. Decide how much to bank while feeding Hab and running the plant. The apron rack shows available and deployed cassettes. The grid credits actual heat delivered after the separate North ballast contribution. A miss or life support interruption gives a reason at sunrise, resets the streak and leaves the colony playable. A win records the result and returns to free play. No currency, new windows, navigation destinations or shortcuts.

- **Verification.** Build and all 51 game suites passed. Two continuous 25-minute scripted shifts on the game terrain visited all three sites by Cruiser. Each delivered 800 L, installed nine cassettes, replaced three filters and finished the third qualifying crossing at 22:46 with no blackout. The older 1.8 campaign endured 51 restores, a relay interruption and 224 seconds short of kits. Manual filter recovery took 31 seconds. Other tests include partial power, joining during shadow, a missed target, an interrupted night, banking, four crew, another rack and a repeat run. The paired approach checks profile JavaScript simulation cost only.
- **Browser.** The same four-person shift resumed during shadow with 120 L installed, continued at about 2 kW of heat and advanced to the 160 L demand with 40 L banked. Follow switched directly to the loaded WT-01 chase camera. Dispatching a surveyor left the live clock and home economy running. The four-crew browser run finished all three crossings. The Log showed 720 L delivered, 480 L installed, two filter changes and 12.22 kWh of heat supplied. Free play continued. The older rover course list subsequently gained live updates to match the survey marker.
- **Limits.** The run covers water, crew heating and supply reliability. It is optional. It does not require every field to be built. Sealed mass and useful heat are tracked, with a simplified temperature model and no cumulative radiation model. The full 25-minute runs were automated. A first-time player study and GPU and mobile frame measurements remain open.

## Previous release • 1.9 Industrial Districts

Select a field on **Map (M)**. Send the survey worker or drive and scan. **Build district** orders four kits from Hab on UT-01. **Automate freight** and **Assign service** are independent. Keep the camera on the site or leave the robot working. Aerial labels, warning lamps, running machinery and the local tank show production and shortages. The live chart includes truck paths, inbound orders, holds and the most urgent projected shortage. Estimates at rated throughput can change with sunlight and traffic.

- **Simulation.** Each district holds positioned items with IDs, storage, capacities, inputs, outputs, operating state and progress. It runs its own power, extraction, purification, buffer and filter service. A shared queue sends construction or service kits and collects water. WT-01 and UT-01 use the existing pool, charge, loader queues, manual seats and real transfers. Tern and field pickups contend for the same utility vehicle. The pilot can take over. The new orders function on a moving clock.
- **Verification.** Regional tests cover all nine paired routes, legacy bore clearance, overlapping arrivals, Earth cargo contention, blocked loaders, relay loss, manual handoffs, recall, repeated restores and mass and energy balances through depletion. Model tests exercise 955 poses including the 2.0 rack. A four-crew 1.8 browser save ordered Kepler construction, showed a kit warning from above, commissioned a working plant, moved water and serviced its filter.
- **Limits.** There is one player settlement and three predefined industrial sites. The local worker follows a scripted assignment and travel path. A district has its own production and service schedule but no independent colony AI. The first links run between Hab and the fields. The older sample bore and industrial deposit are separate. The Map runs live. Some legacy panels still pause the game.

## Previous release • 1.8 Supply Windows

Earth supplies the settlement. The player decides how early to ask, what fits on this flight and which machine can bring it home. Open **Resupply (9)** after landing. Try **Standing orders → Alloy ingots → 4**. Watch the frame press use the stock, follow **Track Tern**, then check **Shipments**. Reassign the second pod to UT-01 if the rover cannot finish two trips before the deadline.

- **Forecast.** Project real jobs, service needs and recent consumption through the next arrival. Compare shortages with local alternatives. Full-pod replenishment counts incoming cargo, even across reloads. Each request has a target time. Missing it leaves the material available on arrival.
- **Earth freight.** A working relay, packing lead time, recurring cutoffs, mass, bays and six open delivery slots govern admission. Local ice deliveries can free a third bay. A missing acknowledgement, a late pack or a full rack defers a request. No money changes hands.
- **Landing and collection.** Tern LF-01 adds an inventory model, articulated landing gear, thrust, ballistic dust, a cargo elevator, loading berth and an optional approach camera. Return by rover, UT-01 or Kite. Manual collection, diversion and depot sharing use the same numbered pods. Only a final handoff adds material to the receiving inventory.
- **Verification.** Build and 45 game suites passed. Five integrated shifts exercised 214 save and restore cycles, relay loss, a missed departure, fuel exhaustion, a reroute and three uninterrupted rover trips around the refinery. Model checks covered 589 poses. A four-person browser shift survived a reload just before launch. Its 72 kg shipment reached Hab in two deliveries at 4:32 and 5:05 from request. A four-ingot floor then booked two pods as the press ran. Reassigning the second during descent reduced the estimated remaining time from 3:34 to 2:44. The rerouted UT-01 brought its alloy home 10 seconds early. The other pod arrived 47 seconds late. The next rover estimate reflected the measured 171-second trip.
- **Limits.** Transfer duration and final approach are scripted on the running shift clock. Production estimates assume rated power and exclude uncommitted future supply. The route allowance uses the last three comparable trips with a nominal floor and a cap at twice nominal. Hardware frame rates and mobile performance remain unmeasured.

## Previous release • 1.7 Fleet Operations

Open a staffed save or Open colony. Press **O → Dispatch convoy → C** to ride in the tanker. **R** takes or returns the wheel. Drive with WASD, brake with Space and tap E at a bay. Try switching to the excavator while the tanker comes home.

- **Operate or delegate.** Four new surface vehicles share a fleet map, bay queues, repeat orders, hold and resume, pack service, recovery and live instruments. Hand off during travel or a transfer without recreating the payload. Graded roads alter real wheel contact. The new equipment brings the 3D inventory to 41 entries.
- **Move goods.** Dig the North pit, feed the hopper, tip into Earthworks, bring back finite thermal storage water and exchange a sealed pallet for kits. Watch the heater offset demand in shadow. Check optional goals in Log.
- **Existing equipment.** Take both crawlers, GR-01, West cut tools, the ice cutter, individual ORBIT links and Kite from the same roster. Both rovers support autonomous depot freight with manual overrides. The survey camera remains an observation view.
- **Verification.** Build and 40 game suites include 1,444 new rig poses. With uninterrupted test power and one pallet, all four standard route fixtures delivered 1,200 L of soil, 400 L of water and four kits in 165–193 simulation seconds. A separate 300-second colony run with normal power crossed shadow through five reloads and offset 1 kW. A manual-input tanker test drove both legs, transferred twice and handed the next trip to automation, including a loaded takeover. Browser checks covered a pre-fleet four-person colony, South arc, cab instruments, brake takeover and handback.
- **Limits.** The close-range traffic model does not guarantee clearance through every player layout. Tool strokes and pack exchanges are assisted. Fixed equipment stays anchored, the tipper follows its mill lane and Kite retains vertical guidance. Leave hardware performance, mobile ergonomics and prolonged mixed traffic on the regression list.

## Previous release • 1.6 Civil Engineering

Start a staffed shift. Press **Z → Excavate → Dispatch grader**, then queue **Shield**. Close panels to run the clock. Follow GR-01 and use **C** for the cutter feed. Outside the habitat, **X** scoops or deposits 20 L. The Field Guide includes an Earthworks walkthrough.

- **1.6.1 camera and power feedback.** Sample the exterior tracker after the last physics step so the full grader stays in frame on slow 4× runs. Show whether charging is waiting for sunlight, the 85% Shelter reserve or the 25% grid reserve. In a resumed four-person browser shift the South arc comparison returned 46.6 → 41.2 seconds with site obstacles, saving 12%.
- **Ground and machinery.** A saved surface drives the render mesh, contact heights, rocks, running gear and grading marks. The six-wheel GR-01 has suspension, rotating tools, an opening gate, lunar ejecta, work sound, distance detail and a 3D inventory entry.
- **Operator decisions.** Reserve soil and kits across four orders. Design a pit, pile, foundation, Kite apron, habitat berm or road. Interrupt and re-survey work without undoing the ground. Finite packs recharge from the industrial bus. Old shifts start with untouched terrain.
- **Freight.** Choose the route and width. Reposition bends and review the longitudinal profile. Grade high points and compact fill, then switch completed lanes in Orders. Both rovers use the new corridor for depot exchanges. The loaded comparison runs an identical 40 kg Cruiser return in each case.
- **Acceptance.** The full build and 33 suites cover old shifts, mid-pass reloads, cancellation and restart, soil conservation, power holds, six-wheel contact, crew tools, pad interlocks and real pallet handoffs. The default dig banked 41.584 m³. The east screen consumed 33.480 m³ and left 8.104 m³. In the commissioning fixture the same loaded run took 45.1 → 39.5 seconds on South arc, 63.1 → 57.9 on North bypass and 45.8 → 42.2 on Direct. These are simulation results. Equipment and bends change the outcome.
- **Limits.** One-metre heightfield, ±2 m relief change, fixed bulk density, regional spoil bank and abstracted pack exchange. Shielding gives a 600 W thermal credit without modeling dose. Hardware frame times and touch ergonomics still need device testing.

## Previous release • 1.5 Lunar Economy

One release connects five Phase II milestones. Both old v2 saves and new campaigns can use **Economy (U)** after landing. Open colony has a working starter settlement. Leave a panel to advance time. **Log (L)** has five additional optional objectives.

- **1.1 North Depot.** Seal an export pallet. Book a return manifest by rover or Kite. Exchange at the working berth and unload at Hab 01. Surface and air reservations share stock. The destination now lies within the rover map. The flight follows the actual 164 m pad separation and both elevations. A gantry, inventory racks, map course, lamps and flight cameras show the transfer.
- **1.2 Logistics Network.** Build the warehouse at South works, double ice capacity, set protected ice for the water main, pump drinking water and follow a real billet along the West cut conveyor. A servo doubles conveyor speed. Loss of power preserves custody.
- **1.3 Robotic Workforce.** Expand Dispatch to four ORBIT workers. Set work areas, priority, charge thresholds and optional automatic seal servicing. Added articulated service tools, a second charging rack and lower-detail distant workers.
- **1.4 The Factory.** Program the cell for blanks, servos or build kits. Set ingot priority against the original frame press. Track work time, output and energy. Use the first drive on the line or to commission a new worker.
- **1.5 Power Authority.** Install a substation, solar farm and sealed fission module. Switch feeders, battery reserve and dispatch priority. Earn Split shift by delivering 4 kWh each to home and fuel in one shadow. The Field Guide covers the new systems. Inspect 36 models with **K**.
- **Checks.** Build and all 27 game suites passed. Tests include both rover returns, a legacy flight, 783 crane poses, 961 conveyor poses, repeated v2 restores, energy accounting, 18,000 mixed feeder dispatches, robot service and press contention. A 1,800 s simulation from starter stock sustained four people across five shadows with 34 reloads, one rover trade, 32 crawler deliveries, four flights, 14 conveyor transfers, three servos and 12 frames. The home bank stayed above 3.41 kWh. The existing 3,600 s stability run still passed.
- **Browser playthrough.** Resumed an existing four-person colony, drove the CLV-1 to North Depot, exchanged a pallet and reloaded on the return with both ingots. Unloaded at Hab 01, watched the 8 kW servo operation resume after a power interruption, fitted that servo to ORBIT-03 and assigned it to prioritize ingots. Its empty pack began charging at 1.6 kW. The production camera now separates completed cuts from conveyor deliveries, shows progress during a power hold and offers Workers when a servo is ready and the rack has room.
- **Limits.** The new installations and the two utility routes use surveyed sites. Delivery to the depot racks is abstracted. The flight uses an idealized local coast and fixed burn budget. The battery and feeder model uses nominal voltage and prior demand. There is no reactor thermal simulation. Traffic avoidance remains limited. The browser preview uses software WebGL. Real device performance, mobile layout and final sound balance need hardware review.

## Previous release • 1.0 First Lunar Colony

- **Choose a shift.** First Light and Open colony share a live title view. Resume shows the latest local autosave alongside the other mode. Log → Saves → Save & exit to title writes to the correct v2 slot. Existing colonies need no reset. The original opening, campaign certification, Shadow Run and five optional milestones remain available.
- **Night watch (Y).** After landing, install the electrolysis skid and an FC-01 stack, refine field ice and admit the second watch. Choose how to divide the shared gas supply between automatic or manual Kite flights and the grid. The 6 kW stack supports the critical bus in shadow or on low charge. It returns water to the habitat and bulk feed while respecting crawler reservations. No simultaneous refining and discharge. The new stack has a live output meter, terrain-adjusted supports, coolant sound and the 31st inventory exhibit.
- **Found a colony.** Four crew must ride out a full shadow with the relay and water station online, continuous life support and no emergency pack. Deliver 3 kWh from the stack or hold 80% charge throughout. Both routes need FC-01 installed. A gold standard deploys at sunrise. Open Night watch to name the base, see a dedication over the actual settlement and keep building. The last four crossings and the first successful one persist.
- **Cameras and accessibility.** The title and dedication respect reduced motion. Drone orbit and zoom ease using elapsed time. Two-finger translation, pinch, input cancellation and stick ownership work independently. Auto uses a smaller initial pixel budget on touch displays. Static terrain skips repeat transform updates.
- **Checks.** The build, 20 game suites and whitespace checks passed. A 3,600 s four-crew simulation sustained ten clean shadows, eight completed flights and 40 haul deliveries with a 9.55 kWh battery minimum. Tests cover both qualification paths, failed crossings and retries, charge hysteresis, tank reserves, energy and mass conservation, crawler reservations, save continuity, equipment and UI. Two Pages tests and the offline 42-frame proof across 14 camera shots passed.
- **Play session.** Resumed a prior four-crew 0.9.1 sandbox, installed a stack, enabled refining, set Shelter and observed the 119 s crossing. The stack delivered 8.03 kWh, with 93% minimum battery charge. Named the test colony Meridian, watched the dedication, continued playing, reloaded with 12 hauls and one flight intact, inspected the stack and returned to the title.
- **Limits.** Fixed east-yard utility links, immediate installation, ideal gas storage and a simplified net efficiency. No transient stack temperature or boiloff. The preview used slow software WebGL. Real GPU and physical mobile performance, every layout and audio mix quality still need hardware testing.

## Previous release • 0.9.1 Motor pool

- **Drive CLV-1.** Open colony or land the crew, then press J at Hab 01. The original polar study supplies the vehicle mesh, seated pilot, suspension and wire wheels. Four-wheel steering, moving arms, terrain contacts, headlights, chase, hood and driver views work with the existing missions. Top speed is 10 km/h. The same field controllers and route clearances serve both vehicles.
- **Inspect the colony.** The wider Field Guide has eleven topics with keyboard navigation, a compact phone selector, live shift information and persistent inventory access. The 30-model inventory opens directly from Motor pool and links back on the two vehicles.
- **Read the machinery.** Added a moving workshop press, visible inventory and liquid levels, a guarded drill that stops at capacity, new relay components, individually fed Kite engines with burn plumes, cryogenic plumbing, tank markings and pad lights.
- **Continuity.** One deployed rover at a time. The v2 rover object stores the CLV choice only when needed. Checkpoints without a selector restore the original Cruiser. No change to production rates, time scales or campaign gates. Vehicle contact, drive power and soil interaction remain game approximations.
- **Verification.** Built and ran all fifteen Node suites, including cross-vehicle saves and recovery. In a WebGL preview, resumed a prior four-person Open colony, drove CLV-1, cycled views, opened the Field Guide and inventory, then reloaded with ten hauls and a flight intact. Tested the new inventory and garage round trip. The 49-second, 24 fps headless film uses scripted cuts and in-engine scenes. Offline rendering says nothing about real-time device performance.

## Previous release • 0.9 Automation through Spaceport

One release carries four playable increments. First Light and the crew landing remain the campaign opening. Open colony starts with two crew, two bores and starter hardware. Its autosave and manual slot are separate from the existing v2 campaign and first-breath checkpoint. Use Log for five optional objectives in any order.

- **0.6 Automation.** Dispatch (T) assigns two articulated ORBIT workers to the three EVA contracts, on-call line service, repeated unloads or ingot transfers. Follow each worker, change orders and watch its return for grid-powered charging. Two independent cargo crawlers can run together after a demonstrated manual haul or immediately in Open colony. Set a field waypoint, hold, day-only departures or full loads. Shared lanes and storage reservations are enforced. The map shows both routes and vehicles.
- **0.7 Permanent Settlement.** Build Annex 02 on either of two surveyed foundations. Visit the galley, bunks and stations through a two-door lock. Admit Imani and Costa after reserve checks. The second watch occupies the workstations and doubles consumable demand. The annex adds 2 kW. V launches the survey drone and recalls the suit. C switches between helmet and third person outdoors. Run, leave boot prints and jump under lunar gravity. The Cruiser retains all three camera options and lights.
- **0.8 Industrial Independence.** Select Alloy at the quarry, process a finite batch, and move the two ingots to the workshop via robot or Cruiser. An 8 kW frame press competes for power and stops at six stored frames. Finished frames and kits build flight hardware. Reopening a spent bench costs three kits. Existing quarry saves can reach the new chain.
- **0.9 Spaceport.** Construct the propellant skid and pad. Split recovered water into stored fuel and oxidizer while reserving a pallet for export. Select inbound supplies, order a single Kite hop or repeat a manifest. Watch liftoff and return, then use the cargo. Added dispatch and flight audio. K opens a 29-entry 3D inventory with live status, related equipment, inspection and descriptions.

### Release checks

npm run build, npm test (12 suites) and git diff --check passed. Two 1,200 s simulations with four crew each sustained three clean shadows. Minimum battery was 5.97 kWh for settlement alone and 9.36 kWh for the industrial run with an extra western array. Tests cover freight reservations, held and reassigned loads, partial unloads, energy and mass, charge limits, delivery custody, flight saves, automatic departures, interior traversal and 20 extra Cruiser journeys. Repositioned the charging rack after testing showed it could block departure.

In the WebGL preview, restored a prior 0.5 campaign separately from Open colony. Assigned ORBIT-01 to Argo, sent both crawlers, entered the west annex, admitted the second watch, switched suit cameras, jumped, drove with cabin and lights, and inspected the worker, portable cell and Kite in inventory. Constructed both flight installations, packed ice, refined fuel and flew a foundry manifest. Confirmed one exported pallet, 9 kg propellant spent and two ingots received. Ran the frame press and verified 5 of 5 goals in the log. Light graphics kept the full suit geometry. Preview ran slowly on software graphics. Desktop GPU, mobile performance, sound quality and every possible player layout remain unverified.

### Remaining scope

ORBIT and Kite are original game hardware. Worker autonomy uses route planning and discrete tasks. Fleet training records the destination plus a planned waypoint, rather than wheel-by-wheel steering. Dynamic vehicle and worker avoidance is limited. Only Annex 02 has a first-person interior. Crew transfer uses a countdown. North Depot is off-map. The fleet does short surface hops, with no orbital traffic, cryogenic boiloff or full metallurgy model. Keep a future expansion focused on richer repeat orders, additional walkable spaces, resource sinks and longer stability tests.

## Previous release • 0.5 Heavy Industry

After crew landing and relay hookup choose Quarry (Q) → Take control. Use E or the highlighted command to load twice, haul 160 kg, tip at the mill, select a product and return. Q → Automate repeats the demonstrated sequence. Hold pauses an operation. Change the next product or stop repeat from the panel. Walk near the machinery with V or orbit and zoom while tracking.

A slewing excavator with linked hydraulic rods works a finite 1,280 kg bank. The six-wheel tipper follows terrain, raises a hinged bed and releases the gate. Falling grains, work sounds, moving shadows and the follow camera show transfers. Each batch supplies two construction kits or one of three thermal skirt layers saving 400 W each. A full cycle needs 52 s and 4.08 kWh for insulation or 56 s and 5.42 kWh for footings, excluding holds. Grid priorities, battery protection, link loss, safe pause, material reservations and the v2 save are integrated. The existing distress timer stays separate.

Verified npm run build, npm test and git diff --check. Browser preview resumed a prior shift with freight running, completed the first manual skirt cycle and reduced demand from 5.6 to 5.2 kW. Switched to automatic footings. Fixed a repeat control issue by deriving completed trips from deliveries and berth state. Restored mid-tip at 36% and confirmed 320 kg processed and two kits made. Tests cover 648 articulated poses, six wheel contacts, two full bank runs, mass and energy accounting, relay failure, saves in every stage, partial power and Cruiser access to both expedition destinations.

Limits include a fixed 14 m shuttle lane and sequenced controls, simplified bulk material, assumed landed hardware and immediate installation of finished products. The cloud preview measured roughly 1.5–2.1 fps during initial quarry testing. Gaming GPU and mobile performance still need measurement. Next priority is 0.6 Automation. Extend the demonstrated cycle to route recording, multiple vehicles and safe independent dispatch.

## Previous release • 0.4 Beyond the Ridge

After commissioning the survey relay, park the empty Cruiser at the south apron and open Map → Explore. Head straight for Faraday to collect a surface log worth three kits or swap the instrument pack at Sun Gate for enough energy to record the deep archive. Walk to the console, align the dish to at least 90% signal, then bring one record home and file it. The archive increases all bore yields by 25% for the rest of the shift. Freight keeps moving during the expedition.

C cycles through the new instrumented cabin, F switches the work lamps and I shows real frame times. Regional rock and soil variations, partitioned terrain detail, the solar rack, segmented dish, live navigation display and new latch and lock sounds accompany the trip. The existing v2 save keeps expedition progress, course and lamp state.

Browser preview resumed a 0.3 save with Kepler freight, swapped packs, drove through shadow, locked the dish at 100%, recorded with 53 Wh remaining and filed at Hab 01. Confirmed the +25% reward. Adjusted the exit position afterward and tested walking directly to both consoles in code. The build and full npm suite cover the earlier shifts and four expedition round trips, both rewards, slow and regular time steps, saves, cabin, geometry, lights and HUD bindings.

Limits include simplified instrument energy and signal alignment. Traction stays available on an empty instrument pack. The cloud software renderer on Light measured about 1.3 fps near Faraday and 0.6 fps on approach to base. Hardware performance remains unmeasured. Profile the base approach on a gaming GPU before increasing machinery detail for 0.5 Heavy Industry.

## Previous release • 0.3 Groundbreaking

Construction shows jack travel, load-spreading shoes and frames lowering onto the terrain. Install connects automatically. Wire by hand opens a projected route between keyed sockets with five optional stakes, reel limits and Z to back up. Purifiers need both energy and water return. N opens Lines to inspect, disconnect, reroute, undo the last change per module or remotely latch a port. Release a water hose and walk to the red marker. Press E in reach to recover a kit once per shift. Listen for stake strikes, couplings and the water pump with sound enabled.

The simulation now uses the connections for power, storage, crew clearance, filtration, surveys, crawler operations and certification. A disconnected skid holds its share of the bank. The loaded crawler holds its position until the relay returns. Old v2 buildings receive working lines without resetting energy or inventory. No new save namespace.

Browser preview restored a real 0.2 shift with an EVA underway. Rerouted a hose through two stakes, disconnected, reloaded with filtration off, then walked up and reseated it for the kit. Placed new solar wings, exceeded the reel, undid the last stake and latched a 34.5 m run. Confirmed both steps of a new purifier build and 5/5 online. npm run build and npm test passed, including three complete scripted shifts, rover traverses, migration, 200 battery isolations, water recovery, loaded freight hold, and Three.js mesh creation and reset.

Limits include radial branches, plan-view lengths and ideal lines. Rendered slack may cross equipment. Additional water stations provide redundancy on a shared process. The preview switched to Light graphics, so desktop GPU and mobile frame rates remain unmeasured. Next priority is 0.4 Beyond the Ridge. Preserve the routing and repair loop while extending field exploration.

## Previous release • 0.2 First Occupation

First Light now feeds a persistent crew, live power priority, two reserves, emergency shelter and a playable free-build area. Five placeable installations, animated crew landing and workshop, three remote fields, walking tasks, terrain-following Lunar Cruiser, an interactive radar, manually collected cargo, an automatic crawler, export and station certification all run together. The cinematic camera, orbit to boots and new freight follow views are rendered from the game. The opening's optional timed Shadow Run is preserved.

Verified in the preview through battery and purifier placement, the descent film and crew lift, driving to Kepler, manual radar tuning, bore installation, cargo pickup, reload on the return journey, base unloading, dispatch, cold press, tracking Crawler 01 and accepting the lander EVA. Node covers all three completion paths, overdraw and recovery, camera and wheel checks, saves, all EVA rewards and rerouting. Preview used software graphics. A real GPU frame-rate measurement is outstanding. No claim of full desktop or mobile performance. Use the live frame times in Help when available.

## Phase II handoff

Phase II delivered the systems targeted for the competition. Keep First Light playable and trade-space calculations separate. Phase III turns the existing systems into a game. Use the placement audit below for steps 2, 4 and 5. Validate the first stalled line with a newcomer and measure the busiest approaches on real hardware before calling the build ready.

### 2.0 playtest before Phase III

Documentation only. The build matched the shipped bundle and all 51 game suites passed. Tried fresh starts and older test saves in both modes. The campaign run reached the first tanker delivery. These issues remain open.

- **Resolved in 2.1, covered by continuity.test.mjs.** Start a new campaign in the same tab after playing a colony with a second crawler. At Prepare for landing the view froze on a missing route in `fleet.js`. Reloading and resuming worked.
- **Campaign.** At Kepler, use Map to dispatch a surveyor, build the district and automate freight. The log credited an 80 L delivery while the objective still asked for a separate bore.
- **Resolved in 2.2.** Robots now take orders on their cards. Build and Map both keep the colony running.

### What blocks placing any number of buildings anywhere

Pre-2.4 audit. See the current release for resolved work and remaining limits.

1. **Identity.** industry.js buildUnit tests o[id] and sets it to true. works.js owns one o.line. motor-line.js keys vehicles by type. A second refinery, second factory or second tanker needs its own ID, inventory, work queue and ports. Save and migrate references by instance before exposing duplicate placement.
2. **Geometry.** occupation.js placeCheck uses camp reach, named apron exclusions and one well per surveyed beacon. works.js, circuits.js, vehicle destinations and scenery assume particular coordinates. Derive footprint, service approach, connector transforms, rendered model, picking, collisions and route targets from one placed instance. Keep real slope and clearance checks.
3. **Topology and saves.** saves.js expects exactly three survey sites. districts.js seeds a four-skid layout, region.js expects one hub and field-indexed lanes, and the older controllers assume singleton destinations. Move orders toward source and destination port IDs. Preserve old site IDs on import and test two copies of a building through placement, delivery, removal and reload.
4. **Interaction.** Extend the world card and live order checks to use persistent instance IDs when the player can place repeated modules. A live command must recheck its target before committing stock.

## Continuity

- Preserve the original 3D models and the realistic lunar, white, graphite and safety orange visual language. Keep the world front and center. The reference for automation is making a job the player just performed run independently. Keep the science credible and make the consequences easy to see.
- Do not reimplement the static app in a new framework. All run-time assets are bundled. The .ao data matches mesh traversal. External hero asset is not required to build or run.
- Run npm run build and npm test. Keep produced dist/game.js tracked. Existing tests require meaningful changes if an API changes. Keep the tested invariants and write new coverage. Test new interaction paths in the browser if available. Avoid relying on cloud software rendering for conclusions about gaming hardware.
- Leave a short entry with what changed, how to play, tests run, remaining caveats and the next priority. Do not mark a future milestone complete based solely on design notes or models.
