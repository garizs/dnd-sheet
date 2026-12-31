// The page of examples for the screens of the game master, the preparation and the television.
//
//   node tools/table/serve.mjs               components from the sources in ../dnd-core
//   node tools/table/serve.mjs --installed   components from the installed package
//   node tools/table/serve.mjs --port 5180
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { uiArt } from "@garizs/dnd-ui/vite";
import react from "@vitejs/plugin-react";
import { createServer, normalizePath } from "vite";

const root = resolve(import.meta.dirname, "../.."), folder = resolve(root, "../dnd-core/packages/ui");
const own = "@garizs/dnd-ui/";

/** Components, words and style sheets straight from src: the build of the package is neither read nor written. */
async function fromSource() {
  const src = join(folder, "src"), modules = createRequire(join(folder, "package.json"));
  const { styleSheets } = await import(pathToFileURL(join(folder, "tools/build.mjs")).href);
  const sheets = new Map(["components", "base", "styles", "table"].map(name => [normalizePath(join(src, name + ".css")), name]));
  // The build copies the fonts next to the style sheet, here they are taken where it finds them.
  const fonts = css => css.replace(/\.\/fonts\/((\w+)-[\w-]+\.woff2)/g, (_, file, family) =>
    normalizePath(join(dirname(modules.resolve(`@fontsource-variable/${family}/package.json`)), "files", file)));
  return {
    resolveId(id) {
      if (!id.startsWith(own)) return;
      const path = normalizePath(join(src, id.slice(own.length)));
      return sheets.has(path) ? path : [".tsx", ".ts", ""].map(end => path + end).find(file => /\.\w+$/.test(file) && existsSync(file));
    },
    load(id) { if (sheets.has(id)) return fonts(styleSheets()[sheets.get(id)]); },
    configureServer({ watcher, moduleGraph }) {
      const styles = normalizePath(join(src, "styles"));
      watcher.add(styles);
      watcher.on("all", (_, file) => {
        if (normalizePath(file).startsWith(styles)) for (const id of sheets.keys()) for (const module of moduleGraph.getModulesByFile(id) ?? []) moduleGraph.invalidateModule(module);
      });
    },
  };
}

/** ui: "source" takes the components from the sources of this lane, "installed" from node_modules. */
export async function openLibrary({ ui = "source", port = 0 } = {}) {
  const server = await createServer({
    configFile: false, root, logLevel: "error",
    // A missing file is an error here, not a reason to answer with the page of the sheet.
    appType: "mpa",
    // Apart from the cache of a running sheet. The plugin keeps its name in both modes, so they share it.
    cacheDir: "node_modules/.vite-table",
    plugins: [react(), uiArt(), { name: "table-library", enforce: "pre", ...(ui === "source" ? await fromSource() : {}) }],
    resolve: { dedupe: ["react", "react-dom", "@garizs/dnd-core", "@tabler/icons-react", "lucide-react"] },
    // The list is complete: a package found on the way would reload the page in the middle of a check.
    optimizeDeps: {
      noDiscovery: true,
      include: ["react", "react-dom", "react-dom/client", "react/jsx-runtime", "react/jsx-dev-runtime", "@tabler/icons-react", "lucide-react"],
    },
    server: { host: "127.0.0.1", port, strictPort: true, open: false, hmr: false, forwardConsole: false, fs: { allow: [root, folder] } },
  });
  await server.listen();
  return { url: new URL("library-table.html", server.resolvedUrls.local[0]).href, close: () => server.close() };
}

if (import.meta.main) {
  const { values } = parseArgs({ options: { installed: { type: "boolean" }, port: { type: "string", default: "5180" } } });
  const { url } = await openLibrary({ ui: values.installed ? "installed" : "source", port: Number(values.port) });
  console.log(url);
}
