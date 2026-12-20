import type { Character } from "./character";
import { derive, type Sheet } from "./derive";
import { gearCounter } from "./itemGear";
import { interventionRemaining } from "./resourcesBase";
import { slotKey, slotName } from "./resourcesSlot";

type Change = { id: string; name: string; from: number; to: number };
export interface ResourceEvent {
  at: number;
  label: string;
  changes: Change[];
}

const value = (n?: number) => Math.max(0, n ?? 0);
const labelOf = (before: Character, after: Character) => {
  for (const key of ["action", "bonus", "reaction"] as const) {
    const next = after.turn?.[key];
    if (next && before.turn?.[key] !== next) return next;
  }
  return "Изменение запаса";
};

function counters(c: Character, sheet: Sheet) {
  const out = new Map<string, { name: string; left: number }>();
  const add = (id: string, name: string, left: number) => out.set(id, { name, left: value(left) });
  for (const r of sheet.resources) if (!r.unlimited) add(r.id, r.name, r.max - r.used);
  for (const row of sheet.hitDice) add("hd:" + row.die, "Кости хитов к" + row.die, row.total - row.used);
  for (let i = 0; i < 9; i++) {
    const extra = c.resourceEffects?.createdSlots?.[i] ?? 0;
    const normal = {source:"spell" as const, level:i + 1};
    const created = {...normal, created:true};
    add(slotKey(normal), slotName(normal), (sheet.slots[i] ?? 0) - extra - (c.slotsUsed[i] ?? 0));
    add(slotKey(created), slotName(created), extra);
  }
  if (sheet.pact) add("pact", slotName({source:"pact",level:sheet.pact.level}), sheet.pact.count - c.pactUsed);
  add("inspiration", "Вдохновение мастера", Number(c.inspiration));
  add("whispers", "Психический шёпот · первое применение", Number(!c.resourceEffects?.whispers));
  const gift = c.resourceEffects?.ally;
  add("ally", gift ? "Кость союзника · " + gift.source + " к" + gift.die : "Кость союзника",
    Number(!!gift && gift.expires > (c.vitals?.elapsed ?? 0)));
  return out;
}

/** Only log deltas on a committed character pair. Failed transactions never call this. */
export function recordResourceChanges(before: Character, after: Character, label?: string) {
  if (before.id !== after.id) return;
  if (before.resourceHistory) after.resourceHistory = before.resourceHistory;
  const changed = (a: unknown, b: unknown) => JSON.stringify(a) !== JSON.stringify(b);
  if (!changed(before.used, after.used) && !changed(before.slotsUsed, after.slotsUsed) &&
      !changed(before.hitDiceUsed, after.hitDiceUsed) && before.pactUsed === after.pactUsed &&
      before.inspiration === after.inspiration && !changed(before.resourceEffects?.ally, after.resourceEffects?.ally) &&
      before.profiles?.artificer?.stored?.left === after.profiles?.artificer?.stored?.left &&
      before.profiles?.artificer?.elixirs?.length === after.profiles?.artificer?.elixirs?.length &&
      (!before.resourceEffects?.ally || before.resourceEffects.ally.expires <= (before.vitals?.elapsed ?? 0) ||
        before.resourceEffects.ally.expires > (after.vitals?.elapsed ?? 0)) &&
      !changed(before.resourceEffects?.createdSlots, after.resourceEffects?.createdSlots) &&
      !!interventionRemaining(before) === !!interventionRemaining(after) &&
      !!before.resourceEffects?.whispers === !!after.resourceEffects?.whispers) return;

  const prior = derive(before);
  const next = derive(after);
  const old = counters(before, prior);
  const fresh = counters(after, next);
  const changes: Change[] = [];
  for (const [id, previous] of old) {
    const now = fresh.get(id);
    if (!now || previous.left === now.left) continue;
    changes.push({ id, name: now.left ? now.name : previous.name, from: previous.left, to: now.left });
  }
  for (const id of new Set([...Object.keys(before.used), ...Object.keys(after.used)])) {
    if (!id.startsWith("gear:charges:")) continue;
    const counter = gearCounter(before, id) ?? gearCounter(after, id);
    if (!counter) continue;
    const from = value(counter.max - (before.used[id] ?? 0));
    const to = gearCounter(after, id) ? value(counter.max - (after.used[id] ?? 0)) : 0;
    if (from === to) continue;
    const uid = id.slice("gear:charges:".length);
    const siblings = before.inventory.filter(item => gearCounter(before, "gear:charges:" + item.uid)?.name === counter.name);
    const index = siblings.findIndex(item => item.uid === uid);
    const suffix = siblings.length > 1 && index >= 0 ? " №" + (index + 1) : "";
    changes.push({ id, name: counter.name + suffix, from, to });
  }
  if (!changes.length) return;
  const title = (label?.trim() || labelOf(before, after)).slice(0, 180);
  after.resourceHistory = [
    { at: Date.now(), label: title, changes }, ...(before.resourceHistory ?? []).slice(0, 99),
  ];
}
