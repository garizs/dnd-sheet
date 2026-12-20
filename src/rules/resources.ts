import { adjustUsed, spendResource } from "@garizs/dnd-core/resources";
import type { Character } from "./character";
import { derive, type Sheet, type Resource } from "./derive";
import { applyCardPlan, cardPlan, economyBlocked, economyReason, markOnce, spendEconomy, turnMut, turnOf, usedThisTurn } from "./turn";
import { INTERVENTION, normalizeChannelUses, sheetMatchesHero, SURGE, WARD } from "./resourcesBase";
import { availableSlots, spendSlot, type SlotChoice } from "./combat";
import { actsFor, catalogFor } from "../data/personal";
import { actCards, type ActCard } from "./acts";
import { blockedTurn } from "./vitals";
import { rangerInitiative } from "./profiles/ranger";
import { trained } from "./profiles/powers";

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
export const INFECTIOUS = "college-of-eloquence-infectious-inspiration";
export const MOTE = "college-of-creation-mote-of-potential";
export const VALOR = "valor-combat-inspiration";
export const CREATE_COST = [0, 2, 3, 5, 6, 7];

export type ResourceSlot = SlotChoice & { created?: boolean };

/** Split out temporary slots so no payment can silently substitute its neighbour. */
export function availableResourceSlots(c: Character, sheet: Sheet, minimum = 1): ResourceSlot[] {
  const out: ResourceSlot[] = [];
  for (const slot of availableSlots(c, sheet, minimum)) {
    const extra = slot.source === "spell" ? c.resourceEffects?.createdSlots?.[slot.level - 1] ?? 0 : 0;
    if (slot.left > extra) out.push({ ...slot, left: slot.left - extra });
    if (extra) out.push({ ...slot, left: Math.min(extra, slot.left), created: true });
  }
  return out;
}

export function spendResourceSlot(c: Character, sheet: Sheet, choice: ResourceSlot) {
  if (!sheetMatchesHero(sheet, c)) return false;
  const current = derive(c);
  const matches = (s: ResourceSlot) => s.source === choice.source && s.level === choice.level &&
    !!s.created === !!choice.created && s.left === choice.left;
  if (!availableResourceSlots(c, current).some(matches)) return false;
  if (choice.source === "pact" ? sheet.pact?.level !== current.pact?.level || sheet.pact?.count !== current.pact?.count
    : sheet.slots[choice.level - 1] !== current.slots[choice.level - 1]) return false;
  if (!choice.created) return spendSlot(c, current, choice);
  c.resourceEffects!.createdSlots![choice.level - 1]--;
  return true;
}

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

export function applyDivineIntervention(c: Character, sheet: Sheet, face: number): false | "success" | "failed" {
  const level = c.classes.find(x => x.classId === "cleric")?.level ?? 0;
  if (level < 10 || blockedTurn(c) || economyBlocked(turnOf(c), "action") ||
      (level < 20 && (!Number.isInteger(face) || face < 1 || face > 100)) ||
      !spendResources(c, sheet, { [INTERVENTION]: 1 })) return false;
  spendEconomy(turnMut(c), "action", "Божественное вмешательство");
  if (level >= 20 || face <= level) {
    (c.resourceEffects ??= {}).interventionUntil = (c.vitals?.elapsed ?? 0) + 7 * 86400;
    return "success";
  }
  if (c.resourceEffects) delete c.resourceEffects.interventionUntil;
  return "failed";
}

/** A ward at zero still exists. The next abjuration repairs it instead of recreating it. */
export function applyWizardCast(c: Character, sheet: Sheet, spellId: string, level: number): boolean {
  if (!sheetMatchesHero(sheet, c) || !Number.isInteger(level) || level < 1 || level > 9) return false;
  const school = catalogFor(c).spells[spellId]?.school;
  if (school === "conjuration") {
    const id = "conjuration-benign-transposition";
    return !!c.used[id] && adjustResource(c, sheet, id, -1);
  }
  if (school !== "abjuration") return false;
  const ward = currentResource(sheet, derive(c), WARD);
  if (!ward) return false;
  c.used[WARD] = c.resourceEffects?.ward ? Math.max(0, ward.used - 2 * level) : 0;
  (c.resourceEffects ??= {}).ward = true;
  return true;
}

/** Returns only damage still due to the creature, before its own resistance. */
export function absorbWard(c: Character, sheet: Sheet, amount: number): number {
  if (!c.resourceEffects?.ward || !Number.isSafeInteger(amount) || amount <= 0) return amount;
  const ward = sheet.resources.find(r => r.id === WARD);
  if (!ward) return amount;
  const absorbed = Math.min(amount, ward.max - ward.used);
  if (absorbed <= 0 || !spendResources(c, sheet, { [WARD]: absorbed })) return amount;
  return amount - absorbed;
}

export const addPowerSurge = (c: Character, sheet: Sheet) => adjustResource(c, sheet, SURGE, -1);

export function usePowerSurge(c: Character, sheet: Sheet): number {
  const wizard = c.classes.find(x => x.classId === "wizard");
  if (!wizard || wizard.level < 6 || turnOf(c).once?.[SURGE] || !spendResources(c, sheet, { [SURGE]: 1 })) return 0;
  (turnMut(c).once ??= {})[SURGE] = 1;
  return Math.floor(wizard.level / 2);
}

export const PSI_RECOVERY: Readonly<Record<string, string>> = {
  "psi-warrior-psionic-dice": "act:psi-warrior-psionic-power#3",
  "soulknife-psionic-dice": "act:soulknife-psionic-power",
};

export function recoverPsionicDie(c: Character, sheet: Sheet, id: string): boolean {
  const recovery = PSI_RECOVERY[id];
  if (!recovery || economyReason(c, "bonus") ||
      !transact(c, sheet, { [id]: -1, [recovery]: 1 }, true)) return false;
  spendEconomy(turnMut(c), "bonus", "Вернуть псионическую кость");
  return true;
}

export function createSorcererSlot(c: Character, sheet: Sheet, level: number): boolean {
  if (!Number.isInteger(level) || !CREATE_COST[level] || economyReason(c, "bonus")) return false;
  const current = derive(c);
  if ((current.slots[level - 1] ?? 0) !== (sheet.slots[level - 1] ?? 0)) return false;
  const created = c.resourceEffects?.createdSlots?.slice() ?? Array(9).fill(0);
  if (created[level - 1] >= 99 || !spendResources(c, sheet, { "sorcery-points": CREATE_COST[level] })) return false;
  created[level - 1]++;
  (c.resourceEffects ??= {}).createdSlots = created;
  spendEconomy(turnMut(c), "bonus", "Создать ячейку " + level + " уровня");
  return true;
}

export function absorbSorcererSlot(c: Character, sheet: Sheet, slot: ResourceSlot): boolean {
  if (economyReason(c, "bonus")) return false;
  const points = currentResource(sheet, derive(c), "sorcery-points");
  if (!points || points.used < 1 || !spendResourceSlot(c, sheet, slot)) return false;
  c.used[points.id] = Math.max(0, points.used - slot.level);
  spendEconomy(turnMut(c), "bonus", "Получить единицы чародейства · +" + Math.min(points.used, slot.level));
  return true;
}

export function applyBardInspiration(c: Character, sheet: Sheet, target: string,
  opts: {mote?:boolean; successBy?:string} = {}): boolean {
  const now = c.vitals?.elapsed ?? 0;
  const grants = (c.resourceEffects?.granted ?? []).filter(x => x.expires > now);
  const die = Number(sheet.resources.find(r => r.id === BARD)?.die?.slice(1));
  const repeat = opts.successBy !== undefined;
  const economy = repeat ? "reaction" : "bonus";
  if (!validName(target) || !INSPIRATION_DICE.includes(die) || economyReason(c, economy)) return false;
  if (opts.mote && !trained(c,"college-of-creation",3)) return false;
  target = target.trim();
  const key = target.toLowerCase();
  const original = opts.successBy?.trim().toLowerCase();
  if (repeat && (!trained(c,"college-of-eloquence",14) || !validName(original) || key===original ||
      !grants.some(g=>g.target.trim().toLowerCase()===original))) return false;
  if (key === c.name.trim().toLowerCase() || grants.some(g => g.target.trim().toLowerCase() === key) ||
      !spendResources(c, sheet, { [repeat ? INFECTIOUS : BARD]: 1 })) return false;
  spendEconomy(turnMut(c), economy, (repeat ? "Заразительное вдохновение · " : "Вдохновить · ") + target);
  (c.resourceEffects ??= {}).granted = [
    ...grants.filter(g=>g.target.trim().toLowerCase()!==original),
    { target, die, expires: now + 600, ...(opts.mote ? {mote:true} : {}) }
  ];
  return true;
}

export function applyCuttingWords(c: Character, sheet: Sheet, trigger: "attack" | "check" | "damage" | "save", face: number) {
  const die = Number(sheet.resources.find(r => r.id === BARD)?.die?.slice(1));
  if (!["attack", "check", "damage"].includes(trigger) || economyReason(c, "reaction") ||
      !INSPIRATION_DICE.includes(die) || !Number.isInteger(face) || face < 1 || face > die ||
      !derive(c).features.some(x => x.feature.id === "cutting-words") ||
      !spendResources(c, sheet, { [BARD]: 1 })) return false;
  spendEconomy(turnMut(c), "reaction", "Острое словцо · −" + face);
  return true;
}

export function recordPortents(c: Character, sheet: Sheet, faces: number[]): boolean {
  if (!sheetMatchesHero(sheet, c)) return false;
  const row = currentResource(sheet, derive(c), PORTENT);
  if (!row || row.used || c.resourceEffects?.portents?.length || row.max !== faces.length || !faces.every(validFace)) return false;
  (c.resourceEffects ??= {}).portents = faces.map(face => ({ face, spent: false }));
  return true;
}

export function prepareRollResource(c: Character, choice: ResourceEffects["pending"]): boolean {
  if (choice === "inspiration" && !c.inspiration) return false;
  if (choice && choice !== "inspiration") {
    const p = c.resourceEffects?.portents?.[choice.index];
    const row = derive(c).resources.find(r => r.id === PORTENT);
    if (!p || p.spent || p.face !== choice.face || turnOf(c).once?.[PORTENT] || !row || row.used >= row.max) return false;
  }
  if (choice) (c.resourceEffects ??= {}).pending = choice;
  else if (c.resourceEffects) delete c.resourceEffects.pending;
  return true;
}

export type RollResource = { advantage: true } | { portent: number; index: number } | { blocked: string };
export function consumePreparedRoll(c: Character): RollResource | undefined {
  const choice = c.resourceEffects?.pending;
  if (!choice) return;
  delete c.resourceEffects!.pending;
  if (choice === "inspiration") {
    if (!c.inspiration) return { blocked: "Вдохновение мастера уже использовано" };
    c.inspiration = false;
    return { advantage: true };
  }
  const source = c.resourceEffects?.portents?.[choice.index];
  if (!source || source.spent || source.face !== choice.face || turnOf(c).once?.[PORTENT] ||
      !spendResources(c, derive(c), { [PORTENT]: 1 })) return { blocked: "Знамение недоступно. Выберите другую грань." };
  source.spent = true;
  (turnMut(c).once ??= {})[PORTENT] = 1;
  return { portent: choice.face, index: choice.index + 1 };
}

/** Only an actual initiative roll starts these benefits. Looking at a modifier is inert. */
export function restoreInitiativeResources(c: Character) {
  rangerInitiative(c);
  const sheet = derive(c);
  const abilities = new Set(sheet.features.map(f => f.feature.id));
  const restores = [
    ["perfect-self", "ki", 4],
    ["superior-inspiration", BARD, 1],
    ["battle-master-relentless", "superiority-dice", 1],
    ["arcane-archer-ever-ready-shot", "arcane-archer-arcane-shot", 1],
    ["samurai-tireless-spirit", "samurai-fighting-spirit", 1],
    ["", "second-chance", 1],
  ] as const;
  for (const [feature, id, amount] of restores) {
    const r = sheet.resources.find(x => x.id === id);
    if (r && r.used && r.max === r.used && (!feature || abilities.has(feature))) c.used[id] = Math.max(0, r.used - amount);
  }
}

export interface RepeatPayment {
  id: string;
  label: string;
  art: string;
  count: number;
  left: number;
  slot?: ResourceSlot;
}

const repeatSlots: Readonly<Record<string, number>> = {
  "college-of-eloquence-universal-speech": 1,
  "college-of-creation-performance-of-creation": 2,
  "college-of-creation-animating-performance": 3,
  "twilight-eyes-of-night": 1,
  "glory-living-legend": 5,
  "watchers-mortal-bulwark": 5,
};
const repeatCosts: Readonly<Record<string, [string,number]>> = {
  "act:psi-warrior-psionic-power#2": ["psi-warrior-psionic-dice", 1],
  "act:psi-warrior-telekinetic-adept": ["psi-warrior-psionic-dice", 1],
  "act:psi-warrior-bulwark-of-force": ["psi-warrior-psionic-dice", 1],
  "act:psi-warrior-telekinetic-master": ["psi-warrior-psionic-dice", 1],
  "soulknife-psychic-veil": ["soulknife-psionic-dice", 1],
  "soulknife-rend-mind": ["soulknife-psionic-dice", 3],
  "aberrant-mind-warping-implosion": ["sorcery-points", 5],
  "clockwork-soul-trance-of-order": ["sorcery-points", 5],
  "clockwork-soul-clockwork-cavalcade": ["sorcery-points", 7],
};

/** Repeating a limited ability pays for that activation, never for a banked free use. */
export function repeatPayments(c: Character, sheet: Sheet, id: string, card?: ActCard): RepeatPayment[] {
  if (!sheetMatchesHero(sheet, c)) return [];
  const row = sheet.resources.find(r => r.id === id);
  if (!row) return [];
  if (card?.id === "soulknife-psionic-power#2" && id === "soulknife-psionic-dice" && !c.resourceEffects?.whispers) {
    return [{ id: "whispers", art: "feature:" + card.id, label: "Впервые после отдыха · без траты кости", count: 0, left: 1 }];
  }
  if (!row.max || row.used !== row.max) return [];
  const points = repeatCosts[id];
  if (points) {
    const [resource, count] = points;
    const payer = sheet.resources.find(r => r.id === resource);
    if (!payer || payer.max - payer.used < count) return [];
    return [{id: resource, count, left: payer.max - payer.used, label: payer.name + " · " + count, art: "resource:" + resource}];
  }
  const minimum = repeatSlots[id];
  if (!minimum) return [];
  return availableResourceSlots(c, sheet, minimum).filter(s => minimum !== 5 || s.level === 5).map(slot => {
    const pact = slot.source === "pact";
    const name = pact ? "Договор" : slot.created ? "Созданная" : "Обычная";
    const label = name + " " + ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX"][slot.level];
    return { id: pact ? "pact" : (slot.created ? "created:" : "slot:") + slot.level,
      label, art: pact ? "resource:pact-magic" : "resource:spell-slot", count: 1, left: slot.left, slot };
  });
}

export function repeatUse(c: Character, sheet: Sheet, card: ActCard, payment: RepeatPayment): boolean {
  if (!sheetMatchesHero(sheet, c) || blockedTurn(c) || !card.cost || !("res" in card.cost)) return false;
  const now = derive(c);
  const live = actCards(c, now, actsFor(c)).find(x => x.id === card.id);
  const id = card.cost.res;
  if (!live || !live.cost || !("res" in live.cost) || live.cost.res !== id ||
      live.cost.left !== card.cost.left || !currentResource(sheet, now, id)) return false;
  const plan = cardPlan(turnOf(c), live, now.attacksPerAction, !!c.toggles.rage, false);
  if ((typeof plan === "string" && plan !== "manual") || economyBlocked(turnOf(c), live.economy)) return false;
  if (plan === "manual" && live.perTurn && usedThisTurn(turnOf(c), live.key) >= live.perTurn) return false;
  const selected = repeatPayments(c, now, id, live).find(p =>
    p.id === payment.id && p.left === payment.left && p.count === payment.count && p.slot?.level === payment.slot?.level);
  if (!selected) return false;
  if (selected.id === "whispers") (c.resourceEffects ??= {}).whispers = true;
  else if (selected.slot ? !spendResourceSlot(c, sheet, selected.slot) :
    !spendResources(c, sheet, { [selected.id]: selected.count })) return false;
  if (plan === "manual") {
    // Only the explicit repeat choices above authorize this manual payment.
    spendEconomy(turnMut(c), live.economy, live.name);
    if (live.perTurn) markOnce(turnMut(c), live.key);
  } else applyCardPlan(turnMut(c), live, plan);
  return true;
}
