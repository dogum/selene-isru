# Custom Site release evidence

This page records the checked-in evidence for the first Custom Site release
candidate. It is a reproducible product and engineering review, not a hardware
qualification or a claim of operational fidelity.

## Review the workflow

[Watch the 45-second 1080p demonstration](media/custom-site-sandbox-demo.mp4).
The recording uses the production build with no browser chrome and follows the
same import, evaluation, Planner, and Explore paths exercised by the smoke test.

Two presentation-oriented companions tell the same product story at different
paces:

- [Watch the 60-second detailed Custom Site cinematic](media/custom-site-cinematic-60s.mp4).
- [Watch the 30-second fast Custom Site cinematic](media/custom-site-cinematic-30s.mp4).

The detailed master stages the real seeded design from blank terrain through
process placement, connections, topology validation, route inspection, and a
Planner-to-Explore fly-around. The fast cut uses shorter editorial windows from
the same fresh shots at native speed. Both are silent 1080p H.264 MP4s intended for narration,
music, or platform-native audio in post. The complete media catalog and
reproduction commands are recorded in the [video showcase](video-showcase.md).

| Blank starting point | Connected Planner | Saved design in Explore |
|---|---|---|
| ![Blank Equatorial Custom Site with the equipment catalog and planning grid](screenshots/custom-site/blank-planner-desktop.png) | ![Connected Equatorial reference design with footprints, labels, and typed routes](screenshots/custom-site/reference-planner-desktop.png) | ![The same connected design in selection-only Explore mode](screenshots/custom-site/reference-explore-desktop.png) |

On a narrow viewport, Custom Site explicitly becomes an inspect-only review
surface:

<img src="screenshots/custom-site/reference-mobile-review.png" width="390" alt="Mobile Custom Site review with an inspect-only notice, selected equipment, metrics, and no precision placement tools">

Four versioned, importable designs make the review repeatable:

- [Equatorial First Camp](examples/custom-equatorial-first-camp.v1.json)
- [Mare Ilmenite Plant](examples/custom-mare-ilmenite-plant.v1.json)
- [Connecting Ridge Base](examples/custom-connecting-ridge-base.v1.json)
- [Shackleton Ice Camp](examples/custom-shackleton-ice-camp.v1.json)

All four samples pass the version-one parser, canonical serialization,
environment/port/graph validation, topology gate, and non-zero evaluation
tests.

## Reproduce it

Build and serve the production app, then provide a local Chrome executable:

```bash
pnpm build
pnpm --filter @selene-isru/app preview --host 127.0.0.1 --port 4173
CHROME_PATH=/path/to/chrome pnpm evidence:custom -- http://127.0.0.1:4173/selene-isru/
pnpm demo:workflow -- http://127.0.0.1:4173/selene-isru/ /tmp/selene-video-candidates
```

Use `pnpm smoke:custom -- http://127.0.0.1:4173/selene-isru/` to run the same
assertions without replacing checked-in media. The automated flow:

1. opens a blank Custom Site;
2. places equipment on the canvas;
3. imports a versioned example through findings preview and explicit
   acceptance;
4. confirms a valid topology with non-zero achievable output;
5. renders the same saved document in Planner and Explore;
6. saves the case to the study library and downloads standalone JSON; and
7. verifies the narrow-screen review boundary.

WebGL context recovery is covered by deterministic viewer state-restoration
tests. Deliberate GPU-loss injection is not part of this browser run because
headless SwiftShader does not restore it reliably; that limitation is preserved
in the machine-readable evidence rather than reported as a passing browser
check.

The video is now a separate, edited production capture; `evidence:custom`
refreshes screenshots and performance without overwriting the reviewed video.
See the [video showcase](video-showcase.md) for the candidate/review gate and
the current six-asset versus eight-asset staged topology behavior.

## Measured release sample

The [browser sample](performance/custom-site-release.json) was captured on
2026-12-29 UTC in headless Chrome 159 at 1600×900 with SwiftShader. These single-run values describe software
rendering on a shared host. They are sensitive to concurrent load.

| Measure | Result |
|---|---:|
| First canvas placement commit | 1,361.1 ms |
| Import, validate, evaluate, and render | 1,782.0 ms |
| Settled animation-frame median / p95 / max, 90 frames | 16.7 / 16.8 / 16.8 ms |
| Settled reference design | 8 assets / 8 connections |
| JavaScript heap / DOM nodes | 30.08 MB / 1,238 |
| Production JavaScript / CSS at capture | 1,965,133 / 92,109 bytes |
| Mobile review load under SwiftShader | 11,143.4 ms |

The browser check skips forced GPU context loss on SwiftShader. Video
replacement uses a separate reviewed workflow.

The deterministic stress fixture separately exercises 160 assets and 159
routes. Rendering keeps all engineering state and selectable footprints while
limiting detailed models to 72 at the default desktop tier and 28 on mobile.

## Model disclosures

Custom Site is a screening compiler over the existing simulation. A saved
document is normalized and validated, its typed graph is compiled into an
effective scenario, then the existing physics engine evaluates the achievable
case. The Custom Site compiler is TypeScript-only; its design graph and spatial
screening terms are not independent Python parity or hardware validation.

### Installed capacity

- One rated process instance represents one complete **1,000 kg/day** baseline
  train. This is a design allocation based on the SELENE v0.1 default target
  and continuously sized subsystem correlations, not a vendor equipment
  rating.
- One configured power-source unit represents **1.25 MW** of nameplate output
  before route loss. This is a screening allocation above the v0.1 default
  equatorial grid point, not a selected flight power system.
- Only enabled assets with their capacity-required ports connected count as
  installed capacity. Unsupported asset kinds remain topology-capable but state
  that quantity scaling is not modeled.

### Power-route screening

Power routes use a level, two-conductor 1.5 kV DC aluminum feeder:

```text
R = 2ρL/A
P_loss = (P_load/V)²R
P_source = P_load + P_loss
m = 2LAρ_m × 1.25
```

The inputs are a 70 mm² conductor area, `ρ = 2.82e-8 Ω·m`, aluminum density
`ρ_m = 2,700 kg/m³`, and a 25% installed-mass allowance. Persisted X/Z route
length drives the calculation. Terrain-following length, voltage conversion,
switchgear, thermal derating, redundancy, protection, and detailed installation
design are excluded.

A source divides its output equally over its cables. An ilmenite plant's hub divides it by load
instead: see [v0.60](model-planner-ilmenite-v060.md).

### Granular-haul screening

Supported granular material routes add rolling-resistance work:

```text
E = m_feed × L × Crr × g_lunar × 9 / η_drive
```

The screening assumptions are `Crr = 0.05` and a loaded-plus-empty round-trip
mass ratio of 9. Grade, trafficability, wheel slip, dispatch queues, fleet
availability, and route conflicts are excluded.

Product, construction, logistics, and unsupported material routes report
measured planning length without inventing a mass, power, or throughput
penalty. Inspectors expose the equation, units, maturity, evidence, and limits
for every applied spatial term.

## Release boundary

Desktop provides the full create → place → connect → validate → evaluate → save
→ export loop. Mobile provides honest selection and inspection, not precision
editing. Planner owns footprints, grid, placement, transforms, and routing;
Explore deliberately limits interaction to camera navigation and selection
while rendering the same persisted document.

The release candidate remains a mission-concept sandbox. Its results are useful
for transparent architecture screening and relative comparisons, not detailed
site engineering, hardware procurement, safety decisions, or mission
certification.
