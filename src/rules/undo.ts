import type { Character } from "./character";

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/** Undo only the operation's changes. Preserve edits made afterwards, including HP and notes. */
export function undoChanges(current: Character, before: Character, after: Character) {
  function revert(target: Record<string, unknown>, old: Record<string, unknown>, applied: Record<string, unknown>, path = "") {
    const actionChangedLater = path === "turn" && !same(old.action, applied.action) && !same(target.action, applied.action);
    for (const key of new Set([...Object.keys(old), ...Object.keys(applied)])) {
      if (key === "updatedAt" || same(old[key], applied[key])) continue;
      const here = path ? `${path}.${key}` : key;
      const now = target[key];
      // Attack counts belong to their action: a later, different action must keep its own count.
      if (here === "turn.attacks" && actionChangedLater) continue;
      if (here === "turn.pool" && object(now) && object(applied[key]) && !object(old[key]) && now.label === (applied[key] as Record<string, unknown>).label) {
        if (old[key] === undefined) delete target[key];
        else target[key] = structuredClone(old[key]);
      } else if ((here.startsWith("used.") || here === "pactUsed") && typeof applied[key] === "number" && (old[key] === undefined || typeof old[key] === "number") && typeof now === "number") {
        target[key] = Math.max(0, now - (applied[key] as number) + ((old[key] as number | undefined) ?? 0));
      } else if (here === "slotsUsed" && Array.isArray(now) && Array.isArray(old[key]) && Array.isArray(applied[key])) {
        const prev = old[key] as number[];
        const next = applied[key] as number[];
        target[key] = now.map((v: number, i: number) => Math.max(0, v - (next[i] ?? 0) + (prev[i] ?? 0)));
      } else if (object(now) && (object(old[key]) || old[key] === undefined) && (object(applied[key]) || applied[key] === undefined)) {
        revert(now, (old[key] ?? {}) as Record<string, unknown>, (applied[key] ?? {}) as Record<string, unknown>, here);
        if (old[key] === undefined && Object.keys(now).length === 0) delete target[key];
      } else if (same(now, applied[key])) {
        if (old[key] === undefined) delete target[key];
        else target[key] = structuredClone(old[key]);
      }
    }
  }
  revert(current as unknown as Record<string, unknown>, before as unknown as Record<string, unknown>, after as unknown as Record<string, unknown>);
}
