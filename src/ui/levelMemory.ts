import { growthOf, type Growth } from "../rules/levelUp";
import { totalLevel, type Character } from "../rules/character";

/* A level that has been begun outlives the page: a phone reloads it by itself when it runs out of memory.
 * One hero at a time. The choices were made for that very build, so after any edit of it they begin anew. */
const place = "sheet.level.begun.v1";
interface Begun { hero: string; from: string; growth: Growth; index: number; stage: string; open: boolean }

/** The table sends the hero anew, and the order of his fields is nobody's promise. */
const ordered = (v: unknown): unknown => Array.isArray(v) ? v.map(ordered) : v && typeof v === "object"
  ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a < b ? -1 : 1).map(([key, x]) => [key, ordered(x)])) : v;
const mark = (c: Character) => JSON.stringify(ordered(growthOf(c)));

function read(): Begun | undefined {
  try {
    const saved = JSON.parse(localStorage.getItem(place) ?? "null") as Begun | null;
    if (saved && typeof saved.hero === "string" && typeof saved.stage === "string" && saved.growth?.classes[saved.index]) return saved;
  } catch { /* A private window begins anew. */ }
}
function write(begun?: Begun) {
  try {
    if (begun) localStorage.setItem(place, JSON.stringify(begun));
    else localStorage.removeItem(place);
  } catch { /* The same. */ }
}

/** What has been chosen for the next level of this very hero, if it still fits him. */
export function begunLevel(c: Character): Begun | undefined {
  const saved = read();
  if (saved?.hero !== c.id || saved.from !== mark(c)) return;
  return totalLevel({ classes: saved.growth.classes }) === totalLevel(c) + 1 ? saved : undefined;
}
/** The page has been closed with the window open: it opens again by itself. */
export const levelBegun = (c: Character) => !!begunLevel(c)?.open;
export const keepLevel = (c: Character, draft: Character, index: number, stage: string) =>
  write({ hero: c.id, from: mark(c), growth: growthOf(draft), index, stage, open: true });
/** The window has been put away: the choices wait for it. */
export function restLevel() {
  const saved = read();
  if (saved) write({ ...saved, open: false });
}
export const dropLevel = () => write();
