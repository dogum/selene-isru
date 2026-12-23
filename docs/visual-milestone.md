# Equipment and lunar environment visual milestone

## In-simulator hardware and landscape pass

The following views come from the production viewer, using High quality, daylight lock and reduced motion. To inspect a machine, choose **Assets** and its name. On a phone the same entries are under **Menu**. In **Custom Site**, switch from Planner to Explore and orbit down to the equipment. Zoom in to see the fittings.

| Excavator and hauler | Polar digging head |
| --- | --- |
| ![Excavator parked at the trench with the hauler and reactor behind it](screenshots/lunar-hardware/equatorial-fleet.jpg) | ![Ice excavator with an articulated auger and tracked undercarriage](screenshots/lunar-hardware/polar-ice.jpg) |
| ![Hub covers, grousers and triangulated wheel webs](screenshots/lunar-hardware/equatorial-hub.jpg) | ![Tower trusses in low sunlight above the crater](screenshots/lunar-hardware/polar-rim.jpg) |
| ![Regolith reactor, raised conveyor and power station](screenshots/lunar-hardware/equatorial-plant.jpg) | ![Cold processing plant and receiver on the crater floor](screenshots/lunar-hardware/polar-camp.jpg) |
| ![Equatorial airlock, steps, thermal shell and service lines](screenshots/lunar-hardware/equatorial-airlock.jpg) | ![The same design tools can place multiple instances of each asset](screenshots/custom-site/reference-explore-desktop.png) |

[Compare the desktop views](screenshots/lunar-hardware/comparison.jpg). The left column shows `3372d2c` and the right column shows this pass. Each pair uses the same site, selection, 1200 × 830 viewport and graphics settings. The cameras change with the new framing.

### Runtime inventory

The [detail registry](../packages/app/src/viewer/assets/detail/index.ts) matches each GLB by its authored root name. Fittings are authored in the Blender generators’ metre-based rest frames. The builder converts each piece to its actual mount's local coordinates before the live controls run. One mesh per mount batches different finishes with vertex colors and a shared roughness and metalness palette. A tank, solar tracker, ramp or shield carries its own fittings when it moves or disappears.

| GLB | Visible additions | Added triangles | Mounts |
| --- | --- | ---: | ---: |
| excavator | Rim webs, hub bolts, boom hoses, bucket edges and cab cameras | 15,916 | 3 |
| hauler | Wheel hardware, skip fittings, tow points, lights and roof cooler | 16,896 | 2 |
| mre-reactor | Flanged pipe joints, feed hardware, gauge and tap fittings | 13,264 | 4 |
| casting-yard | Pour mechanism, drive details and service lines | 11,964 | 2 |
| cryogenic-farm | Tank collars, handwheels, dial faces and manifolds | 14,540 | 9 |
| power-hub | Collector contacts, switchgear, thermal panels and vessel details | 18,656 | 27 |
| landing-system | Ramp hardware, service connections and lander fittings | 11,672 | 3 |
| habitat | Airlock dogs, grip strips, stair feet, windows and shield fittings | 9,844 | 7 |
| polar-excavator | Track shoes, rollers, cab sensors, boom hardware and drum tooling | 17,052 | 3 |
| sublimation-camp | Tent plumbing, connection hardware and controls | 14,080 | 7 |
| receiver-plant | Dish fittings, receiver pipework and Sabatier hardware | 14,388 | 4 |
| polar-cryogenic-farm | Vessel fittings and gauges on the polar tank spacing | 14,540 | 9 |
| polar-power-towers | Truss connections, tracker hardware and collector details | 17,736 | 6 |
| polar-nuclear-station | Vessel hardware, cable tray, switchgear and radiator fittings | 12,668 | 2 |
| polar-habitat | Polar hatch, stair supports, windows and sectional shielding | 9,724 | 7 |
| **All source assemblies** | **One of each with every optional group counted** | **212,940** | **95** |

The table counts index entries divided by three before visibility filtering. All 15 sets of fitments together use 16,600,772 bytes of geometry attributes and indices. Actual draw counts depend on camera range, plant configuration, clones, shadow maps and postprocessing. Custom Site shares geometry across copies and preserves per-instance materials. Low omits the added fittings. Desktop Medium, High and Ultra switch them out at 40, 56 and 85 m with 12% hysteresis. Mobile Medium and High use 40 m, and mobile Ultra uses 56 m. Higher detail levels also add generated surface maps for thermal coverings, machined parts and solar cells. All existing GLBs together still occupy 4,235,492 bytes.

### Ilmenite plant

Choosing ilmenite at the equatorial site now builds its own plant. It used to borrow the molten regolith reactor and leave the casting yard idle.

| Soil feed | Basalt feed |
| --- | --- |
| ![Haul road, separation tower, reduction column, and tailings heap](screenshots/ilmenite-plant/overview.jpg) | ![The crusher and mill beside the feed belt](screenshots/ilmenite-plant/separation-basalt.jpg) |
| ![Three stacked beds, cyclone, condenser, and electrolyzer stacks](screenshots/ilmenite-plant/reduction.jpg) | ![The stacker dropping tailings on the heap](screenshots/ilmenite-plant/tailings.jpg) |

- **Separation** (ILM-01) stands where the reactor did: hopper, belt, screens, magnetic drum, and concentrate bin. The crusher and mill appear only for a basalt feed.
- **Reduction** (ILM-02) stands where the casting yard did: three stacked beds, as in Eagle Engineering's design, then a cyclone, a condenser, and an electrolyzer.
- **Tailings** (TY-01) leave on a stacker. The heap is a cone holding one day's tailings at the soil's density, until the yard runs out of room at 4.6 m.
- The number of electrolyzer stacks, how full each conveyor runs, the glow in the sight ports, and the deck gauge come from the case's water, solids, reactor temperature, and conversion.

| GLB | Bytes | Triangles | Primitives | Added fittings |
| --- | ---: | ---: | ---: | ---: |
| ilmenite-beneficiation | 349,564 | 12,776 | 26 | 10,184 |
| ilmenite-reduction | 622,776 | 24,132 | 52 | 11,580 |

The site still loads eight models: these two take the place of the reactor and the casting yard, so the plant carries 11,012 fewer model triangles. The molten regolith and Moon Base scenes are unchanged, pixel for pixel. The tables above cover the original 15 models. `pnpm asset:audit --adopt` records a new model's first export as its own baseline.

### Terrain, motion and interpretation

- Since [v0.39](model-ridge-sites-v039.md) the Moon Base's named ridges stand on NASA laser altimetry instead of the generated ground described here.
- The 240 m build surface meets a stitched terrain apron and a distant ring of ridges. The outer surface is excluded from design picking. Fractured scatter, small impact rims, local grades, regolith grain and polar cliff outcrops use deterministic procedural geometry or textures.
- Earth moves with the eye to keep its apparent size stable. Stars appear only in dark lighting. Planner hides the sky. Earth, geology and bright-mode fill are illustrative artwork. The scene does not use an orbital ephemeris or a surveyed elevation map.
- The authored sites add cable supports, inclined slag transport, cooling racks, landing sectors, tank vents and mission markers. The receiver beam meets the offset aperture. Dust follows ballistic paths and vapor uses soft points to avoid opaque ambient-occlusion squares.
- Reduced motion starts the vehicles at separate working positions. Animated chassis pitch and roll use local ground samples. The original baked wheel and track meshes remain rigid relative to each chassis. The added details, plant spacing and movements illustrate the process and carry no mass, power or validated vehicle-dynamics claims.
- Equipment focus fits the visible mesh bounds into the space around the inspector. It accounts for asset position, hidden alternatives and whether the inspector sits below or beside the view.

### Reproducing the review

Run the normal build and serve the production app. Set `CHROME_PATH` and run `node scripts/capture-hardware.mjs http://127.0.0.1:4173/selene-isru/` against that preview to capture the seven equipment views above. The script uses the existing opt-in capture clock at time zero. It writes the WebGL canvas directly to JPEG.

Run `pnpm ci` for the engineering parity checks, compressed GLB tests, camera projections, sky states, terrain seams, app tests, production build and lint. Run `node scripts/audit-visual-assets.mjs --check` for the original GLB rig audit. The [Custom Site browser evidence](performance/custom-site-release.json) covers desktop placement, import, switching views, persistence, export and mobile review. Existing videos document earlier builds.

## Prior Blender export milestone

Baseline: `main` at `4f21849`. Implementation branch: `codex/visuals-3d-improvements`.

All 15 existing runtime equipment assets have been regenerated from their checked-in procedural Blender sources. This is an integrated rendering and asset-pipeline update, not a replacement simulation or a set of standalone showcase models. Engine equations, dimensions in the engineering catalog, equipment IDs, planner ports, connection topology, instance caps, and study formats are unchanged.

## Inspection and decisions

The pass began with the existing app, generator scripts, GLB loading and cloning, named-node animation bindings, Custom Site catalog/ports, camera bookmarks, terrain samplers, tier budgets, previous overhaul documents, and prior screenshots. Production baseline screenshots were captured before rebuilding or replacing the original assets. Blender 5.2 LTS ran headlessly for the authoring/export iterations; visual judgment used the actual production Three.js app, including its controls and overlays.

### Equipment

| Equipment | Changes and retained identity |
| --- | --- |
| Equatorial excavator | Correctly radial wheel grousers, suspension links, open bucket trough with cheek/back plates; articulated excavation equipment remains recognizable. |
| Hauler | Bed stiffeners, cabinet hardware, tire/metal separation; load anchor now stays at the intended bed position. |
| MRE reactor | Open feed hopper, tangent insulation/skirt panels, cleaner vessel highlights, reduced hidden cap geometry; feed gate, thermal band, gauge, tap and status nodes remain driven by existing state. |
| Casting yard | Downward-tapering hopper, open receiver collar, dark manufacturing frame; existing feed/casting animation retained. |
| Both cryogenic farms | Branch pipes and flanges visibly connect vessels to headers, insulation reads as nonmetal, valve hardware is clearer; independent tank/fill groups remain intact. |
| Equatorial power hub | Solar buslines/rims and segmented radiator faces, subdued PV and contrasting thermal surfaces; solar/nuclear visibility groups preserved. |
| Landing system | Open, downward-facing nozzle bells and leg braces; original envelope and landing role retained. |
| Both habitats | Support structure, cabinet/airlock detailing, muted glazing, polar access steps; shielding state and pressure-shell proportions retained. |
| Polar excavator | Consistent mechanical materials, weighted normals and corrected cutter joint; original low-poly track geometry retained within budget. |
| Sublimation camp | Curved ribs correctly follow all three tent shells, header branches and valve wheels; no change to sublimation physics. |
| Receiver/Sabatier | Process risers, cabinet hardware and mechanically aligned valves; existing architecture and Sabatier controls retained. |
| Polar rim towers | Segmented PV surfaces, correct tracker attachment positions and metal response; original lattice structure retained. |
| Polar nuclear station | Ceramic radiator tiles/channels and manufacturing hardware, neutral thermal shell; existing radiator sizing and architecture behavior retained. |

Thermal whites and concrete-like foundations are nonmetallic; load-bearing frames are neutral metal; orange remains the engineering accent. Small details are geometry-only and selectively applied where they survive the inspection camera distance. No image textures, HDRIs, external meshes, dependencies, or extra runtime model downloads were introduced.

### A real rigging defect, not just cosmetic work

The original generators read `matrix_world` immediately after changing object locations, before Blender evaluated the scene. Empty control pivots consequently collapsed to the asset origin. Calling `view_layer.update()` before preserving world transforms fixes those mounts without moving the resting equipment geometry. Each control records its intended Blender-space world location in `selene_bind_world_m`; the audit checks the converted glTF position, parent, name and rotation/scale basis. Front-facing MRE and polar valve/gauge rotations now use their actual Z axes. This deliberately corrects pivot translations rather than preserving erroneous identity transforms.

### Terrain, materials, light and camera

- Corrected generated tangent normal maps from `(slopeX, 2, slopeY)` to `(slopeX, slopeY, 2)`, and encoded generated albedo pixels to sRGB before tagging their textures. These address rendering errors, not merely taste. Three.js distinguishes color textures from linear non-color maps in its [color management guidance](https://threejs.org/manual/en/color-management.html).
- Removed a regular diagonal sparkle pattern from the regolith texture. Added restrained broad geology variation and seeded shallow impact bowls/rims using the same deterministic height sampler as terrain placement.
- Rocks and rover tread marks sample the terrain rather than floating on one plane; rocks exclude facility grades. Treads follow local slope. Crater strata use broken surface-following ribbons instead of floating perfect torus rings.
- Terrain now casts shadows as well as receiving them, so the polar crater wall occludes sunlight on its floor. Lowered polar emissive fill, reduced ambient washout, used near-neutral sunlight, a black upper environment and a neutral ground reflection proxy. The Moon has only a tenuous exosphere, and south-pole terrain produces long shadows: [NASA lunar environment](https://science.nasa.gov/moon/weather-on-the-moon/), [NASA south-pole shadows](https://science.nasa.gov/resource/shadows-near-the-moons-south-pole/).
- Reduced AO radius/thickness to avoid oversized dirty halos and tuned shadow bias to limit detached shadows. Friendly lighting remains the readable default; the darker mode remains available.
- Widened both site overview cameras. Focus framing uses currently visible equipment bounds, including actual rover positions, and reserves screen space for the inspector. Hidden alternative equipment no longer distorts framing. Custom Site's planner camera behavior is unchanged.
- Renderer counters now accumulate scene, shadow and post passes for the whole frame. Older HUD counts that showed only the last postprocess quad are **not comparable** to these new values.

## Export and performance

Editable `.blend` files are saved **before** static batching. Runtime export combines only leaf meshes sharing a material and a direct rig parent. Original mesh names survive as transform anchors; nodes with children and animated `FillColumn` meshes are excluded. Batches never cross tracker, tank, radiator, shielding or mechanism parents. Unused material slots are removed; GLBs retain meshopt compression.

| Metric, all 15 GLBs | Before | After | Change |
| --- | ---: | ---: | ---: |
| Bytes | 4,810,688 | 4,235,492 | −12.0% |
| Triangles | 254,232 | 249,996 | −1.7% |
| Render primitives | 1,040 | 432 | −58.5% |

These are exported full-library counts, not visible frame counts or claims of equivalent FPS gains. Shared scene geometry, particles, shadows, AO and bloom also cost time. All existing instance caps are preserved.

| GLB | Before bytes | After bytes | After triangles | After primitives |
| --- | ---: | ---: | ---: | ---: |
| casting-yard | 129,828 | 130,188 | 6,568 | 13 |
| cryogenic-farm | 533,936 | 521,776 | 35,980 | 65 |
| excavator | 376,792 | 240,868 | 13,132 | 12 |
| habitat | 216,180 | 176,388 | 10,072 | 18 |
| hauler | 337,964 | 206,784 | 11,284 | 10 |
| landing-system | 193,012 | 194,020 | 12,528 | 12 |
| mre-reactor | 742,784 | 593,472 | 41,352 | 17 |
| polar-cryogenic-farm | 469,496 | 459,016 | 29,080 | 62 |
| polar-excavator | 233,284 | 144,268 | 7,524 | 10 |
| polar-habitat | 151,256 | 148,928 | 8,208 | 18 |
| polar-nuclear-station | 198,660 | 177,804 | 9,920 | 17 |
| polar-power-towers | 444,308 | 398,532 | 23,404 | 36 |
| power-hub | 355,396 | 375,980 | 16,856 | 83 |
| receiver-plant | 174,084 | 189,388 | 10,548 | 25 |
| sublimation-camp | 253,708 | 278,080 | 13,540 | 34 |

The [before](performance/visual-assets-before.json) and [after](performance/visual-assets-after.json) audit records include meter-space bounds, hierarchy and control positions. Automated ceilings are per-asset +30% bytes, +35% triangles and at most 0.25 m change on each bounding-box face. The latter permits small access/service details, not arbitrary equipment rescaling. These are regression guards against the baseline, not independent CAD certification.

## Visual evidence and validation

The [before](screenshots/visual-milestone/before/) and [after](screenshots/visual-milestone/after/) folders contain both overviews and all 15 asset inspection views at 1440×1000, DPR 1, high tier, readable lighting and locked daylight. The scenarios/settings match; camera composition intentionally changes and animated phases are not pixel-locked. Intermediate inspection caught misplaced tent ribs, broken pivots, floating strata, normal/color encoding errors and inspector clipping; these were corrected before final capture.

| View | Before | After |
| --- | --- | --- |
| Equatorial overview | [PNG](screenshots/visual-milestone/before/equatorial-overview.png) | [PNG](screenshots/visual-milestone/after/equatorial-overview.png) |
| MRE | [PNG](screenshots/visual-milestone/before/equatorial-2-mre-reactor.png) | [PNG](screenshots/visual-milestone/after/equatorial-2-mre-reactor.png) |
| Polar overview | [PNG](screenshots/visual-milestone/before/polar-overview.png) | [PNG](screenshots/visual-milestone/after/polar-overview.png) |
| Sublimation camp | [PNG](screenshots/visual-milestone/before/polar-1-sublimation-camp.png) | [PNG](screenshots/visual-milestone/after/polar-1-sublimation-camp.png) |

Validation commands (Node 22 reference toolchain, Blender 5.2 LTS):

```sh
pnpm asset:equatorial
pnpm asset:polar
pnpm asset:mre
pnpm asset:audit
pnpm run ci
node scripts/capture-visual-milestone.mjs after
node scripts/check-visual-variants.mjs
pnpm evidence:custom
git diff --check
```

CI covers 22 Python tests, golden-output verification, generated-constant verification, 278 engine tests, 119 app tests, TypeScript checking, engine/app production builds and Ruff. New tests cover exported asset contracts, tangent normals, color-space handling, terrain/placement consistency and shadows. The full suite passed; app tests and production build were rerun after the final tread spacing adjustment.

The [variant captures](screenshots/visual-milestone/variants/) additionally verify equatorial solar, polar solar with active Sabatier, all four graphics tiers across the captures, 390×844 mobile views, and dark photo mode with its exit control. Both capture scripts completed without browser console errors. These are rendering/interaction smoke checks, not exhaustive tests of every parameter combination.

Custom Site release evidence is in [its performance record](performance/custom-site-release.json), [screenshots](screenshots/custom-site/) and [short video](media/custom-site-sandbox-demo.mp4). It exercises blank planning, placement, explicit reference import, the eight-asset/eight-connection topology, Planner/Explore switching, study persistence, download and mobile review. Headless timing is a smoke measurement, not a claim about real mobile or discrete-GPU performance. See the recorded browser, renderer and timing values rather than comparing against unrelated historical machines.

## Remaining limitations

- Equipment remains a meter-scaled engineering illustration, not fabrication CAD or a pressure-vessel/thermal/structural validation. Existing nominal planner footprints and animated tool reach are not identical physical envelopes.
- Planner ports and displayed flow arcs are semantic, footprint-relative connection markers. This pass adds plausible local plumbing but does not silently reinterpret the graph as a fully routed piping design.
- Terrain is deterministic procedural geology, not a surveyed lunar DEM, except at the Moon Base's named ridges (v0.39). Earth, stars, glow, flow particles, beamed-power graphics and friendly fill are presentation aids; visible stars and beams are not exposure-accurate lunar photography or vacuum-scattering predictions.
- Finite real-time shadow-map resolution still produces occasional bands/faceting at close range. Tiny details are deliberately omitted and no new LOD system was added. Wider site framing cannot make every machine legible simultaneously on a phone.
- The existing Custom Site smoke script does not inject a forced WebGL context loss. Automated tests and production browser smoke checks do not replace a real-device cross-browser/GPU matrix.
