// Run against a production preview with CHROME_PATH set. Use the existing
// capture bridge, including camera limits, GLB readiness and the real post stack.
import { mkdir, writeFile } from "node:fs/promises";
import puppeteer from "puppeteer-core";

const base = process.argv[2] ?? "http://127.0.0.1:4173/selene-isru/";
const out = process.argv[3] ?? "docs/screenshots/lunar-hardware";
const shots = {
  equatorial: [
    ["plant", [-18, 5.55, 22], [-22, 2.6, -1]],
    ["fleet", [-46, 2.64, 5.65], [-39, 1.31, 1.16]],
    ["airlock", [26.5, 3.25, 26.2], [18, 2, 16]],
    ["hub", [-31.5, 0.77, 7.6], [-30.8, 0.62, 5.61]]
  ],
  polar: [
    ["rim", [30, 28, -28], [1, 23, -56]],
    ["ice", [-5.63, -7.08, -2.75], [-11, -8.64, -8.72]],
    ["camp", [15, -3.6, 14], [2.5, -8.3, 2.9]]
  ],
  ridge: [
    ["base", [44, 11, 40], [4, 4.5, -6]]
  ]
};

await mkdir(out, { recursive: true });
const errors = [];
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? "/usr/bin/chromium",
  headless: true,
  args: ["--no-sandbox", "--enable-webgl", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"]
});
try {
  for (const [site, views] of Object.entries(shots)) {
    const page = await browser.newPage();
    page.on("pageerror", error => errors.push(error.message));
    page.on("console", message => {
      if (message.type() === "error") errors.push(message.text());
    });
    await page.setViewport({ width: 1600, height: 892, deviceScaleFactor: 1 });
    await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
    await page.evaluateOnNewDocument(() => {
      localStorage.setItem("selene.graphics", JSON.stringify({
        tier: "high", brightLighting: true, daylightLock: true, bloom: true
      }));
    });
    const url = new URL(base);
    url.searchParams.set("site", site);
    url.searchParams.set("demo", "1");
    await page.goto(url.href, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => window.__SELENE_DEMO__?.ready(), { timeout: 120000 });
    for (const [label, position, target] of views) {
      const data = await page.evaluate((p, t, expected) => {
        const demo = window.__SELENE_DEMO__;
        if (demo.snapshot().site !== expected) throw new Error("Unexpected reference site");
        demo.setCameraPose(p, t);
        demo.setCaptureTime(0);
        const canvas = document.querySelector('canvas[aria-label*="lunar"]');
        return canvas.toDataURL("image/jpeg", 0.88).split(",")[1];
      }, position, target, site);
      const path = `${out}/${site}-${label}.jpg`;
      await writeFile(path, Buffer.from(data, "base64"));
      console.log(path);
    }
    await page.close();
  }
  if (errors.length) throw new Error(errors.join("\n"));
} finally {
  await browser.close();
}
