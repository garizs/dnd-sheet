// The app's own modules and the program in one file for the threads. Building it
// takes a second, and every thread loads the same code.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "vite";
import { sitePlugin } from "./sites.mjs";

const slash = path => path.replaceAll("\\", "/");
export const read = file => readFileSync(file, "utf8").replaceAll("\r\n", "\n");

/** How a file is called in the report. A copy of Core may live in a folder with any name. */
export function namer(root, core) {
  const own = slash(root) + "/";
  const copies = core ? [slash(resolve(core)), slash(realpathSync(core))] : [];
  return path => {
    const file = slash(path);
    const copy = copies.find(dir => file.toLowerCase().startsWith(dir.toLowerCase() + "/"));
    if (copy) return "Core " + file.slice(copy.length + 1);
    if (file.includes("/dnd-core/")) return "Core " + file.split("/dnd-core/").at(-1);
    if (file.includes("/dnd-vtt-client/")) return "стол " + file.split("/dnd-vtt-client/").at(-1);
    return file.startsWith(own) ? file.slice(own.length) : slash(relative(root, path));
  };
}

/** The files that hold rules, for the marks. */
const rules = name => /^(?:src\/(?:rules|ui|table)\/|Core dist\/)/.test(name) && !/\.test\.|\.d\.ts$|\/library\/(?:symbolRegistry|assets|damage)\./.test(name);

/** Which modules took part, and what was in them. Line endings do not count. */
function sources(ids, name) {
  const out = {};
  for (const id of ids) {
    const file = slash(String(id).split("?")[0]);
    if (!/\.(ts|tsx|js|json)$/.test(file) || /\/data\/(art|bg3|mobile-art|packed)/.test(file) || !existsSync(file)) continue;
    const short = name(file);
    // React and the icons are not rules.
    if (!/node_modules/.test(short)) out[short] = createHash("sha256").update(read(file)).digest("hex").slice(0, 12);
  }
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a < b ? -1 : 1));
}

/** `numbers` marks every number of the rules besides the formulas. */
export async function bundle({ root, core, outDir, numbers }) {
  const name = namer(root, core);
  const { sites, plugin } = sitePlugin(path => { const n = name(path); return rules(n) ? n : undefined; }, { numbers });
  let ids = [];
  await build({
    configFile: false, root, logLevel: "error", envDir: false, publicDir: false,
    plugins: [plugin, { name: "snapshot-sources", buildEnd() { ids = [...this.getModuleIds()]; } }],
    resolve: { dedupe: ["zod", "react", "react-dom"], alias: [
      { find: "@garizs/sheet-host", replacement: join(root, "src/table/host.ts") },
      ...(core ? [{ find: /^@garizs\/dnd-core\/(.+)$/, replacement: slash(resolve(core, "dist")) + "/$1.js" }] : []),
    ] },
    define: { "import.meta.env.VITE_STANDALONE_SHEET": '"true"', __APP_BUILD__: '"snapshot"', __APP_BUILT_AT__: '"snapshot"', "process.env.NODE_ENV": '"production"' },
    ssr: { noExternal: true },
    build: {
      ssr: true, outDir, emptyOutDir: true, minify: false, target: "node24", reportCompressedSize: false,
      rolldownOptions: {
        input: { start: join(root, "tools/snapshot/start.ts"), program: join(root, "tools/snapshot/program.ts") },
        output: { entryFileNames: "[name].mjs", chunkFileNames: "[name].mjs" }, onLog() {},
      },
    },
  });
  return { start: pathToFileURL(join(outDir, "start.mjs")).href, program: pathToFileURL(join(outDir, "program.mjs")).href, sites, sources: sources(ids, name) };
}
