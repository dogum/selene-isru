# Flight • from the Moon to orbit and home

A ship that lifts can still fall back. **Climb to clear the ground, then build sideways speed.** Keep burning straight up and the landing site will have a fine view of you coming back down.

## Watch the orbit close

The flight display draws the actual track and the predicted coast if you cut thrust now. Follow the dashed line to its surface intersection. As horizontal speed rises, watch the low point clear the ground. Altitude is exaggerated so you can read the change. Use the flight numbers for precise clearances. The prediction changes with burns and steering.

### First orbit · 3.3

The chart, director, flight proof and designer now use one corridor. As soon as the coast would clear 10 km at the low point and stay below 200 km at the high point, the engine cuts. A safe ellipse counts immediately. The ship settles its remaining pitch and roll at the normal steering limits. Your first mission patch shows the colony call sign, pad, cutoff time in flight seconds and propellant burned. Choose **Plan return** for the landing controls or transfer your ship to orbital service.

![First orbit from the Meridian pad, with the flight record and closed trajectory](dist/walks/orbit33-live.webp)

The 110 kg probe, with the standard turn at 25 m, now qualifies at T+140.6 s in an 11.58 × 18.00 km orbit with 39.5 kg left. The previous director chased a circular velocity until T+236.5 s. An old save in that interval now receives its flight proof before the next burn.

## Flying the last stretch

The first lander starts 480 m above the chosen site and 380 m south of camp. Its director aims for a 110-second approach. Moving the cue changes the spot the ship will try to reach. It must tip, accelerate, brake and level again. Leave time to settle. The director can hover for a late correction and keeps the cue clear of parked ships. Contact on a slope or a boulder costs supplies. Everyone still gets out.

On a return from orbit, choose an east and south offset from the pad. Negative values go west and north. On final approach below 1,200 m hold **WASD** to divert under guidance. The stick gets finer as you descend. The split ring shows where the ship will touch if you release the controls now. Orange warns of a bad approach. A projection may be unavailable if contact is more than four minutes away.

For direct flight controls select **Manual**. Hold **A/D** to pitch and **W/S** to adjust thrust. On final **Q/E** banks across the flight path. Release to hold your command. **Space** returns to guidance on equipped ships.

## Three designs to compare

The same cabin, ballast or pilot, guidance and feet fly on all three. One stage, centred mounting, full tanks and no freight. Predictions use the standard pitch-over at 25 m. Holding vertical longer costs propellant.

| Engines | Sections | Propellant | Launch mass | Thrust ÷ weight | Ideal Δv | After insertion | After landing |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 3 | 216 kg | 489.75 kg | 2.64 | 2.43 km/s | 46.3 kg | Runs dry |
| 1 | 7 | 504 kg | 802.75 kg | 1.61 | 4.13 km/s | 212.8 kg | 35.7 kg |
| 2 | 8 | 576 kg | 934.33 kg | 2.77 | 4.00 km/s | 252.8 kg | 42.5 kg |

Why does the heavier two-engine ship get back with more fuel despite having less ideal Δv? It accelerates faster, spending fewer seconds fighting gravity. The seven-section design spends 1.88 km/s reaching orbit. The eight-section twin spends 1.77 km/s.

## What the factory pays for

The original stand article weighs 185 kg dry on the local fabrication basis. Its 9 kg charge buys **198 m/s** with both stages attached. Keep that scale. A flight stack needs litres of water by the hundred. A full section carries 72 kg of combined propellant in separate oxygen and hydrogen compartments. The factory's 8-to-1 mass split is preserved. See [the production notes](PROCESS.md).

| Installed hardware | Factory inputs | Dry mass |
|---|---|---:|
| Stage | 1 engine, 2 tank sections, 1 frame | 85.83 kg |
| Extra engine | 2 servos, 3 wire, 2 ceramic, 2 seals | 53.33 kg |
| Extra section | Half a batch of 3 plates and 1 seal | 6.25 kg |
| Landing gear | 1 frame, 1 servo | 40 kg |
| Cabin | 1 frame, 2 glass, 2 seals, 3 plates | 45 kg |
| Guidance per stage | 1 controls module | 6.67 kg |
| Cargo | 1 ingot per unit | 20 kg |
| Cabin occupant | Suited pilot or proof ballast | 90 kg |

These are rounded installed masses derived from local recipe inputs. A Tern seal or controller travels as a compact insert. We assume the same final mounted mass for imported and locally made parts and abstract the additional fittings. The cabin is a short-duration seat for a suited pilot. Tanks, engine performance and pilot mass are gameplay assumptions. A proof flight carries equivalent ballast so boarding leaves the flight numbers unchanged.

## What the flight computer actually solves

- The Moon is a non-rotating sphere of radius 1,737,400 m and gravitational parameter 4.9028 × 10¹² m³/s². Gravity varies with altitude. The orbit is planar and airless. Surface distance is a signed arc downrange from the pad. Final approach adds local north and south motion across that plane.
- Each engine supplies up to 2,100 N. Vacuum specific impulse is an assumed 426 s. Effective exhaust speed is 426 × 9.80665 m/s. Full thrust consumes about 0.503 kg per second per engine. For each burn the available speed change is exhaust speed times the natural logarithm of starting mass divided by final mass. Lunar gravity enters the **weight** calculation. Standard Earth gravity converts specific impulse into exhaust speed.
- Two stages fill in proportion to tank count. The upper stage keeps one engine and two sections. Extra engines and sections fly on the booster. Empty booster hardware separates automatically. Its dry mass leaves the vehicle before the upper stage burns. We omit booster recovery and debris tracking.
- Powered flight advances in 0.1 s increments. Midpoint integration resolves radial and transverse velocity, gravity and the changing local horizon. The director estimates burn time left and steers toward a circular orbit 18 km up. The low point must clear 10 km and the high point must remain below 200 km for this mission. Merely passing 18 km earns nothing.
- The planner runs a reference flight through the same equations. The pilot can depart from it. The offset mount applies thrust 21 cm off centre with a 2 m radius of gyration. Aligned stacks can pitch at up to 28°/s and bank at 20°/s, accelerating at up to 52°/s² and 40°/s² respectively. The director reduces thrust through large changes in attitude. The pad shuts down a stalled lift after four seconds. There are no random failures.
- The return planner flies trial braking burns to choose a departure time. The long coast follows Kepler's equation. Powered braking sheds sideways speed, trims the miss and flares over the chosen point. Contact needs feet, at most 3 m/s vertically, 2 m/s laterally and 12° from upright. On surveyed sites the altimeter measures height above local terrain during the last 1,300 m. The level deck extends 4.4 m from the beacon. Elsewhere the landing gear checks the height difference and slope across the footprint, the same seeded boulders seen from the ground and nearby buildings. A slope over 8° or excessive relief can cost the craft even at low speed. The old training ground retains the spherical datum. We omit plume erosion, boil-off and lunar mass concentrations.
- Flight time can run faster than the colony clock, especially during the coast. Propellant, acceleration and travel use elapsed flight seconds throughout. This keeps an orbital period of about 110 minutes playable without advancing the colony by an entire shift.

Run `node insertion.test.mjs`, `node flight.test.mjs` and `node flight-surface.test.mjs` in the game directory. They check held steering, attitude limits, the first descent, projected and actual contact on both surveys, the installed masses independently against the recipes, a vertical burn against the rocket equation, three different launch failures, delayed pitch-over, manual steering, save and resume, stage separation, a full orbital period, missed braking and selected landings.

## The pad ledger and the shortcuts

**First landing · 3.2.** Refine propellant to open the pad. Supply the lab for Engines, then fabricate and stack a stage locally to qualify for flight. A Scout needs one stage, a control and 110 kg of propellant. The tender can collect finished fuel and hardware. Your machines must do the processing, and your lab needs its own deliveries. Practice flights remain available without spending the manifest. [Grow the colony](GROW.md) covers the full factory route.

**Two ways to pay.** Feed a pad by belt and pipe or send its tender for the missing goods. The pad reserves the complete bill once, then draws 6 kW for 18 seconds to assemble. A five-second static test burns a separate charge from pad stores at the full thrust of the active engines. The 9 kg article still has its old test, or you can separate it at the pad. Rehearsals never debit stock, certify a ship, leave salvage or earn freight.

**Tender outside the new campaign.** One pallet per order can carry the entire job. There is no payload ceiling or truck purchase. This lets a small factory order a complicated stack before it has every line. The truck follows surface routes, draws grid power, moves real stock and pays for samples at the lab. A visiting job uses a second fixture on existing hardware so the operator's recipe keeps running. It uses recipe inputs, processing time and power. An unfinished pass returns its pallet on recall.

**Bulk cryogens outside the new campaign.** The tender can take district water at Hab 01 above a protected 10 L and book a bulk run at a wired refinery. One litre becomes 1 kg of combined propellant. The game compresses the refining cycle to 2 seconds at a 12 kW load per kilogram. The resulting charge for 216 kg works out to just 1.44 kWh on the game clock. It represents competition for grid capacity during play, not the energy needed for physical electrolysis and liquefaction. An ordinary propellant pipe also works.

**Proof and service.** The flight record includes the mount, payload, fuel and every part. A matched empty cabin carries proof ballast. A single pilot can fly at a time. Transferring a ship to orbital service frees the pad and assumes relief staffing. The colony roster does not simulate individual astronaut transfers or casualties. Transfer trades each 20 kg alloy ingot for a controller and a seal at the pad after 90 colony seconds. That return shipment is abstracted. Guided freight repeats reuse the design, paying each new bill. The short Kite depot route retains its original shared ferry and scripted arc.

**Recovery.** On the surveys the beacon accepts offsets up to 360 m in either direction on each axis. The training ground covers 180 m either side of the pad along the flight path. Recovery crews return surviving hardware and fuel or scrap from an impact to pad stock. Distant impacts are represented at the edge of the local scene. The last 40 scars are visual marks, with no change to terrain or adjacent machines. Recovery skips the trip so a failed launch gets you back to designing quickly.

