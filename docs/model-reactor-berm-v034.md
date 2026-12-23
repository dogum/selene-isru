# A reactor behind a regolith berm v0.34

This continues the audit trail from
[`model-storage-beaming-v033.md`](model-storage-beaming-v033.md). The fission
reactor could stand on the surface behind its own shield or sit in a hole. NASA's
own builders' notes assume a third layout, a ring of heaped regolith around it.

**What changes:**
- **`fissionSiting: "berm"`**, a third choice beside `surface` and `buried`.
- **Its delivered shield** is `MshieldBermKg`, 2,143 kg at the reference heat.
  It grows with reactor heat as the other shields do. Past 200 m from the
  outpost it stays the same; closer in it grows as a surface shield does.
- **The plant's fleet raises the ring** before the first product: 553 t of
  regolith at the defaults (`hReactorBermM`, `rReactorBermM`).
- **The result: a berm is never the lightest siting in this model.** The option
  is there to compare, not because it wins.
- Nothing moves at the defaults, which keep the surface reactor.

> **Model boundary:** the berm's shield comes from one row of one concept study.
> No source gives the dose against a berm's height or thickness, so the berm's
> size moves only the digging. TypeScript/Python parity proves the two
> implementations agree, not that the answer is right.

## Where the numbers come from

NASA/TM-2010-216772 compares four layouts of one 186 kWt reactor at one dose
rate, 3 mrem/hr to an unshielded astronaut at the stated distance:

| Layout | Delivered shield | Distance |
|---|---|---|
| Buried in a 2.3 m hole | 2,080 kg | 100 m |
| **Inside a 2 m berm** | **2,660 kg** | **200 m** |
| On its lander with regolith packed round it | 2,250 kg | 400 m |
| On its lander as delivered | 2,980 kg | 1,000 m |

- **The shield is scaled, not copied.** The model's buried shield is FSP 2008's
  1,676 kg, lighter than this study's 2,080. Using 2,660 beside 1,676 would
  compare two studies rather than two layouts, so the berm keeps the study's
  ratio: 2,660 / 2,080 = 1.279, giving 2,143 kg.
- **Distance.** The study says the equipment above the reactor usually sets the
  shield, not the crew. So a longer separation earns nothing.
- **The ring** is drawn half-round in Figure 2-4 case B, 2 m tall. Its radius is
  not stated; the crests measure about 20 m apart in the drawing. A half-round
  ring holds pi² h² R, 395 m³.
- **Density** is 1.4 g/cm³, the compacted berm in NASA's 2026 site plan
  (Gelino et al., NTRS 20260000624).

## What it does

Landed mass with each siting at its own lightest separation:

| Plant | Surface | Berm (200 m) | Buried (100 m) | Raising the ring |
|---|---|---|---|---|
| Polar ice, 1 t/day | 22.54 t | 23.92 t | 23.00 t | 12 days |
| Equatorial MRE, 100 kg/day | 7.64 t | 8.69 t | 8.03 t | 203 days |
| Equatorial MRE, 1 t/day | 50.95 t | 52.35 t | 50.88 t | 102 days |
| Equatorial MRE, 10 t/day | 453.62 t | 449.79 t | 445.92 t | 12 days |

- **The ring is a lot of digging.** It is nine times the default plant's buried
  hole. Two excavators need 102 days, which pushes back the first product and
  moves payback from day 241 to day 313.
- **It beats a surface reactor only for the largest plants,** where a kilometre
  of cable costs more than the heavier shield. Burial beats both there.
- **What could change the answer:** a dose credit for a taller berm, a smaller
  ring, or a case where the ground is too hard to dig a 4 m hole. None has a
  source yet.

## Scene

Choosing the berm heaps a ring of regolith around the reactor in both
landscapes, open where the power feeder leaves. Its height follows
`hReactorBermM`.

![The equatorial reactor inside its berm](screenshots/reactor-berm/equatorial.png)
![The polar rim reactor inside its berm](screenshots/reactor-berm/polar.png)

## Checks

- `nasa-2010-fsp-berm` in `external-benchmarks.json`: the study's shield ratio,
  the ring's volume, and the defaults.
- v0.34 anchors in both regression suites: shield, ring, digging days, and the
  ranking against burial at three plant sizes.
- `fission-berm-200m`, plus a seventh of the sampled cases, in the parity
  vectors (224 in all).
- `bindings.test.ts`, `fission-converter.test.tsx`, `campaign-panel.test.tsx`.

## Left for later

- The energy to raise the ring, and dose against berm height and thickness.
- The study's lander-mounted layout with regolith packed around the reactor.
  *(v0.41: a hill that is already there does better than either; see
  [`model-terrain-shield-v041.md`](model-terrain-shield-v041.md).)*
