# Connecting ridge · shift roster

After first sunrise in your own camp, **Call Earth** can bring ORBIT workers and vehicles. A frame or ice trade opens road freight. Research **Motor works** to assemble the fleet locally from parts in **Cargo & vehicles**. The [campaign guide](GROW.md) includes crew specialties and the freight limits.

Open **Dispatch** at an ORBIT berth to review each carrier, choose a freight order or follow a worker.

Take controls on the machine card or in the Motor pool. In a truck use **WASD** to drive, **Space** to brake and **E** to transfer at a bay. **C** cycles the camera. **R** hands the job back to the controller. The cargo stays aboard.

| Vehicle | Where it works | How to tell the job is real |
|---|---|---|
| GR-01 civil grader | Frost Hollow road and the foundation east of the village | The starting road is graded with real cut, fill and compaction. The grader then levels spare ground beside the lane. Take over to scoop and deposit soil. |
| CC-01 and CC-02 crawlers | Freight apron to Frost Hollow bore | The two cabs share the centre track. Service trucks use offset shoulders in Meridian. Each takes up to 2.7 kg of bore ice back to storage. A vehicle waiting its turn is healthy. |
| M-01 stationary harvesters | Frost Hollow | Enter a specific cutter on its card. Hold E to cut ice at that site. Watch its belt drain the bin when you let go. |
| UT-01 service truck | Freight warehouse to exchange and Frost Hollow | A 1.2 kg pallet of ice buys two ingots. Imani waits on the shoulder and boards during service. Between trades the truck delivers filter kits to the field worker, then resumes trading. |
| WT-01 tanker | Exchange and Frost Hollow to freight berth | Three 400 L loads fill the sealed thermal jacket. WT then collects 80 L of purified field water per trip. Only the field water can become factory ice. |
| EX-01 excavator and AH-01 hauler | Borrow pit northeast of the village | EX cuts 400 L per pass, advancing to the next face after ten buckets. AH takes up to 2 m³ from the hopper to the earthworks bank. Watch the excavation spread west, then north. |
| ORBIT-01 and ORBIT-02 | Rack beside the freight apron | One carries workshop kits to storage. The other carries trade ingots to the frame press. If a belt fills the press first, the worker keeps that ingot and tries again when space opens. |
| ORBIT-03 and ORBIT-04 | Tern apron to warehouse | Workers collect controls and seals. Pickup removes a real item. The worker retains it until a successful handoff. |
| KT-01 Kite | Cargo apron to exchange | Each trip costs 9 kg propellant. Kite takes 1.2 kg of ice and returns with two ingots. Use **Stop Kite repeat** to finish the current trip and keep the next fuel delivery. |
| Cruiser and CLV-1 | Village to any beacon | These are player survey vehicles. Use a field destination or take the wheel. The CLV trades speed for a close look at the road. |

**Walking the yard.** The marked streets lead from the village to the Exchange, freight berth and borrow pit. Outbound and returning traffic use opposite sides of the crawler track. At the haul crossing a vehicle yields before the junction and keeps custody of the load. The main route still uses the grader’s saved soil and actual relief. Surface markings are drawn on the terrain. The side streets have no separate cut-and-fill budget.

**Set it up elsewhere.** At an Earth port, order controls or seals and assign **Collect controls** or **Collect seals** to a charged worker. Leave a warehouse within walking range of the worker’s rack.

At Frost Hollow the shoulders merge at the tunnel. Incoming trucks and crawlers wait short of the merge until the returning vehicle clears the narrow part. A driver taking the controls has to watch for traffic.

On Connecting Ridge, commission a water district and enable **Auto freight** and **Auto service** on its field card. The purifier needs a kit every 300 L. Field kits and ORBIT replacement seals come from powered stock first, then expedition supplies. Put a powered warehouse within 28 m of the freight berth (32, 18) and choose **Freeze tanker water**. One warehouse can draw from the 480 L berth cistern. The short hookup is implicit. At full power the freezer draws 3 kW and turns 0.05 L per second of play into 0.05 kg of ice. **Hold tanker water** stops the draw. At a cargo pad, **Repeat Kite · 15 min** selects that pad for the shared hopper. If fuel, cargo, power, relay or clearance is missing at departure, the trip waits. Launching by hand resets the interval.

**Limits.** The district deposit and the separate crawler bore are finite. The survey borrow pit covers 36 × 36 m with 144 faces and up to 576 m³ of soil. A protected face stops the job. ORBIT-03 and 04 are optional expansion slots. Porter jobs use the local 128 m square around the rack and check battery range at dispatch. The original BE-01 and DT-01 still work in the campaign.

**Verification.** Run `node transit.test.mjs` in the game folder. Both survey rovers drive to Frost Hollow and back against graded terrain and occupied machine footprints. The fleet test advances the route controllers for 1,800 simulated seconds with power supplied. It checks soil and water conservation, field filter service, crawler arrivals, deliveries by all four trucks and both workers, and bay rebinding on both real sites. Other checks cover a blocked press, the warehouse freezer, and Kite cancellation, interlocks and reload. See [WORKS.md](WORKS.md) for the unattended colony test.
