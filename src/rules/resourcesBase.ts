import { intervention, timerLeft } from "@garizs/dnd-core/featureTimers";
import { restUsage } from "@garizs/dnd-core/rest";
import type { Resource, Sheet } from "@garizs/dnd-core/derive";
import type { Character } from "./character";
import type { Catalog } from "../data/catalog";
import { afterPowersRest } from "./profiles/powers";

/** PHB 2014, 164. Both classes teach the ability but only the first grants it. */
export function defenseRules(c: Character, cat: Catalog): Catalog {
  const [, other] = c.classes.filter(x => x.level && (x.classId === "monk" || x.classId === "barbarian"));
  if (!other) return cat;
  const features = { ...cat.features };
  delete features[other.classId + "-unarmored-defense"];
  return { ...cat, features };
}

export function resourceReset(id: string): Resource["reset"] | undefined {
  // XGE 57 and TCE 43–44. A second use of the latter two may cost a separate die.
  switch (id) {
    case "monster-slayer-hunters-sense":
    case "act:psi-warrior-bulwark-of-force":
    case "act:psi-warrior-telekinetic-master": return "long";
  }
}

export const CHANNEL = "channel-divinity";
export const OATH = "channel-divinity-paladin";
export const WARD = "abjuration-arcane-ward";
export const SURGE = "war-magic-power-surge";
export const INTERVENTION = intervention.cooldown;

export function interventionRemaining(c: Character) {
  return timerLeft(intervention, c.resourceEffects?.interventionUntil, c.vitals?.elapsed);
}

function sharedUses(c: Character, max: number) {
  return Math.min(max, (c.used[CHANNEL] ?? 0) + (c.used[OATH] ?? 0));
}

/** Older saves and a paladin gaining cleric levels may carry a second counter. */
export function normalizeChannelUses(c: Character) {
  const cleric = c.classes.find(x => x.classId === "cleric")?.level ?? 0;
  const paladin = c.classes.find(x => x.classId === "paladin")?.level ?? 0;
  if (cleric < 2 && paladin < 3) return;
  const id = cleric >= 2 ? CHANNEL : OATH;
  const old = id === CHANNEL ? OATH : CHANNEL;
  if (c.used[old] == null) return;
  c.used[id] = sharedUses(c, cleric >= 18 ? 3 : cleric >= 6 ? 2 : 1);
  delete c.used[old];
}

const origin = new WeakMap<Sheet, { owner: string; first: string }>();
export const sheetMatchesHero = (sheet: Sheet, c: Character) => !origin.has(sheet) || origin.get(sheet)?.owner === c.id;

/** The first class determines the right-hand field. Other sources remain in Skills. */
export function primaryResource(sheet: Sheet): string | undefined {
  const first = origin.get(sheet)?.first ?? sheet.features[0]?.classId;
  const choices: Record<string, string[]> = {
    barbarian: ["rage"], monk: ["ki"], paladin: [CHANNEL, OATH],
    fighter: ["superiority-dice", "psi-warrior-psionic-dice", "arcane-archer-arcane-shot"],
    rogue: ["soulknife-psionic-dice"],
  };
  return first && choices[first]?.find(id => sheet.resources.some(r => r.id === id));
}

export function applyResourceRules(c: Character, sheet: Sheet): Sheet {
  const cleric = sheet.resources.find(r => r.id === CHANNEL);
  const channel = cleric ?? sheet.resources.find(r => r.id === OATH);
  if (channel) channel.used = sharedUses(c, channel.max);
  const seen = new Set<string>();
  // A granted spell and its action can both describe the same arcanum.
  sheet.resources = sheet.resources.filter(r => {
    if ((cleric && r.id === OATH) || seen.has(r.id)) return false;
    seen.add(r.id);
    r.reset = resourceReset(r.id) ?? r.reset;
    if (r.id === "divine-sense") {
      r.max = Math.max(0, 1 + sheet.mods.cha);
      if (!r.max) r.note = (sheet.mods.cha === -1 ? "1 − 1 = 0" : "1 − " + Math.abs(sheet.mods.cha) + " < 0") +
        " · 1 + модификатор Харизмы. Сейчас нет доступных применений.";
    }
    if (r.id === SURGE && c.used[r.id] == null) r.used = Math.max(0, r.max - 1);
    if (r.id === WARD && !c.resourceEffects?.ward) r.used = r.max;
    if (r.id === INTERVENTION && c.resourceEffects?.interventionUntil) r.used = interventionRemaining(c) ? 1 : 0;
    if (r.id === "psi-warrior-psionic-dice") r.name = "Псионические кости · Пси-воин";
    if (r.id === "soulknife-psionic-dice") r.name = "Псионические кости · Клинок душ";
    return true;
  });
  origin.set(sheet, { owner: c.id, first: c.classes[0]?.classId ?? "" });
  const extra = c.resourceEffects?.createdSlots;
  if (extra && c.classes.some(x => x.classId === "sorcerer" && x.level >= 2)) {
    sheet.slots = Array.from({ length: 9 }, (_, i) => (sheet.slots[i] ?? 0) + (extra[i] ?? 0));
  }
  return sheet;
}

/** Called after the common rules, with the original limits from before the rest. */
export function applyRestResources(c: Character, sheet: Sheet, kind: "short" | "long", home?: { meditation: number }) {
  afterPowersRest(c, kind);
  if (c.resourceEffects) {
    // Even a short rest outlasts the ten-minute gift.
    delete c.resourceEffects.granted;
    delete c.resourceEffects.ally;
    delete c.resourceEffects.pending;
    if (kind === "long") {
      delete c.resourceEffects.createdSlots;
      delete c.resourceEffects.portents;
      delete c.resourceEffects.ward;
      delete c.resourceEffects.whispers;
    }
  }
  for (const r of sheet.resources) {
    if (r.id === INTERVENTION && interventionRemaining(c)) c.used[r.id] = 1;
    if (r.id === "spell-storing-item" || (kind === "short" && resourceReset(r.id) === "long")) {
      // Storing a spell again is an explicit choice. Rest alone does not rewrite the item.
      if (r.used) c.used[r.id] = r.used;
    }
    const used = restUsage(r, sheet.level, kind, home);
    if (used !== undefined && (used || c.used[r.id] !== undefined)) c.used[r.id] = used;
    if (r.id === CHANNEL || r.id === OATH) {
      delete c.used[CHANNEL];
      delete c.used[OATH];
    }
  }
}
