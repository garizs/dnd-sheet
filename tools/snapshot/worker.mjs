// One thread of the snapshot: takes a hero, sends back what the sheet computes.
import { createHash } from "node:crypto";
import { parentPort, workerData } from "node:worker_threads";

const notation = /^[\d\s+−-]*[dк][\d\s+−dк-]*$/;
/** Формулы, числа и постоянные величины. data/spells/kit.flat даёт Amount, dice.flat — DiceExpr. */
const fixed = v => v !== null && typeof v === "object" && Object.hasOwn(v, "fixed") && Number.isFinite(v.fixed);
// У прибавки Gain (Core rewrite) одна запись Dice, у DiceExpr — массив.
const gain = v => v !== null && typeof v === "object" && Number.isFinite(v.flat) &&
  !Array.isArray(v.dice) && Number.isFinite(v.dice?.n) && Number.isFinite(v.dice?.d);
const isValue = v => typeof v === "number" || typeof v === "string" && notation.test(v) || fixed(v) || gain(v) ||
  v !== null && typeof v === "object" && Array.isArray(v.dice) && typeof v.flat === "number";
const spoil = v => typeof v === "number" ? v + 1
  : typeof v === "string" ? v.replace(/([dк])(\d+)|([dк])$/, (all, die, n, end) => end ? "+7" + end : die + (Number(n) + 1))
  : fixed(v) ? { ...v, fixed: v.fixed + 1 }
  : gain(v) ? { ...v, dice: { ...v.dice, d: v.dice.d + 1 } }
  : v.dice.length ? { ...v, dice: v.dice.map((t, i) => i ? t : { ...t, d: t.d + 1 }) } : { ...v, flat: v.flat + 1 };

// Constants are computed once, while the program is being loaded.
let hits = new Set(), spoiled = workerData.site ?? -1;
/** Called by every place marked in sites.mjs. */
globalThis.$mark = (site, value) => {
  if (!isValue(value)) return value;
  hits?.add(site);
  return site === spoiled ? spoil(value) : value;
};
/** Called before every screen: a spoiled formula is looked for on one screen, not on all of them. */
let scenes = [], since = 0;
globalThis.$scene = id => {
  if (!workerData.hits) return;
  if (scenes.length) scenes.at(-1).ms = performance.now() - since;
  since = performance.now();
  scenes.push({ id, hits: hits = new Set() });
};

await import(workerData.start);
const program = await import(workerData.program);
const constants = [...hits];
const digest = value => createHash("md5").update(JSON.stringify(value) ?? "").digest("hex");

parentPort.on("message", ({ job, name, args, site = -1, short }) => {
  scenes = [];
  hits = undefined;
  if (workerData.hits) $scene(name);
  spoiled = workerData.site ?? site;
  let value, error;
  try { value = program[name](...args); }
  catch (e) { error = String(e?.message ?? e); }
  spoiled = workerData.site ?? -1;
  if (scenes.length) scenes.at(-1).ms = performance.now() - since;
  parentPort.postMessage({ job, error, ...(short ? { digest: error ?? digest(value) } : { value }), unknown: [...program.unknown],
    scenes: scenes.map(s => ({ ...s, hits: [...s.hits] })) });
});
parentPort.postMessage({ ready: true, constants });
