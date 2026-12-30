import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const dist = fileURLToPath(new URL("../dist", import.meta.url));
// The custom-site engine includes its versioned schema, graph compiler,
// installed-capacity evaluator, and disclosed cable/haul spatial models. It
// remains dependency-free; this narrow post-Milestone-5 increase still catches
// accidental bulk.
// 144 -> 160 KiB (v0.4 model fidelity): the polar capture/heater/extractor
// terms and per-stream storage provenance moved hard-coded property tables
// into constants.json, so their values, units, bounds, and sources now ship
// with the generated metadata. Still zero runtime dependencies.
// 160 -> 176 KiB (v0.6-v0.7 demand and propellant): the polar propellant
// chain, the refuelling-demand model and its tank-drawdown timeline, and the
// cited vehicle, delta-v, and liquefier parameters that ship with them. Still
// zero runtime dependencies.
// 176 -> 192 KiB (v0.8 ilmenite reduction): the hydrogen-reduction process
// model with its soil, energy, and mass chain, and the fourteen cited Eagle
// 1988 and Guerrero-Gonzalez & Zabel 2023 parameters that ship with it. Still
// zero runtime dependencies.
// 192 -> 208 KiB (v0.11-v0.12 feedstock and fleet): the basalt feed's chain
// and seven cited Eagle 1988 inputs, and whole excavators sized from RASSOR
// kinematics with their six cited Guerrero-Gonzalez & Zabel 2023 inputs.
// Still zero runtime dependencies.
// 208 -> 224 KiB (v0.17-v0.21 fission system): the radiator charged by area,
// the reactor/conversion split, the megawatt calibration, the recuperated
// Brayton cycle with its six cited Fuller 2010 inputs, and the shield that
// scales with power. Still zero runtime dependencies.
// 224 -> 240 KiB (v0.22-v0.27 fission siting and transmission): the economy
// of scale, the Stirling converter, the optimum Brayton pressure ratio and
// radiator span, the shield against separation and burial, and the cable to
// the outpost designed for its voltage, each with its cited inputs. Still zero
// runtime dependencies.
// 240 -> 256 KiB (v0.28-v0.33 transmission, strings, and beaming): AC cables
// and the converters at each end, power strings, thermoelectric conversion,
// and the laser beam's hardware and receivers, each with its cited inputs.
// Still zero runtime dependencies.
// 256 -> 272 KiB (v0.34-v0.36 site works): the reactor berm, landing zones,
// ejecta berms, habitat cover, and reusable landing pads by method, each with
// its cited NASA and Metzger & Autry 2022 inputs. Still zero runtime
// dependencies.
// 272 -> 288 KiB (v0.37-v0.41 Moon Base and reactor models): dust on the
// arrays, the ridge site and its sunlight table, molten regolith reactors as
// whole units, and a fission plant hidden by terrain with cooled converters.
// 288 -> 304 KiB (v0.43 ridge plant): the polar plant on a sunlit ridge, its
// water tankers, and three ways to power the mine below, with eighteen
// sourced inputs and constants. Still zero runtime dependencies.
// 304 -> 320 KiB (v0.44-v0.45 campaign): production trains that start as they
// land, and cargo hauled down from orbit on the plant's own propellant, both
// carried through the ledger, its timeline, and the refuelling sorties. Still
// zero runtime dependencies.
// 320 -> 336 KiB (v0.46-v0.47 measured ground): three named soils with their
// oxides, melts, and yields, and Diviner's temperatures at each named ridge,
// every value with its citation. Still zero runtime dependencies.
// 336 -> 352 KiB (v0.48-v0.49 light and ice): each ridge's hardest traced year
// of sun and shadow with the walk that sizes storage for it, and LCROSS's ice
// with its error and the depths dug to reach it. Still zero runtime dependencies.
// 352 -> 368 KiB (v0.53-v0.54 power): batteries beside a fuel cell split into
// stacks and tanks, several reactors sharing a load with spares, and NASA's
// near-term reactor masses, every value with its citation. Still zero runtime
// dependencies.
// 368 -> 384 KiB (v0.55-v0.57 landers and coproducts): methane landers, tankers to
// an orbiting depot, and the plant's metal and tailings put to use, with their
// sourced inputs carried through the ledger. Still zero runtime dependencies.
// 384 -> 400 KiB (v0.58-v0.60 site works and planner): the crew's dose behind
// the habitat's cover, haul roads with energy that follows the distance, and
// ilmenite equipment in Custom Site with its own process steps. Still zero
// runtime dependencies.
const limitBytes = 400 * 1024;

function jsSize(dir) {
  let total = 0;
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    const stat = statSync(path);
    if (stat.isDirectory()) {
      total += jsSize(path);
    } else if (path.endsWith(".js")) {
      const source = readFileSync(path, "utf8");
      total += source.replace(/\/\/.*$/gm, "").replace(/\s+/g, "").length;
    }
  }
  return total;
}

const total = jsSize(dist);
if (total > limitBytes) {
  throw new Error(`engine JavaScript output is ${total} bytes, above ${limitBytes}`);
}

console.log(`engine estimated minified JavaScript output: ${total} bytes`);
