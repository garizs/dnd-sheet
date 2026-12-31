// Trees of short strings: compare them, keep only the difference, write them down.

export type Leaf = string | number | boolean | null | readonly (string | number)[];
export type Tree = { [key: string]: Leaf | Tree | undefined };
export interface Change { path: string; was?: Leaf; now?: Leaf }

const isTree = (v: unknown): v is Tree => !!v && typeof v === "object" && !Array.isArray(v);
const same = (a: Leaf | undefined, b: Leaf | undefined) => JSON.stringify(a) === JSON.stringify(b);

/** "attacks/longsword/hit" → value. No identifier of the game contains a slash. */
export function flatten(tree: Tree, prefix = "", out = new Map<string, Leaf>()): Map<string, Leaf> {
  for (const [key, value] of Object.entries(tree)) {
    if (value === undefined) continue;
    if (isTree(value)) flatten(value, prefix + key + "/", out);
    else out.set(prefix + key, value);
  }
  return out;
}

export const changes = (before: Tree, after: Tree): Change[] => compare(flatten(before), flatten(after));

function compare(a: Map<string, Leaf>, b: Map<string, Leaf>): Change[] {
  const out: Change[] = [];
  for (const [path, now] of b) if (!same(a.get(path), now)) out.push({ path, was: a.get(path), now });
  for (const [path, was] of a) if (!b.has(path)) out.push({ path, was });
  return out;
}

/** Only what a state changes. A value that disappeared is kept as null, a whole lost branch as one null. */
export function delta(base: Tree, state: Tree): Tree {
  const left = [...flatten(state).keys()];
  const out: Tree = {};
  for (const { path, now } of changes(base, state)) {
    if (now !== undefined) { out[path] = now; continue; }
    const steps = path.split("/");
    let n = 1;
    while (n < steps.length && left.some(k => k.startsWith(steps.slice(0, n).join("/") + "/"))) n++;
    out[steps.slice(0, n).join("/")] = null;
  }
  return out;
}

/** The whole state again: its parent with the stored difference on top. */
function applied(parent: Map<string, Leaf>, difference: Tree): Map<string, Leaf> {
  const out = new Map(parent);
  for (const [path, value] of Object.entries(difference) as [string, Leaf][]) {
    if (value !== null) out.set(path, value);
    else for (const key of parent.keys()) if (key === path || key.startsWith(path + "/")) out.delete(key);
  }
  return out;
}

type States = Record<string, Tree>;
/** Compares real values of every state and drops what the hero without the state already explains. */
export function stateChanges(before: { sheet: Tree; states: States }, after: { sheet: Tree; states: States }, parent: (state: string) => string | undefined): Change[] {
  const cache = [new Map<string, Map<string, Leaf>>(), new Map<string, Map<string, Leaf>>()];
  const sides = [before, after];
  const whole = (side: number, state?: string): Map<string, Leaf> => {
    const key = state ?? "";
    const known = cache[side].get(key);
    if (known) return known;
    const { sheet, states } = sides[side];
    const from = state && parent(state);
    const tree = state ? applied(whole(side, from && states[from] ? from : undefined), states[state]) : flatten(sheet);
    cache[side].set(key, tree);
    return tree;
  };
  const text = (c: Change) => JSON.stringify([c.path, c.was, c.now]);
  const out: Change[] = [];
  for (const state of new Set([...Object.keys(before.states), ...Object.keys(after.states)])) {
    const path = "states/" + state;
    if (!before.states[state] || !after.states[state]) {
      out.push(before.states[state] ? { path, was: "было" } : { path, now: "появилось" });
      continue;
    }
    const from = parent(state);
    const explained = new Set([undefined, from].flatMap(p => !p || before.states[p] && after.states[p] ? compare(whole(0, p), whole(1, p)).map(text) : []));
    out.push(...compare(whole(0, state), whole(1, state)).filter(c => !explained.has(text(c))).map(c => ({ ...c, path: path + "/" + c.path })));
  }
  return out;
}

/** Heroes named in the list of the snapshot and missing from it. "No differences" without them would be a lie. */
export const lostHeroes = (index: Record<string, string[]>, heroes: Record<string, Record<string, unknown>>) =>
  Object.entries(index).flatMap(([file, levels]) => levels.filter(level => !heroes[file]?.[level]).map(level => ({ file, level })));

/** One line of a list changes, not the whole list. */
export function describe(c: Change): string {
  if (Array.isArray(c.was) && Array.isArray(c.now)) {
    const was = c.was as (string | number)[], now = c.now as (string | number)[];
    const gone = was.filter(x => !now.includes(x)), added = now.filter(x => !was.includes(x));
    if (gone.length || added.length) return [gone.length && "было " + gone.join(", "), added.length && "стало " + added.join(", ")].filter(Boolean).join(" → ");
    return "другой порядок: " + now.join(", ");
  }
  const text = (v: Leaf | undefined) => v === undefined ? "нет" : Array.isArray(v) ? v.join(", ") : String(v);
  return text(c.was) + " → " + text(c.now);
}

/** JSON with one line per value: short branches stay on one line. */
export function print(value: unknown, width = 150, indent = ""): string {
  const flat = JSON.stringify(value);
  if (!value || typeof value !== "object" || Array.isArray(value)) return flat;
  const entries = Object.entries(value).filter(([, v]) => v !== undefined);
  const line = "{ " + entries.map(([k, v]) => JSON.stringify(k) + ": " + JSON.stringify(v)).join(", ") + " }";
  if (!entries.length) return "{}";
  if (indent.length + line.length <= width && !entries.some(([, v]) => isTree(v))) return line;
  const next = indent + " ";
  return "{\n" + entries.map(([k, v]) => next + JSON.stringify(k) + ": " + print(v, width, next)).join(",\n") + "\n" + indent + "}";
}
