import { armors } from "@garizs/dnd-core/skills/kit/gear";
import { canChangeTerrain } from "@garizs/dnd-core/data/storm";
import { type Sheet } from "@garizs/dnd-core/derive";
import type { Character } from "../character";
import { barbarian } from "./warrior";

export const spikedArmor = (_c: Character, s: Sheet) => s.items.some(({ item, base }) =>
  item.equipped && base?.id === armors.spikedArmor.id);
const end = { rest: "Отдых", expired: "Прошла минута", zero: "Потеря сознания", stop: "Завершена за бонусное действие", idle: "Не было атаки или урона" };

export function endRage(c: Character, reason: keyof typeof end) {
  const state = c.profiles?.warrior;
  if (c.vitals) delete c.vitals.rageSeconds;
  c.toggles.rage = false;
  if (!state) return;
  if (state.frenzy) c.exhaustion = Math.min(6, c.exhaustion + 1);
  if (state.abandon && c.hp.temp <= state.abandon) c.hp.temp = 0;
  state.ended = end[reason] + (state.frenzy ? " · Истощение +1" : "");
  delete state.frenzy;
  delete state.furious;
  delete state.surge;
  delete state.surgeChoice;
  delete state.hunt;
  delete state.ancestors;
  delete state.beast;
  delete state.tempest;
  delete state.zeal;
  delete state.abandon;
  delete state.abandonOffer;
}
export function warriorRest(c: Character, long: boolean) {
  if (c.toggles.rage) endRage(c, "rest");
  const state = c.profiles?.warrior;
  if (!state) return;
  const { spiked, bonds, runes, maneuverAbility, divine, terrain, terrainLevel, restoredOthers } = state;
  c.profiles!.warrior = { spiked, bonds, runes, maneuverAbility, divine, terrain, terrainLevel, restoredOthers };
  if (!long && state.restoredSelf) c.profiles!.warrior.restoredSelf = true;
  if (long) delete c.profiles!.warrior.ended;
}

export const canChooseTerrain = (c: Character, level = barbarian(c)?.level ?? 0) =>
  canChangeTerrain(level, c.profiles?.warrior?.terrainLevel);
