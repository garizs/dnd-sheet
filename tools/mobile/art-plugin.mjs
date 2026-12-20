import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { packedName } from "../../src/data/art-url.ts";
import { fetchSet, prepareImage, resolveAsset } from "./art-source.mjs";

/** Identical content and URLs in Vite, production and offline PWA. */
export function sheetArt() {
  const source = fileURLToPath(new URL("../../src/data/bg3-lock.json", import.meta.url));
  function readTargets() {
    const manifest = JSON.parse(readFileSync(source, "utf8"));
    const targets = new Map();
    for (const [name, hash] of Object.entries(manifest)) {
      const key = packedName(name, hash);
      const previous = targets.get(key);
      if (previous && previous[1] !== hash) throw Error("BG3 filename collision " + key);
      targets.set(key, [name, hash]);
    }
    return targets;
  }
  let targets = readTargets();
  let production;
  return {
    name: "sheet-originals",
    configResolved(config) { production = config.command === "build"; },
    configureServer(server) {
      server.watcher.add(source);
      server.watcher.on("change", path => {
        if (path.replaceAll("\\","/") === source.replaceAll("\\","/")) targets = readTargets();
      });
      const inFlight = new Map();
      server.middlewares.use("/assets", async (req, res, next) => {
        const key = req.url.split("?")[0].slice(1);
        const entry = targets.get(key);
        if (!entry || !["GET", "HEAD"].includes(req.method)) return next();
        try {
          if (!inFlight.has(key)) {
            inFlight.set(key, resolveAsset(...entry).then(prepareImage).finally(() => inFlight.delete(key)));
          }
          const bytes = await inFlight.get(key);
          res.setHeader("Content-Type", key.endsWith(".webp") ? "image/webp" : "image/png");
          res.setHeader("Content-Length", String(bytes.length));
          res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
          res.end(req.method === "HEAD" ? undefined : bytes);
        } catch (error) { next(error); }
      });
    },
    async buildStart() {
      if (!production) return;
      const packed = new Map();
      await fetchSet([...targets.values()], async entry => {
        packed.set(packedName(entry.file, entry.hash), await prepareImage(entry));
      });
      for (const key of targets.keys()) {
        this.emitFile({ type: "asset", fileName: "assets/" + key, source: packed.get(key) });
      }
    },
  };
}
