import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";
import type { Plugin } from "vite";
import { selenePages } from "./pages";

function packageVersion(relativePath: string): string {
  return (JSON.parse(readFileSync(new URL(relativePath, import.meta.url), "utf8")) as { version: string }).version;
}

/** Commit that produced this build; "-dirty" marks uncommitted local changes. */
function buildCommit(): string {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA.slice(0, 7);
  try {
    return execSync("git describe --always --dirty --abbrev=7", { stdio: ["ignore", "pipe", "ignore"] })
      .toString()
      .trim();
  } catch {
    return "unknown";
  }
}

// Stamped into every export so a file can be traced to the code that made it.
const BUILD_INFO = {
  app: packageVersion("./package.json"),
  engine: packageVersion("../engine/package.json"),
  commit: buildCommit()
};

/**
 * Lists the 3D engine's chunks and the fonts in the page head. Both are found
 * late otherwise: the scene is a dynamic import, the fonts sit behind the CSS.
 */
function preloadScene(): Plugin {
  let base = "/";
  return {
    name: "selene-preload-scene",
    apply: "build",
    configResolved(config) {
      base = config.base;
    },
    transformIndexHtml: {
      order: "post",
      handler(html, { bundle = {} }) {
        const files = Object.values(bundle);
        const scene = files.find((file) =>
          file.type === "chunk" && (file.facadeModuleId?.endsWith("/components/Scene.tsx") ?? false)
        );
        if (scene?.type !== "chunk") {
          throw new Error("preloadScene: no chunk for components/Scene.tsx");
        }
        const scripts = [scene.fileName, ...scene.imports].filter((file) => !html.includes(file));
        const fonts = files.map((file) => file.fileName).filter((file) => file.endsWith(".woff2"));
        return [
          ...fonts.map((file) => ({
            tag: "link",
            attrs: { rel: "preload", as: "font", type: "font/woff2", crossorigin: true, href: base + file },
            injectTo: "head" as const
          })),
          ...scripts.map((file) => ({
            tag: "link",
            attrs: { rel: "modulepreload", crossorigin: true, href: base + file },
            injectTo: "head" as const
          }))
        ];
      }
    }
  };
}

// GitHub Pages serves the app from /<repo-name>/. The deploy workflow sets
// PAGES_BASE from the repository name; local production builds fall back to
// the canonical project slug.
export default defineConfig(({ mode }) => ({
  base: process.env.PAGES_BASE ?? (mode === "production" ? "/selene-isru/" : "/"),
  plugins: [react(), preloadScene(), selenePages()],
  define: {
    __SELENE_BUILD__: JSON.stringify(BUILD_INFO)
  },
  build: {
    target: "es2022",
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules/three")) return "three-runtime";
          if (id.includes("node_modules/d3-")) return "analysis-charts";
          if (id.includes("node_modules/react") || id.includes("node_modules/react-dom")) return "react-runtime";
          if (id.includes("packages/engine/dist")) return "physics-engine";
          if (id.includes("node_modules/zustand")) return "state-runtime";
          return undefined;
        }
      }
    }
  },
  test: {
    environment: "jsdom"
  }
}));
