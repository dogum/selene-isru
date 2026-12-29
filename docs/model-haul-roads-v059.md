# v0.59: haul energy, haul roads, and dust from wheels

Mining energy now grows with the distance the excavators drive. A graded road can be built round
the haul loop, and the model says how far the excavators' wheels throw dust.

This is a conceptual comparison tool. Nothing here is validated hardware performance.

![The graded road past the equatorial plant](screenshots/haul-road/plant.jpg)

## What it shows

**A longer haul costs vehicles more than energy.** Each case makes 1,000 kg of product a day.

| Haul leg | Mining energy per kg of soil | Molten regolith plant | Crater ice plant | Ilmenite plant |
|---|---|---|---|---|
| 100 m | 10.1 kJ | 2 excavators, 24.76 kWh/kg | 15, 6.18 kWh/kg | 121, 20.5 kWh/kg |
| 500 m | 20.6 kJ | 6, 24.77 | 56, 6.29 | 455, 21.4 |
| 1,000 m | 33.8 kJ | 12, 24.78 | 125, 6.44 | 1,023, 22.6 |

Molten regolith moves so little soil that its haul hardly matters. Ilmenite moves 327 t a day, so
a 1 km haul adds 90 kW and about 900 excavators.

**A road rarely pays for its machinery.** It saves the 15% of driving energy lost to soft soil and
bumps, and it lands 3.0 t of drive unit, grader, and compactor.

| Plant, 1 km hauls | Power a road saves | Landed mass with the road |
|---|---|---|
| Molten regolith, 1,000 kg/day | 0.17 kW | +3.0 t |
| Crater ice, 1,000 kg/day | 1.8 kW | +3.0 t |
| Ilmenite, 1,000 kg/day | 15 kW | +2.6 t |
| Ilmenite, 10,000 kg/day | 150 kW | -0.5 t of 1,507 t |

Building it is quick: four days for a 3 km loop, on 780 kWh. The usual case for a road is speed,
and that does not apply to an excavator that drives at 0.27 m/s. It would to a faster truck.

**Slow wheels throw dust centimetres, not metres.** An excavator at 0.27 m/s throws it about 0.1 m
along level ground, plus what it gains by falling from the wheel. An Apollo rover at 3.56 m/s
throws it 20 m. So the arrays are not charged for dust from driving. Fast crew rovers need fenders
or a wide berth.

## How it works

- `eMining` is still a fleet's energy on 100 m hauls. RASSOR's driving on its own loop, 2.6 kJ/kg,
  comes out of it, and the driving on this plant's loop goes in. The defaults do not move.
- Driving is wheel power over speed, round three legs of the haul, per kilogram carried.
- `haulRoad: "graded"` takes 15% off the driving, adds the machinery to the first landings, and
  adds its days to the site works. Its energy is reported, not charged, like the other site works.
- Wheel dust reaches `(3√3/2) v²/g`, the farthest throw from a wheel that does not slip.

## Where the numbers come from

| Quantity | Value | Source |
|---|---|---|
| Wheel power | 120 W + 258 W per m/s | [Zhang et al. 2024](https://ntrs.nasa.gov/citations/20240001016), Fig. 10: RASSOR 2.0 in simulant at NASA Kennedy, 143, 178, and 195 W at 0.1, 0.2, and 0.3 m/s |
| Loss to soft soil and roughness | 15% of driving energy | [Lunar Sourcebook](https://www.lpi.usra.edu/publications/books/lunar_sourcebook/), Sec. 9.1.11, from the Apollo rovers |
| Road machinery | 3,020 kg | [University of Texas/NASA 1990](https://ntrs.nasa.gov/citations/19900015143), Table 4 |
| Building the road | 21.3 h and 260 kWh per km, 8 m wide | the same study's grading and compacting rates, with five passes of its 1.5 m roller |
| Wheel dust | 20.4 m at 3.56 m/s | [NASA CR-4404](https://ntrs.nasa.gov/citations/19920002733), Fig. 5 |

The wheel powers were read from bars, averaged over ten wheel designs.

**How sure is the driving energy?** It is probably high. The robot was tested in Earth's gravity,
where it presses harder on its wheels than a loaded one does on the Moon. Per kilogram, the
Apollo rovers used far less: 0.05-0.08 Wh/km/kg against about 3 here. They were ten times heavier
and faster, so their electronics counted for less.

## What it leaves out

- **Paver roads and pads.** No source in hand gives time, energy, and power that agree, so paver
  pads stay out too.
- **Slopes, slip, and cold soil**, and the tankers' climb from the crater, which keeps its own
  energy figure.
- **Speed.** It stays where it is set; no source says how much faster an excavator could drive.
- **Dust from digging, dumping, and wheels that slip.** NASA CR-4404 calls these the hardest to
  estimate and gives no rate.
- **Wear and repair of the road.**
