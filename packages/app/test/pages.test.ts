// @vitest-environment node
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";
import { build } from "vite";
import { expect, it } from "vitest";
import { selenePages } from "../pages";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const landing = readFileSync(join(root, "landing.html"), "utf8");

it("leaves the chooser open on a clean visit and preserves old scenario URLs", () => {
  const script = landing.match(/<script>([\s\S]*?)<\/script>/)?.[1];
  expect(script).toBeTruthy();
  const targets: string[] = [];
  for (const search of ["", "?site=polar&chiIce=0.03", "?demo=1&name=Test%20A"]) {
    const location = {
      search,
      hash: search.includes("demo") ? "#view" : "",
      replace: (path: string) => targets.push(path)
    };
    runInNewContext(script!, { location });
  }
  expect(targets).toEqual([
    "./simulator.html?site=polar&chiIce=0.03",
    "./simulator.html?demo=1&name=Test%20A#view"
  ]);
});

it("keeps the simulator, landing and game independent under a Pages base", async () => {
  const fixture = mkdtempSync(join(tmpdir(), "selene-pages-"));
  const read = (path: string) => readFileSync(join(fixture, "dist", path));
  try {
    writeFileSync(join(fixture, "index.html"), '<main>Simulator</main><script type="module" src="./sim.js"></script>');
    writeFileSync(join(fixture, "sim.js"), 'console.log("simulator")');
    await build({ root: fixture, configFile: false, base: "/fork/", plugins: [selenePages()], logLevel: "silent" });
    expect(read("simulator.html").toString()).toContain("/fork/assets/");
    expect(read("index.html").toString()).toEqual(landing);
    expect(landing).toContain('href="./simulator.html"');
    expect(landing).toContain('href="./game/"');
    for (const file of ["index.html", "game.js", "cover.jpg", "type.woff2"]) {
      expect(read("game/" + file).equals(readFileSync(join(root, "game/dist", file)))).toBe(true);
    }
    expect(read("game/simulator.jpg").equals(
      readFileSync(join(root, "docs/screenshots/lunar-hardware/equatorial-plant.jpg"))
    )).toBe(true);
  } finally {
    rmSync(fixture, { recursive: true, force: true });
  }
});
