# v0.52: a cable down the crater wall

The polar plant on the crater floor can now take its solar power down a cable from the
rim. That is the new default for its solar option. Laser beams, the only choice since
[v0.33](model-storage-beaming-v033.md), are one switch away.

This is a conceptual comparison tool. It does not lay a cable or check a slope.

![The cable from the rim arrays to the plant on the crater floor](screenshots/crater-cable/overview.jpg)

*The cable is drawn only when the plant runs on solar power. This case has a short shadow,
light arrays, and a 2 km cable, which make solar the lighter choice. The default plant runs
on a reactor.*

## What it shows

Mass of the power plant alone, for a water plant on the crater floor:

| Water per day | Power needed | Solar by laser | Solar by cable | Of it, cable and converters | Fission |
|---|---|---|---|---|---|
| 10 kg | 2.6 kW | **3.0 t** | 3.6 t | 2.7 t | 2.8 t |
| 30 kg | 7.7 kW | 9.0 t | **5.8 t** | 3.1 t | 3.0 t |
| 100 kg | 26 kW | 29.9 t | **13.0 t** | 4.1 t | 3.5 t |
| 1,000 kg | 257 kW | 299 t | **103 t** | 14.9 t | 10.8 t |

Bold marks the lighter way to bring sunlight down.

- **The cable cuts the default plant's solar option to a third.** Lasers waste most of
  what they send, 83% of it. The cable and its converters lose 12%.
- **Lasers still win for a very small plant,** below roughly 10 to 25 kg of water a day,
  where a cable's fixed mass per kilometre is too much to carry.
- **A reactor is still lighter at every size the model covers,** so no landed mass moved
  at the default settings. The size where the two are equal falls from 2.4 kW to 0.67 kW.
- **The ridge's advantage on sunlight mostly goes.** Without a reactor, the crater plant
  now lands 114.5 t against the ridge plant's 113.8 t. Against lasers it was 310 t.

## Where the numbers come from

- **Length, 8.9 km.** Shackleton is 4.1 km deep with walls averaging 30.5 degrees
  ([Zuber et al. 2012](https://doi.org/10.1038/nature11216), Table 1). That is 8.1 km of
  slope, plus the 10% for routing that a 2021 study for NASA allows.
- **Loss, 5%.** The same study's limit
  ([Robertson et al. 2021](https://ntrs.nasa.gov/citations/20210021603)). It is also close
  to the lightest choice here: allowing 2% gives 107.6 t, 10% gives 105.7 t.
- **The cable itself** is the one [v0.27](model-cable-voltage-v027.md) and
  [v0.28](model-ac-transmission-v028.md) design for a reactor, with converters and their
  radiators at each end as in [v0.41](model-terrain-shield-v041.md). The default plant's
  runs at 4.9 kV AC.

The energy store sits on the rim beside the arrays, so the cable carries only the steady
load. Beams have to charge a store on the floor, so the lasers are sized for the arrays'
full output, about twice the load.

## Where NASA's study disagrees

Robertson et al. compared the same two ideas for smaller loads and came out the other
way: **beyond 3 km, lasers were lighter than cable** at up to 50 kW. At 8 km:

| Load | Their cables | Their lasers | This model's cable and converters | This model's lasers and receivers |
|---|---|---|---|---|
| 10 kW | 6.9 t | 1.2 t | 3.2 t | 6.5 t |
| 25 kW | 10.9 t | 2.7 t | 4.0 t | 16.3 t |
| 50 kW | 15.7 t | 5.1 t | 5.3 t | 32.5 t |

Three differences explain it:

- **Lasers.** Theirs weigh 27 kg/kW. This model uses NASA's 2026 beaming station, at
  98 kg/kW with a spare laser.
- **Storage.** Their beam carries a constant load. This one also charges a store.
- **Cable.** They lay three heavy copper cables. This model lays one, in aluminium, with
  no spare. One of theirs weighs 466 kg/km at 50 kW, and this one 381 kg/km.

They also found cable gaining on lasers as power rises, which agrees with the table at the
top. If light lasers arrive, set `kLaserKgPerKw` to 27 and compare again. The check on
their cable is `robertson-2021-crater-cable` in the benchmark fixture. It is a comparison,
and nothing is fitted to it.

## In the app

- **Plant layout** at the pole has a new switch, **Solar power from the rim**, with the
  cable's length and loss below it. Laser inputs show only with lasers.
- The scene draws the cable down the wall to a substation when the plant runs on solar
  power. With lasers, the receiver and its beam are still there.
- The power panel draws the solar curve with the cable's fixed mass in it, and lists the
  cable's length, voltage, mass, and loss.
- **Old links and saved cases:** a polar case that set any laser input stays on lasers.
  A bare `?site=polar` link takes the new default, so its solar option changes.
- **Custom Site** keeps its beams, and its results do not move.

![The power panel for the default polar plant](screenshots/crater-cable/power-panel.jpg)

## Limits

- **One cable, no spare.** A second one would add about 4 t at 50 kW and 9 t at the default plant.
- **Nobody has laid a cable down a 30 degree wall.** There is no mass for the machine
  that would do it, or for anchors.
- **The route is Shackleton's.** A smaller crater needs less.
- **The conductor is sized for 20 °C.** Metal conducts better in the crater's cold, which
  would make the cable lighter.
- Lasers' own station overheads are still out, as v0.33 says.
