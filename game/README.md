# Selene • From Ice to Orbit

A single-player lunar colony game. Release 3.4.0 includes the complete ES modules, tracked static build, assets, audio, tests and regeneration scripts. See ROADMAP.md for development priorities.

## Running the game

From the game directory, serve dist/ over HTTP with a WebGL 2 browser and DecompressionStream. No external runtime dependencies. For development use npm ci, npm run build and npm test. The entry point is main.js. Edit dist/index.html, dist/ui.css, dist/shift.css, dist/update.css, dist/guide.css, dist/inventory.css, dist/watch.css, dist/welcome.css, dist/exchange.css, dist/authority.css, dist/civil.css, dist/motors.css, dist/supply.css, dist/region.css, dist/cameras.css, dist/overview-labels.css, dist/dock.css, dist/interact.css, dist/story.css, dist/mouse.css, dist/edge-keys.css and dist/build-bar.css, dist/flight.css, dist/winter.css or dist/survey.css directly for interface changes. Rebundle JS into dist/game.js with the build script. Keep node_modules out of Git.

## Lights on the ridge · 3.4

[Compare four views of Packet Bay](dist/feel.html) · [Night shift and graphics test](FEEL.md) · [Keyboard, gamepad and comfort](ACCESS.md)

Turn on the speaker. At night, follow the darkened street to a cooling machine. Aim from within 12 m and press **E** to heat it, raise power priority or service a worn drive. Press **Esc → Settings** for Ultra, key bindings, text size and reduced motion.

On the title screen choose **Field guide → Graphics & credits → Full detail → Run 36-second graphics test**. The test uses a disposable Meridian. Copy the results from the test tab. On a running server, `/feel.html` opens the comparison and `/?trial=full` starts the test directly.

## The long night · 3.3

After the first sunrise, open **Y → Night watch**. Pick a shadow on the calendar to see which inhabited grids are short. Open a feeder breaker, protect a pump, bank heat or arrange a fuel cell before the sun goes down. Check the soil roof and the next Tern closure before committing your last kit. A warning cancels time acceleration. Try the same systems in **Meridian** by choosing **Standard** at the foot of Night watch. **Off** restores the earlier rhythm.

[Field guide to winter](NIGHT.md) · [Storm protection and dust](STORMS.md) · [Flight and insertion](FLIGHT.md) · [Two colonies through the hardest night](dist/grow.html)

## Grow the colony · 3.2

Choose **Start my colony** or resume your own First landing. After your first night, open **Technology** with **G**. Your existing work counts. Each new building needs a case, kits or fabricated parts. Supply a powered lab with samples for the six research projects. Sell oxygen and parts with **9 → Sell**. Use the return credit to order equipment, hire a specialist or stock the galley. Keep a bay for ice if you have no local source.

Press a frame or buy one and get fuel flowing early. The first Scout takes 110 kg. You can import sections, but you must integrate an engine and stack the stage in your own factory. Watch the dashed coast prediction close around the Moon during the insertion burn.

Read the [campaign guide](GROW.md). Open the [interactive tree and two pilot logs](dist/grow.html) at `/grow.html` on the game server. The comparison works without WebGL. Meridian and the sandboxes keep free building.

## Walking Meridian · 3.1

Choose **Visit the finished colony**. If it resumes an earlier visit, **Esc → Save** keeps a manual copy, then **M → Restore colony** loads the 3.1 town. The other save slots stay separate. [Compare all three camera positions](dist/walks.html) on the same HTTP server.

- From the habitat, follow the west walk past the annex. **Look toward Earth** on either home's card sets you on the path facing the rim. Inspect a home to find its residents or the utility truck carrying a passenger.
- **M** still has eleven outposts, each with **Show me**. Follow a stage from the Machine shop through the dispatch conveyor. The five manifests to the western pad use a single moving deck.
- **B** opens construction. Select an outlet and a destination to preview the survey. Set bends on the ground or use **Raise** and **Bury**. At the same tier, identical automatic belt paths with different products can share a run. A full bin leaves space on the carrier for other products.
- **N → Preview tidy routes** compares automatic runs in an existing save. **Apply routes** updates them in place. Player bends, height stakes and any runs that cannot be surveyed stay put. **Space** jumps a low belt. Step across low pipes and walk under supported spans.
- With no work panel open, **Esc** brings up Resume, Save, Settings and Back to title. Save writes your manual slot. Back to title saves your current shift first. **P** is still quick pause. In a flight camera choose **Leave feed** to step away without stopping the mission.

See [the works](WORKS.md) for the layout and test method and [the roster](TRANSIT.md) for road duty.

## First landing · 3.0

Choose **Start my colony** and select Connecting ridge for a sunny polar site with ice downrange, or Taurus–Littrow for dry, metal-rich ground. Pick **Fly descent** or **Skip to surface**. Skip runs the same guidance to contact. **Resume my colony** continues the latest First landing. **New campaign** opens the site picker again.

- **In the seat** · Guidance flies the two-minute approach. **WASD**, arrows or a drag on the radar steer the touchdown target. **G** holds that target, **C** looks down. A slope, boulder or hard contact can cost two meals. **E** starts or stops the climb down. Hold **S** to descend or **W** to climb back.
- **At the ships** · Walk up to a hold, aim and press **E**, or check the manifest with **M**. Open it and take a case. Wake an ORBIT in 01 or 03 and hand it a second case. **B** places the equipment you carry. **V** gives a north-up overview. The case must be within 18 m. Use **Repack** to move equipment and reuse one of seven foundations.
- **Before shadow** · Follow the four numbers above the horizon. Each is time left in days for the people currently here. The radio explains the supplies, crew and relief options. Power a habitat, pipe in local oxygen, unfold four bunks and secure food to invite Argo. You can also spend the first night solo. At dusk rest in the cabin or take the lander cot. A failure can wake you.
- **After sunrise** · Keep the same camp and continue on the full survey grid, including ships and industry. Research, paid freight and local fabrication take you to orbit. Earlier campaigns are still under **Saves** in their original slots. First landing uses its own automatic and manual saves.

[Life support](LIFE.md) explains the 25-minute light period, 3-minute crossing, supplies and relief costs. [Flight](FLIGHT.md) covers the shared steering and terrain model. Run `node camp.test.mjs` for custody and reach, `node first-landing.test.mjs` for the three watches and `node dawn.test.mjs` for vehicle parking around a player-built camp.

## Visit Meridian · 3.0

Choose **Visit the finished colony**. You start outside the habitat on Connecting ridge. **M** opens eleven destinations and four cargo cameras. **Show me** uses the actual machinery, so stopping a line affects its neighbours. **Restore colony** on the map replaces just the visit autosave. Save manually first to keep an experiment. Both bare sites remain under Free build. The original Open colony is available from Saves.

A resumed visit keeps its layout. To see the new greenhouse and occupied bunks, make a manual save and use **M → Restore colony**. At **Foundry → Show me** visit the relief mast and slag warehouse. In **High grid** open the ice feeder to try a repair. Leave the tab visible for unattended play.

[The working colony](WORKS.md) lists every installation, recipe and flight, where to try it and how to test the whole settlement. [The fleet](TRANSIT.md) covers the vehicle handoffs and jobs. [Game design](DESIGN.md) records what belongs in each half.

Run `npm run soak` to check hour four of the unassisted visit on its own. Run `npm run build` to regenerate the 19-second shift in ridge-snapshot.js and the browser bundle. Edit the placement and initial orders in ridge-works.js and transit.js, the teaching tasks in outposts.js and the map controls in dist/visit.css. The saved state carries existing reserves, traffic and cargo. After loading, it runs under the usual clock.

## The real Moon · 2.8

Pick **Connecting ridge** or **Taurus–Littrow** under Free build on the title. You start in the Lunar Cruiser with an empty construction grid, mobile support and all blueprints unlocked. **M** opens the survey map. Drive with **WASD**, change the camera with **C** and use **F** for lights. Brake at a prospect and use the highlighted action to survey, then drill a core. A range is a prediction. A core gives the local grade.

- **Connecting ridge.** Follow Frost Hollow 960 m downrange. Collect ice in permanent darkness and bring it back. Compare the road with the ungraded run. A powered field district can draw electricity from arrays on the ridge.
- **Taurus–Littrow.** Survey for ilmenite. Place a drill where you sampled, power a furnace and compare its output with the same line at the pole. This dry ground rewards metal production.
- **Returning.** Each site has its own autosave and manual slot under Saves. Older campaigns and Open colony retain their original landscape and save slots.

For live measurements on this site press **I**. For comparable frame times, run the fixed [winter test](FEEL.md) at the same screen size, graphics mode and browser zoom.

See [SURVEY.md](SURVEY.md) for NASA sources, true scale, compressed distances, time and the fictional ice prospect. [PROCESS.md](PROCESS.md) explains what ore and sunlight do to a working factory.

## Rockets · 2.7

**Try a flight in a minute.** In Open colony, place a **Kite pad** from **Build → Logistics**. Select the pad and open **Ship designer**. First landing opens the pad once you have refined propellant. Older campaigns retain Chapter 8. Try **9 kg test → Rehearse**. Watch the fuel run out before the ship has enough sideways speed. Now choose **Crew** and move the engine mount left. Centre it, add tanks and compare the forecast under **Flight numbers**.

- **Fly.** Rehearsals run the flight model without risking stock or earning a blueprint. A/D pitch and W/S throttle take manual control. Space follows the guidance cue. C cycles chase, cab, pad and habitat. **Base** keeps telemetry while you look around. Esc leaves flight view. You can follow the flight again from its pad.
- **Build.** Wire the pad. Feed its manifest by belt and pipe, or choose **Order with tender**. In First landing the truck carries finished cargo only. In Open colony and older chapters it can also deliver research samples and use working machinery. Keep supplying alloy and district water. If the West mill sends every ingot away, pause that belt for pickup. The stand uses a separate five-second charge from the apron.
- **Prove it.** Fly a guided cabin uncrewed with equal ballast. On the first assisted departure, press **Space** at 25 m to turn east. Going straight up wastes fuel. Transfer the ship to orbital service or land it and recover the hardware. Build that exact design again and **Launch with crew**. Making a stable orbit wins Chapter 8. Keep building afterward.
- **Return or trade.** Try **Round trip**, choose a signed distance from the pad in orbit, then **Brake & land**. For trade, prove a cargo design and arm repeat on one or more supplied pads. Each ingot transferred in orbit earns a controller and a seal after 90 seconds.

[Flight notes](FLIGHT.md) cover the masses, solver, landing limits and gameplay shortcuts. The separate v8 save slots preserve older settlements as free-play copies. Automatic utilities are laid back on the ground where possible. Hand-raised points stay put. Look for black twin cables with a gold stripe and silver pipes with blue collars.

## Recipes and research · 2.6

Try **Build → Works**. Put a drill on a deposit, belt soil to a smelter and send ingots to a cell set to **Cut blanks**. Place a second cell on **Wind servos**. Run a branch from the first cell to a research lab and select a project. Spend two physical blanks to recover slag or unlock hydrogen reduction. Neither choice closes the other.

- **Colony → Production** shows rates and stock. Pick an item to trace it back to its ingredients. Follow the amber warning to the machine. Check both outlets if a smelter stops.
- **Map** shows eight distant seams. Survey one by relay or take a sample in person. Shared pockets run down even if you move the drill.
- **Lines** follow the ground around buildings and can tunnel under crossings. Use **]** and **[** to adjust a bend by 1.5 m. The first twelve player-laid connections use starter reels. After those, use a blank per belt, a plate per pipe and a wire per cable. Mk II takes a servo. Mk III adds two wire and a control.
- **Cryogenics** opens tank sections and gas blending. Pipe propellant into a 72 kg tank. Order controls and seals on Tern or make your own. A finished rocket can ride a belt to a pad for a static fire.
- **2.5 saves** open as free-play copies. Original slots stay available. Stocks remain local. Slag stays at West mill. Each assembly cell inherits its old order. Existing lines receive clearance without charging for a retrofit.

Run `npm run tree` for an audited one-rocket-per-ten-minutes production plan. See [PROCESS.md](PROCESS.md) for the engineering, recipes, throughput assumptions, tests and limits.

## Belts, pipes and power

**Try a production line.** Choose Open colony, press **V** for Overview if needed, then **B** and **F** for free construction. Place a harvester, a conveyor and a warehouse several machine lengths apart. Each needs power. Choose **Lines → Cable**, pick Hab 01, then each unwired machine. Choose **Lines → Belt**, click the harvester then the conveyor, press **U** to clear the pinned start and connect the conveyor to the warehouse. Pick ice with **R** if several goods match. Close Build with **B** and walk alongside the loads.

- Click bare ground between machines for bends. The first machine stays pinned for more destinations or sources. **R** cycles compatible directions and goods. **X** switches among three speeds or upgrades the line under the pointer. **U** backs out one bend, clears the start, then recovers the latest line. Click an existing pair to hold or resume. **Delete** recovers a selected route and returns cargo to the source.
- For a refinery, belt ice from the Hab cold store and pipe fuel back. A live fuel hose from the Hab tank serves a pad or cell. A direct refinery line can fill local tanks. Keep launch stock out of competing lines.
- Each inlet can receive several lines. An outlet rotates through available branches. Compatible ports within 2.25 m pair automatically. An inlet beside a passing belt can tap its source within 3.5 m. Inspect the line for occupancy, goods, tier and deliveries. Both machines report a break. The wait percentage samples time since installation or conversion.
- Walk up to a full output to carry a parcel. At a matching inlet put it down. To delegate, choose an ORBIT pickup on the source, then send the worker from the destination card. A rejected load stays with the worker. Machines must be empty for recycling.
- The starter plant keeps its life-support feed. Its editable cables and spare ports let it participate in production. Grid connections need a continuous path to the Hab bus. Adjacent live equipment, placed utilities and campaign starter services can supply a cable automatically. Check the numbered lines on a machine card.
- Chapter 3 asks for a personal return and repeated automated trips. Chapter 4 asks for three ingot deliveries and three frames. Power the store or the completed output to spend those parts. Use **E** or the highlighted action at a gold marker, including the water hose.

## Construction

- In Boots aim at the ground and walk the preview into place. Use **Tab** for a pointer. **V** changes perspective with the plan in hand.
- **R** rotates, **X** switches the grid, **Y** requests a suggestion and **E** or a click places. Stay in the tool to repeat. **J** calls the grader on eligible rough sites. Very steep slopes and work outside its survey require a different site.
- Use **Q** or middle-click to copy, **Delete** for removal, **U** or **Ctrl Z** to undo while building. **B** closes the bar. A row skips blocked sites and undoes as a group. Refunds return the actual kits and frames paid. Undo remembers up to 40 operations until reload. It does not rewind time, restock consumed goods or recover charge clipped by removing a battery.
- Near a surveyed beacon, choose **Field** to place a drill, purifier, solar plant and tank in any order. Add capacity with more skids, or dispatch a prefabricated district to finish the missing functions. Each district runs from its own finite deposit, battery and stocks.
- After First Light the highlighted job locates its target. Open the card, give an order or use B to decide what goes where. Compare a storage-heavy landing with a western solar site. Tune three radar returns by hand. First crossings and first flights run at normal speed. The colony keeps working while you decide.

**Limits.** The tutorial machinery and original services stay in place. You can make additional copies of the starter machine types. The quarry, vehicle pool, regional beacons and lander remain site-specific. Extra pads share one Kite and extra annexes do not add crew missions. Fuel-cell policy, grid reserves and South Works recipe selection still apply across units. Construction spends the central workshop stock. District equipment runs on its local ledger. See ROADMAP.md for routing and simulation limits. The clock runs during the brief visual assembly and production can start immediately.

**Saves.** Occupied 2.5 and earlier shifts open as free-play copies. Shift records retain access to the original slots. The copy gets visible service lines, preserves building coordinates and reports the conversion. New saves use a separate v6 namespace. Earlier notes below describe their own releases where controls differ.

## Boots controls · 2.3.1

Start in **Pointing**. Move the pointer freely, click a label or machine for its card, or drag the scene to turn. Click open ground or press **Tab** for **Looking**. The centre dot appears when the browser captures the mouse. Press **Tab** again to point. A card, dock or placement temporarily frees the pointer. Close it to return. **Esc** can also release capture. If the browser declines, drag to turn or press Tab again after a moment.

On foot, **Enter** takes the highlighted step and **E** uses the thing in sight or the card’s first order. The other buttons show their keys. Try **G** for Colony, **7** for speed, **8** for sound and **/** for help. Placement uses a steady overhead view. Drag the frame, rotate with **R**, then use **Enter** to install or **Esc** to cancel.

In **Open colony**, choose **Missions → Sorties → Lander salvage**. Follow the gold arrow or use Walk to. Pick up the spare cell at Argo and deliver it at the plant socket to add 3 kWh. All three jobs check your position at each handoff. You can still walk the entire route yourself.

Mouse capture lives in mouse.js. The HUD shortcuts in edge-keys.js invoke the live buttons. The label font ships locally with tabular figures and subscript digits. See dist/font.txt and make-labels.py for the licence and optional regeneration steps.

## Original chapter saves · From Ice to Orbit · 2.3

**Start a fresh First Light.** Press **E** to cut ice. Lift the sample, walk to the O₂ plant and feed it. Follow the gold marker to the habitat to latch the hose. The first 45 g of water gives 40 g of oxygen and 5 g of hydrogen. Return to the harvester to automate the remaining loads. Choose **Walk to** for a route on foot, or move with WASD. You still have to perform the work on arrival.

**Find the next job.** The heading, marker and machine card share an order. In Boots the E prompt follows the reticle. In Overview select equipment or its label. At high altitude open **Pick nearby** on the card to separate overlapping machines. **Locate** frames the current job. Select clear ground to send your astronaut. A second line of help appears if you spend time on a step. After the first experience, eligible machine cards offer 4× until the next order. Landing cameras run in real time. P pauses.

**Earn radio control.** Meet the energy reserve and connect a purifier, hand-latch its hose, admit the first crew, put ORBIT-01 on freight and survive a shadow. Drive your first field load home, then put a crawler on the route. Teach West cut a repeating cycle, press lunar frames and launch Kite. Build a second watch, name the settlement and use two districts to carry hot water reserves through three shadows. Call Tern while your fleet builds the road and trades at North. **Keep building** continues this settlement in its own campaign slot. Open colony remains a separate unrestricted start.

**What the flight means.** Kite is a cargo hop. Chapter 8 requires a crewed insertion into low lunar orbit. Campaign survey requires a tuned signal. Commissioning uses the build bar. Worker travel, power, stock, production, transfers and flights still run on the simulation. The sections below record earlier releases and the full free-play controls. Campaign menus reveal their sections as you progress.

**Development.** campaign.js, mid-story.js and late-story.js define the chapter queries. unlocks.js controls availability and story-play.js presents the same current order as the station. Add a goal by returning a named station, action, reason and crew hint. Return null when the physical result already exists. Run node campaign.test.mjs for a full shift and CAMPAIGN_DECISION=6 node campaign.test.mjs for a slower run.

## Surface Operations · 2.2

**In Boots**, press **E** to start the harvester. Aim at a machine and press **E** to inspect it. The card releases the mouse. Press **E** for the highlighted order, select another action, or expand **Details**. **Esc** closes the card. Press Tab for the pointer. **V** lifts you to **Overview**, where you can click equipment, a line or its name. Clear ground still sends your astronaut there. On touch, tap the equipment.

**Try it in Open colony.** Press **0** to frame the base. Zoom out and find WT-01 southeast of the habitat. Dispatch it, then open **Colony** and watch the road while Grid updates. **P** pauses the shift even while planning. Watch the status words under equipment names. Select an alert to move the camera to the cause.

- On a water station, choose **Release hose**. Select the station or its hose and reconnect it. A patrol can also reseat a disconnected line.
- On the Workshop, **Start frame press**. If it needs an ingot, **Supply alloy** starts a real order at West cut. Follow the carrier and watch the frame count rise.
- If the battery goes flat, select a connected skid or Habitat and use an emergency pack while supplies last. Each pack adds up to 5 kWh. A disconnected battery retains its own charge.

| Dock | Existing shortcuts and sections |
| --- | --- |
| Build | Modules (B), Reclaim, Earthworks (Z), Quarry (Q), Workshop |
| Map | Districts (M), Fleet (O), Motor pool (J), Expedition |
| Colony | Grid (G), Production, Lines (N), Dispatch (T), Economy (U), Resupply (9), Night watch (Y) |
| Missions | Log (L), Sorties, Saves, Guide, 3D Inventory (K, full screen) |

The shift runs through all four docks, placement and the gallery. Orders are checked again on confirmation. Controls can change when a job finishes or a cutoff passes. For playability you can issue remote orders from Overview, while local deliveries and hands-on service still check distance. Picking uses simplified volumes and routed line segments. In dense areas zoom in or select the name.

## Boots and overview · 2.1

Try **Open colony**. Walk a few steps, press **R** to drive and **V** to rise above the parked rover. Point at a distant array and scroll in. Click clear ground beside it. The amber **You** marker starts moving. Press **V** again to come down mid-stride. Your first movement input takes over.

- **Boots.** Press Tab to switch between mouse look and a free pointer. Drag to turn while pointing. Scroll from inside the helmet through the shoulder view to 13 m back. The camera pulls in at a wall and eases back out in the clear. **C** recalls your outside view or returns to helmet.
- **Overview.** North stays up. Drag or use WASD to pan, hold Shift for speed. Scroll toward the pointer. **0** frames the base. The helmet button finds you. Coral labels flag trouble. Click open ground to walk around equipment. If the route fails, try a wider approach.
- **Touch.** Drag to look in Boots or pan in Overview. Pinch to zoom. Tap open ground from above to walk there. The Overview and Boots buttons make the same trip as **V**.
- **Photo.** The camera icon opens free flight and Flyby. Drag to orbit, right-drag to pan and fly with WASD. Return restores your working view.

**Why it feels this way.** Jumps retain takeoff momentum under 1.62 m/s². For precise stops near machinery, the suit accelerates and brakes faster than loose soil would allow. The running bound is animated. Walking and driving stay at human speed during factory time compression. The camera uses simplified equipment clearances. Ground orders plan around fixtures and the parked rover, with a limited search to keep input responsive. Moving traffic can still cross your path. See [DESIGN.md](DESIGN.md).

## The Lunar Economy · 2.0 and Industrial Districts · 1.9

Choose **Open colony** or resume a staffed campaign with a connected survey relay. Use **Map (M)**. The clock keeps running here, including while you change orders. Existing pause and speed settings still apply. No new window, menu destination or shortcut is required.

1. Select **Kepler Flats** on the chart. Choose **Build district** for a surveyed site or **Dispatch surveyor** for a new one. Manual radar still works. UT-01 brings four construction kits. The worker sets up the array, drill, purifier and tank in sequence. Use **Watch** to follow construction or **Drive** to visit. Select a visible field label in Overview to focus it and give a contextual order.
2. Select **Automate freight** for 80 L WT-01 loads and incoming service kits. Select **Assign service** for automatic filter changes. Both are optional. You can send individual loads, reprioritize a waiting job, recall an empty truck or follow the truck and take the wheel. One UT-01 handles both Tern collection and district kits. The priority control switches between **Earth first** and **Fields first**. Already loaded freight finishes its trip.
3. Read the beacon, the field marker and the hold beneath each truck. Reconnect the relay in Lines or enable loaders in Fleet as needed. A spent filter needs a kit, a worker and local power. Choose **Send kits** and **Replace filter** or leave both policies on. A full Hab tank blocks another water trip. Feed the crew, supply the plant or start a heating run to make space.
4. After the first tanker delivery choose **Start run** on the Map. Heat enough sealed 40 L water cassettes for the airlock, crew quarters and storm shelter on three consecutive shadows. Two crew need 80, 120 and 160 L. Four crew need 120, 160 and 200 L. **Bank 200 L** charges ahead, **Heat to target** stops at demand, and **Hold heat** frees grid capacity. Hab feed takes precedence. **Hold feed** leaves the cistern for heating.
5. At dusk charged cassettes become shielding and offset the home heating load. Keep life support continuous through dawn. A shortfall or interruption resets the streak. Unused cassettes, jobs and buildings stay. The Log preserves the best run and useful heat. After a win, keep playing freely or run again.

### Accounting and saves

- Local power comes from 19 kW of sun and a 9 kWh battery. A drill and still need up to 5 and 10 kW. Each surveyed field has a finite industrial deposit scaled by grade. At rated feed 0.8 kg of ice yields 0.64 L of water and 0.16 kg of tailings. Each filter processes 300 L. Existing small sampling bores are separate. Tank capacities are 240 L per field and 480 L at Hab.
- Each 40 L charge takes 18 shift seconds at 5 kW, or 1.50 kWh on the compressed operating clock. A 30 K temperature rise holds about 1.39 kWh. Each installed cassette can displace 0.65 kW during that crossing, after North ballast and above a minimum base load. Residual energy dissipates at dawn. Installed water stays in the walls and cannot be withdrawn as drinking water.
- Rules live in districts.js, region.js, regional-events.js and lunar-economy.js. The chart and models read the same records. Existing local v2 saves gain regional data on crew arrival or resume. Freight only changes stock at a physical handoff. Automatic jobs resume across saves. A manual vehicle pauses for a driver change.

## Supply Windows · 1.8

Start **Open colony** or resume after crew arrival. Press **9** or choose **Colony → Resupply**. Leave **Rover** selected and request two alloy ingots. Switch to **UT-01** and request four kits. Select **Track Tern** to watch the 72 kg flight arrive. Tracking accelerates the whole colony until final approach. Check the cutoff again when confirming an order.

- **When to order.** Read the forecast for the next delivery. It projects running factory work at rated power, robot servicing, recent withdrawals and reserve needs. Check the local alternatives under **Standing orders**. Set a stock floor to request full pods automatically. Incoming and queued units count toward the floor. Switching a rule off leaves existing requests in place.
- **What fits.** Earth accepts orders through the relay. Acknowledged orders take 14 s to pack. The first cutoff is 38 s after activation, then every 180 s. Select **First** to promote cargo. Late or oversized loads roll to another launch. Up to six requests can queue. Two pods totaling up to 80 kg fit. Deliver a sealed ice pallet to North after activation to supply local cooling. A three-pod launch uses one pallet of cooling capacity and can carry up to 104 kg. Two ingot pods leave room for emergency packs, but a kit pod would exceed that limit.
- **Where it is.** The long leg compresses 84 scheduled hours into 84 shift seconds. Tern unloads for another 12 s. Six open deliveries can use the receiving system at once. **Shipments** lets you change a carrier before dispatch, hold stock, collect it yourself from a free rover at home or give it to the North exchange. No export is required to collect an Earth pod. Kite uses 9 kg of propellant. A scheduled pickup waits if its vehicle is busy or the relay fails.
- **When it counts.** Hab inventory changes only on final unload. Choose a target of five minutes, eight minutes or next shadow. The log compares the target with actual arrival and separates launch wait, transit, depot delays and transport. Late cargo remains usable. Recent trip times inform the estimates. Charging, manual control, obstacles and future outages can make trips take longer. The logistics clock is a gameplay model, without orbital propagation or currency.
- **Compatibility.** Existing v2 shifts start with routine depot refills. Your first order or positive floor switches to the new supply system. To switch back, turn off standing orders, clear the queue and finish outstanding deliveries. Once Tern departs, choose **Restore routine refills** in Request cargo. Existing ice exchanges and local production remain available throughout.

## Fleet Operations · 1.7

Choose **Open colony** or resume after the crew lands. Press **O → Dispatch convoy**. You are following WT-01. Press **C** for the cab and **R** to take the wheel. Drive toward the amber marker on the radar. Brake inside the four guide posts, tap **E** and watch the pump fill the tank. Hand it back with **R** and select **EX-01 → Follow** in Fleet. You can move between machines while the others keep working.

| Input | At the controls |
| --- | --- |
| O | Open the roster, map, orders and service bay |
| E on foot | Board a nearby stopped surface machine |
| WASD or arrows, Space | Drive, steer and brake. Driving while watching takes control |
| E at rest | Start a transfer within 3.6 m of a bay. Hold for continuous work on site machines |
| C, F | Switch between exterior, cab and tool cameras. Toggle work lights |
| R | Take controls or return the current job to automation |
| V, 0 | Rise to Overview, or frame the base |
| I | Inspect frame time and draw calls during play |

### Plan a run

- **WT-01.** North holds 1,200 L of heat storage water. Each 400 L delivery adds 9.29 kWh of thermal capacity over a 20 K working range. A 3 kW heater stores available surplus at 96% efficiency. Each load can offset up to 1 kW of heating demand in shadow while stored energy lasts. This closed loop is separate from crew drinking water.
- **EX-01 and AH-01.** The excavator cuts 400 L passes from the actual terrain into an 8 m³ hopper. The hauler brings up to 2 m³ (3.2 t) into the same stockpile used by Earthworks. Put both on repeat to build a soil reserve. The bin and both vehicles count against the soil balance.
- **UT-01.** Seal a 1.2 kg ice pallet first to include the service truck. It collects at Hab 01, exchanges at North for four construction kits, then unloads at home. The truck, rovers and Kite share the same export and depot inventories.
- **Recover a delay.** Check for an empty hopper, a queue or a stopped loader. Service bay can isolate and restore loading or charging. Stopped trucks can be recovered for one kit with their cargo. Use Hold convoy to pause automatic surface runs, then Resume convoy. The 8 kW service charger handles one pack at 90% efficiency and yields to the colony reserve. Vehicle motion uses real seconds at 1×, electrical drive duty uses ten seconds per play second, and grid charging uses the existing 60× plant time. Pack exchange is modeled remotely.
- **Use the rest of the fleet.** Choose Rovers for CLV-1 or the Cruiser. In Auto freight, send the deployed rover on a whole exchange and use Resume haul after a manual takeover. Assign bores in Dispatch, prepare jobs in Earthworks or Quarry, or link to an ORBIT worker. Grader and crawler jobs use their existing tools. The bank excavator and ice cutter work in place. The mill tipper runs on a 14 m lane. Kite accepts horizontal trim during coast using an 8 m/s allowance, with automatic launch and landing guidance.

The four North machines use simplified contact, slope, load and braking models. The route controller steers around fixed obstructions and nearby traffic. A badly obstructed lane can still need manual recovery. Manual truck shifts restore on hold. Automatic orders, transfers and cargo persist in the original v2 save slots.

## Civil Engineering · 1.6

**First dig.** Choose **Open colony** or resume a shift after the crew has landed. Press **Z** → **Excavate** → **Dispatch grader**. The default pin gives a 6 m radius cut with a 90 cm central depth. Open **Z** again and queue **Shield**. Close the panel to run time. Follow GR-01 from Orders and press **C** to switch between the exterior and the tool camera. **0** returns home. You can drive, work in the plant or walk the site while the machine works.

- **Give orders.** Survey from the map or place the pin at your boots. Up to four orders share a projected balance of soil and kits. Hold and resume the line, or cancel from the back. Unstarted orders return their kits. A cancelled cut stays in the world. Resurvey to finish a partially built site.
- **Move soil.** Raise uses the spoil bank. Overlap fills, cut into a slope, or reclaim a mound. On foot outside, face clear ground and press **X** to collect 20 L. Face another spot and press **X** again to empty the bag. A scoop moves a single survey vertex 2 cm. Built areas and active jobs are protected.
- **Open a haul road.** Spend two kits. Choose South arc, North bypass or Direct, tap to reposition interior bends and choose a 6, 8 or 10 m strip. Compare cut and fill against the proposed profile. When the grader finishes, choose **Orders → Time loaded run**. This replays a simulated 40 kg Cruiser return over the same alignment with and without grading. Try a live delivery under **Economy** with either rover. Orders lets you switch between completed roads.
- **Build on the surface.** Prepare a foundation and install solar, storage or water equipment from Orders within 53 m of Hab 01. Preparing the Kite apron costs one kit and replaces two temporary support kits. The east berm uses 33.48 m³ on untouched ground. It reduces modeled habitat heating demand by 600 W.
- **Read a stoppage.** GR-01 runs on a 6 kWh pack. Exchange charging draws up to 10 kW at 92% efficiency and yields to life support and factory loads. Allow daylight, restore the relay, or pause competing equipment. The estimate excludes transfers and charging stops. Use **G** to check grid headroom.

The terrain uses a one-metre grid with edits up to 2 m above or below the initial surface. Soil accounting uses integer bank litres at an assumed 1.6 t/m³. Compaction changes support and rolling resistance. It does not change bulk volume. The regional soil bank and pack delivery abstract local haulage. There are no underground voids or particle-scale soil mechanics. The berm is a directional screen with an assumed thermal benefit. Radiation dose is outside the model.

## Lunar Economy · 1.1–1.5

**First run.** Choose Open colony or resume any staffed settlement. Press **U** for Economy. Select **Seal one pallet**, let the cold press run for about 67 seconds at full power, then return to Economy. Pick **Foundry → Rover** at the Hab 01 apron. At the depot exchange your ice, drive home and unload. The two incoming ingots can become a frame and a servo. Existing press orders can keep packing. The Log tracks five optional economic milestones alongside the original goals.

### North Depot · 1.1

- The assisted course visits the receiving bay at 135 E, 133 N. Stop within 13 m of the bay, then within 20 m of the home apron. Either rover has one dedicated manifest slot. Field samples, an ingot, an active expedition or a crew EVA can block dispatch.
- A bundle costs one sealed 1.2 kg ice pallet. Reserve four construction kits, two emergency packs or two 20 kg ingots. A surface booking holds one pallet until exchange. Cancel before exchange to release it. Towing after exchange returns the incoming cargo to its rack and leaves the ice at the depot.
- Both routes draw from the same three racks, each with three slots. With routine refills on, every 300 simulation seconds a supply run adds one bundle to the least stocked rack, rotating ties. After the first Earth order, use Give to North to replenish exchange stock. Automatic flights wait for stock and use the current manifest. Air and road bookings cannot spend the same pallet.
- The surveyed landing pads are 164 m apart horizontally. Kite keeps its 68 s cycle and 9 kg burn allowance. A 28 s powered and ballistic transfer, 12 s crane turn and 28 s return use the actual pad elevations. The elapsed time and original manifest in a saved 1.0 flight carry over. A missing depot initializes once.

### Logistics Network · 1.2

Build the warehouse in Logistics for three kits. Storage rises from 16.2 to 32.4 kg. Crawler reservations and condensate recovery share that limit. A two-kit water main melts up to 25 g per simulation second into a 6 L tank at 1.5 kW. Choose Supply to pump via an online purifier at up to 40 mL/s and 0.4 kW, Fill only to hold the reserve, or Hold to stop. Protect 0, 1.2 or 9 kg from melting. The press and refinery still share the ice.

The elevated conveyor costs a frame and two kits. It reserves a single unclaimed West cut billet, yields to robot reservations and takes 32 s at 1.2 kW. A servo retrofit halves transit time. Stop or lose power at any point and the cargo stays where it is. Follow it from Logistics. Warehouse, elevated span and water line use fixed surveyed routes.

### Robotic Workforce · 1.3

Under **Dispatch → Workers → Expand** add two more ORBIT workers. Each uses a servo kit or one frame plus two kits. Their 2.2 kWh packs start empty. Set direct jobs or prioritize repairs, ingots and construction supplies within All areas, West cut or Argo. Service sets a 60%, 80% or 100% departure threshold. A route still has to fit the energy budget. Loaded travel wears seals 25% faster. Service after 640 equivalent metres costs one kit and 12 s at 1.2 kW. Automatic service protects the last two kits. Dynamic traffic avoidance is limited.

### The Factory · 1.4

The assembly cell costs a frame and two kits. Choose a single run or repeat. Each 20 kg billet cuts into two 10 kg blanks in 12 s at 5 kW. Two blanks feed a 25 s, 8 kW servo order. One blank makes fasteners for two build kits in 16 s at 4 kW. Build kits also assume landed hardware. The cell cuts missing blanks automatically. Material stays in its active batch when power drops or the next recipe changes. Shared priority alternates access to the last billet with the frame press. Use the production record for spindle energy, work time and total outputs.

### Power Authority · 1.5

Install the East substation for two kits. It contains an empty 8 kWh bank with a 6 kW limit and 94% efficiency each way. The ridge farm supplies 16 kW in sun and 3.2 kW in shadow. The sealed fission module ramps to 12 kW over 40 s. Select the habitat, fuel or storage priority. A dedicated feeder takes electrolysis off the home bus. Check 300 V cable losses, curtailment and actual imports in the energy log. Demand follows the last tick, so a sudden load drop can clip imports. Generators are electrical game models with assumed performance.

For **Split shift**, install Annex 02 and admit four people. Build the refinery and enable Refine. Connect the East substation and ridge farm. Use ridge on the electrolysis tie and select Store first. Keep room for propellant and turn off FC-01 during the test. Deliver at least 4 kWh to each branch in one shadow. A repeatable result is covered by the power tests.

## First Lunar Colony · 1.0

The opening camera shows the original site. First Light starts the guided campaign. Open colony starts a staffed sandbox. When returning, Resume selects the newest autosave and the other mode remains available. Use Saves to open a checkpoint. During play, Log → Saves → Save & exit to title returns to these choices. Existing campaigns and sandboxes keep their separate v2 slots. A named settlement shows its name on return.

### Night watch

1. In Open colony, press **Y** or choose **Night watch** beside the shadow countdown. Night watch unlocks in chapter 6 of the campaign. Install the propellant skid and the FC-01 stack for one frame and two kits each. Choose Refine and leave Shadow and Habitat selected. If the starter frames went into a pad, make another in Factory.
2. Select Crew. Install Annex 02 on either rim for three kits and admit two more people. Close the panel so the transfer can finish. Keep the water station and relay connected. Use the Grid to switch to Shelter if industrial loads are draining storage. View stack follows the machine. K opens its 3D inventory entry under Power.
3. Bring four crew through one full shadow without a life-support interruption or an emergency pack. Supply at least 3 kWh from the stack **or** keep the connected battery at 80% or more throughout the crossing. The stack must be installed for either route. A failed or partial crossing retries at the next dusk.
4. At sunrise, open Night watch, give the colony a name and watch its dedication. The standard stays on the stack. Keep playing, review the last four crossings or rename your colony. The five Log objectives and the original campaign certification are separate.

The FC-01 uses the same propellant tanks as Kite. The skid draws up to 12 kW. Splitting 9 kg of field ice takes 50 kWh and yields 1 kg hydrogen and 8 kg oxygen. The stack converts that batch into 16 kWh net and 9 kg of water, a 32% electrical round trip. Its 6 kW rating and rates are gameplay assumptions. The connected habitat gets product water first. Excess goes to the ice store after crawler reservations. The stack vents any further excess. Refining pauses during discharge.

| Setting | Effect |
| --- | --- |
| Shadow | Supply the shortfall in habitat and relay power during ridge shadow. |
| Backup | Start at 35% battery and stop at 55%, including in sunlight. |
| Off | No discharge. A solar or storage-heavy base can still earn the standard. |
| Habitat | Keep 4.5 kg of gas on site. Manual and repeating flights require 13.5 kg before launch. |
| Shared | The first consumer to need gas can drain the tanks. |
| Kite | Keep 9 kg in reserve for a flight. Only surplus is available to the stack. |

Auto graphics limits initial render resolution on high-density touch displays. Full still uses the higher pixel budget. Two-finger drags pan the drone while pinching changes range. Reduced motion disables title drift and dedication movement.

## Motor pool and Field Guide · 0.9.1

For a quick drive, choose **Open colony → Motor pool → Drive CLV-1**. The campaign unlocks the same menu after the crew lands. Press **J** or use **Map → Motor pool**. Park within 20 m of the Hab 01 cargo apron with no payload, EVA job or active expedition before changing vehicles. Switching puts the selected rover at its reserved berth. **Inspect rover** opens its full model. From either vehicle in **3D inventory**, choose **Motor pool** to go back.

- **CLV-1** is an open, four-wheel scout. Drive up to 10 km/h, watch the independent suspension move over rough ground and press **C** twice to read the dashboard from the driver’s seat. **F** toggles the shared pair of forward work lamps.
- **Lunar Cruiser** has six wheels and a pressurized cabin. Its higher speed is useful on longer trips. Both use the same field routes and 2.7 kg sample limit. The selected vehicle, lamp state and trip distance live in the shift. Loading an older save selects the Cruiser. Driving resumes in Chase view.
- Open **?** for the Field Guide. Choose a topic in the selector. Use the arrow keys within the topic list. **K** opens 30 inspectable systems during play. Press **P** to pause while you read.

## Open colony and the new controls

Select **Open colony** alongside Start harvester, on the continue screen or in Help. It comes with a working life-support line, two crew, two bores, 10.2 kg of ice and two landed frames. Those supplies can demonstrate a first launch without a new quarry run. Continue an older shift to use the same features after the crew lands. The five optional milestones in Log (L) are independent of campaign certification.

- Press **T** to open Dispatch. Assign an ORBIT worker to unload Argo, recover a cell, perform a survey task, patrol disconnected cables and hoses, or carry ingots. Follow the worker in the field. Jobs reserve their cargo. A recall lets an in-progress delivery finish. Each 2.2 kWh worker has its own 1.6 kW berth with 90% charge efficiency. A shadow or low station reserve may hold charging. The two packs start full.
- Under **Freight**, try Kepler Flats and Beacon Rise for simultaneous trips. The campaign requires one manual load delivered to the apron first. Each departure reserves 2.7 kg in the 16.2 kg starter store. A smaller return load frees space. Excess manual cargo stays in the Cruiser. Choose all hours or daylight departures, the 1.2 kg minimum or a full load. Tap Edit route and select a clear point on the same side of the map. Changes apply at the apron. A relay outage holds vehicles in place.
- **Settlement** opens the annex placement tool. Install for three kits. Enter by walking up the ramp or use Enter in Dispatch. Watch the crew boards change when the second watch arrives. The transfer checks for sunlight, 7 kWh, 2.5 L water, 780 g oxygen, at least 90% integrity and working water and relay connections at both ends. Try adding western solar before running the extra crew, electrolysis and the cold press together.
- For **Factory**, pick Alloy in Quarry (Q). A 42 second, 14 kW separation step produces two 20 kg ingots and 120 kg of tailings per 160 kg batch. Complete the return leg to unlock repeat. Assign a worker to Haul ingots or park at the mill and carry one to the workshop in the Cruiser. Start the frame press. Each 20 kg frame takes 30 seconds at 8 kW. The original kit printer uses landed hardware and makes a separate resource.
- In **Spaceport**, build the skid and pad for one frame and two kits each. Turn on Refine. Run the cold press in Factory with Limit to one pallet to protect fuel stock. Each 9 kg of water takes 50 kWh at the skid, yielding 1 kg hydrogen and 8 kg oxygen. A full 12 kW cycle takes 250 play seconds. Each flight spends one sealed 1.2 kg pallet and 9 kg of propellant at departure. A round trip takes 68 seconds at 1×. Choose four kits, two emergency packs or two ingots. Repeat keeps that manifest active until canceled. A flight already in progress returns once. The outpost record counts all sealed pallets while the port shows stock still available.
- **K** opens the interactive 3D inventory. Filter by system, drag to orbit, scroll or pinch to zoom, and follow the link to the next machine. **V** swaps Boots and Overview. In Photo mode, Page Up and Page Down change drone altitude. **C** switches between helmet and third person outdoors. Hold Shift to run or push the thumbstick through its outer zone. Space jumps. The interior keeps helmet view. On the Cruiser, C cycles chase, hood and cabin. F toggles work lamps. **0** frames the base in Overview.

ORBIT, Annex 02 and Kite are original gameplay designs with assumed performance. The worker controllers use energy budgeting and grid-based navigation. Plant time is compressed. Kite uses an idealized 164 m surface hop, 1.62 m/s² ballistic coast and powered end segments. Cargo changes hands at North Depot. These models are for gameplay and are not flight-qualified hardware data.

## Earlier campaign · Shifts begun before 2.3

1. Start the harvester, build the conveyor, lay the oxygen pipe and select a power kit. Balanced is forgiving. Sprint is fast and inefficient. Take an optional spare cell to the plant on foot before completing the opening.
2. The completed opening retains all buffer inventory. Place a battery and water station. Drag the preview on level ground or use Suggest. R rotates the preview. After storing 5.5 kWh, visit the airlock or authorize crew descent remotely.
3. Watch Argo 02 touch down. The plant keeps running during descent. Crew consumption starts after landing. Build a survey relay. Open Grid to set load priority. Add solar on western ground or more storage before the long shadows. Two reserve packs offer emergency support. A blackout can send the crew back to Argo until conditions recover.
4. Drive manually or select a course on Map. Within 12 metres of a beacon, align the radar with the tallest echo three times. Drill a surveyed field, collect at least 0.45 kg at the beacon and unload at the south apron.
5. Automate the route and start the cold press. Survey the other fields while cargo comes in. The map tracks or reassigns the crawler. A new route begins after unloading. Use Grid to manage the workshop. Use Log for three extra walking jobs.
6. Complete three shadows, at least one uninterrupted. Survey three sites, accept two automated deliveries and seal three 1.2 kg pallets. Restore 75% oxygen, 2 L water and 90% integrity. Transmit the record for permanent occupation. The station stays playable.

The optional Shadow Run remains a separate timed challenge. An efficient scripted shift reaches certification after about 19 minutes of uninterrupted 1× gameplay plus control and decision time. A heavily overloaded test needed about 31 minutes. Operations continue while you plan and place equipment. Assisted driving, free movement and acceleration change real elapsed time.

## Construction and repairs

Choose Install for automatic hookups or Wire by hand to lower the module and route each line. Tap the ground in order from the port to the mast or habitat. Drag a new stake before release to refine it. The reel has room for up to five stakes. Press Z to undo one or Straight to remove all bends. Latch power and, for a purifier, seal its hose. Cancel discards the route draft and leaves the module in place. Build → Reclaim refunds the kits on removable units.

N opens Lines. Inspect a unit to change one line, disconnect, undo the latest edit or reconnect remotely. For the seal check, disconnect a water hose and choose Walk to port. Finish any other EVA first. Walk toward the red marker and press E within 3.25 m. The first on-foot hose repair releases one spare kit. The station runs while you walk.

Power comes from a common bus at the east mast. The water return terminates at Hab 01. Each radial line is independent. Plan length excludes drops and service slack, with 12 m of extra reel for power and 8 m for hoses. Stakes guide the line over the terrain. There is no automatic collision avoidance, voltage drop or hydraulic pressure calculation. Extra purifiers share the upstream ice processor and provide backup. Remote bores retain independent power. Older v2 saves restore with direct lines.

## Beyond the Ridge

After touchdown, commission a survey relay and park the Cruiser within 20 m of the south apron. Unload any ice and finish active suit work. Open Map → Explore for the optional Faraday expedition. The crawler and plant continue operating, so check Grid before setting off.

- Take the direct course for a 65 Wh surface log worth three build kits, or visit Sun Gate to change packs before heading for the 200 Wh archive. Returning the archive permanently increases ice recovery by 25% at all three bores. Only one record can be filed per shift.
- Press C twice from chase to sit in the driving station. F toggles the work lamps. The camera and lights also have buttons by the radar. Steering takes over a plotted course. The instrument cartridge starts at 320 Wh and loses 0.92 Wh per metre plus 0.75 Wh per metre of ascent. This is a game balance model for the instruments. The traction bus stays independent, so a depleted pack still allows a return to the rack.
- Park within 13 m of the dish. Step down, walk to the marked console and align bearing and elevation for at least 90% combined signal. Choose a recording, return within 19 m of the apron, stop and file the report. The recorder retains data without instrument power. Map → Resume reopens the expedition brief. Recovery or cancellation before filing abandons the recording.
- I toggles live frame times. The monitor samples real frame intervals separately from the game tick cap. A useful repeatable check starts at Sun Gate with the crawler assigned to Kepler. Wait for ridge shadow, enable the lamps, select the cabin, drive to Faraday and note the HUD timing before stopping.

## Heavy Industry

After landing, power the survey relay and press Q or click Quarry. Keep the Cruiser clear of the work zone west of base. Take control follows the machines. Drag to orbit, scroll to inspect or press V to walk nearby. Q returns to the control panel and 0 takes you home. Once commissioned, the cut remains available for the shift.

Press E or click the highlighted command to start each operation. Two 80 kg passes fill the tipper. Haul it 14 m to the mill, tip, choose a product and return empty. During a stroke the same button holds or resumes work. After the first round trip, select Q → Automate. Exit the panel to resume time. Stop repeat lets the current operation finish. Change products for the next uncommitted batch. The cut closes after eight loads.

| Product per 160 kg | Full round trip at 1× | Energy | Benefit |
| --- | ---: | ---: | --- |
| Thermal skirt | 52 s | 4.08 kWh | Saves 400 W continuously, up to three layers |
| Footings | 56 s | 5.42 kWh | Two construction kits using landed hardware |

These are uninterrupted times at full power without input delays. Life support, communications and existing workshop loads take priority. Balanced pauses in shadow. At or below 25% battery the cut waits for 10 kW of spare generation. The relay, material reservations, active stroke, repeat setting, energy and output persist with your shift. Earlier saves start without a quarry. To resume a saved job open Q and track the hauler.

The arm uses inverse kinematics, the wheels sample ground height and the discharge follows lunar gravity. The haul lane and operating speeds are prescribed. Power represents plant energy over the accelerated shift. Soil, process yields and insulation savings are gameplay approximations. There is no soil deformation, granular contact solver or separate delivery leg from the mill to Hab 01.

## Controls

In Boots, click open ground to look and press Tab to switch between Looking and Pointing. Press V for Overview or to get back on foot. Wheel or pinch zooms within the current view. WASD, arrows or touch drive and walk. Space jumps on foot and brakes in either rover. Shift runs. C cycles chase, hood and cabin. F switches work lamps. R enters or exits the active rover when the crew is on the ground. E activates the current action. B builds, N inspects lines, G controls power, M opens the field map, L opens the log. H hides the HUD, P pauses, 0 returns to the base, 1–4 inspect. Help includes graphics presets, a live frame-time display and a separate 36-second flyby test with production continuing unless paused. The sound button enables synthesized suit, machine, rover and landing effects.

## State and model limits

First Light uses sim.js. After the regular opening reaches its oxygen target, occupation.js takes over. The original timed mode stays isolated. One play second advances 60 one-second plant ticks at 1×. Each pair of crew consumes 1.17 g of oxygen and 3.25 mL of water per play second. Each 45 g load of recovered water can become 40 g oxygen and 5 g hydrogen exported from the model, or go to the purifier. Energy accumulates in kWh from actual dispatched kW. Storage and supply are capped. The three authored field grades and ridge light windows are gameplay scenarios. They are not lunar forecasts. The remote bores have their own power. Their recovered ice feeds a separate export line. Workshop parts assume an ample landed stock of frames. The crawlers take planned routes via the apron and share the survey relay. The Cruiser uses its own obstacle-aware route planner and local terrain following. Collision proxies, daylight, oxygen bank, crew shelter, signaling, mining and landing are simplified.

Use **Missions → Saves → Protected originals** to open a v2 or v3 shift. Established bases load as free-play copies. A shift before First Breath resumes the introduction. Loading a copy replaces the corresponding active autosave, so save your current shift manually first. The original v2 and v3 slots stay untouched. New saves use browser localStorage under selene.occupation.v4 with campaign slots auto, manual and air plus free and freeManual for Open colony. The air slot is the first-breath checkpoint. No progress while closed, no cross-device sync. New builds must preserve saves and initialize additions for older snapshots. Cleared site data, private browsing or a different URL may lose access. The graphics test is device-specific. Headless Node test timing is not a frame rate.

### Assets

- The CLV-1 runtime model is derived from the CLV-1 Polar engineering study. Its four steering knuckles, spinning wire wheels, independent arms and seated driver share the original geometry. Speed follows the study’s level-ground target. Both vehicles use the game’s terrain sampler, controller and conservative route clearance. Soil dynamics, joint loads and battery range from the engineering study are outside this model. The two Motor pool photos were rendered with the game engine.

- Rover and astronaut geometry adapted from the owner's Lunar-Cruiser-II-HERO.glb. The binary crew bundle contains quantized subset geometry, materials, occlusion, and suit joint hierarchy, not a live vehicle simulation.
- Lunar terrain uses a procedural height field with precomputed slope lighting and rover tread depressions. Surface textures are from Poly Haven Moon 01 and Moon Rock 05 (CC0), https://polyhaven.com/a/moon_01 and https://polyhaven.com/a/moon_rock_05 .
- Earth image adapted from the Apollo 17 crew photograph, NASA AS17-148-22727 https://commons.wikimedia.org/wiki/File:The_Earth_seen_from_Apollo_17.jpg . Planet scale and phase art-directed.
- Three.js r169, MIT, and Space Grotesk, OFL. Notices in dist/three-license.txt and dist/font.txt.
- The other assets are constructed at runtime. The .ao buffers are per-vertex occlusion for each corresponding hero facility, in mesh traversal order. Rebake when changing mesh topology or remove the corresponding lighting call.

### Optional offline asset tools

The included baked game files are sufficient to run the entire mission. Run these optional regeneration tools from the game directory. Use Python with numpy, scipy, Pillow and embreex. For the model bake, Node also needs @napi-rs/canvas. Run node baking/bake.mjs then python baking/bake.py for facility shading on Linux. Run python baking/terrain.py for ground.bin and soil.jpg. The optional python baking/pack.py /path/to/Lunar-Cruiser-II-HERO.glb expects the original external art asset. Its node indices are specific to that edition.

Repacking the optional CLV-1 source requires the original study archive. Run `python baking/pack-clv.py /path/to/CLV-1_Engineering.zip` with NumPy and SciPy installed. The game loads the included `dist/clv.bin`.

### Capture a film

The optional [headless cinema tools](cinema/README.md) render a 49-second sequence with original stereo effects. The tools run separately from the playable build.
