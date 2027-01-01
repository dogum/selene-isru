import {displayKey,movementKeys} from './controls-profile.js'
import {icon} from './icons.js'
import {chapters as story} from './campaign.js'

// Keep every control mounted while reading. The simulator owns their handlers,
// and switching chapters never recreates the benchmark or save buttons.
function overview(s,title=false){
 if(title)return `<div class="fg-orbit"><div class="fg-kicker">First Lunar Colony</div><h2>Where to begin</h2></div>
 <p>Choose <b>Start my colony</b> to fly down. On the surface, walk up to any cargo ship and use <kbd>E</kbd> to inspect the hold. <kbd>M</kbd> opens the manifest. The radio offers help with air, water, food and sleep.</p>
 <p>After your first night, <kbd>G</kbd> shows the road to orbit. Use <kbd>9</kbd> to buy equipment or sell surplus.</p>
 <h3>Prefer to build freely?</h3>
 <p>Visit Meridian to try a complete colony. The two bare sites start with free construction. Earlier campaigns and Open colony are under Saves.</p>
 <div class="fg-actions"><button data-do="saves">${icon('log')}Saves</button><button id="restart" hidden>Restart</button><button id="hard">Shadow Run</button></div>
 <p class="fg-note">Back to title returns to your choice of shift. Campaign and Open colony have separate local saves. Shadow Run is a timed challenge that uses the campaign slot.</p>`

 if(s.o?.growth)return `<div class="fg-orbit"><div class="fg-kicker">First landing · 3.3</div><h2>The long night</h2></div>
 <p>Open Technology with <kbd>G</kbd>. Blue is earned. Gold marks work you can take on. Pick any project to see what it needs and what you can make with it.</p>
 <h3>Will the crew stay warm?</h3>
 <p>Press <kbd>Y</kbd> to read the calendar. Reserve stored power for vital loads, close a breaker to share batteries or charge a hot-water loop. A cold pump needs time to thaw. Insulate it or give its heater vital power.</p>
 <p>In Storms &amp; dust, bury a shelter or reserve a capsule. Tern holds until the storm clears. Clean the panels after landings or seal the apron. In Service, repair drives by hand or fit a controller. The calendar also sets difficulty.</p>
 <h3>What can I afford?</h3>
 <p>Use the cases and 55 freight credits you brought down. Book kits and ice on <kbd>9</kbd>. A workshop makes more kits from power alone. A drill and smelter earn you oxygen, slag and metal to sell. With empty stores, send a one-minute spectrum from Call Earth.</p>
 <h3>Who brings the goods?</h3>
 <p>Build takes cases or parts straight from the rack. Use Cargo & vehicles to send landed stock to machine inlets. For local goods, choose Carry at the source or send ORBIT. Run belts for regular loads. Pause an outlet if you need the next batch in the same machine.</p>
 <h3>Why keep a big crew?</h3>
 <p>New hands come with scarce skills. Keep air and water flowing to the homes, feed greenhouses with meltwater and provide powered bunks. A full watch can sleep in shifts.</p>
 <h3>How far to orbit?</h3>
 <p>Start making fuel as soon as you can. A 110 kg Scout needs about 51 minutes on one continuously fed refinery. Kite also needs 9 kg of fuel and 1.2 kg of ice. The tender collects finished goods. Your own lab must qualify an engine and your assembly cell must stack a stage.</p>
 <div class="fg-actions"><button data-do="grow">Technology</button><button data-do="market.tab.supplies">Call Earth</button><button data-do="saves">Saves</button><button id="restart" hidden>Restart</button><button id="hard" hidden>Shadow Run</button></div>`
 const chapter=story[s.story?.chapter-1]
 const mode=chapter?.title||(s.sandbox?'Open colony':s.hard?'Shadow Run':'First Light')
 const percent=(x,y)=>Math.min(100,Math.round(100*x/y))+'%'
 return `<div class="fg-orbit">
  <div class="fg-kicker">Current shift</div>
  <h2>${mode}</h2>
  <div class="fg-stats">
   <span>${icon('o2')}O₂ ${percent(s.oxygen,s.target)}</span>
   <span>${icon('battery')}Battery ${percent(s.battery,s.cap)}</span>
   <span>${icon('helmet')}${s.o?.crew||0} crew</span>
  </div>
 </div>
 <p>${chapter?'Follow the gold marker. Stand at the coupling or control face and press <kbd>E</kbd> or use the highlighted action. The marker wins when two machines overlap.':s.sandbox?'Your outpost is staffed. Use <kbd>O</kbd> for Fleet. Open Dispatch with <kbd>T</kbd> to assign a worker or send a crawler to the ice fields.':s.hard?'Make 1,040 g of oxygen in 110 seconds. Choose First Light below for the full campaign.':s.o?'Use the Log <kbd>L</kbd> to check your next objective. You can keep building after the station earns its permanent certification.':'Start the harvester, then follow the gold prompts to make air for your first crew. '} The base keeps running here. Press <kbd>P</kbd> to pause.</p>
 <div class="fg-actions"><button data-do="saves">${icon('log')}Saves</button><button id="restart">${icon('refresh')}Restart</button></div>
 <h3>Play your way</h3>
 <p>First Light starts with one handful of ice and aims for orbit. Open colony starts with a staffed base and every system available. Shadow Run is a 110-second oxygen challenge.</p>
 <div class="fg-actions">
  <button data-do="free">${s.sandbox?'Resume colony':'Open colony'}</button>
  <button data-do="new">New shift</button>
  <button id="hard">${s.hard?'First Light':'Shadow Run'}</button>
 </div>
 <p class="fg-note">Campaign and Open colony have separate saves in this browser. Save manually before restarting or changing scenarios.</p>`
}

const building=`
  <h3>Build where you stand</h3>
  <p>Open the bar with <kbd>B</kbd>. Choose a category and a machine. Walk the ghost into position in Boots, or point at the ground in Overview. <kbd>R</kbd> rotates it and <kbd>X</kbd> toggles the grid. Click or press <kbd>E</kbd> to place. The same plan stays in your hand.</p>
  <p>In Overview, hold Shift and drag a row. Release to build every clear spot. Obstructions leave gaps in the row. <kbd>Q</kbd> copies a machine. <kbd>Delete</kbd> selects removal for a full refund. <kbd>U</kbd> undoes the latest order, including a whole row.</p>
  <p>Want a suggestion? Press <kbd>Y</kbd> to find a clear patch. In Boots, follow the site marker. If the ground is rough and a grader is available, <kbd>G</kbd> sends it to level the site. Close the bar with <kbd>B</kbd>.</p>`

const camera=n=>`
  <h3>Work in the world</h3>
  <p>In Boots, aim at equipment and press <kbd>E</kbd>. In Overview, select the machine or its label. Read the cause on the card and use its controls. Details shows live readings. Select an alert to find its source.</p>
  ${n>=7?'<p>Build covers construction and the quarry. Map covers districts, exploration and vehicles. Colony covers power, lines, dispatch, economy, night watch and supplies. Missions holds the log, sorties and saves.</p>':'<p>The gold marker follows the next job. Open the card on that object to use it. Select an alert to find a fault.</p>'}
  <h3>Boots</h3>
  <p>At a gold marker, <kbd>E</kbd> and <kbd>Enter</kbd> both do the marked job. Away from it, Enter locates the job after First Light. E opens the machine in sight or uses the first order on an open card.</p>
  <p>Click open ground or press <kbd>Tab</kbd> to look with the mouse. Press <kbd>Tab</kbd> again to point. Click a machine or drag to turn. Cards and panels borrow the pointer. Close them to return. Esc closes the active tool or opens a pause menu with Save, Settings and Back to title. Settings lets you swap keys, check controller buttons, enlarge text or reduce motion. On touch, drag to look. Scroll or pinch between helmet, shoulder and a wide view of your work. <kbd>C</kbd> toggles helmet.</p>
  <p>Move with <kbd>WASD</kbd>, arrows or the stick. Hold <kbd>Shift</kbd> or push the stick to its edge to run. Jump with <kbd>Space</kbd>. Takeoff speed carries you through the arc.</p>
  <h3>Overview</h3>
  <p><kbd>V</kbd> lifts straight up. North stays at the top. Drag or use WASD to pan, Shift to pan faster. Scroll at a machine to zoom there. Click open ground to send your astronaut. Press V again to return and move to take over. The helmet marker in the side controls finds you. <kbd>0</kbd> frames the base.</p>
  ${n>=2?building:''}
  <h3>Photo</h3>
  <p>Select Photo for the free drone and Flyby. Drag to orbit, right-drag to pan, fly with WASD and use Page Up or Page Down for altitude. Return restores your working view.</p>
  ${n>=3?`<h3>${n>=7?'Cruiser and CLV-1':'Lunar Cruiser'}</h3>
  <p>${n>=7?'Park at Hab 01 and open Motor pool <kbd>J</kbd> to swap the Lunar Cruiser and CLV-1. ':''}Press <kbd>R</kbd> to enter or exit. Steer with <kbd>WASD</kbd>, arrows or touch. <kbd>Space</kbd> brakes. <kbd>V</kbd> parks and lifts you to Overview.</p>
  <p>Press <kbd>C</kbd> for Chase, Hood or the driving position. <kbd>F</kbd> toggles lamps.</p>`:''}
  <p class="fg-note"><kbd>E</kbd> Inspect or use &nbsp; <kbd>P</kbd> Pause &nbsp; <kbd>H</kbd> Hide controls &nbsp; <kbd>K</kbd> 3D inventory</p>`

const chapters=[
 ['home','Shifts & saves',overview],
 ['drone','Camera & controls',camera(7)],
 ['supply','Resupply',`
  <h3>Think one flight ahead</h3>
  <p>After landing, press <kbd>9</kbd> or choose Resupply under Colony. Try two alloy ingots for the workshop. A request starts a schedule with 38 seconds to the first cutoff. The launch countdown continues while you plan. Choose Track Tern for a 4× approach that returns to normal speed for landing.</p>
  <h3>Time the request</h3>
  <p>Allow 14 seconds for preparation after radio contact, 84 for flight and 12 for unloading. The transit clock compresses 84 hours into 84 seconds. Miss a launch and the next one leaves 180 seconds later. Reorder requests before cutoff. Late supplies still arrive.</p>
  <p>Each mission carries 80 kg across two bays. Deliver a pallet of ice to North through a normal exchange and a third bay opens, up to 104 kg. Up to six pods may be en route or stored at once.</p>
  <h3>Finish the delivery</h3>
  <p>Use Shipments to change pickup or drive the rover yourself. Automatic routes wait for free vehicles and a working relay. Kite uses 9 kg of propellant. North stores the cargo until collection. The colony can use it only after unloading at home.</p>
  <p>Check Standing orders for demand, local options and reserve targets. Count on a buffer for grid holds and traffic. Direct resupply replaces routine depot refills. Give a pod to North for the exchange rack, or restore routine refills once all jobs and rules are clear.</p>`],
 ['fleet','Fleet operations',`
  <h3>Take a shift on South arc</h3>
  <p>Open Fleet with <kbd>O</kbd> after crew landing. Select a machine and Take controls or Dispatch. Follow watches an existing job. From outside, walk close to a stopped vehicle and press <kbd>E</kbd>. Select Exit to dismount or use <kbd>V</kbd> for Overview or return home with <kbd>0</kbd>.</p>
  <p>Use <kbd>WASD</kbd> for throttle and steering, Space for brakes, <kbd>E</kbd> at a bay and <kbd>R</kbd> for handoff. Steering also takes control while following. Cycle chase, cab and tool views with <kbd>C</kbd>. Toggle lights with <kbd>F</kbd>. Watch your stopping distance on descents.</p>
  <h3>Choose the work</h3>
  <p>Dispatch convoy starts a North run. EX-01 excavates 400 L per bucket. AH-01 hauls up to 2 m³ to the Earthworks bank. WT-01 brings water for heat storage. A sealed pallet lets UT-01 join for four kits. Select Repeat to keep one route running. Trucks use the road selected at departure.</p>
  <p>Stop a line in Service bay to inspect its queue. If a pack is low, check charger status and grid reserve. A stopped truck can be recovered for one kit with cargo intact. Operators returning to a saved shift resume a manual truck from Hold.</p>
  <h3>Work the original machines</h3>
  <p>Scroll the roster for crawlers, grader, bank excavator, tipper and ice harvester. Their work uses the original plant inventories. Some tools follow a fixed lane or remain anchored. Link to ORBIT to walk a worker and hold E for work assist. Rovers can carry a contract both ways from Auto freight. Kite accepts horizontal trim in flight while guidance manages vertical thrust.</p>`],
 ['grade','Earthworks',`
  <h3>Put GR-01 to work</h3>
  <p>Choose Open colony or land the first crew. Press <kbd>Z</kbd>. Select Excavate and dispatch the six-wheel grader. The default borrow pit supplies enough soil for the east shield. Press <kbd>Z</kbd> again to queue Shield. You can stack up to four jobs.</p>
  <p>Follow the grader from Orders and use <kbd>C</kbd> for its tool camera. It exchanges a depleted 6 kWh pack through a 10 kW charging service. In Balanced, that service waits out shadows. The grader needs a working relay.</p>
  <h3>Draw a haul road</h3>
  <p>Choose a corridor, then tap the map to move the nearest interior bend. Amber marks cuts and blue marks fills. The road balances its own soil. Its clock excludes recharging and travel to site. Open Orders to time a loaded Cruiser on the original and graded surfaces, then try a North Depot delivery.</p>
  <h3>Build with the soil</h3>
  <p>Raise reuses excavated soil. A certified foundation lets utilities reach 53 m from home. The Kite apron saves two construction kits. A berm screens the east wall and reduces the habitat heating load. Work already cut stays in place if you cancel.</p>
  <p>Walk outside and face open ground. Press <kbd>X</kbd> to scoop 20 L and <kbd>X</kbd> again to deposit it. Avoid structures, roads and active work zones. One metre survey cells resolve the surface. Volumes use a fixed bulk density of 1.6 tonnes per cubic metre.</p>`],
 ['o2','First Light',`
  <p>Fill Hab 01’s oxygen bank before the crew arrives. In First Light a late finish moves the landing to the next window. Shadow Run ends at 110 seconds.</p>
  <h3>1 &nbsp; Extract the ice</h3>
  <p>Start the harvester. Build the conveyor to carry ice to the oxygen plant. The wheel stops automatically when the hopper fills.</p>
  <h3>2 &nbsp; Deliver the oxygen</h3>
  <p>Lay the pipe to the habitat. Choose an extra solar array for more output in sunlight or a battery for immediate power.</p>
  <h3>3 &nbsp; Cross the shadow</h3>
  <p>Switch to Eco to save charge before the ridge shades your panels. Sprint uses more energy to fill the tank faster. When the pack runs out, production slows until sunrise. You can fetch a spare cell from the Cruiser and carry it to the plant on foot.</p>
  <p class="fg-note">At 1×, a second advances the plant by one minute. A 45 g load of water gives 40 g of oxygen and 5 g of hydrogen.</p>`],
 ['bolt','Landing & power',`
  <p>When the oxygen bank fills, open Build <kbd>B</kbd>. Place a battery and a purifier. Aim at level ground or use Suggest. Press <kbd>R</kbd> to rotate.</p>
  <h3>Clear Argo 02</h3>
  <p>Store 5.5 kWh, then visit the airlock or clear the crew to land remotely. Solar wings west of camp stay in the light longer. Add storage before the longer shadows arrive.</p>
  <h3>Set priorities in Grid <kbd>G</kbd></h3>
  <p><b>Shelter</b> builds up charge. <b>Balanced</b> holds industry in shadow. <b>Industry</b> keeps production running at full demand. Use Grid to run the workshop. During a blackout use a reserve pack or wait for sunlight.</p>
  <h3>Permanent occupation</h3>
  <p>Cross three shadows, one without interruption. Survey all three ice fields, receive two automated deliveries and seal three pallets. Reach 75% oxygen, 2 L water and 90% integrity before transmitting your record.</p>
  <p class="fg-note">Open Log <kbd>L</kbd> for progress and three optional airlock sorties.</p>`],
 ['lines','Service lines',`
  <p>A power line supplies each machine. Check the connections before adding more generation. Seal the first water return by hand.</p>
  <h3>Lay a route</h3>
  <p>Tap the ground between marked ports to set up to five stakes. Drag before release to adjust a bend. <kbd>Z</kbd> undoes the last stake. Straight removes every bend. Latch the power cable, then seal the purifier’s water hose.</p>
  <p>Cancel leaves the skid installed. Open Build and select Remove to recover the materials.</p>
  <h3>Wire a machine</h3>
  <p>Choose Cable from Build. Select a power tap, click empty ground for any bends and finish on a second machine. Select a connection to inspect its load and isolate it.</p>
  <h3>Check a seal</h3>
  <p>Open Lines <kbd>N</kbd> to reroute, release or reconnect a line. Disconnect a water hose and select Walk to port. At the hose marker press <kbd>E</kbd> within 3.25 m to reseat the coupling. Your first on-foot repair earns one spare kit.</p>
  <p class="fg-note">Remote latch also restores service. Disconnected batteries keep their charge.</p>`],
 ['ice','The ice fields',`
  <p>Build the survey relay and open Map <kbd>M</kbd>. Pick a beacon. Select Drive or choose a course on the map. Steering takes over from autopilot.</p>
  <h3>Build a district on the live Map</h3>
  <p>Choose an ice field. Dispatch a surveyor or scan in person. Build district sends UT-01 with four kits. Watch the worker raise the array, drill, purifier and tank. The Map keeps the colony running. Select a marker over the terrain to give orders.</p>
  <p>Automate freight sends WT-01 for each 80 L and orders spare kits. Assign service lets the worker change a spent filter. For a stalled plant, check the beacon and the truck hold reason. Reconnect a lost relay in Lines, enable the loaders in Fleet, or send one kit and replace a worn filter. Local batteries recharge after sunrise.</p>
  <h3>Heat Hab 01 through three shadows</h3>
  <p>After the first delivery, choose Start run on the Map. Each warm cassette needs 40 L and 18 seconds at 5 kW. Bank 200 L builds ahead. Hold heat saves power. Crew and plant draws take water first. At dusk, warm cassettes become permanent water shielding and offset heating. A shortfall or life support interruption resets the streak at dawn. Unused stock stays at Hab.</p>
  <h3>Prospect and drill</h3>
  <p>Stop within 12 m of a beacon. Align the radar with the strongest echo three times. Place a bore on the surveyed site and wait for at least 0.45 kg of ice.</p>
  <h3>Bring it home</h3>
  <p>Load up to 2.7 kg in either rover. Unload at the south apron. Your first hand-delivered load unlocks crawler service in the campaign. Excess ice stays aboard if the store is full.</p>
  <h3>Keep the line running</h3>
  <p>Assign a crawler, start the cold press and explore the other fields while the first route runs. Open Dispatch <kbd>T</kbd> → Freight to fine-tune departures.</p>`],
 ['nav','Beyond the Ridge',`
  <p>Power the survey relay. Finish any suit work, unload the rover and park it within 20 m of the south apron. Select Map → Explore. Check Grid before leaving as the base keeps running.</p>
  <h3>Choose a recording</h3>
  <p>Drive straight to Faraday for a surface log worth three kits. For the deep archive, stop at Sun Gate first and swap the instrument pack. Filing the archive raises ice recovery at all bores by 25%.</p>
  <h3>Lock onto the signal</h3>
  <p>Park within 13 m of the dish. Step out and walk to the console. Tune bearing and elevation until the signal reaches 90%. Make your recording, return to Hab 01 and stop within 19 m of the apron to file it.</p>
  <p class="fg-note">File one recording per shift. A depleted instrument pack keeps your data intact. The rover can still drive home.</p>`],
 ['cut','Heavy industry',`
  <p>After touchdown, power the survey relay and move the rover clear of the west cut. Open Quarry <kbd>Q</kbd> and choose Take control.</p>
  <h3>Work the cut</h3>
  <p>Press <kbd>E</kbd> or tap the highlighted action at each step. Scoop two 80 kg loads, haul to the mill and tip. Use the same control to pause or resume a stroke.</p>
  <h3>Choose a product</h3>
  <p><b>Footings</b> yield two construction kits. A <b>Thermal skirt</b> saves 400 W of habitat demand per layer, up to three. <b>Alloy</b> produces two 20 kg ingots for frame production.</p>
  <h3>Repeat a run</h3>
  <p>Return empty to unlock Quarry → Automate. Reopen the controls with <kbd>Q</kbd> during a run. The cut holds eight batches. Life support and the ice line take power first. Balanced pauses work in shadow.</p>`],
 ['dispatch','Automation',`
  <p>Open Dispatch <kbd>T</kbd> after the crew lands. Watch the crew work as you assign jobs.</p>
  <h3>ORBIT workers</h3>
  <p>Under Workers, send a robot on a sortie, unload Argo, patrol service lines or carry ingots. The second worker can take a different job. Each robot routes around structures and finishes its delivery before returning to charge.</p>
  <p>Expand the team to four with a servo or a frame and two kits. Auto shift lets each worker prioritize repairs, alloy or Argo supplies by area. Check dust, departure charge and automatic seal replacement under Service. Each berth draws 1.6 kW from the grid to refill a 2.2 kWh pack. Low reserves or shadow can hold charging.</p>
  <h3>Freight routes</h3>
  <p>Assign bores on opposite sides to run two crawlers at once. Try Kepler Flats and Beacon Rise. Choose daylight departures or all hours, then a minimum of 1.2 kg or a full load. Departures reserve 2.7 kg in the store.</p>
  <p class="fg-note">Hold stops a crawler even on the road. Edit route adds a waypoint on the same side of the map for the next trip.</p>`],
 ['build','Settlement & flight',`
  <p>Open Build <kbd>B</kbd>. Place a crew annex for three kits. Walk up the ramp or select Enter. Prepare for four crew with extra storage and western solar.</p>
  <h3>Trace a bottleneck</h3>
  <p>Start at the consumer. An empty inlet means the supply is late. Follow the belt upstream to the first full outlet. Check its drive and power. Split output to share a supply, merge lines into one receiver or upgrade a busy connection. A faster belt cannot fix a mill with no soil.</p>
  <h3>Press frames</h3>
  <p>Run Alloy in Quarry. Have an ORBIT worker take the ingots to the workshop or haul one in either rover. Start the frame press under Factory. One ingot makes one frame. Open colony includes two starter frames.</p>
  <h3>Build the spaceport</h3>
  <p>Spend two frames and four kits in total for the propellant skid and Kite pad. Turn on Refine. Each flight needs 9 kg of propellant made from water. For a local exchange, also bring a sealed 1.2 kg ice pallet. Earth pickups use no pallet.</p>
  <h3>Send a flight</h3>
  <p>The cold press and skid share an ice store. Choose Limit to one pallet in Factory to protect fuel supplies. Select incoming cargo from North Depot or set a repeating manifest.</p>`],
 ['sun','Night watch',`
  <p>After landing, press <kbd>Y</kbd> or open Grid and choose Night watch. Either start can earn a colony standard. Flight and the five log objectives are optional.</p>
  <h3>Set up the east yard</h3>
  <p>Install a propellant skid and FC-01. The campaign uses a servo and a frame for FC-01. Select Refine. Build a crew annex and admit the second watch before the shadow.</p>
  <h3>Allocate your fuel</h3>
  <p>Shadow supplies the habitat and radio when sunlight falls short. Backup starts at 35% battery and stops at 55%. The stack delivers up to 6 kW. The refinery pauses during discharge. A full 9 kg batch costs 50 kWh to split and returns 16 kWh. Water fills the connected habitat, then the field store. Overflow is vented.</p>
  <p>Habitat holds 4.5 kg back from each launch. Kite keeps 9 kg away from the stack. Shared lets either system drain the tanks.</p>
  <h3>Name your colony</h3>
  <p>Keep four people supplied for an entire shadow with the relay and water station online, without using an emergency pack. Supply 3 kWh from the stack or hold at least 80% battery the entire time. At sunrise, open Night watch to name the colony. The station keeps running after the dedication.</p>`],
 ['trade','North Depot',`
  <p>Open Economy <kbd>U</kbd> after landing. In Open colony, select Seal one pallet. Give the press about 67 seconds at full power. Press <kbd>U</kbd> again and choose your return cargo.</p>
  <h3>By road</h3>
  <p>Park at Hab 01, choose Rover on a manifest and follow the assisted route. Exchange cargo at the beacon, drive home and unload. The return slot is reserved until you unload. Recovery releases the reservation. Exported ice stays at the depot.</p>
  <h3>By air</h3>
  <p>Build both flight units, refine 9 kg of propellant and leave a pallet available. Kite exchanges at the same berth. Each rack holds three bundles. Routine refills add one bundle to the lowest rack every five minutes. When directing Earth freight, use Give to North to replenish a rack. Repeat flights wait if a rack runs dry.</p>`],
 ['lines','Factory lines',`
  <p>Open Build <kbd>B</kbd> and place a warehouse. Its extra 16.2 kg makes room for six full crawler loads. Add a water main to melt ice into a 6 L reserve. Run a pipe to Hab 01. Pause the line to keep water in storage.</p>
  <h3>Alloy to servo</h3>
  <p>On the surveyed sites, automatic routes hug the ground and pass under traffic. The amber dashes are below ground. Give each assembly cell its own job. Set one to Cut blanks and belt it an ingot. Set the next to Wind servos and feed it both blanks. Check the arrows and use <kbd>R</kbd> to choose cargo before connecting.</p>
  <p>The press and cutter compete for ingots. Split the mill output or add a second line. A research lab can take the same blanks. Waste recovery unlocks a use for slag, while the hydrogen loop recovers iron. Both consume two blanks.</p>
  <h3>Make it here</h3>
  <p>Colony → Production shows the last minute. Pick a product, then an ingredient to trace it upstream. An amber number means you used more than you made. Follow the warning to a machine. An empty conveyor can mean the harvester needs help.</p>
  <p>Finish Waste recovery, then Cryogenics. Slag becomes glass or ceramic. Make wire from blanks, seals from plates and ceramic, and controls from glass, wire and ceramic after Local controls. Tern can cover shortages. Bolt two stages to the controls and add 9 kg of fuel. Belt the rocket to a pad for a ground test.</p>
  <p>The lab takes only the materials it needs. After 12 starter reels a belt costs a blank, a pipe costs a plate and a cable costs a wire. For faster transport, fit a servo, then two wire and a control. Use local hardware for buildings by keeping it in a connected store.</p>
  <p>Use Map to find the deeper deposits. Sample within 8 m or survey by relay. Two drills on the same patch share its reserve.</p>`],
 ['bolt','East Ridge',`
  <p>Open Build <kbd>B</kbd>. Place a substation and choose ridge solar or surface fission. Switch the electrolysis tie to the ridge and enable Refine in Spaceport. The substation divides output between Hab 01, fuel production and an 8 kWh battery.</p>
  <h3>Split shift</h3>
  <p>Send 4 kWh to each feeder during the same shadow. For a clean test, charge the ridge bank first, stock field ice, leave room in the propellant tanks and switch the fuel cell off. Use the diagram to compare delivered power with cable losses.</p>`],
 ['frame','Graphics & credits',`
  <p>Choose a graphics mode for this session. Auto adapts detail to the device.</p>
  <div class="fg-actions" role="group" aria-label="Graphics mode"><button id="auto">Auto</button><button id="full">Full detail</button><button id="ultra">Ultra</button><button id="lean">Light</button></div>
  <h3>Frame timing</h3>
  <p>Press <kbd>I</kbd> to see live frame times. The test opens a separate copy of Meridian in deep winter. It crosses the yard, drives through traffic and watches a launch. Keep that tab visible for 36 seconds after warm-up, then copy your results.</p>
  <div class="fg-actions"><button id="live">Toggle live frame times</button><button id="runbench">Run 36-second graphics test</button></div>
  <h3>Credits</h3>
  <p>Three.js · Space Grotesk · Lunar Cruiser II and CLV-1 engineering models · Earth from Apollo 17, NASA · Moon 01 and Moon Rock 05 textures, Poly Haven.</p>`]
]

// The guide follows the player's actual chapter. Future pages never enter
// the DOM, including the small-screen picker and screen reader tab list.
const lessons={
 1:['o2',()=>`
  <h3>Make the first oxygen by hand</h3>
  <p>Walk to the harvester. Cut ice and lift one sample from the tray. Take it to the O₂ plant. Your pack carries 45 g of ice, enough for 40 g of oxygen and 5 g of hydrogen.</p>
  <h3>Keep it flowing</h3>
  <p>Seal the oxygen line at the habitat airlock. Return to the harvester to start the conveyor. It handles the next 23 loads.</p>
  <h3>Keep the lights on</h3>
  <p>Unfold the west array. Pick up the spare battery by the parked vehicle. Plug it into the low socket at the plant and run the pressure test.</p>
  <p class="fg-note">At normal speed, one second advances the plant by one minute. Use a running job’s card for 4× until the next assignment. First crossings, landings and key operations play at 1×.</p>`],
 2:['bolt',s=>`
  <h3>Make room for two</h3>
  <p>Locate finds the machine. Give the order on its card or open Build with <kbd>B</kbd>. Choose your own sites. Stand by the water station’s hose coupling and latch it by hand.</p>
  <p>The reserve target includes the whole first shadow. A battery adds storage. Solar wings in the west keep generating in shadow and lower the target. Charge up, then clear Argo to land at the airlock.</p>
  ${s.o?.crew?`<h3>Hand off the heavy work</h3>
  <p>Walk over to ORBIT-01 and assign the unloading. Every trip brings kits to the workshop. Use them for the solar wings and relay. Workers come home to charge.</p>
  <h3>Cross the shadow</h3>
  <p>Check the habitat battery before dusk. Balanced keeps the crew supplied while the workshop takes a break. The panels come back online at sunrise.</p>`:''}`],
 3:['ice',()=>`
  <h3>Bring home the first load</h3>
  <p>Select a beacon or take the suggested course. Steering takes over from the driving assist. Park within 12 m of the marker. Sweep the radar band onto the tallest echo and lock the return at three depths. Place a bore within 16 m of the surveyed beacon.</p>
  <p>Collect at least 0.45 kg. The Cruiser holds 2.7 kg. Drive back to the south apron and unload.</p>
  <h3>Move a load</h3>
  <p>In Boots, open the source card and choose Carry. Walk to a matching inlet and put it down. To hand off the walk, choose ORBIT at the source, then Send ORBIT here at the destination.</p>
  <h3>Let a crawler take over</h3>
  <p>Dispatch the crawler from the vehicle card. Bring home two automatic loads. After the first, try packing an export pallet while the crawler goes back. It reserves 2.7 kg of space at departure. If the route stalls, check its card, the relay and the ice store.</p>`],
 4:['cut',()=>`
  <h3>Make alloy at West cut</h3>
  <p>Load two 80 kg buckets, haul the soil to the mill, tip and smelt it. Each batch yields two 20 kg ingots. Bring the tipper back empty to put the cut on repeat.</p>
  <p>Prefer your own line? Connect a regolith drill to a smelter, then the smelter to a frame press. Wire each machine. Deliver three ingots by belt and press three frames. Builders can draw from the press or a store on the power network. Survey farther out for richer deposits when the local face thins.</p>
  <h3>Press the first frame</h3>
  <p>Send an ORBIT worker for the first ingot. Start the workshop press. Each frame needs one ingot and 30 seconds at full power. The crew gets power first in shadow.</p>
  <h3>Run the line</h3>
  <p>Choose Belt for solids or Pipe for fluids. Select a machine, click ground for a bend, then choose the other machine. <kbd>R</kbd> cycles cargo. On surveyed terrain use <kbd>]</kbd> to raise a span on piers or <kbd>[</kbd> to bury it. Each bend keeps its own height. Open Routes with <kbd>N</kbd> and choose Preview tidy routes to compare new paths before applying them. Hand-shaped lines stay put.</p>
  <p>Choose Lay an alloy belt on West mill. Connect the outlet to the workshop inlet. Once three ingots have arrived by belt and three frames are finished, your factory is ready. While the press runs, start the printer and set an assembly cell to Cut blanks. Leave room for another cell beside it. Check Production / min on a machine card for bottlenecks.</p>`],
 5:['build',()=>`
  <h3>Build for flight</h3>
  <p>Choose a refinery and a Kite pad from the build bar. Each takes a frame and two kits. Leave the foundations clear of vehicles.</p>
  <h3>Build a servo while you refuel</h3>
  <p>Give one assembly cell the Cut blanks recipe. Feed it ingots from the workshop or a smelter. Set a second cell to Wind servos. Belt the two blanks to that cell and leave it powered. Keep the first servo for the night shift.</p>
  <p>While the tanks fill, branch the cutter belt to a lab. Choose Waste recovery for glass and ceramics or Hydrogen loop for iron. Either study consumes two blanks when they arrive.</p>
  <h3>Separate cargo and fuel</h3>
  <p>Seal one 1.2 kg pallet for North Depot. Leave 9 kg of water for the refinery. Electrolysis turns that into 1 kg hydrogen and 8 kg oxygen.</p>
  <p>At the pad, launch Kite with the pallet. Supplies arrive on the return flight. Keep the relay powered.</p>`],
 6:['sun',()=>`
  <h3>Make room for the night shift</h3>
  <p>Make room for four with a crew annex. Give the night watch a fuel cell and store 7 kWh for the transfer. Admit the second pair in daylight. Run a factory through darkness on stored power. A working field still counts.</p>
  <h3>Choose a process</h3>
  <p>Fit a servo and a frame to make the fuel cell. Finish a project at the lab. If the winder takes every blank, pause its belt until two blanks reach the lab.</p>
  <h3>Give this place a name</h3>
  <p>Keep four people, water and the relay online from dusk to dawn without a rescue pack. Deliver 3 kWh from the stack or keep the battery above 80%. Name the colony at the habitat.</p>
  <h3>Supply the lining</h3>
  <p>Order four skids at a surveyed field. Assign automatic freight and service there. UT-01 delivers kits. WT-01 brings back 80 L at a time. Reserve the water at the apron for heat.</p>
  <p>Start the run at the apron. Each hot cassette takes 40 L and 18 seconds at 5 kW. Four crew need three, four and five cassettes on consecutive nights. Fill spare cassettes and open another district before demand peaks.</p>
  <p>East Ridge can power the habitat and refinery. If you miss a dawn, read the rack, check the tanker and check the filters. The streak restarts. Unused cassettes stay in storage.</p>`],
 7:['supply',()=>`
  <h3>Work both ends of the route</h3>
  <p>Call Tern at the North landing pad. Open the industrial feed at the apron to put surplus district water to work. Grade a road from the depot while the cargo is in flight.</p>
  <p>Send EX-01 to fill the hopper. Dispatch AH-01 to bring soil back for construction. Seal a pallet of ice and trade it for kits by truck or on Kite.</p>
  <h3>Finish the delivery</h3>
  <p>Tern lands at North. The order counts when a vehicle unloads the pod at home. Check the truck card if another job is keeping it busy.</p>`],
 8:['frame',()=>`
  <p>Open a Kite pad and choose Ship designer. Rehearse an ascent, then order a stack. Belts and pipes can supply it directly. The tender can also collect parts, deliver lab samples and book time at your working machines.</p>
  <p>Short of ingots? Extend West cut and repeat alloy. Pause the outgoing belt if another line takes all the metal. Keep a district delivering water to Hab 01.</p>
  <p>Launch with ballast. Turn east at 25 m to build sideways speed. Prove the exact stack in orbit before boarding. Hand the first ship to orbital service, build another and launch with crew. Choose Round trip if you want to come home.</p>
  <p>While flying use A and D to pitch, W and S to throttle, Space to follow the cue, C for cameras and Leave feed to return to the ground. Esc opens the pause menu. Transfer alloy in orbit for seals and controls. Keep playing after orbit.</p>`]
}

function topicsFor(s,title){
 const [home,controls]=chapters,graphics=chapters.at(-1)
 if(title)return [home,['drone',controls[1],camera(1)],graphics]
 const n=s.story?.chapter
 if(s.o?.growth)return [home,controls,
  ['supply','Flights from Earth',`<p><kbd>9</kbd> opens a manifest. The first courier takes two packages up to 110 kg each way. A landing site handles three and 240 kg. Book a return load on the same flight to earn credit for the next.</p>
  <h3>Pay for the next delivery</h3><p>Twenty kilograms of oxygen earn 6 cr. Sell 40 kg of slag for 4 cr or save it for insulation. The hold seals when you book. Payment arrives as the load leaves. Watch the ship from the freight desk.</p>
  <h3>Need another pair of hands?</h3><p>Call for a robot, build one after Motor works, or check the unopened cargo holds. Specialists need powered beds. Choose a grower for more food, a mechanic to service workers, a driver for double loads or an electrician to cut heat demand.</p>
  <h3>Crates and kits</h3><p>Build uses a delivered case first, then suitable local parts, then kits and frames. If a line needs material, buy reels or make blanks, plate and wire. For a road crew, issue a kit under Cargo & vehicles.</p>`],
  chapters.find(t=>t[1]==='Factory lines'),
  ['dispatch','Close an orbit',`<p>Rehearse the Scout while your refinery runs. Study flight hardware, make an engine and stack it into a stage. Wire a pad and collect its bill. The tender waits for goods to leave your factory.</p>
  <h3>Fly the curve</h3><p>Choose a guided proof. At 25 m press Space to follow the cue. Hold A or D for pitch and W or S for throttle. C changes cameras. The dashed path shows where you would coast with the motor cut now. Keep building sideways speed until the loop clears the Moon.</p>
  <p>Test a crew cabin with ballast before risking the crew. Return a cargo ship to service or land to recover hardware.</p>`],graphics]
 if(!n)return chapters
 const pages=[home,['drone',controls[1],camera(n)]]
 for(const {no,title} of story.slice(0,n).reverse()){
  const lesson=lessons[no]
  if(lesson)pages.push([lesson[0],title,lesson[1](s)])
 }
 if(n>=2)pages.push(chapters.find(([,name])=>name==='Service lines'))
 if(n>=7){
  const extra=['Resupply','Fleet operations','Earthworks','Beyond the Ridge','Automation','North Depot','Factory lines','East Ridge']
  pages.push(...chapters.filter(([,name])=>extra.includes(name)))
 }
 return [...pages,graphics]
}

export function guideMarkup(s,title=false){
 const chapters=topicsFor(s,title)
 const menu=chapters.map(([symbol,name],i)=>`
  <button role="tab" id="fg-tab-${i}" aria-controls="fg-page-${i}" aria-selected="${!i}" tabindex="${i?-1:0}">${icon(symbol)}${name}</button>`).join('')
 const topics=chapters.map(([,name])=>`<option>${name}</option>`).join('')
 const pages=chapters.map(([,name,body],i)=>`
  <section role="tabpanel" tabindex="0" id="fg-page-${i}" aria-labelledby="fg-tab-${i}" ${i?'hidden':''}>
   ${i?`<div class="fg-kicker">Section ${String(i+1).padStart(2,'0')} / ${chapters.length}</div><h2>${name}</h2>${body}`:body(s,title)}
  </section>`).join('')
 return `<div class="fg-shell">
   <div class="fg-top">
    <strong>${icon('log')}Field guide</strong>
    <button data-do="inventory">${icon('ice')}3D inventory<kbd>K</kbd></button>
    <button id="resume" aria-label="Back to site" title="Back to site (Esc)" autofocus>${icon('back')}<span>Back to site</span></button>
   </div>
   <div class="fg-topics" role="tablist" aria-label="Guide topics" aria-orientation="vertical">${menu}</div>
   <select aria-label="Guide topic">${topics}</select>
   ${pages}
  </div>`.replace(/<kbd>(WASD|Shift|Space|[A-Z0-9])<\/kbd>/g,(_,key)=>
   '<kbd>'+(key==='WASD'?movementKeys(true):displayKey(key,'keyboard'))+'</kbd>')
}

export function bindGuide(root){
 const tabs=[...root.querySelectorAll('[role=tab]')]
 const pages=root.querySelectorAll('[role=tabpanel]')
 const picker=root.querySelector('select')
 function select(i){
  picker.selectedIndex=i
  tabs.forEach((tab,n)=>{
   tab.setAttribute('aria-selected',String(n===i))
   tab.tabIndex=n===i?0:-1
   pages[n].hidden=n!==i
  })
  pages[i].scrollTop=0
 }
 picker.onchange=()=>select(picker.selectedIndex)
 tabs.forEach((tab,i)=>{
  tab.onclick=()=>select(i)
  tab.onkeydown=e=>{
   const n=tabs.length
   const next={Home:0,End:n-1,ArrowUp:(i+n-1)%n,ArrowDown:(i+1)%n}[e.key]
   if(!Number.isInteger(next))return
   e.preventDefault()
   select(next)
   tabs[next].focus()
  }
 })
}
