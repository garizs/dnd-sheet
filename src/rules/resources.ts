import { adjustUsed, spendResource } from "@garizs/dnd-core/resources";
import type { Character } from "./character";
import { derive, type Sheet, type Resource } from "./derive";
import { INTERVENTION, normalizeChannelUses, sheetMatchesHero, WARD } from "./resourcesBase";
export type { ResourceSlot } from "@garizs/dnd-core/engine/heroSpells";
export { primaryResource, normalizeChannelUses, resourceReset, applyRestResources, INTERVENTION,
  interventionRemaining, SURGE, WARD } from "./resourcesBase";
export { recordResourceChanges, type ResourceEvent } from "./resourcesHistory";

export interface AllyGift {
  source: string; die: number; expires: number;
  unfailing?: boolean;
  valor?: boolean;
  mote?: { dc: number; charisma: number };
  result?: { before: number; face: number };
}

export interface ResourceEffects {
  ward?: boolean;
  whispers?: boolean;
  interventionUntil?: number;
  /** Only the remaining created slots. A cast removes one outright. */
  createdSlots?: number[];
  granted?: { target: string; die: number; expires: number; mote?: boolean }[];
  ally?: AllyGift;
  /** Index distinguishes two identical rolls. */
  portents?: { face: number; spent: boolean }[];
  pending?: "inspiration" | { index: number; face: number };
}

export const INSPIRATION_DICE = [6, 8, 10, 12];
export const PORTENT = "divination-portent";
export const BARD = "bardic-inspiration";
export const MOTE = "college-of-creation-mote-of-potential";
const validName = (s: unknown): s is string => typeof s === "string" && !!s.trim() && s.length <= 100;
const validFace = (n: number) => Number.isInteger(n) && n >= 1 && n <= 20;

/** Validate only inert data, never a callback or a serialized roll. */
export function normalizeResourceEffects(raw: unknown): ResourceEffects | undefined {
  if (raw == null || typeof raw !== "object" || Array.isArray(raw)) return;
  const value = raw as ResourceEffects;
  const out: ResourceEffects = {};
  if (value.ward === true) out.ward = true;
  if (value.whispers === true) out.whispers = true;
  if (Number.isSafeInteger(value.interventionUntil) && value.interventionUntil! > 0) out.interventionUntil = value.interventionUntil;
  if (Array.isArray(value.createdSlots) && value.createdSlots.length === 9 &&
      value.createdSlots.every((v, i) => Number.isSafeInteger(v) && v >= 0 && v <= (i < 5 ? 99 : 0))) {
    out.createdSlots = value.createdSlots.slice();
  }
  if (Array.isArray(value.portents) && [2, 3].includes(value.portents.length) &&
      value.portents.every(p => p && validFace(p.face) && typeof p.spent === "boolean")) {
    out.portents = value.portents.map(({ face, spent }) => ({ face, spent }));
  }
  const pending = value.pending;
  if (pending === "inspiration") out.pending = pending;
  else if (pending && Number.isInteger(pending.index) && validFace(pending.face) && out.portents?.[pending.index]?.face === pending.face) {
    out.pending = { index: pending.index, face: pending.face };
  }
  const validGift = (gift: { die: number; expires: number }) =>
    gift && INSPIRATION_DICE.includes(gift.die) && Number.isSafeInteger(gift.expires) && gift.expires > 0;
  if (value.ally && validGift(value.ally) && validName(value.ally.source)) {
    const { source, die, expires } = value.ally;
    out.ally = { source, die, expires };
    const mote = value.ally.mote;
    if (value.ally.valor === true) out.ally.valor = true;
    else if (mote && Number.isInteger(mote.dc) && mote.dc > 0 && mote.dc <= 40 &&
      Number.isInteger(mote.charisma) && mote.charisma >= -5 && mote.charisma <= 10)
      out.ally.mote = {dc:mote.dc,charisma:mote.charisma};
    else if (value.ally.unfailing === true && die >= 8) {
      out.ally.unfailing = true;
      const r = value.ally.result;
      if (r && Number.isSafeInteger(r.before) && validFace(r.face) && r.face <= die)
        out.ally.result = {before: r.before, face: r.face};
    }
  }
  if (Array.isArray(value.granted)) {
    out.granted = value.granted.filter(g => validGift(g) && validName(g.target)).slice(0, 100)
      .map(({ target, die, expires, mote }) => ({ target, die, expires, ...(mote === true ? {mote:true} : {}) }));
  }
  return Object.keys(out).length ? out : undefined;
}

function currentResource(expected: Sheet, current: Sheet, id: string): Resource | undefined {
  const old = expected.resources.find(r => r.id === id);
  const row = current.resources.find(r => r.id === id);
  if (old && row && old.used === row.used && old.max === row.max && old.die === row.die &&
      old.unlimited === row.unlimited && old.reset === row.reset && old.name === row.name) return row;
}

/** Validate every cost and the original quote before mutating any counter. */
function transact(c: Character, expected: Sheet, changes: Record<string, number>, manual: boolean) {
  if (!sheetMatchesHero(expected, c)) return false;
  const current = derive(c);
  const next: [string, number][] = [];
  for (const [id, delta] of Object.entries(changes)) {
    // These balances belong to concrete inventory entries. Writing a second
    // count to Character.used would report success without changing the item.
    if (id === "spell-storing-item" || id === "experimental-elixir") return false;
    const resource = currentResource(expected, current, id);
    if (!resource || !Number.isSafeInteger(delta) || (!manual && delta < 0)) return false;
    const n = manual ? adjustUsed(resource, delta) : spendResource(resource, delta);
    if (n === undefined) return false;
    if (!resource.unlimited && n !== resource.used) next.push([id, n]);
  }
  normalizeChannelUses(c);
  for (const [id, count] of next) c.used[id] = count;
  return true;
}

export const spendResources = (c: Character, sheet: Sheet, costs: Record<string, number>): boolean =>
  transact(c, sheet, costs, false);

export const adjustResource = (c: Character, sheet: Sheet, id: string, usedDelta: number): boolean =>
  id !== PORTENT && (id !== INTERVENTION || !c.resourceEffects?.interventionUntil) &&
  (id !== WARD || !!c.resourceEffects?.ward) && transact(c, sheet, { [id]: usedDelta }, true);
