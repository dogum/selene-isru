// Captures README/PR screenshots from a running dev server (pnpm --filter
// @selene-isru/app dev) using the locally installed Chrome.
// Set CHROME_PATH when Chrome is not installed in a standard location.
// Usage: node scripts/capture-screens.mjs [baseUrl]
import { access, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const BASE = new URL(process.argv[2] ?? "http://localhost:5173");
BASE.pathname = BASE.pathname.replace(/\/(?:index\.html|simulator\.html)?$/, "") + "/simulator.html";
const OUT = fileURLToPath(new URL("../docs/screenshots/", import.meta.url));
async function firstExecutable(candidates) {
  for (const candidate of candidates.filter(Boolean)) {
    try {
      await access(candidate);
      return candidate;
    } catch {
      // Try the next platform location.
    }
  }
  throw new Error(
    "Chrome was not found. Set CHROME_PATH to a Chrome or chrome-headless-shell executable."
  );
}

const CHROME = await firstExecutable([
  process.env.CHROME_PATH,
  process.env.PUPPETEER_EXECUTABLE_PATH,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/tmp/chromium"
]);

await mkdir(OUT, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: "shell",
  args: ["--no-sandbox", "--hide-scrollbars", "--force-device-scale-factor=2"]
});

async function shot(name, { width, height, url = BASE.href, prepare }) {
  const page = await browser.newPage();
  await page.setViewport({ width, height, deviceScaleFactor: 2 });
  await page.goto(url, { waitUntil: "networkidle0" });
  await new Promise((r) => setTimeout(r, 2200));
  if (prepare) {
    await prepare(page);
  }
  await page.screenshot({ path: `${OUT}${name}.png` });
  console.log(`captured ${name}.png`);
  await page.close();
}

await shot("equatorial", { width: 1440, height: 900 });
await shot("polar-beam", { width: 1440, height: 900, url: new URL("?site=polar", BASE).href });
await shot("energy-sankey", {
  width: 1440,
  height: 900,
  prepare: async (page) => {
    await page.evaluate(() => {
      const tab = [...document.querySelectorAll(".view-tabs .view-tab")].find(
        (b) => b.textContent === "ENERGY"
      );
      tab?.click();
    });
    await new Promise((r) => setTimeout(r, 600));
  }
});
await shot("mobile-peek", { width: 375, height: 812 });

await browser.close();
