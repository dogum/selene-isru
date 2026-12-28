import { copyFileSync, createReadStream, mkdirSync, readdirSync, renameSync } from "node:fs";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";

const repository = fileURLToPath(new URL("../../", import.meta.url));
const mediaTypes: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".js": "text/javascript",
  ".woff2": "font/woff2",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".txt": "text/plain; charset=utf-8"
};

// Use the same files in development and on Pages. Serve only the static game
// distribution, never its source tree or the simulator's workspace packages.
function staticPages(root: string) {
  const game = join(root, "game/dist");
  const files = new Map([["index.html", join(root, "landing.html")]]);
  for (const entry of readdirSync(game, { withFileTypes: true })) {
    if (entry.isFile() && !entry.name.startsWith(".")) {
      files.set("game/" + entry.name, join(game, entry.name));
    }
  }
  files.set("game/simulator.jpg", join(root, "docs/screenshots/lunar-hardware/equatorial-plant.jpg"));
  for (const name of ["index.html", "game.js", "cover.jpg", "type.woff2"]) {
    if (!files.has("game/" + name)) throw new Error("Missing game/dist/" + name);
  }
  return files;
}

/**
 * Keep the React application's existing index.html and build pipeline intact.
 * Only the simulator needs Vite's React refresh, scene chunks and preloads.
 * The landing page and standalone game use relative URLs at any Pages base.
 */
export function selenePages(root = repository): Plugin {
  return {
    name: "selene-pages",
    configureServer(server) {
      const files = staticPages(root);
      const base = server.config.base;
      server.middlewares.use((request, response, next) => {
        const url = request.url;
        if (!url?.startsWith(base) || !["GET", "HEAD"].includes(request.method ?? "")) return next();
        const path = url.slice(base.length).split("?")[0];
        if (path === "simulator.html") {
          request.url = base + "index.html" + url.slice(base.length + path.length);
          return next();
        }
        if (path === "game") {
          response.writeHead(302, { Location: "./game/" + url.slice(base.length + path.length) });
          return response.end();
        }
        const key = path === "" || path === "game/" ? path + "index.html" : path;
        const source = files.get(key);
        if (!source) return next();
        response.setHeader("Content-Type", mediaTypes[extname(key)] ?? "application/octet-stream");
        response.setHeader("Cache-Control", "no-store");
        if (request.method === "HEAD") return response.end();
        createReadStream(source).on("error", next).pipe(response);
      });
    },
    writeBundle({ dir }) {
      if (!dir) throw new Error("Selene Pages requires a directory build");
      const files = staticPages(root);
      mkdirSync(join(dir, "game"), { recursive: true });
      renameSync(join(dir, "index.html"), join(dir, "simulator.html"));
      for (const [path, file] of files) copyFileSync(file, join(dir, path));
    }
  };
}
