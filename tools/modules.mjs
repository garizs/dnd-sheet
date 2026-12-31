// Who imports whom inside src, by value. Types disappear in the build and do not count.
// node tools/modules.mjs             print the rings
// node tools/modules.mjs rules/turn  what this module needs, directly and through others
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, posix, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseSync } from "vite";

/** Module → modules it needs at run time. Names are paths inside src without the extension,
 * packages stay as they are written. */
export function moduleGraph(src) {
  const files = readdirSync(src, { recursive: true }).map(f => f.replaceAll("\\", "/"))
    .filter(f => /\.tsx?$/.test(f) && !/\.test\.tsx?$|\.d\.ts$/.test(f));
  const name = file => file.replace(/\.tsx?$/, "");
  const known = new Set(files.map(name));
  return new Map(files.map(file => {
    const { module, errors } = parseSync(file, readFileSync(join(src, file), "utf8"));
    if (errors.length) throw Error(file + ": " + errors[0].message);
    const needs = new Set();
    const add = from => {
      if (!from.startsWith(".")) return void needs.add(from);
      const path = posix.join(posix.dirname(file), from);
      const found = [name(path), name(path) + "/index"].find(id => known.has(id));
      if (found) needs.add(found);
      else if (!existsSync(join(src, path))) throw Error(file + ": нет файла " + from);
    };
    for (const i of module.staticImports) if (!i.entries.length || i.entries.some(e => !e.isType)) add(i.moduleRequest.value);
    for (const e of module.staticExports) for (const entry of e.entries) if (entry.moduleRequest && !entry.isType) add(entry.moduleRequest.value);
    return [name(file), needs];
  }));
}

/** Everything a module pulls in, with the first path that leads there. */
export function reach(graph, start) {
  const paths = new Map([[start, [start]]]);
  for (const [id, path] of paths) for (const next of graph.get(id) ?? []) if (!paths.has(next)) paths.set(next, [...path, next]);
  paths.delete(start);
  return paths;
}

/** Groups of modules that need each other. Every group has at least two. */
export function rings(graph) {
  const order = new Map(), low = new Map(), stack = [], out = [];
  const visit = id => {
    order.set(id, order.size);
    low.set(id, order.get(id));
    stack.push(id);
    for (const next of graph.get(id) ?? []) {
      if (!graph.has(next)) continue;
      if (!order.has(next)) { visit(next); low.set(id, Math.min(low.get(id), low.get(next))); }
      else if (stack.includes(next)) low.set(id, Math.min(low.get(id), order.get(next)));
    }
    if (low.get(id) !== order.get(id)) return;
    const ring = stack.splice(stack.indexOf(id)).sort();
    if (ring.length > 1 || graph.get(id).has(id)) out.push(ring);
  };
  for (const id of graph.keys()) if (!order.has(id)) visit(id);
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const graph = moduleGraph(join(dirname(import.meta.dirname), "src"));
  const start = process.argv[2];
  if (start) for (const path of reach(graph, start).values()) console.log(path.join(" → "));
  else for (const ring of rings(graph)) console.log(`${ring.length}: ${ring.join(", ")}`);
}
