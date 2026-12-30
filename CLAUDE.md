# CLAUDE.md

Guidance for AI assistants working in this repository.

**Working on the colony game under `game/`?** Read [game/DESIGN.md](game/DESIGN.md)
first. It defines the player experience, nine design rules and how to finish a
task. Follow [Phase III in the game roadmap](game/ROADMAP.md#phase-iii--make-it-a-game)
for the order of work. The engineering simulator has its own model boundaries below.

## What this project is

SELENE-ISRU is a **single-page, fully client-side engineering trade-space
simulator** for a conceptual lunar ISRU (In-Situ Resource Utilization) chain.
Change an input; the physics engine re-runs synchronously (well under a
millisecond) and the 3D diorama, energy Sankey, mass manifest, mission count,
and KPIs all re-render on the same frame. There is no server, no debounce, and
no worker thread — keep it that way.

It ships as a static site deployed to GitHub Pages from `main`
(<https://dogum.github.io/selene-isru/>).

**Model boundary (repeat it in docs and UI copy):** this is a conceptual
systems and comparative trade tool — not a flight, hardware, safety, cost, or
mission-readiness model. TypeScript/Python parity proves *implementation
agreement*, not physical validation. Never describe a result as validated
hardware performance.

## Repository layout

```
constants/constants.json     single source of truth: values, units, bounds, citations
packages/engine              TypeScript physics engine (zero runtime deps, pure ESM)
  src/constants.ts             GENERATED from constants.json — never hand-edit
  src/normalize.ts             clamps inputs to bounds, emits `param-clamped` warnings
  src/modules/*.ts             process models (electrolysis, excavation, power, cryo, …)
  src/site-design/             Custom Site: schema, catalog, connections, placement,
                               validate, evaluate (TS-only screening layer)
  scripts/gen-constants.ts     codegen + `--check` mode used by CI
  scripts/check-size.mjs       400 KiB ratchet on built JS output (see below)
  test/                        parity, conservation, regression, benchmarks, site-design
packages/app                 React 18 + Three.js frontend (Vite)
  src/state/store.ts           zustand store: setParam → simulate() → render + URL sync
  src/viewer/                  vanilla Three.js `Viewer` class (NO react-three-fiber)
    bindings.ts                  SimResult → scene-parameter contract (tested)
    post.ts                      EffectComposer: GTAO, bloom, SMAA, output
    textures.ts                  procedural PBR maps + PMREM environment
    dioramas/                    equatorial, polar, ridge, custom (dynamic planner) scenes
    assets/                      GLB-backed hero equipment wrappers
  src/components/              control rail, KPI strip, panels, mobile shell, site-design
  src/site-design/             draft persistence, editor operations, perf budgeting
  src/analysis/                causal trace, process helpers, study export
python/selene_isru            independent Python mirror of the same equations
python/tools/generate_golden.py  writes packages/engine/test/golden_vectors.json
assets/blender/              reproducible Blender/Python hero-asset generators + .blend
assets/colony/               converts the colony game's crew, rovers, and landers to GLB
scripts/*.mjs                puppeteer-core capture scripts (screenshots, demos, evidence)
docs/                        specs, audits, release evidence, screenshots, media, examples
```

## Toolchain

Node 22, pnpm 10.33 (`packageManager` is pinned), Python 3.11 via
[uv](https://docs.astral.sh/uv/). pnpm workspace = `packages/*`.

```bash
pnpm install --frozen-lockfile
uv sync --project python --locked --group dev
```

## Commands

```bash
pnpm dev                # app dev server on http://localhost:5173
pnpm build              # engine build then app production build
pnpm test               # engine vitest then app vitest
pnpm run ci             # local gate: golden + constants + pytest + ruff + tests + build
                        # (NOT identical to CI — see "CI and deploy")
pnpm generate:golden    # regenerate golden vectors from the Python mirror
pnpm check:constants    # assert src/constants.ts matches constants/constants.json

uv run --project python pytest python/tests
uv run --project python ruff check python          # line-length 120, target py311
```

**Gotcha — build the engine before touching the app.** `packages/app` imports
`@selene-isru/engine` through its `dist/` exports. On a fresh clone,
`pnpm --filter @selene-isru/app test` (and `pnpm dev`) fail with *"Failed to
resolve entry for package @selene-isru/engine"* until you run:

```bash
pnpm --filter @selene-isru/engine build
```

CI orders it correctly (engine test → engine build → app test → app build);
root `pnpm test` does not, so build the engine first.

All capture scripts need a Chrome/Chromium binary and resolve it the same way:
`CHROME_PATH`, then `PUPPETEER_EXECUTABLE_PATH`, then the usual macOS and Linux
install locations. They differ in what they point at:

- **Production preview** (pass `http://localhost:4173/selene-isru/`): `capture-cinematic-demo.mjs`,
  `capture-custom-site-cinematic.mjs`, `capture-analysis-demo.mjs`,
  `capture-video-set.mjs`, `capture-custom-site-evidence.mjs` — all video and
  Custom Site evidence/smoke commands.
- **Dev server** (`http://localhost:5173` by default): `capture-screens.mjs`
  — i.e. `screenshots`.

`capture-screens.mjs` waits for `networkidle0` before capturing. That is deliberate — it
keeps a capture from catching a half-built scene — but it never settles under
some headless Chrome builds even when no requests are outstanding, so a capture
can time out in a container while the app itself loads fine. Check with a
`domcontentloaded` navigation before assuming the app is broken. The video recorder
(`video-capture.mjs`) and the Custom Site script (`evidence:custom`, `smoke:custom`) wait
for the scene and then for no open requests instead, which is as strict and works in a
container.

Software rendering takes 2–3 s per 1080p video frame on one core. Run the four pieces
(`demo:cinematic`, `demo:custom-cinematic`, `demo:workflow`, `demo:analysis`) side by side
into one candidate directory rather than `demo:videos`, against a copy of `dist` that
nothing else rebuilds.

**Video capture also needs `ffmpeg` and `ffprobe`**, which the Toolchain section
above does not install:

- All videos use `video-capture.mjs`, which checks the tools before capture
  and honours `FFMPEG_PATH` / `FFPROBE_PATH` (otherwise uses `PATH`).

`evidence:custom` writes screenshots and performance evidence only. Video is a
separate candidate-first workflow; it must never replace released media before
technical, complete-timeline and playback review. `smoke:custom` writes no
evidence. Neither command needs `ffmpeg`.

```bash
pnpm screenshots               # docs/screenshots against a dev server
pnpm smoke:custom -- <url>     # Custom Site browser workflow, writes nothing
pnpm evidence:custom -- <url>  # same workflow + regenerates screenshots/perf
pnpm demo:cinematic -- <url> <candidate-directory>
pnpm demo:custom-cinematic -- <url> <candidate-directory>
pnpm demo:workflow -- <url> <candidate-directory>
pnpm demo:analysis -- <url> <candidate-directory>
pnpm demo:videos -- <url> <candidate-directory>
pnpm verify:videos -- <candidate-directory> <review-directory>
pnpm asset:mre                 # regenerate hero assets (each requires Blender on PATH)
pnpm asset:equatorial
pnpm asset:ilmenite
pnpm asset:polar
pnpm asset:audit               # check bounds, pivots, budgets (--adopt records a new model's baseline)
```

## The rules that matter

### 1. `constants/constants.json` is the single source of truth

Every shared value, unit, slider bound, description, and citation lives there.
Entries are `kind: "physical"` (→ `PHYSICAL_CONSTANTS`), `kind: "parameter"`
(→ `PARAM_META` + `DEFAULTS`), `kind: "soil"` (→ `SOILS`), `kind: "light"` (→ `RIDGE_LIGHT`), `kind: "mare"` (→ `MARE_SITES`), or `kind: "dose"` (→ `DOSE_CURVES`).

- `packages/engine/src/constants.ts` is **generated**. Its header says so.
  Edit the JSON and run `pnpm --filter @selene-isru/engine gen:constants`.
- `pnpm check:constants` fails CI if the generated file drifts.
- Python reads the same JSON through `python/selene_isru/constants.py`.

### 2. TypeScript and Python must stay numerically identical

Every core process equation exists twice: `packages/engine/src/modules/*.ts`
and `python/selene_isru/modules/*.py`. The two mirror each other closely —
`secSubJPerKg` ↔ `sec_sub_j_per_kg`, `simulateThermal` ↔ `simulate_thermal`,
camelCase result keys preserved on both sides.

`python/tools/generate_golden.py` Latin-hypercube samples the full parameter
box (200 points, seed 42, plus named corner scenarios) and writes
`packages/engine/test/golden_vectors.json` (277 vectors) plus
`dynamics_vectors.json`. `packages/engine/test/parity.test.ts` asserts the TS
engine reproduces **every numeric leaf to 1e-9 relative / 1e-12 absolute
tolerance**. CI regenerates from Python and runs `git diff --exit-code` on the
vector files — a one-sided model edit breaks the build.

So, for any model change:

1. Edit `constants/constants.json` if a shared value moved.
2. Update the TS module **and** the Python module together.
3. Run `pnpm generate:golden` and commit the regenerated vectors.
4. Deliberately update regression anchors in
   `packages/engine/test/regression.test.ts` / `python/tests/test_regression.py`
   and say why in the commit message.
5. Run `pnpm run ci`.

Conservation invariants, external analytical anchors
(`test/fixtures/external-benchmarks.json`), and model-depth tests are separate
from parity vectors — parity agreeing does not mean the physics is right.

### 3. The app must not re-derive physics

`packages/app` consumes only the engine's public API: `simulate`,
`simulateTimeseries`, `evaluateSiteDesign`, `sampleUncertainty`, `campaignTimeline`, `refuelTimeline`, `sizeToDemand`, `DEFAULTS`,
`PARAM_META`, `PHYSICAL_CONSTANTS`, `normalizeParams`, and the exported pure
helpers (e.g. `pCritKw`, `solarSlopeAtYear`, `nuclearSlopeAtYear`,
`plantOnRidge`, `beamEfficiency`, `beamCapture`, `beamHardware`, `braytonCycle`, `braytonCycleAt`, `braytonOperating`, `radiatorTemperaturesK`, `radiatorFluxWPerM2`, `fissionEfficiency`, `fissionShieldKg`, `shieldDistanceFactor`, `lineEfficiency`, `cableDesign`, `cableMassKg`, `cableInputKw`, `cableEfficiency`, `converterEfficiencies`, `reactorEarthworkKg`, `landingZoneGeometry`, `landingPadDesign`, `arrayDust`, `landingDustMgCm2`, `habitatCoverKg`, `coverGPerCm2`, `galacticDoseMSvPerDay`, `stormDoseMGyEq`, `DOSE_CURVES`, `wheelDustReachM`, `powerStrings`, `stringFixedKg`, `horizonKm`, `terrainClearKm`, `nuclearSpecificKgPerKw`, `radiatorM2PerKw`, `shieldMassKg`, `shieldRefKwe`, `fissionScaleFactor`, `nuclearMassAtKwe`, `reactorFleet`, `nearTermFission`, `landerEngine`, `makesLanderFuel`, `fuelsLander`, `fissionCrossoverKw`, `solarMassAtKwe`, `craterCabled`, `craterBeamed`, `cableLink`, `nightStore`, `conversionKgPerKwe`, `payloadPerMissionKg`, `sortiePropellantKg`, `haulTerms`, `depotFlight`, `ilmeniteSoilPerKgO2`, `oxideModelYield`, `feedSoil`, `fedSoilType`, `soilOxygenKgPerKg`, `SOILS`, `groundTemperatures`, `RIDGE_TEMPERATURES`, `RIDGE_LIGHT`, `measuredRidge`, `MARE_SITES`, `mareSite`). If a UI
component needs a number, add it to a `SimResult` field or export a pure helper
from the engine — do not re-implement an equation in a component.

Scene tuning is the one place with *intentionally* derived numbers, and it is
centralized in `packages/app/src/viewer/bindings.ts` (log/sqrt normalizations,
clamps, instance caps, glow and fill mappings). Diorama and asset classes must
call those helpers rather than encode an engine quantity's range themselves —
otherwise a model change that shifts a magnitude leaves the visuals wrong even
after every binding helper is updated, with no test to catch it.

The mappings that depend on engine output ranges live in `bindings.ts` and are
unit-tested in `packages/app/test/bindings.test.ts`. What legitimately stays
inline is arithmetic with no range assumption — a product of two fractions
(`illumination * receiverVisibility`), a phase wrap, animation-local values,
and caps driven by the graphics tier rather than by model output (`quality.
effectCap`, `quality.rockCap`). **The test: if changing the model could make
the number wrong, it belongs in `bindings.ts`.**

When auditing for stragglers, grep on more than numeric literals. Two survived
an earlier sweep of this file precisely because they hid behind indirection —
`Math.min(FLAG_CAP, result.logistics.nMissions)` used a named constant, and the
panel-rack count derived from a local rather than touching `result.` on the
same line. Search for the *engine field names* as well as the arithmetic.

Aging slopes are the worked example of the rule. `PowerTrade.tsx` once computed
`betaT`/`alphaT` itself while asking the engine only for the crossover, so the
plotted curves could drift away from the crossover plotted beside them. The
engine now exports `solarSlopeAtYear` and `nuclearSlopeAtYear`,
`pCritDynamicKw` is built from them, the component consumes them, and
`packages/engine/test/power-slopes.test.ts` asserts the crossover stays
reconstructible from the slopes. Since v0.22 the fission mass is no longer
linear, so the engine exports the whole curve (`nuclearMassAtKwe`) and the
crossover found on it (`fissionCrossoverKw`); the chart draws the one and
marks the other. Prefer that shape — export the shared term,
consume it, test the agreement — over duplicating an expression into the UI.

### Sites

`site` is `equatorial`, `polar`, or `ridge` (the Moon Base). Two questions
decide most branches, so ask the one you mean rather than naming a site:
`minesSoil(site)` (equatorial and ridge run a soil plant) and
`hasPolarLight(site)` (polar and ridge have an illumination fraction, not a day
and night), both in `packages/app/src/lib/sites.ts`. The soil melted is `feedSoil(params)`, never the oxide inputs, which only hand-set soil reads.
The crater plant takes solar power down a cable or by laser (`craterSupply`), and only the equatorial plant offers ilmenite. `plantOnRidge(params)` asks whether
the polar plant has moved up to the ridge (`polarLayout`), leaving its mine in the crater;
that is a layout of the `polar` site, not the `ridge` site. Custom Site's ridge takes
the equator's molten regolith kinds (`SOIL_SITES` in the catalog), never the ilmenite ones. `ridgeLocation` names a real ridge,
whose light `polarLight()` and ground temperatures `groundTemperatures()` return, or `manual`,
which reads the inputs. `mareLocation` does the same at the equator: `mareSite()` returns a named
Apollo area, whose soil and night the engine applies itself, while the rail's `marePatch` sets
the two ilmenite inputs so they stay free to move. `RidgeDiorama` extends
`EquatorialDiorama` with a `SoilSiteLayout`, so a change to the shared plant
shows at both.

### 4. Engine constraints

- Zero runtime dependencies, pure ESM, strict TS (`exactOptionalPropertyTypes`,
  `noUncheckedIndexedAccess`).
- `scripts/check-size.mjs` enforces a **400 KiB** comment/whitespace-stripped JS
  budget. See [Size budget](#the-size-budget-is-a-ratchet-not-a-ceiling) — it is
  a tripwire against accidental bulk, not a load-time target.
- **Units are mixed and explicitly annotated — there is no SI invariant, not
  even internally.** Most process equations are SI (J, W, K, m, kg, s), but
  hours, days, years, and watt-hours appear *inside* the physics, not only at
  the API boundary:
  - `modules/power.ts` sizes storage as `EstorageWh = (Pgrid * nightHours) / …`
    — watts × hours, in Wh.
  - `pCritDynamicKw` uses `missionYears` directly as a degradation exponent.
  - `simulateTimeseries` in `index.ts` integrates over `dtHours`, accumulating
    `deliveredWh += loadW * dtHours` and converting daily rates with `/ 24`.

  Explicit conversions (`SECONDS_PER_DAY = 86_400`, `J_PER_KWH = 3_600_000`)
  appear where an SI quantity meets one of these, but they are local to the
  expression that needs them. **Read the annotation on every quantity you touch
  and never assume a unit from context** — adding a "missing" seconds
  conversion to an hours-based formula corrupts it just as surely as omitting a
  needed one. The authority is the `unit` field in `constants/constants.json`
  for parameters and the JSDoc unit comment for result fields; keep annotating
  both, and put the unit in the field name (`secElec_JPerKg`, `gridPowerW`,
  `cycleHours`) as the existing code does.
- Out-of-range inputs are clamped in `normalize.ts` with a `param-clamped`
  warning rather than throwing. `simulate()` should not throw on user input.
- `simulate()` must stay fast and synchronous — no async, no caching layers.

#### The size budget is a ratchet, not a ceiling

`limitBytes` in `check-size.mjs` is not derived from a load-time target or any
measurement. It has been raised twenty times — 50 → 96 → 112 → 128 → 144 → 160 → 176 → 192 → 208 → 224 → 240 → 256 → 272 → 288 → 304 → 320 → 336 → 352 → 368 → 384 → 400 KiB —
each time to a round number just above what the engine then weighed, with a
comment naming the feature that caused the growth. Nothing breaks one KiB over;
`three.js` alone is roughly 9× the whole engine, so the engine has never been
what determines page load time.

The check exists to make growth **visible**. You cannot quietly add bulk,
because the build fails and getting past it requires editing `limitBytes` and
writing a line explaining why — that line is the artifact the check is really
for.

The current build sits at ~396 KB of ~410 KB. A ratchet
normally reads nearly full. Don't treat that as a crisis, and don't
contort engine code to avoid a raise. Judge the *reason* instead:

- **Raise it** for a new process model, more parameter provenance, or another
  disclosed evaluation layer — that is the project working as intended. Update
  the comment to name what grew, in the style of the existing entries.
- **Don't raise it** for a runtime dependency added to a package advertised as
  zero-dependency, a large data table that belongs in `constants/` or a fixture,
  or app-only logic that should live in `packages/app`. This is the case the
  check was built to catch, and it keeps catching it at any ceiling.

Roughly a fifth of the current budget is `constants.js` — generated metadata
shipping every parameter's unit, description, bounds, and citation to the
browser. That is the explainability requirement (§7) paid for in bytes, and it
is deliberate.

### 5. Custom Site (`site-design`) is a separate, disclosed layer

`packages/engine/src/site-design` is a **TypeScript-only** evaluation layer
around the shared process model. Its capacity and cable/haul route screening
equations are *not* Python-parity-validated and must never be presented as
such; they are disclosed in the planner UI and covered by dedicated
deterministic unit tests (`site-design-capacity.test.ts`,
`site-design-evaluation.test.ts`, `site-design.test.ts`).

When changing it:

- Preserve versioned parsing and canonical serialization (`schema.ts`, current
  document `version: 1`), or add an explicit migration.
- Keep catalog kind IDs and port IDs stable — exported designs reference them.
- State each new rating or distance effect's equation, units, evidence,
  maturity, and exclusions in the evaluator and in release docs.
- Add/refresh importable fixtures in `docs/examples/*.v1.json` (covered by
  `packages/app/test/custom-site-examples.test.ts`).
- Run `pnpm smoke:custom` against a production preview.
- Design Check must keep incomplete, dangling, or incompatible topology from
  reporting nominal output — planned vs. achievable output stays distinct.
- At the equator the equipment placed decides the process: `siteSoilProcess(design)` is
  `ilmenite` when ilmenite equipment is enabled and no MRE reactor is, else `mre`, and
  `canonicalSiteDesign` sets `equatorialProcess` to it. Enabling both is an error. Kinds that
  belong to one process carry `process` in the catalog, and `requiredSiteConnections(design)`
  gives that process's steps.
- `canonicalSiteDesign` pins `polarLayout` to `crater` and `metalUsedKgPerYear` to 0: tankers and
  the casting shop have no catalog kind. Every input the planner fixes is in
  `PLANNER_FIXED_INPUTS`, which its INPUTS panel hides. That panel is the authored rail's
  `ControlGroups`; the rail itself is not shown in Custom Site, so test a planner input through
  `CustomSiteWorkspace`.
- `PlannerGround` (`viewer/dioramas/plannerGround.ts`) is the planner's terrain: measured where the
  place is, with a level bench under each footprint. Anything drawn on the ground goes through its
  `height`, `drape`, or `path`, which read the drawn triangles. The benches are not charged.

Spec: [`docs/custom-site-sandbox-spec.md`](docs/custom-site-sandbox-spec.md).
Evidence: [`docs/custom-site-release.md`](docs/custom-site-release.md).

### 6. Frontend conventions

- **State**: a single zustand store (`src/state/store.ts`). Its invariant is
  that **`state.params` is always what was simulated** — never a value the
  engine would clamp — *and* that the user is told when a clamp happened.
  Those two pull against each other, which is the thing to understand here:
  normalizing early is exactly what stops `simulate()` raising `param-clamped`
  itself, so any path that normalizes first must carry the warnings forward or
  the edit becomes silent.

  `simulateStoreParams` does both for the authored path (`setParam`,
  `applyPatch`, URL load).

  The authored path also keeps an undo history (`paramHistory`): every change
  to the live case or the comparison case (inputs or name) is pushed before
  it lands, and each entry holds both, so undo and redo always restore the
  pair together. The exceptions are a tour's scripted beats (a tour restores
  the case it interrupted instead) and the return from Custom Site (leaving
  it records the authored case). Only slider gestures coalesce. A new action
  that replaces the authored case should go through `applyPatch` or
  `setParam` so it is undoable, or say why not. The custom workspace takes the same warnings through
  `commitCustomDesign`'s `inputWarnings` argument, since
  `evaluateCustomRuntime` also receives an already-normalized design. Scenario
  **import deliberately does not normalize** — the library stores what was
  imported, and the clamp surfaces through `applyPatch` on load; normalizing
  there would drop the only chance to report it.

  So: a new entry point needs a decision, not a default. Either normalize and
  carry the warnings, or store raw and let a later normalizing path report.
  `store.test.ts` asserts both halves for every path. Note the wrapper's name — a bare `normalized` collides with a
  local in the scenario-import reducer and silently lands in the temporal dead
  zone.
- **URL sharing**: only non-default params serialize into a compact query string
  (`?site=polar&chiIce=0.03`) and must round-trip to an identical `SimResult`
  (asserted in `packages/app/test/url.test.ts`).
- **Renaming or retiring an input** breaks records saved before it: library
  cases store every input, and study files, case files, and links carry the old
  keys. Add the key to `src/lib/legacyParams.ts`, which every entry point (link
  parse, library load, study and case import) runs before merging over
  `DEFAULTS`. Map a key whose meaning is unchanged; drop one whose meaning is
  gone, rather than reinterpreting its value. `legacy-params.test.ts` covers
  each path.
- **Three.js is vanilla**, driven by the `Viewer` class — no react-three-fiber.
  React owns the DOM UI; `Scene.tsx` owns the canvas lifecycle.
- **Graphics tiers**: Auto/Low/Medium/High/Ultra, plus bloom, dev HUD, photo
  mode, PNG export (`src/lib/graphics.ts`). Detailed-model budgets degrade large
  custom layouts to selectable lightweight placeholders rather than dropping
  them.
- **Styling**: CSS custom properties in `src/styles/tokens.css`
  (`--bg-space`, `--cryo`, `--caution`, …). Use tokens, not literal hex.
  Type sizes come from the `--fs-*` scale with `--fs-10` as the floor, and
  `--text-low` is the dimmest text colour (5.0:1 on `--bg-panel`, WCAG AA);
  don't reintroduce 7–9px text or a dimmer grey. `css-tokens.test.ts` fails
  on any `var(--x)` without a fallback whose property is never defined.
- **Overlays use `src/lib/a11y.ts`**: `useDialog` (Escape closes the topmost
  surface only, focus moves in and returns to the opener, `modal` traps Tab)
  and `useMenu` (outside click/Escape close, arrow keys, focus return). A new
  dialog, popover, panel, or dropdown should use these rather than its own
  keydown listener, or Escape will close two surfaces at once.
- **Mobile** is deliberately review-only for Custom Site — select and inspect,
  no precision editing UI that the touch target cannot honor.
- **localStorage keys use two different compatibility strategies** — don't
  assume the versioned one:
  - *Versioned, migrate on a schema change*: `selene-isru.study-scenarios.v2`
    (a case's optional `notes` is an additive field: older builds drop it,
    nothing changes meaning),
    `selene-isru.custom-site-draft.v1`, and
    `selene-isru.custom-site-draft-backup.v1` (a separate key, *not* a
    `.backup` suffix — see `CUSTOM_SITE_DRAFT_BACKUP_KEY`), and the
    first-visit flag `selene-isru.intro-dismissed.v1` (bump it to show a
    substantially changed intro again). Bump the suffix and migrate; never
    silently reinterpret data under an existing version.
  - *Unversioned, tolerant read*: `selene.graphics` carries no version and
    stays compatible by parsing whatever it finds through
    `normalizeGraphicsPrefs`, filling missing fields from
    `DEFAULT_GRAPHICS_PREFS`. Adding or widening a preference needs no
    migration; **changing the meaning of an existing field does**, and since
    the key can't express that, it means reading the legacy key explicitly and
    writing a new one — not overwriting in place.
- `window.__SELENE_DEMO__` (set up in `Scene.tsx`) is the capture bridge the
  `scripts/capture-*.mjs` demos drive. Changing it means re-recording the
  cinematics.
- The first-visit `IntroCard` never renders when `navigator.webdriver` is set,
  which keeps every puppeteer capture's first frame unchanged. To capture the
  intro itself, override `navigator.webdriver` before navigation.
- **Load order**: the shell (controls, results, engine) loads first; `Scene` and
  Three.js are a dynamic import that `vite.config.ts` preloads from the page
  head, and the panels, Brief, About, and Custom Site load after. Keep
  `three` out of anything `App.tsx` imports statically (`viewer/bindings.ts`
  and `viewer/assets/modelFiles.ts` are Three-free for that reason);
  `site-loading.test.ts` checks the main paths. A new hero model goes in
  `modelFiles.ts`, both `MODEL_URLS` and its sites in `SITE_MODELS`
  (`ILMENITE_MODELS` for the ilmenite plant).
- **Scenes within a site**: `scenePlan(params)` in `bindings.ts` names the scene a
  case needs (the polar layouts, or `mre`/`ilmenite` at the equator), and the `Viewer`
  rebuilds the diorama when it changes. The equatorial site's process equipment sits
  behind `SoilProcess` (`dioramas/soilProcess.ts`, `mreProcess.ts`,
  `ilmeniteProcess.ts`); the fleet, tanks, power, pad, and camp are shared. A new asset
  key needs a label, a camera pose, an inspector entry, and its knowledge and flows.
- **Frame cost**: `PostPipeline.render` updates transforms and draws the shadow
  map once for all passes, so a new pass must not turn either back on. New
  materials set `needsCompile` in the `Viewer`, which holds frames while their
  shaders compile in the background. A speed change must leave the picture
  alone: freeze both builds with `__SELENE_DEMO__.setCaptureTime` and compare
  pixels (the polar site's particles differ slightly between any two runs).
- App tsconfig is strict with `noUnusedLocals`/`noUnusedParameters`; the app
  build runs `tsc --noEmit` before `vite build`.
- **Exports** live in `src/analysis/` (`caseExport.ts`, `studyExport.ts`,
  `panelExports.ts`, `csv.ts`). Every export carries `BUILD_INFO` and
  `MODEL_BOUNDARY` from `src/lib/build.ts`; the build stamp is injected by
  `vite.config.ts` as `__SELENE_BUILD__` (in `pnpm dev` it is captured when the
  server starts, so restart it to refresh the commit). CSV numbers stay
  unformatted; name output columns by engine field path and inputs as
  `param.<key> [unit]`. The case file (`selene-isru-case` v1) is importable:
  changing its shape needs a version bump and a branch in `previewCaseFile`.
  (`case.notes` is an optional field within v1; adding an optional field that
  older readers can ignore is not a shape change, renaming or retyping one is.)

### 7. Explainability is a product requirement

Inputs expose plain engineering names *and* engine variable names, model
maturity, source links, illustrative spreads, range rationale, applicability,
and validity limits. Those come from **two** places, and a new parameter needs
both:

- `constants/constants.json` holds only value, unit, kind, bounds, group,
  description, and source.
- `src/controls/evidence.ts` derives everything else — maturity, source URL and
  section (regex-matched against the `source` string), uncertainty, range
  rationale, applicability (from `group`), and validity — then merges a
  per-parameter entry from `KEY_OVERRIDES` over that base.

So adding a parameter to the JSON alone does not fail loudly: it silently
inherits **generic fallback evidence**. If the parameter needs specific
validity limits, applicability, or a source link the regexes won't match, add a
`KEY_OVERRIDES` entry. Numeric claims in Brief, Conserve, and Trade Study
should be traceable to the actual engine run, not to hard-coded copy.

**Whether an input currently matters is measured, not declared.**
`src/analysis/activity.ts` runs the engine at the input's min and max with
everything else held and compares every result field: the rail then tags the
row CHECKS (only subsystem diagnostics move) or NO EFFECT, and the evidence
drawer's "Effect here" line names what moves. Don't add static
"diagnostic" lists — the one this replaced had drifted. Inputs that
structurally cannot apply (the other site's power inputs, `xO2` while the
oxide model is on, custom-cryogen properties) are hidden by
`railParamsForGroup` / `SITE_ONLY_PARAMS` instead, and
`input-activity.test.ts` checks that every hidden input really is inert where
it is hidden. A visible input tagged NO EFFECT at the reference cases is a
signal worth investigating: either it is conditional by design, or the model
is not using it.

### 8. Assets

Hero equipment is generated reproducibly from checked-in Blender/Python
(`assets/blender/*/generate_*.py`) and exported to optimized GLB in
`packages/app/src/assets/models/`. Regolith PBR, starfield, Earth, and
environment lighting stay procedural/seeded math at runtime, and so does terrain,
except at the Moon Base's named ridges and the four named mare sites (`python/tools/mare_sites.py`): `python/tools/ridge_sites.py` writes their
ground (`src/assets/terrain/*.bin`) and their sunlight constants from NASA
elevation, and must be re-run for both together.
`python/tools/ridge_temperatures.py` does the same for their temperatures, from NASA's Diviner. The crew, rovers, and landers (`src/assets/crew/`) come from the colony game through
[`assets/colony`](assets/colony/README.md). They load after a site's own models (`Diorama.loadCrew`), so keep them out
of `SITE_MODELS`; the demo bridge's `ready()` waits for them. Every authored
asset needs its generator, editable `.blend`, optimized web asset, and an entry
in `assets/ASSET_LICENSES.md`.

## Testing map

| Concern | Where |
|---|---|
| TS↔Python parity | `packages/engine/test/parity.test.ts` + generated vectors |
| Mass/energy conservation | `conservation.test.ts`, `python/tests/test_conservation.py` |
| External analytical anchors | `external-benchmarks.test.ts` (+ JSON fixture) |
| Deliberate regression anchors | `regression.test.ts`, `test_regression.py` |
| v0.3 depth features | `model-depth.test.ts`, `test_model_depth.py` |
| Custom Site engine layer | `site-design*.test.ts` |
| Scene contract | `packages/app/test/bindings.test.ts` |
| Aging slopes ↔ crossover | `packages/engine/test/power-slopes.test.ts` |
| Campaign ledger self-agreement, timeline parity | `campaign.test.ts`, `test_campaign.py`, campaign vectors in `dynamics_vectors.json` |
| Refuelling demand, store sizing, tank drawdown | `refuel.test.ts`, `test_refuel.py`, refuel vectors in `dynamics_vectors.json` |
| Ilmenite reduction chain, Eagle calibration check | `ilmenite.test.ts`, `test_ilmenite.py`, v0.8 anchors in `regression.test.ts` |
| Excavation on soil moved, polar overburden, NASA mine comparison | v0.9 anchors in `regression.test.ts` / `test_regression.py`, `kleinhenz-paz-2020-polar-excavation` in `external-benchmarks.test.ts` |
| Ilmenite conversion kinetics, bed hold-up, Eagle no-separation calibration | v0.10 tests in `ilmenite.test.ts` / `test_ilmenite.py`, v0.10 anchors in `regression.test.ts`, `eagle-1988-no-separation-trade` in `external-benchmarks.test.ts` |
| Basalt feed chain, per-feed inputs, Eagle basalt calibration | v0.11 tests in `ilmenite.test.ts` / `test_ilmenite.py`, v0.11 anchors in `regression.test.ts`, `eagle-1988-basalt-feed` in `external-benchmarks.test.ts`, basalt route in `ilmenite-app.test.tsx` |
| Whole excavators, trips per shift, haul distance, RASSOR rate calibration | v0.12 anchors in `regression.test.ts` / `test_regression.py`, `guerrero-zabel-2023-rassor-rate` in `external-benchmarks.test.ts` |
| Sabatier plant mass on methane, NASA Mars block calibration, reactor-alone cross-check | v0.13 anchors in `regression.test.ts` / `test_regression.py`, `kleinhenz-paz-2017-sabatier-block` in `external-benchmarks.test.ts` |
| Electrolysis balance of plant, NASA electrolyzer calibration, DOE PEM cross-check | v0.14 anchors in `regression.test.ts` / `test_regression.py`, `doe-pem-electrolysis-bop` in `external-benchmarks.test.ts` |
| Initial overburden strip, start-day delay, strip input visibility | v0.15 anchors in `regression.test.ts` / `test_regression.py`, `campaign-panel.test.tsx` |
| README numbers, source count, and links match the engine and the repo | `readme.test.ts` |
| Crew on foot, their rovers and landers: counts, late loading, joints, walk, fallback when a model is missing | `surface-crew.test.ts` |
| Load order, one download per model, Three-free shell, terrain noise unchanged | `site-loading.test.ts` |
| Methane landers: engine by fuel, fuel from Earth, Sabatier plants serving methane landers only, sizing by methane, rail, NASA's Mars ascent masses | v0.55 tests in `refuel.test.ts` / `test_refuel.py`, `polsgrove-2015-methane-ascent` in `external-benchmarks.test.ts`, `methane-lander.test.tsx` |
| Propellant sold to an orbiting depot: a flight that closes, what a kilogram is worth, tankers and the cargo they haul, timeline against totals, no sale, rail, NASA's two tankers | v0.56 tests in `refuel.test.ts` / `test_refuel.py`, `borowski-2020-depot-tankers` in `external-benchmarks.test.ts`, `depot.test.tsx` |
| Metal by plant and soil, its credit with sorties, trains, and hauling, the casting shop, tailings as fill, rail, billets, two published metal yields | v0.57 anchors in `regression.test.ts` / `test_regression.py`, `colson-haskin-1993-melt-metals` and `guerrero-zabel-2023-ferrosilicon` in `external-benchmarks.test.ts`, `metal.test.tsx` |
| Haul energy by distance, speed, and load, haul roads and when they pay, wheel dust, rail, the road in the scene, NASA's wheel tests and dust geometry | v0.59 anchors in `regression.test.ts` / `test_regression.py`, `zhang-2024-rassor-drive-power` and `katzan-edwards-1991-wheel-dust` in `external-benchmarks.test.ts`, `haul-road.test.tsx` |
| Dose behind the habitat's cover: storms, cosmic rays, time outside, the curve in the rail, four published dose studies | v0.58 anchors in `regression.test.ts` / `test_regression.py`, `matthia-berger-2024-regolith-dose`, `horst-2022-thick-regolith` and `simonsen-1991-regolith-dose` in `external-benchmarks.test.ts`, `cover-dose.test.tsx` |
| Several reactors and spares, power left after a failure, doses that add, near-term masses against NASA's ten systems and splits, Stirling converter count, rail, extra reactors in the scene | v0.54 anchors in `regression.test.ts` / `test_regression.py`, `mason-2025-system-masses` and `colozza-2020-reactor-distance` in `external-benchmarks.test.ts`, `reactor-fleet.test.tsx` |
| Night store: fuel cell stacks per kW and tanks per kWh against NASA's pole and equator designs, batteries, the crossover against NASA's 10–18 h, retired `SEstorage` | v0.53 anchors in `regression.test.ts` / `test_regression.py`, `smith-2022-regenerative-fuel-cell` and `jakupca-2024-battery-crossover` in `external-benchmarks.test.ts`, `night-store.test.tsx` |
| Crater plant's solar power by cable or laser, its length and loss, crossover with a fixed cable mass, saved beam cases kept, rail, scene, NASA's 2021 cable and laser comparison | v0.52 anchors in `regression.test.ts` / `test_regression.py`, `robertson-2021-crater-cable` in `external-benchmarks.test.ts`, `power-slopes.test.ts`, `ridge-tankers.test.tsx`, `legacy-params.test.ts` |
| Named mare sites: soil, ilmenite, and night by Apollo landing, terrain files, Earth overhead, rail, link | v0.51 anchors in `regression.test.ts` / `test_regression.py`, `mare-sites.test.tsx`, `readme.test.ts` |
| Sharper ridge ground: sunlight and solar mass re-traced on shape-from-shading maps | v0.39 and v0.48 anchors in `regression.test.ts` / `test_regression.py`, `ridge-terrain.test.tsx` |
| Crater ice from LCROSS with its error, output on lean ice, cover and mined layer as depths, Brief holding the ground's grade | v0.49 anchors in `regression.test.ts` / `test_regression.py`, `ice.test.tsx`, `legacy-params.test.ts` |
| Real order of light and dark: storage walked through each ridge's hardest year, lightest array and store, timeline's hardest lunar day, the Sun's true bearing | v0.48 anchors in `regression.test.ts` / `test_regression.py`, `ridge-terrain.test.tsx`, `bindings.test.ts`, timeseries in `dynamics_vectors.json` |
| Ground temperatures by site, crater tanks in shadow, icy soil's heat, Diviner's seasonal readings, retired `cpRegCold` | v0.47 anchors in `regression.test.ts` / `test_regression.py`, `diviner-seasonal-ridge-check` in `external-benchmarks.test.ts`, `soil.test.tsx`, `legacy-params.test.ts` |
| Soils: oxides, heat, yield, and efficiency by soil and melt temperature, easiest oxide first, Chandrayaan-3 check, hand-set soil, saved oxides kept | v0.46 anchors in `regression.test.ts` / `test_regression.py`, `chandrayaan-3-2024-highland-soil` and `schreiner-2015-mre-reactor` in `external-benchmarks.test.ts`, `soil.test.tsx`, `input-activity.test.ts` |
| Cargo on lunar propellant: flights against NASA's surface-based landers, an hour-by-hour count that never overdraws the plant, gain against landers used once, sorties served first | v0.45 tests in `campaign.test.ts`, v0.45 anchors in `regression.test.ts` / `test_regression.py`, `borowski-2020-surface-lander` in `external-benchmarks.test.ts`, `campaign-panel.test.tsx`, hauling vectors in `dynamics_vectors.json` |
| Production trains: what lands first, starts by landing and by strip, ledger and sorties against an hour-by-hour count, payback on the whole plant, drawdown | v0.44 tests in `campaign.test.ts`, v0.44 anchors in `regression.test.ts` / `test_regression.py`, `campaign-panel.test.tsx`, train vectors in `dynamics_vectors.json` |
| Polar plant on the ridge: tankers against NASA's two, mine and ridge loads, cable, beam, or reactor to the mine, crater untouched, rail, flows, scene schedule | v0.43 anchors in `regression.test.ts` / `test_regression.py`, `kleinhenz-paz-2020-ridge-tankers` in `external-benchmarks.test.ts`, `ridge-tankers.test.tsx` |
| Brayton converters built once and run cooler, gas cooler by effectiveness, radiator as panels plus plumbing, 556 K water heat pipe note, retired `dTGasCoolerK` and `kRadiatorKgPerM2` | v0.42 anchors in `regression.test.ts` / `test_regression.py`, `johnson-mason-2005-brayton-off-design` and `siamidis-2006-lunar-radiator` in `external-benchmarks.test.ts`, `fission-converter.test.tsx`, `legacy-params.test.ts` |
| Reactor behind terrain: clear distance from NASA's dose, shield never above a surface one, converter radiators and control power, NASA 40 kWe heat check | v0.41 anchors in `regression.test.ts` / `test_regression.py`, `levinsky-2026-terrain-dose` and `oleson-2022-converter-heat` in `external-benchmarks.test.ts`, `fission-converter.test.tsx`, `bindings.test.ts` |
| Whole molten regolith reactors: count, mass and shell loss by size, heat-balance voltage, energy closure, MIT study's curves, retired `fParasitic` | v0.40 anchors in `regression.test.ts` / `test_regression.py`, `schreiner-2015-mre-reactor` in `external-benchmarks.test.ts`, `legacy-params.test.ts` |
| Named ridges: sunlight table against NASA's visibility map, light inputs replaced, terrain files, skyline, fallback, old cases kept on hand-set light | v0.39 anchors in `regression.test.ts` / `test_regression.py`, `mazarico-2011-ridge-sunlight` in `external-benchmarks.test.ts`, `ridge-terrain.test.tsx`, `legacy-params.test.ts` |
| Moon Base ridge site: camp load on the plant's power, smaller landers, NASA phases, camp study's masses, rail, tour, scene counts | v0.38 anchors in `regression.test.ts` / `test_regression.py`, `colozza-2020-base-camp` in `external-benchmarks.test.ts`, `moon-base.test.tsx` |
| Dust on the solar arrays: natural rate, landings by distance against NASA CR-4404, cleaning, pads stopping it, radiators left alone | v0.37 anchors in `regression.test.ts` / `test_regression.py`, `katzan-edwards-1991-landing-dust` in `external-benchmarks.test.ts`, `array-dust.test.tsx` |
| Reusable landing pads by method: time, energy, and landed mass against the pad study's other systems, power warning, pads and zones sharing the scene | v0.36 anchors in `regression.test.ts` / `test_regression.py`, `metzger-autry-2022-landing-pads` in `external-benchmarks.test.ts`, `site-prep.test.tsx` |
| Site preparation: landing zone and berm geometry against NASA's site plan, habitat cover, days by fleet, timing, extra excavators, rail and scene | v0.35 anchors in `regression.test.ts` / `test_regression.py`, `nasa-lunar-innovation-park` in `external-benchmarks.test.ts`, `site-prep.test.tsx` |
| Reactor inside a regolith berm: NASA 2010 shield ratio, ring volume, digging delay, ranking against burial, scene berm | v0.34 anchors in `regression.test.ts` / `test_regression.py`, `nasa-2010-fsp-berm` in `external-benchmarks.test.ts`, `fission-converter.test.tsx`, `campaign-panel.test.tsx`, `bindings.test.ts` |
| Storage round trip and laser beaming at NASA's designs, lasers and receivers charged, small polar plant flips to fission | v0.33 anchors in `regression.test.ts` / `test_regression.py`, `oleson-2026-laser-beaming` and `smith-2022-regenerative-fuel-cell` in `external-benchmarks.test.ts`, `tour-captions.test.ts` |
| Stirling fraction of Carnot with temperature, thermoelectric converter, string masses refit at Mason 2025's efficiencies, crossover disclosure | v0.32 anchors in `regression.test.ts` / `test_regression.py`, `mason-2006-lunar-stirling`, `mason-2006-thermoelectric` and `mason-2025-power-strings` in `external-benchmarks.test.ts`, `fission-converter.test.tsx` |
| Power strings: layout switch, fixed mass per string by converter, spare capacity with its radiator, Stirling/Brayton crossover | v0.31 anchors in `regression.test.ts` / `test_regression.py`, `mason-2025-power-strings` in `external-benchmarks.test.ts`, `fission-converter.test.tsx` |
| Transmission converters by form and converter, AC default, Mason 2001 refit, buried reactor's hole in fleet time, skin-depth note | v0.30 anchors in `regression.test.ts` / `test_regression.py`, `nasa-fsp-pmad-chain` and `mason-2006-reactor-excavation` in `external-benchmarks.test.ts`, `fission-converter.test.tsx`, `campaign-panel.test.tsx` |
| Reactor's line-of-sight horizon: outpost and core heights, info note beyond it, no mass moves | v0.29 anchors in `regression.test.ts` / `test_regression.py`, `barth-pike-2022-lunar-horizon` in `external-benchmarks.test.ts`, `fission-converter.test.tsx` |
| AC transmission: three-phase cable at its peak voltage, cable form switch, fixed mass refitted to Mason 2025's 3 kVac cable | v0.28 anchors in `regression.test.ts` / `test_regression.py`, `barth-pike-2022-cable-voltage` and `mason-2025-fsp-separation` in `external-benchmarks.test.ts`, `fission-converter.test.tsx` |
| Cable voltage designed for its power: conductor, insulation, jacket, 8 kV cap, NASA transmission cross-checks | v0.27 anchors in `regression.test.ts` / `test_regression.py`, `barth-pike-2022-cable-voltage` in `external-benchmarks.test.ts` |
| Buried fission reactor: siting switch, FSP 2008 plug shield, shield independent of separation, rail select | v0.26 anchors in `regression.test.ts` / `test_regression.py`, `mason-2008-fsp-emplaced-shield` in `external-benchmarks.test.ts`, `fission-converter.test.tsx` |
| Fission shield with separation, cable to the outpost and its loss, Mason 2025 separation sweep | v0.25 anchors in `regression.test.ts` / `test_regression.py`, `mason-2025-fsp-separation` in `external-benchmarks.test.ts` |
| Brayton cycle at its best pressure ratio, radiator over the gas cooler span, Mason 2006 radiator flux, retired `rpBrayton` | v0.24 anchors in `regression.test.ts` / `test_regression.py`, `mason-2006-lunar-brayton-50kwe` in `external-benchmarks.test.ts`, `legacy-params.test.ts`, `fission-converter.test.tsx` |
| Stirling fission converter: efficiency, conversion mass, scaling, hot-end caution, rail switch | v0.23 anchors in `regression.test.ts` / `test_regression.py`, `mason-2006-lunar-stirling` and `mason-2001-stirling-scaling` in `external-benchmarks.test.ts`, `fission-converter.test.tsx` |
| Fission economy of scale, crossover by bisection, chart curve from the engine | v0.22 anchors in `regression.test.ts` / `test_regression.py`, `mason-2001-spacecraft-brayton-scaling` and `mason-2001-surface-brayton-scaling` in `external-benchmarks.test.ts`, `power-slopes.test.ts` |
| Fission shield with power, recalibrated reactor/conversion, crossover with a scaled shield | v0.21 anchors in `regression.test.ts` / `test_regression.py`, `mason-2001-surface-brayton-scaling` in `external-benchmarks.test.ts`, `power-slopes.test.ts` |
| Fission efficiency from a recuperated Brayton cycle, Mason design points, 420 K optimum, no-net-work alarm | v0.20 anchors in `regression.test.ts` / `test_regression.py`, `mason-2006-lunar-brayton-50kwe` in `external-benchmarks.test.ts`, `legacy-params.test.ts` |
| Megawatt-class fission calibration, 400 K radiator, disclosed 570 K model optimum | v0.19 anchors in `regression.test.ts` / `test_regression.py`, `mason-2001-surface-brayton-scaling` and `mason-2006-lunar-brayton-50kwe` in `external-benchmarks.test.ts` |
| Fission reactor per kWt and conversion per kWe, radiator-temperature optimum | v0.18 anchors in `regression.test.ts` / `test_regression.py`, the split check in `mason-2008-fsp-radiator`, `legacy-params.test.ts` |
| Fission radiator mass, FSP calibration, power-trade slope agreement | v0.17 anchors in `regression.test.ts` / `test_regression.py`, `mason-2008-fsp-radiator` in `external-benchmarks.test.ts`, `power-slopes.test.ts` |
| Plant sized to its demand: solver, bounds, sizing parity, rail button | sizing tests in `refuel.test.ts` / `test_refuel.py`, v0.16 anchors in `regression.test.ts`, sizing vectors in `dynamics_vectors.json`, `control-rail.test.tsx` |
| Renamed and retired inputs in saved cases, files, and links | `legacy-params.test.ts` |
| Ilmenite route in the app: rail, labels, scene, exports | `ilmenite-app.test.tsx` |
| Ilmenite scene: heap, stacks, and belts from the plant's flows, a view and a label for everything drawn | `bindings.test.ts`, `ilmenite-app.test.tsx`, `site-loading.test.ts`, `hardware-detail.test.ts` |
| Campaign panel, status wording, CSV, URL | `campaign-panel.test.tsx` |
| Polar propellant mode, liquefaction calibration | v0.6 anchors in `regression.test.ts`, `kleinhenz-paz-2020-polar-propellant` in `external-benchmarks.test.ts` |
| Store clamping invariant, URL round-trip, export | `store.test.ts`, `url.test.ts`, `study-export.test.ts` |
| Planner ground: benches, draping on measured and generated terrain, moved assets | `planner-ground.test.ts` |
| Moon Base in Custom Site: same numbers as the authored site, INPUTS panel, named places, slider undo, example | `site-design-evaluation.test.ts`, `custom-site-workspace.test.tsx`, `custom-site-examples.test.ts` |
| Ilmenite plant in Custom Site: process from equipment, required steps, power by load, both processes refused, seed, rail | `site-design-evaluation.test.ts`, `custom-site-workspace.test.tsx`, `custom-site-examples.test.ts` |
| Custom Site UI/editor/perf | `custom-site-*.test.*` |
| Input activity tags, hidden-input guard | `input-activity.test.ts` |
| Analysis grids inside engine bounds, sensitivity clamping, delta tone | `analysis-tools.test.ts` |
| Rail search/filter/reset, KPI summary, intro | `control-rail.test.tsx`, `case-summary.test.ts`, `intro-card.test.tsx` |
| Undo/redo of authored cases, tour restore and keep, history shortcuts | `param-history.test.tsx` |
| Library notes, update from live, input diff, capacity, Brief picks | `scenario-library.test.tsx` |
| General sweep inputs/outputs/grid/CSV, sweep and frontier panels | `general-sweep.test.tsx` |
| Dialog/menu keyboard contract, CSS variables | `keyboard-a11y.test.tsx`, `css-tokens.test.ts` |
| Case file round trip and drift, wide CSV, report inputs, panel CSVs | `case-export.test.ts`, `panel-exports.test.ts` |

## CI and deploy

`.github/workflows/ci.yml` runs on every push and PR: pnpm install → uv sync →
pytest → regenerate golden vectors → `git diff --exit-code` on the vector files
→ `check:constants` → engine test → engine build → app test → app build → ruff.
The `deploy` job publishes `packages/app/dist` to GitHub Pages, but only on a
push to `main`, with `PAGES_BASE=/selene-isru/`.

`pnpm run ci` mirrors that job step for step, in the same order, so a clean
local run means CI should pass. It includes `check:golden` — the
`git diff --exit-code` on the regenerated vector files — which is what catches
a model change whose vectors were never committed. Keep the two in sync: if you
add a step to `ci.yml`, add it to the `ci` script as well, and preserve the
ordering, since building the engine before the app tests is what lets the
script run on a clean checkout at all.

## Working agreements

- **Codex review cap: two rounds per PR.** Codex re-reviews every push to an
  open PR, so each push spends a review. Wait for a review to finish, then
  answer all of its findings in one push. If the second round still raises a
  blocking finding, stop pushing: reply on the thread and leave the PR for the
  user rather than starting a third round. A PR with no findings, or only
  optional ones, after its first or second round can merge once CI is green.
- Work the open items in [`docs/backlog.md`](docs/backlog.md) in order, one
  item or tight cluster per PR. When an item ships, delete it there and
  annotate the doc it came from.
- Keep changes focused; explain the engineering or product motivation.
- Include screenshots for visible UI changes.
- Visible Custom Site changes: regenerate
  `docs/performance/custom-site-release.json`, the reference screenshots, and
  the short demo with `pnpm evidence:custom`.
- Capture-bridge or Custom Site storytelling changes: also regenerate the
  cinematics with `pnpm demo:custom-cinematic` (see
  [`docs/video-showcase.md`](docs/video-showcase.md)).
- Don't commit generated build output (`dist/`, `node_modules/`, `.venv/`);
  `.gitignore` already covers it. Golden vectors and GLB assets *are* tracked.
- Prefer editing existing docs in `docs/` over adding new ones; the audit trail
  (`model-audit-v02.md` → `model-depth-v03.md` → `model-fidelity-v04.md` →
  `model-campaign-v05.md` → `model-propellant-v06.md` → `model-refuel-v07.md` →
  `model-ilmenite-v08.md` → `model-excavation-v09.md` →
  `model-ilmenite-reactor-v010.md` → `model-basalt-feed-v011.md` →
  `model-excavators-v012.md` → `model-sabatier-mass-v013.md` →
  `model-electrolysis-bop-v014.md` → `model-overburden-timing-v015.md` →
  `model-size-to-demand-v016.md` → `model-radiator-mass-v017.md` →
  `model-reactor-per-kwt-v018.md` →
  `model-fission-calibration-v019.md` → `model-brayton-cycle-v020.md` →
  `model-shield-power-v021.md` → `model-economy-of-scale-v022.md` →
  `model-stirling-v023.md` → `model-brayton-optimum-v024.md` →
  `model-shield-separation-v025.md` → `model-shield-burial-v026.md` →
  `model-cable-voltage-v027.md` → `model-ac-transmission-v028.md` →
  `model-siting-horizon-v029.md` → `model-excavation-converters-v030.md` →
  `model-power-strings-v031.md` → `model-stirling-te-v032.md` →
  `model-storage-beaming-v033.md` → `model-reactor-berm-v034.md` →
  `model-site-prep-v035.md` → `model-landing-pads-v036.md` →
  `model-array-dust-v037.md` → `model-moon-base-v038.md` →
  `model-ridge-sites-v039.md` → `model-mre-reactor-v040.md` →
  `model-terrain-shield-v041.md` →
  `model-brayton-design-point-v042.md` →
  `model-ridge-tankers-v043.md` →
  `model-production-trains-v044.md` →
  `model-refuelled-delivery-v045.md` →
  `model-highland-soil-v046.md` →
  `model-measured-temperatures-v047.md` →
  `model-light-order-v048.md` →
  `model-ice-grade-v049.md` →
  `model-sharper-ground-v050.md` →
  `model-mare-sites-v051.md` →
  `model-crater-cable-v052.md` →
  `model-batteries-v053.md` →
  `model-reactor-fleet-v054.md` →
  `model-methane-landers-v055.md` →
  `model-depot-export-v056.md` →
  `model-metal-tailings-v057.md` →
  `model-cover-dose-v058.md` →
  `model-haul-roads-v059.md` →
  `model-planner-ilmenite-v060.md` →
  `model-planner-moon-base-v061.md`) is
  intentionally historical —
  annotate superseded sections rather than rewriting history.

## Further reading

- [`CONTRIBUTING.md`](CONTRIBUTING.md) — model-change guidance.
- [`docs/backlog.md`](docs/backlog.md) — every open item from the audit trail,
  in working order.
- [`docs/model-audit-v02.md`](docs/model-audit-v02.md) — original review snapshot.
- [`docs/model-depth-v03.md`](docs/model-depth-v03.md) — continuation items and
  remaining limits (polar profile import, energy ledgers, causal tracing).
- [`docs/model-fidelity-v04.md`](docs/model-fidelity-v04.md) — input-activity
  audit, NASA-anchored polar capture/heater/extractor terms, storage provenance,
  and the candidates deliberately left for later.
- [`docs/model-campaign-v05.md`](docs/model-campaign-v05.md) — the campaign
  mass ledger: launch-mass payback with deployment cadence, commissioning,
  downtime, spares, and dedicated vs shared landers.
- [`docs/model-propellant-v06.md`](docs/model-propellant-v06.md) — the polar
  LOX/LH₂ propellant chain and liquefaction energy and hardware derived from
  NASA's polar propellant design.
- [`docs/model-refuel-v07.md`](docs/model-refuel-v07.md) — the refuelling
  demand: a reusable lander's propellant per sortie, what the plant supplies,
  sortie-sized stores, tank drawdown, and a ledger that credits only what is used.
- [`docs/model-ilmenite-v08.md`](docs/model-ilmenite-v08.md) — hydrogen
  reduction of ilmenite as the second equatorial process: the soil chain, the
  Eagle 1988 calibration, and why it mines on a soil basis.
- [`docs/model-excavation-v09.md`](docs/model-excavation-v09.md) — every
  plant's mining energy and fleet sized on the soil it moves, polar overburden,
  the comparison with NASA's polar mine, and how saved cases with retired
  inputs are upgraded.
- [`docs/model-ilmenite-reactor-v010.md`](docs/model-ilmenite-reactor-v010.md) —
  ilmenite conversion from temperature and residence time, and the fluidized
  bed sized by its hold-up; why the rate is pinned to Eagle's design and only
  its temperature dependence comes from the lab.
- [`docs/model-basalt-feed-v011.md`](docs/model-basalt-feed-v011.md) — crushed
  high-Ti basalt as a second ilmenite feedstock: liberation, sizing, the mined
  layer and its overburden, and the comparison with Eagle's soil-fed plant.
- [`docs/model-excavators-v012.md`](docs/model-excavators-v012.md) — whole
  excavators sized from RASSOR kinematics and haul distance, the retired
  fleet coefficient, and what moved.
- [`docs/model-sabatier-mass-v013.md`](docs/model-sabatier-mass-v013.md) — the
  Sabatier loop's own plant mass: its water electrolyzer and a Sabatier block
  sized on methane, and why the default errs heavy.
- [`docs/model-electrolysis-bop-v014.md`](docs/model-electrolysis-bop-v014.md) —
  electrolysis balance of plant as a fraction of stack power, the NASA
  calibration, and DOE's PEM cross-check.
- [`docs/model-overburden-timing-v015.md`](docs/model-overburden-timing-v015.md) —
  the initial overburden strip run alongside commissioning, and when it
  delays the first product.
- [`docs/model-size-to-demand-v016.md`](docs/model-size-to-demand-v016.md) —
  the plant target sized to the refuelling demand: the smallest plant that
  meets the demand for everything it makes, and why that is not the best
  return.
- [`docs/model-radiator-mass-v017.md`](docs/model-radiator-mass-v017.md) — the
  fission radiator charged by its area, calibrated to NASA's 40 kWe surface
  power design, and what stays uncited.
- [`docs/model-reactor-per-kwt-v018.md`](docs/model-reactor-per-kwt-v018.md) —
  the fission reactor charged on its heat and conversion on its output, in
  NASA FSP's split, and the radiator-temperature optimum that follows.
- [`docs/model-fission-calibration-v019.md`](docs/model-fission-calibration-v019.md) —
  the fission system's temperatures, efficiency, shield, and scale set to NASA
  Glenn's surface Brayton studies and FSP, and the radiator-temperature
  optimum the fixed-Carnot efficiency still misplaces.
- [`docs/model-brayton-cycle-v020.md`](docs/model-brayton-cycle-v020.md) —
  fission efficiency from a recuperated Brayton cycle with NASA's converter
  components, one pressure loss fitted to Mason 2006, and the radiator
  optimum that moves to near 420 K.
- [`docs/model-shield-power-v021.md`](docs/model-shield-power-v021.md) — the
  fission shield grown with reactor power from NASA's two FSP shields, the
  reactor and conversion recalibrated so Mason 2001's marginal mass still
  holds, and the crossover with a scaled shield.
- [`docs/model-economy-of-scale-v022.md`](docs/model-economy-of-scale-v022.md) —
  reactor and conversion mass scaling as power^0.95 from NASA's 0.1–10 MWe
  Brayton systems, the recalibration, and the crossover found by bisection on
  the engine's mass curve.
- [`docs/model-stirling-v023.md`](docs/model-stirling-v023.md) — Stirling as
  a fission converter choice: a fraction of Carnot fitted to NASA's two lunar
  Stirlings, conversion mass from Mason 2001's surface systems, no economy of
  scale, and where it misses Mason below 100 kWe.
- [`docs/model-brayton-optimum-v024.md`](docs/model-brayton-optimum-v024.md) —
  the Brayton cycle at its best pressure ratio, found by bisecting its slope so
  both implementations agree; the radiator sized over the gas cooler's span
  with an approach fitted to Mason 2006's radiator flux; and the recalibration
  that keeps Mason 2001's marginal masses.
- [`docs/model-shield-separation-v025.md`](docs/model-shield-separation-v025.md) —
  the fission shield against separation from NASA's current FSP design, the
  cable to the outpost with a conductor sized for its loss, and why a larger
  plant wants its reactor closer.
- [`docs/model-shield-burial-v026.md`](docs/model-shield-burial-v026.md) — a
  buried reactor whose regolith shields the outpost, FSP 2008's plug shield,
  and why burial pays through a shorter cable rather than a lighter shield.
- [`docs/model-cable-voltage-v027.md`](docs/model-cable-voltage-v027.md) —
  the cable to the outpost designed for its voltage, conductor against
  insulation, checked against NASA's transmission studies, and what that does
  to the best separation and to burial.
- [`docs/model-ac-transmission-v028.md`](docs/model-ac-transmission-v028.md) —
  a three-phase AC cable beside the DC line, both held to one peak voltage to
  ground, and the cable's fixed mass refitted to NASA's own 3 kVac cable.
- [`docs/model-siting-horizon-v029.md`](docs/model-siting-horizon-v029.md) —
  the reactor's line-of-sight horizon from the outpost, Barth & Pike's 2.4 km,
  noted when the outpost is beyond it, with terrain shielding left uncredited.
- [`docs/model-excavation-converters-v030.md`](docs/model-excavation-converters-v030.md) —
  the converters at each end of the cable, which make AC the lighter default,
  the refit that keeps Mason 2001's marginal masses, and the buried reactor's
  hole dug by the plant's own fleet.
- [`docs/model-power-strings-v031.md`](docs/model-power-strings-v031.md) —
  the plant's conversion in NASA's power strings, a fixed mass per string that
  makes a Stirling lighter below about 90 kWe, and what redundancy costs.
- [`docs/model-stirling-te-v032.md`](docs/model-stirling-te-v032.md) — a
  Stirling whose fraction of Carnot rises with its temperature ratio, a static
  thermoelectric converter, the string masses refit at Mason 2025's own
  efficiencies, and the crossover that refit discloses.
- [`docs/model-storage-beaming-v033.md`](docs/model-storage-beaming-v033.md) —
  the solar option's fuel cell storage and laser beam at NASA's designs, and
  the lasers and receivers a beamed polar plant has to land.
- [`docs/model-reactor-berm-v034.md`](docs/model-reactor-berm-v034.md) — a
  reactor inside a ring of heaped regolith, its shield from NASA's four-layout
  comparison, and why the model never finds it the lightest siting.
- [`docs/model-site-prep-v035.md`](docs/model-site-prep-v035.md) — landing
  zones, ejecta berms, and raw-regolith habitat cover dug by the plant's own
  fleet, checked against NASA's Lunar Innovation Park site plan.
- [`docs/model-landing-pads-v036.md`](docs/model-landing-pads-v036.md) —
  reusable landing pads with a sintered, polymer-bound, or gravel ring, their
  time, energy, and landed mass, and why pavers are left out.
- [`docs/model-array-dust-v037.md`](docs/model-array-dust-v037.md) — the solar
  arrays sized for the dust they gather, naturally and from landings, checked
  against NASA CR-4404, and why radiators are left alone.
- [`docs/model-moon-base-v038.md`](docs/model-moon-base-v038.md) — the third
  site: the soil-oxygen plant and a crew camp on a sunlit polar ridge, smaller
  cargo landers, and presets for NASA's Moon Base phases.
- [`docs/model-ridge-sites-v039.md`](docs/model-ridge-sites-v039.md) — six named
  ridges with NASA terrain, their own sunlight traced from it, and how the scene
  compresses distance without moving the skyline.
- [`docs/model-mre-reactor-v040.md`](docs/model-mre-reactor-v040.md) — the
  default molten regolith reactor from MIT's 2015 study: whole reactors, their
  shell loss, and a cell voltage that has to keep the melt hot.
- [`docs/model-terrain-shield-v041.md`](docs/model-terrain-shield-v041.md) — a
  reactor hidden by natural ground, from NASA's terrain dose study and the ridges'
  own elevation, and radiators for the converters at each end of the cable.
- [`docs/model-brayton-design-point-v042.md`](docs/model-brayton-design-point-v042.md) —
  Brayton converters built for one temperature and run cooler, the gas cooler from
  its effectiveness, and the radiator as panels plus plumbing.
- [`docs/model-ridge-tankers-v043.md`](docs/model-ridge-tankers-v043.md) — the polar
  plant on a sunlit ridge, water tankers sized by NASA's rules, three ways to power the
  mine below, and why the ridge wins only without a reactor.
- [`docs/model-production-trains-v044.md`](docs/model-production-trains-v044.md) — a plant
  that starts train by train as it lands, what every train waits for, and why digging
  cannot be hurried.
- [`docs/model-refuelled-delivery-v045.md`](docs/model-refuelled-delivery-v045.md) — spares
  and later landings brought down from orbit on the plant's own propellant, and why that
  pays only with product to spare.
- [`docs/model-highland-soil-v046.md`](docs/model-highland-soil-v046.md) — a named
  soil for each site, what its melt gives by temperature, and the easiest oxide first.
- [`docs/model-measured-temperatures-v047.md`](docs/model-measured-temperatures-v047.md) — ground
  temperatures from NASA's Diviner at each ridge and crater, tanks in shadow, and icy soil
  that warms on measured heat capacity.
- [`docs/model-light-order-v048.md`](docs/model-light-order-v048.md) — each ridge's hardest
  traced year of sun and shadow, the array and storage sized to ride it out, and Earth in view.
- [`docs/model-ice-grade-v049.md`](docs/model-ice-grade-v049.md) — the crater's ice from
  LCROSS with its error, what a plant makes if the ice is lean, and the cover as depths.
- [`docs/model-sharper-ground-v050.md`](docs/model-sharper-ground-v050.md) — five ridges on
  shape-from-shading ground, and how little the sunlight moves.
- [`docs/model-mare-sites-v051.md`](docs/model-mare-sites-v051.md) — four Apollo landing areas
  at the equator, with their terrain, returned soil, and night, and why only ilmenite cares.
- [`docs/model-crater-cable-v052.md`](docs/model-crater-cable-v052.md) — a cable down the
  crater wall as the crater plant's solar supply, against lasers, and why a study for NASA
  found lasers lighter.
- [`docs/model-batteries-v053.md`](docs/model-batteries-v053.md) — batteries beside fuel cells
  as a solar plant's night store, the fuel cell split into stacks and tanks, and why lunar
  darkness is too long for batteries.
- [`docs/model-reactor-fleet-v054.md`](docs/model-reactor-fleet-v054.md) — several reactors
  sharing the load, spares, doses that add, and NASA's heavier near-term masses.
- [`docs/model-methane-landers-v055.md`](docs/model-methane-landers-v055.md) — a lander that
  burns methane, and why making methane on the Moon costs more than landing it.
- [`docs/model-depot-export-v056.md`](docs/model-depot-export-v056.md) — tankers that sell the
  plant's propellant to a depot in orbit, and why most of it is burned on the way.
- [`docs/model-metal-tailings-v057.md`](docs/model-metal-tailings-v057.md) — the metal left by
  making oxygen cast into parts, tailings heaped as berms, and why demand limits both.
- [`docs/model-cover-dose-v058.md`](docs/model-cover-dose-v058.md) — the crew's radiation dose
  behind the habitat's cover, and why a little stops storms but only metres stop cosmic rays.
- [`docs/model-haul-roads-v059.md`](docs/model-haul-roads-v059.md) — mining energy that grows
  with the haul, a graded road that rarely pays for its machinery, and how far wheels throw dust.
- [`docs/model-planner-ilmenite-v060.md`](docs/model-planner-ilmenite-v060.md) — an ilmenite plant in
  Custom Site, its process decided by the equipment placed, and power shared by load.
- [`docs/model-planner-moon-base-v061.md`](docs/model-planner-moon-base-v061.md) — the Moon Base in
  Custom Site on its real ground, level benches under each footprint, and the planner's inputs.
- [`docs/custom-site-sandbox-spec.md`](docs/custom-site-sandbox-spec.md)
- [`docs/vertical-slice-mre.md`](docs/vertical-slice-mre.md),
  [`docs/equatorial-asset-overhaul.md`](docs/equatorial-asset-overhaul.md),
  [`docs/polar-asset-overhaul.md`](docs/polar-asset-overhaul.md),
  [`docs/analysis-polish-sprint.md`](docs/analysis-polish-sprint.md) — visual QA
  and performance notes.
