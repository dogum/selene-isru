// Turns the colony game's crew, rovers, and landers into the GLBs the simulator loads.
//
//   CHROME_PATH=<chrome> node assets/colony/export.mjs <game-directory> [model ...]
//
// The game directory is `game/` from the game/selene-first-light branch; README.md names the commit.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import puppeteer from "puppeteer-core";

const root = fileURLToPath(new URL("../../", import.meta.url));
const app = createRequire(join(root, "packages/app/package.json"));
const { build, preview } = await import(pathToFileURL(join(app.resolve("vite/package.json"), "../dist/node/index.js")).href);
const three = join(root, "packages/app/node_modules/three");
const game = resolve(process.argv[2]);
const out = join(root, "packages/app/src/assets/crew");

/** File name, the cell vertices are joined in [m], the share of triangles kept, and the error allowed for it. */
const MODELS = {
  astronaut: ["astronaut", 0, 0.5, 0.0008],
  pressurizedRover: ["pressurized-rover", 0.024, 0.6, 0.003],
  openRover: ["open-rover", 0.02, 0.6, 0.003],
  crewLander: ["crew-lander", 0, 1, 0],
  cargoLander: ["cargo-lander", 0, 1, 0]
};
const wanted = process.argv.slice(3);

const scratch = mkdtempSync(join(tmpdir(), "selene-colony-"));
const site = join(scratch, "page");
const setup = {
  configFile: false,
  root: fileURLToPath(new URL(".", import.meta.url)),
  publicDir: join(game, "dist"),
  logLevel: "error",
  build: { outDir: site, emptyOutDir: true, target: "esnext" },
  preview: { port: 4199 },
  resolve: {
    alias: [
      { find: "@colony", replacement: game },
      { find: /^three\/(?:addons|examples\/jsm)\/(.*)/, replacement: `${three}/examples/jsm/$1` },
      { find: /^three$/, replacement: `${three}/build/three.module.js` }
    ]
  }
};
await build(setup);
const server = await preview(setup);
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH, headless: "shell", args: ["--no-sandbox"], protocolTimeout: 120_000 });
try {
  mkdirSync(out, { recursive: true });
  const page = await browser.newPage();
  page.on("pageerror", (error) => console.error(error.message));
  await page.goto("http://localhost:4199/");
  await page.waitForFunction("window.ready === true");
  for (const [name, [file, cell, ratio, error]] of Object.entries(MODELS)) {
    if (wanted.length > 0 && !wanted.includes(name)) continue;
    let step = join(scratch, `${file}.glb`);
    writeFileSync(step, Buffer.from(await page.evaluate((id, width) => window.exportModel(id, width), name, cell), "base64"));
    const raw = statSync(step).size;
    const run = (command, ...options) => {
      const next = join(scratch, `${file}-${command}.glb`);
      execFileSync("npx", ["-y", "@gltf-transform/cli@4.2.1", command, step, next, ...options], { stdio: ["ignore", "ignore", "inherit"] });
      step = next;
    };
    run("dedup");
    // Only the astronaut moves its joints here; the rest become one mesh per material.
    if (name !== "astronaut") {
      run("flatten");
      run("join");
    }
    if (ratio < 1) run("simplify", "--ratio", String(ratio), "--error", String(error));
    run("prune");
    execFileSync("npx", ["-y", "@gltf-transform/cli@4.2.1", "meshopt", step, join(out, `${file}.glb`), "--level", "medium"], { stdio: ["ignore", "ignore", "inherit"] });
    console.log(`${file}.glb: ${Math.round(raw / 1024)} KiB to ${Math.round(statSync(join(out, `${file}.glb`)).size / 1024)} KiB`);
  }
} finally {
  rmSync(scratch, { recursive: true, force: true });
  await browser.close();
  server.httpServer.close();
}
