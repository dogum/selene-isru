# The long night · 3.3

On foot in 3.4, the [night shift guide](FEEL.md) covers the heater prompt, drive repair, headlamps and the sound of a failing pump. Night watch still works for planning.

At first sunrise, open **Night watch** with **Y** or **Colony → Night watch**. Select a shadow in the **Calendar**. Pick the longest one, then look at the grid that feeds your bunks. If it needs 19 kWh and you have 12, another 6 kWh skid still leaves a gap.

The strip reads left to right. Gold is sun, blue hatching is shadow and a red bar means Tern cannot land. The grid estimate uses today's charge, available propellant, heat and vital loads for the selected shadow alone. It assumes no charging or spending along the way. The bar is a sizing check. Look at how little sunlight separates the last four shadows before you promise the same battery to two different nights.

![Packet Bay selecting Deep winter from the four-shadow forecast](dist/walks/checked33-calendar.webp)

## When it comes

First landing keeps its gentle 25 minutes of light and three minutes of shadow. Count the following times from your first morning. The days on the supplies display still measure 28 minutes of consumption.

| Calendar | Darkness | Sun before the next one |
|---|---:|---:|
| +25:00 · ordinary crossing | 3:00 | 15:00 |
| +43:00 · first long night | 6:24 | 6:36 |
| +56:00 · second long night | 4:24 | Depends on the first flight |
| After orbit · first front | 2:48 | 0:24 |
| Second front | 1:18 | 1:30 |
| Third front | 0:42 | 0:36 |
| Deep winter | **10:00** | 27:30 before the next cluster |

Another pair of long crossings follows if the ship is still on the ground. Orbit books the first winter cluster at least 17 minutes ahead and keeps any close commitments. A fast pilot can reach orbit early. The first long night stays on the calendar. The hardest cluster repeats every 44:48.

A five-minute call breaks fast-forward and can wake a sleeping player. Warnings for the last shadows can arrive while the first is still underway. On the morning after, check the **Sunrise log** for the lowest battery reading across the colony, unheated time and any crew evacuation.

Choose **Gentle**, **Standard** or **Severe** at the foot of the calendar. The factors 0.65, 1 and 1.35 change cooling, wear, storm duration and dust load. The underlying shadows stay the same. **Off** returns to ordinary shadows, disables the penalties and leaves your installed gear and maintenance history in place. Separate circuits still work. A pre-3.3 campaign after first sunrise gets the rest of the current day plus the entire preparation period. The old chapter games, visits and bare sites retain their clocks. In **Meridian** open **Y** and choose a difficulty for a winter exercise with 15 minutes to prepare. Save a manual copy first to compare designs.

## Decide what stays alive

1. In **Grids**, look for the grid containing your home. Expand **Load priorities**. Homes and relays are marked **Vital** by default. Set the pump you need to **Vital** and a discretionary load like an assembly cell to **Surplus**. Unconfigured grids keep their ordinary dispatch until you make a choice.
2. Choose **Reserve at dusk**. In shadow, only vital loads may draw on stored energy or fuel. Other machines can still run on spare fission. **Open** a feeder breaker to separate neighbourhoods. Check for a second path. A battery across an open breaker is no help. **Isolate grid** switches off every source on that island. **Move chargers here** puts mobile equipment on the selected circuit.
3. Check both power and energy. A battery holds 6 kWh, a tower holds 8. A reactor rises to 12 kW in 40 s. A fuel cell gives up to 6 kW and returns one kg of water per kg of propellant. Nine kg diverted from the ship is worth 16 kWh. A full water outlet stops the stack.
4. Try **Heat** before buying more generators. An awake home needs 3 kW in darkness. Sleep or a working Costa cuts it to 1.5 kW. A brick wall saves 0.24 kW and a cover saves 0.18 kW. A sealed hot water loop costs one frame, a kit and a litre from the home or landing reserve. It charges at up to 2.4 kW from spare daytime generation, stores 18 kWh of heat and leaves 0.30 kW for circulation. Use **Hold heat** to save it for a later passage.
5. Follow the warning on a cold machine. A slowing pump can starve a tank and stop a pipe. A jacket costs one kit and quadruples cold endurance. A heater asks for 0.35 kW. Give it priority on a live grid. A stopped drive can still receive heater power.

## What breaks and how to get back

**Frozen ports.** Work keeps machinery warm. The first wet installation crossing 50% cold raises the alert. In **Heat**, find which others are in trouble. At 92% cold a wet port freezes, blocking transfers. Thaw below 56% to restart. Sunlight warms an idle machine more slowly than powered heaters. Production can take longer to recover than the lights.

**Worn drives.** Standard service life is 70 minutes at full use. The call comes at 65%, speed drops at 85%, and a drive at 100% stops. Walk within 12 m to begin a free 45-second overhaul, or spend a kit immediately. **Service** can install a controller for one servo and one kit. It consumes a kit at each 75% intervention. A stockout warns you while hand service is still possible.

**Weather.** [Storms and landing dust](STORMS.md) describes the soil bill, shield or capsule decision, passenger holds, panel sweep, berm and sealed deck. Stock what you need before Tern's approach window closes.

**No heat.** Reserve the bunks, restore a breaker or sleep in the lander. On Standard, 150 seconds of sustained cold forces the crew into shelter. A warm spell reduces accumulated cold. Lose up to six meals, up to 12 credits and two minutes on the relief loop. Your people, research, buildings and routes survive. If you have no money, the repeatable spectrum survey under **9** pays four credits in a minute. That buys a food package. Hand service and sweeping the wings cost time alone.

## Three runs on Connecting Ridge

All three use the ordinary game commands and clocks on Standard. Automated operators skip decision time and most walking. Their times are game time from first sunrise. See the [interactive colony plans](dist/grow.html) and [flight notes](FLIGHT.md).

| Result | Packet Bay | Faraday |
|---|---:|---:|
| Orbit | 67:32 | 74:08 |
| First deep winter sunrise | 101:50 | 113:42 |
| Tern arrivals at orbit → winter dawn | 24 → 25 | 5 → 5 |
| Deep winter electrical low | 7.23 kWh | 0.00 kWh |
| Deep winter hot water used | 24 kWh | 0 kWh |
| Cold stops in the final 10 minutes | 4 | 6 |
| Bunks without heat across all four shadows | 0 s | 0 s |
| Repairs by dawn | 1 | 8 |
| Storms / emergency recalls | 3 / 0 | 3 / 0 |

**Packet Bay** experienced 52 seconds of unheated bunks during the early three-minute crossing. The pilot bought frames, banked hot water in both homes, hired Costa, bermed the port and imported another skid after orbit. **Faraday** fed a fission bus from local industry, hired Chen, insulated the home and pump, and installed automatic service. Both fitted a soil roof and protected the drinking pump. They accepted frozen nonessential equipment to get through. Neither needed rescue.

**The careless camp** kept one skid on a shared circuit. Heat failed at 44:58. At 47:29 it lost six meals and its last 12 credits. After shelter it surveyed for food money, swept the wings, installed a spare wing and a second battery, serviced the pump on foot and reserved stored power for the bunks. The next 4:24 night ended without heat loss. Its low reading was 1.16 kWh.

Run `node winter.test.mjs` for the third playthrough, calendar, save grace, repair thresholds and wake conditions. `node grow.test.mjs` flies both colonies through the cluster. `node island.test.mjs`, `node storms.test.mjs` and `node insertion.test.mjs` test individual systems. `npm run soak` checks hour four in ordinary Meridian.

## Scope of the model

The sequence comes from the Connecting Ridge 2037.31 reference mast in [sun-year.js](sun-year.js). The game uses less than 50% light as the threshold. [season.js](season.js) selects the pair starting at reference hour 2890 at 12 seconds per hour and the cluster starting at 4178 at six seconds per hour. The same challenge is available on mare terrain. Sun angles, daylight between groups, warning times and difficulty are game choices. The calendar is unsuitable for site certification.

The existing industrial clock uses one simulated energy minute per second of play. The loop's litre is circulating fluid. Heat storage represents the whole insulated module. Cold and wear are normalized state variables, with no physical temperature or stochastic failure model. Regional skids retain their own backplanes. The grid estimate cannot anticipate changes of recipe, crew, intervening recharge or fuel deliveries.
