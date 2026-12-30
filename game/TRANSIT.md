# Connecting ridge · shift roster

Take controls on the machine card or in the Motor pool. In a truck use **WASD** to drive, **Space** to brake and **E** to transfer at a bay. **C** cycles the camera. **R** hands the job back to the controller. The cargo stays aboard.

| Vehicle | Where it works | How to tell the job is real |
|---|---|---|
| GR-01 civil grader | Frost Hollow road and the foundation east of the village | The starting road is graded with real cut, fill and compaction. The grader then levels spare ground beside the lane. Take over to scoop and deposit soil. |
| CC-01 and CC-02 crawlers | Freight apron to Frost Hollow bore | The two cabs share one lane. Each takes up to 2.7 kg of bore ice back to storage. A vehicle waiting its turn is healthy. |
| M-01 stationary harvesters | Frost Hollow | Enter a specific cutter on its card. Hold E to cut ice at that site. Watch its belt drain the bin when you let go. |
| UT-01 service truck | Freight warehouse to exchange | A 1.2 kg pallet of ice buys two ingots. When the warehouse runs dry the next crawler shipment restarts the truck. |
| WT-01 tanker | Exchange water reserve to freight berth | Three 400 L loads fill the thermal jacket. Daylight charges it with waste power to lower the heater draw at night. The tanker then parks and can take a field order. |
| EX-01 excavator and AH-01 hauler | Borrow pit northeast of the village | EX transfers 400 L at a time into a hopper. AH brings up to 2 m³ back to the earthworks bank per load. Once the pit runs out the trucks cannot conjure more fill. |
| ORBIT-01 and ORBIT-02 | Rack beside the freight apron | One carries workshop kits to storage. The other carries trade ingots to the frame press. Both return to the rack for power and seal changes. |
| Cruiser and CLV-1 | Village to any beacon | These are player survey vehicles. Use a field destination or take the wheel. The CLV trades speed for a close look at the road. |

**Limits.** ORBIT-03 and 04 are optional expansion slots. The old West cut BE-01 and DT-01 still work in the original campaign. They have no ridge job. The new pit and quarry chain use EX-01, AH-01 and the placed mining equipment. The kilometer freight lane belongs to the crawlers. ORBIT porter jobs use the local 128 m square around the rack area and check battery range at dispatch.

**Verification.** Run `node transit.test.mjs` from the game folder. The rover tests command both actual chassis to drive to Frost Hollow and back against graded terrain and the occupied machine footprints. The fleet test advances the route controllers for 1,400 simulated seconds with power supplied, isolated from factory timing. It checks bank and fleet conservation, two crawler arrivals, deliveries by every surface truck and worker, and bay rebinding on both real sites. This is separate from the full simulation soak.
