# Flight weather and landing dust

Open **Night watch → Storms & dust** for the approaching storm and the dust loss on your worst array. **Call Earth** also shows the hold and includes it in the arrival time. In Meridian, enable the watch to try the same equipment at the inhabited ridge.

## Get everyone under cover

A warning comes five minutes before impact. The crew run for shelter in the final 90 seconds. A storm can arrive in sunlight or during a shadow.

| Option | What it takes | What it saves |
| --- | --- | --- |
| Reserve a capsule | One rescue pack from your stores | One event, useful when you still need the drill for metal |
| Cover a habitat | 480 kg of soil and one construction kit | All subsequent events while the fitted shelter stands |
| Emergency recall | Up to two meals and 18 percentage points of rest | The crew, even when you are broke |

Pause the drill's outgoing belt to collect twelve batches, then fit the roof and restart the belt. A powered warehouse can also supply the soil. The cover is a compact berth with 15 cm of regolith in its overhead trays. It can share a habitat with the brick insulation. Installing it returns an unused capsule pack. You can commit the pack before a storm or during the first quarter of the event. Without protection the crew abandon work for an emergency muster at half the dose limit. This is a single crew index. It assumes movement through the airlock and packing into shelter succeed, even if someone is still approaching on screen.

![Regolith shielding over the occupied bunks on the ridge](dist/walks/storm33-roof.webp)

Tern needs 22 clear seconds to approach. If a landing would fall in a storm, it moves to 22 seconds after the all-clear. The payload stays in orbit. Supplies, equipment and passengers can arrive late. Return credit must wait for liftoff. You can book through the closure without paying twice. A flight already on the ground can finish unloading.

## Protect the wings

Every Tern touchdown at a courier mat or unsealed port spreads dust. Watch the grains leave the edge of the deck. Dust accumulates separately on every solar wing and farm, including field arrays. Its effect stays through sunset and across reloads. Placing the port far from the wings helps. Landing an orbital ship away from a pad throws the larger reference plume.

| Option | Cost | Effect |
| --- | --- | --- |
| Sweep all | 40 seconds, suspended during muster | Clears existing deposits across the site |
| Raise a berm | 240 kg of soil | Prevents 90% of the next Tern deposits there |
| Seal a pad | Two plates | Stops further Tern ejecta at that port |

A sealed perimeter does not clean existing deposits. The sweep represents a coordinated ground service. Distance matters even when your busiest array is a kilometre away. Dust alerts begin below 90% light and repeat only after another significant drop.

## Model notes

The simulation is a planning game. The figures below illustrate the tradeoffs and cannot certify a human shelter or a real landing.

- [Storm curve](../packages/engine/src/modules/dose.ts) and [constants](../packages/engine/src/constants.ts) use the October 1989 storm sequence. Soil at 1.4 g/cm³ gives 21 g/cm² for 15 cm of depth. The table stops at 20 g/cm². Its last value, 54 mGy-Eq, is an upper bound. The exposed reference is 500 mGy-Eq. The displayed percentages divide by 250 mGy-Eq. The watch spreads each event's dose uniformly over the storm and resets the index at the next event.
- [Array dust](../docs/model-array-dust-v037.md) uses the [ballistic curve](../packages/engine/src/modules/dust.ts) at 100 launch angles and a 155 m reference distance. Light transmission is exp(−0.396 × dust in mg/cm²). For ten full reference events at 1 km and five years of natural deposition, the test reproduces 53.4% light remaining. The playable clock omits slow natural deposition. Each small Tern flight counts once at 8% of the reference plume. One unsealed arrival near an array costs about 4% of its remaining light. The plume fraction, berm efficiency, material bills and sweep duration are game balance choices.
- The first event arrives 35 minutes after the seasonal calendar starts. It repeats every 28 minutes independently of the terrain shadows. A standard event lasts 120 seconds. Gentle scales the closure time and dust mass by 0.65, Severe by 1.35. Off suspends both effects and keeps existing deposits for later.

Run `node storms.test.mjs` for the dose and dust references, material withdrawals, movement to shelter, physical hardware, charter and standing-order holds, reload custody and fallback.
