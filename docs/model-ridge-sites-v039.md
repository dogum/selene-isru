# Real ridges for the Moon Base v0.39

This continues the audit trail from
[`model-moon-base-v038.md`](model-moon-base-v038.md). The Moon Base stood on an
invented ridge, lit by one study's numbers for Shackleton's rim. NASA's
candidate areas differ a great deal in light and shadow, and its elevation maps
of them are public.

**What changes:**
- **Six real ridges to choose from** (`ridgeLocation`), each with its own
  sunlight and its own ground in the 3D scene. Connecting ridge is the default.
- **The Moon Base default moves** from 71% sunlight and a 117 h shadow to 93%
  and 101 h. Its solar option falls from 307 t to 253 t. The plant runs on
  fission, so its landed mass moves by less than 0.1%.
- **Sunlight by hand is still there:** the generic ridge keeps the two sunlight
  inputs and the invented scene. Cases and links saved with hand-set sunlight
  stay on it.
- **The other two sites do not move.**

> **Model boundary:** the sunlight figures are computed from NASA elevation maps,
> not measured on the ground. They are comparisons between ridges, not a site
> survey.

## The ridges

> Superseded in part by [v0.40](model-mre-reactor-v040.md): with a small reactor's
> real heat loss the Phase 1 pilot runs on fission on all six ridges, and the
> solar masses below rise about 4%.

| | Position | Sunlit | Longest shadow | Solar option | Phase 1 pilot runs on |
|---|---|---|---|---|---|
| Connecting ridge | 89.45°S 222.8°E | 93% | 101 h | 253 t | solar |
| Shackleton rim | 89.78°S 204.1°E | 86% | 68 h | 183 t | solar |
| Peak near Shackleton | 88.81°S 123.8°E | 85% | 186 h | 448 t | fission |
| de Gerlache rim | 88.67°S 291.6°E | 84% | 148 h | 364 t | fission |
| Malapert massif | 85.97°S 357.7°E | 82% | 280 h | 660 t | fission |
| Leibnitz beta plateau | 85.41°S 31.7°E | 78% | 309 h | 728 t | fission |

> **Superseded by [v0.48](model-light-order-v048.md):** storage now follows the real order
> of shadows, so most of these solar masses rise.

The solar option is for the default tonne a day of oxygen plus the camp; fission
does the same for 31.5 t everywhere.

- **The longest shadow decides, not the average.** Shackleton rim is sunlit less
  often than Connecting ridge, yet its solar plant is the lightest because its
  longest shadow is a third shorter.
- **Location flips the smallest plant only.** NASA's Phase 1 pilot goes solar on
  the two brightest ridges and stays on fission on the other four. Phases 2 and
  3 choose fission on all six.
- **Height matters as much as place.** On Shackleton's rim a mast at 10 m sees
  the Sun 86% of the time and the ground beside it 23%.

![Skyline and the Sun's yearly path at each ridge](screenshots/moon-base/skylines.png)

Away from the pole the Sun's path tilts. At Malapert and Leibnitz it dips below
the hills on the far side from Earth for days at a time in winter.

## How it is computed

`python/tools/ridge_sites.py` does all of it, offline. The app and the engine
carry only the results.

1. **Pick a spot.** On NASA's 5 m map, keep ground under 5° of slope across
   240 m, with less than 8 m of relief about that slope where the plant stands.
   Of the eight brightest such spots on NASA's sunlight map, take the one whose
   mast sees the most Sun.
2. **Trace the skyline** from 10 m up, in 720 directions out to 300 km, over the
   Moon's curve. The 5 m map covers the first few kilometres and NASA's 240 m
   polar map the rest.
3. **Follow the Sun** hourly for 18.6 years with JPL's DE440s ephemeris, and
   count how much of its disc clears the skyline.
4. **Reduce to the model's two numbers.** Sunlight is the average share of the
   disc in view. The longest shadow is the longest spell with less than half of
   it. The model runs those as one lit spell and one dark spell.

## Check

- **NASA's own sunlight map.** At 25 random spots in each area, the same method
  at ground level lands within 3–6 percentage points RMS of NASA's
  (correlation 0.89–0.99), and 1.5–4 points low on average.
- **Against that map at the six building spots,** the 10 m figures sit 5 to 11
  points above NASA's ground-level ones. Both test suites pin that.
- **Glaser et al. 2014** put the best spot on Connecting ridge at 95.7% from
  10 m, with 3 to 5 days of darkness. This spot, chosen for flat ground too, gets
  92.6% and 4.2 days.

## The scene

- **Inside 240 m the ground is NASA's 5 m elevation, to scale.** The plant's
  equipment still stands on graded benches. Soil texture and craters under about
  10 m are generated, because the map cannot resolve them.
- **Beyond 240 m distance is compressed**, and every point is drawn at the angle
  it is really seen at from the mast, so the skyline is the one in the chart.
  Valleys hidden behind a nearer crest are filled to just under the sight line.
- **The scene is turned** so that Earth's true bearing is where Earth is drawn.
  Earth's size and height are still artwork, and the Sun is still lifted to
  about 7° so the plant can be seen.
- One 46 KB file loads per ridge. If it fails, the invented ridge stands in.

![Shackleton rim](screenshots/moon-base/shackleton-rim.png)
![Malapert massif](screenshots/moon-base/malapert-massif.png)

## What stays out

- **Uncertainty in the ground** (partly answered in [v0.50](model-sharper-ground-v050.md)). About 90% of the 5 m pixels are interpolated
  between laser tracks, and picking the brightest spot favours lucky errors. NASA
  gives no error map for Malapert.
- **The real order of light and shadow** (done in [v0.48](model-light-order-v048.md)). Many short shadows and one long winter
  one are run as a single average cycle. An imported profile can still carry a
  real one.
- **Other mast heights,** and arrays shading each other.
- **The polar crater plant** keeps its Shackleton-rim study values.
- Whether NASA would build at any of these spots.

## Tests

- v0.39 anchors in both regression suites.
- `mazarico-2011-ridge-sunlight` in `external-benchmarks.json`, in both suites.
- `ridge-terrain.test.tsx`: every ridge's file, level ground, no step at 240 m,
  a plausible skyline, the fallback, the rail, and the case summary.
- `legacy-params.test.ts`: saved cases and links keep their hand-set sunlight.
- One hand-set ridge case in the golden vectors (238), and the ridge samples
  spread over all seven choices.
