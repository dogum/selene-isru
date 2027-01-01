# Lights on the ridge · 3.4

[Compare four frames](dist/feel.html) · [Controls and comfort](ACCESS.md) · [Winter field guide](NIGHT.md)

## Walk the night shift

Turn on the **speaker** or use **Esc → Settings**. In a helmet the strongest sounds travel through the boots. Stop near a press for the return stroke. Walk beside a loaded conveyor and away from it. A falling motor pitch follows a power shortfall, a freezing drive starts to labour and a solar storm breaks into the radio. The score uses the game's real-time synthesizer. The four arrangements leave space for the machinery and for silence.

**Y** shows the forecast. Look at a home grid, set **Reserve at dusk** and walk out at shadow. Vital loads keep access to storage. Look for the change in yard lamps. A surplus on that grid can still keep the workshop lit. Dark pipes and belts can lead to a sleeping endpoint. Mast lights and road markers show dispatch and existing vehicle activity. There is no extra electrical bill for these visual cues.

- Look at a cooling pump from within 12 m. **E** starts a 350 W heater. If there is too little power, the next offer raises the installation to vital priority. It shares that priority with the bunks. A disconnected source still needs a working cable.
- A running heater shows its progress at the reticle. Watch for the orange heat bands, receding ice around the joints and the return of the pump motor. A thermal jacket leaves a quilted outer layer.
- At a worn drive, **E** starts 45 seconds of free hand service. Point and click for the full equipment card if you want to inspect first. Planning, spare kits, thermal storage and network controls remain on Night watch.
- Pausing a belt or pipe from its own card holds the cargo. Resume from that card. An open feeder in the line editor is still a cut. Open a breaker at the switchboard for a planned shutdown.

Switch to **Pad** during ascent. Dust leaves the deck on low arcs. Nearby crew turn to the ship. Launch vibration scales with proximity and can be disabled. In orbit, lights are projected from actual installations onto the moving lunar surface. A ship can lose sight of home beyond the horizon. The flight patch keeps a live view of the electrical state.

## Measure a busy base

From the title, choose **Field guide → Graphics & credits → Full detail → Run 36-second graphics test**. In a shift, the question mark opens the same guide. Keep the new tab visible. Select **Copy results** and include your GPU or phone model and browser. On a laptop, note whether you were on battery. Repeat at the same window size and browser zoom. Press **I** in your own colony for a rolling measurement.

The test restores a disposable Meridian in a separate tab with writes disabled. The test clock starts inside a charged winter crossing. The factory and trucks run on the standard tick with catch-up capped on slow frames. The launch director samples a guided flight for the pad pass without ordering a second ship. The HUD is hidden. Two seconds of warm-up precede six nominal six-second views. Each view gets at least one frame even on a software renderer. Backgrounding, or ending the test early, cancels the run.

| View | Work being measured |
| --- | --- |
| Village | Ground lighting, reflective windows and nearby detail |
| Waterworks | Moving across multiple loaded buildings |
| Motor pool | Driving-height pass through service traffic |
| Foundry | Close machinery, light pools and route hardware |
| Pad camera | Guided launch, ballistic ejecta and deck |
| Overview | Distant colony, survey surface, lighting and freight |

FPS is frames divided by elapsed time. p95 and p99 are nearest-rank frame intervals in milliseconds. Lower is steadier. Draws and triangles are independent maxima including the shadow pass. The test fixes the selected mode for comparison. Auto uses its starting preset here. In play it first reduces supersampling after sustained slow frames and can fall back to Light. Ultra raises the pixel budget to 8.4 million, the shadow map to 4096 square, the near machinery budget to twelve, anisotropy up to 16× and launch dust density. Native screen size and device limits still apply.

## Rendering notes

Faraday has long, closely sampled runs to the ice field. One building count said little about the cost of all those fittings. The original visibility shortcut applied to Meridian alone. Real-ground colonies now share the same clipped spans and nearby machinery budget. A route keeps its deck and supports at range but loses centimetre-scale trim. Distant runs outside the light tile skip the depth pass. Small stones and the operator's stitched suit get cheaper with distance. Freight, collision, grading, inventory and all saved routes keep their simulation coordinates.

A 512-square local lighting texture covers 320 m around the camera's ground focus. Terrain, machines and vehicles sample it. The light field approximates spill across slopes and buildings. Each fixture does not cast a separate shadow. A single batch draws glints. The sun keeps directional shadows. Centred floodlight housings follow the levelled deck and the windows follow the fitted habitat. A blend of differently rotated soil samples reduces repetition from above. Boot and vehicle wear are session marks. The game reconstructs lighting, frost and mechanical wear from the save.

The five close-up rebuilds are the rack, assembly cell, water station, smelter and warehouse. They previously shared simple or repurposed shapes. Now look for exposed clamps, the service faces on the reclaimer, the hot tap and stock handling gear. A dedicated frame press also replaces the bench stand-in. Fittings are reserved for the near view.

## Verification

The [comparison](dist/feel.html) uses the same 3.3 Packet Bay records in both WebGL builds, Full detail, 1,104 × 658, Chromium with SwiftShader. The first two views release shadow reserve and advance two seconds. The pump uses a controlled frozen state on the same water station. The fourth frame uses the same pad camera selection and the same Scout at 1.9 seconds. The lens and tracking changed in that shot. Frames were captured from the canvas and converted to WebP with no exposure or colour adjustment.

The captures below count triangle submissions in both the main view and shadow depth pass. These are single frames. The first two rows use the same two camera poses in sequence on both builds. The four gallery shots were measured before the final distant-shadow trim. The pad view deliberately shows more scenery.

| Full detail view | 3.3 | 3.4 | Change |
| --- | ---: | ---: | ---: |
| Faraday, looking down the ice route | 1,548,600 | 960,362 | −38% |
| Meridian, habitat arrival | 1,230,573 | 1,183,675 | −4% |
| Packet Bay, winter overview | 607,002 | 477,408 | −21% |
| Packet Bay, yard | 922,317 | 809,607 | −12% |
| Frozen reclaimer | 757,262 | 576,761 | −24% |
| Pad at T + 1.9 s | 363,733 | 440,094 | +21% |

On the Faraday frame, decks and ports fell from 573,144 triangles to 199,728. The old frame also submitted 119,316 triangles of direction arrows. The new code drops arrows beyond 110 m. The display counters now start before drawing the shadows. For a fair baseline both builds were instrumented at draw submission.

The four-hour unattended check counts only its final hour. All 30 recipes and 109 freight lines moved, seven shadow passages occurred and an orbital ship flew and returned. Tests separately exercise pause and resume across a save, a severed feeder, reserve shedding, thawing, service, controller input, accessible settings, turn clearance, frost, music scheduling and the flight views.

Hardware frame targets remain open. The cloud machine uses CPU rasterization. The 2.3 quiet-base frame times and this winter run have different workloads. Physical gamepad feel, phone thermals and the mix through real headphones still need hardware testing. Some older dialogue names default keys. Typing a name and fine drag operations work best with a keyboard and pointer.
