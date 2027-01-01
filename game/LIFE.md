# Your first night

The pilot steps down with three days of air, four of drinking water and
eighteen meals. A rough touchdown can spoil two meals. The four figures
on the watch are days left **at the current crew size**. Sleep measures
how much longer you can stay awake. When Argo brings three more people,
each carries two days of personal supplies. The four of you will now eat
twelve meals per day.

## What travels where

| Need | Early options | Keep it running |
| --- | --- | --- |
| Air | Split ice in the O₂ plant. An emergency pack at the habitat buys time. | Pipe oxygen into the habitat. A warehouse can feed ice to the plant by belt. |
| Water | The water station melts the same ice. Load it by hand or use a belt. | Pipe water to the habitat and tee off a second supply for the greenhouse. |
| Food | Ask for meals by radio or set up a greenhouse. | Give the beds sunlight, power and water. Meals go straight to the shared galley. |
| Sleep | The lander cot works without grid power. Warm bunks give a better rest. | Power a habitat, lower its folding berths and keep the battery charged. |

One person uses 0.983 kg of oxygen, 2.73 L of water and three meals per
game day. One greenhouse can feed four people. Each meal takes 90 seconds
at 1.2 kW and 0.06 L of water after recycling. The beds pause in shadow.
Without a supply pipe they can draw from the landing stores while more
than a day's drinking water remains. The greenhouse card also lets you
decide when to transfer water from the crew's supply.

The ice in hold 02 weighs 16.2 kg. The plant accepts 0.45 kg at once and
the water station takes 5.4 kg. A warehouse can take the whole shipment,
saving trips at the cost of a foundation. On the ridge you can eventually
mine ice at a cold deposit. The dry mare depends on cargo. One radio slot
can bring **either** twelve meals **or** 16.2 kg of ice in 150 seconds.
This starter radio service ends at the first dawn. After that, use **Call Earth** for paid shipments.

## Bringing the crew down

A powered habitat receiving its first oxygen through a pipe marks your
first local breath. Argo can descend in daylight once you also have four
warm beds, half a day each of air and water, at least four meals and
evidence of a harvest or a food delivery. This still works if you spend
the first night alone. At dawn, open **Technology** to plan expansion. A new specialist
costs 28 credits and an 85 kg bay. Keep a powered bunk and a meal per
person, plus four hours of air and water. The flight checks those reserves
again at arrival. The [crew guide](GROW.md#choose-the-next-passenger)
lists all four jobs. In trouble, a minute of survey work pays for ice or
meals. Shelter is available even if the freight account is empty.

## What happens in shadow

The first campaign day has 25 minutes of daylight and three minutes of
shadow at normal speed. Local terrain can shade the arrays sooner.
After first sunrise open **Y** for [the shadow calendar](NIGHT.md).
The 28-minute ration day stays fixed. The later shadows follow a
compressed sequence from the ridge. Survey sites and ordinary Meridian
visits keep their existing clocks.

In the last six minutes of daylight you can turn in until sunrise.
Earlier in the day, a tired crew can take a short rest. Supplies and
machines keep running. A cold cabin, a missed meal or critically low
stores can wake you early. A sleeping habitat needs 1.5 kW, or 4.5 kWh
for the crossing. One full 6 kWh skid leaves little room for other loads.
A second battery is one way to buy yourself a quieter night.

Hunger and fatigue slow the pilot. Two missed meals, empty air or empty
water seal the crew in the lander. You can also request rescue early.
The emergency loop takes over for two minutes and the next cargo slot
is spent. Help restores two days of supplies during First landing. A winter heat
evacuation after dawn costs up to six meals and 12 credits and provides
a short emergency reserve. Everything you built stays.

## Seeing it elsewhere

In a fresh Meridian visit, look beside the lab for the arched greenhouse
at (−21, 14). Water comes from the same station as the habitat's supply.
The habitat and annex have two beds apiece. Their four residents sleep
during shadow and eat from the greenhouse. The front window screens
close over occupied berths while the crew rests. Existing visits keep their
original layout. You can add the greenhouse yourself or restore Meridian.

`node first-landing.test.mjs` runs three expeditions using the normal
simulation step. The tests set the pilot’s position at each stop and use
normal placement, connection and loading rules. One automates food and ice.
Another uses a delivery and survives a power cut with a second battery.
The third keeps the other supplies coming while ignoring food for six
days, then recovers and brings Argo down late.
