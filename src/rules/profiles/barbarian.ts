import { calc, type AttackInfo, type Sheet } from "@garizs/dnd-core/derive";
import type { Character } from "../character";
import { add, dice, flat, formatMod } from "../dice";
import { barbarian, warrior, type WarriorState } from "./warrior";

export const heavyArmor = (s: Sheet) => s.items.some(({ item, base }) => item.equipped && base?.armor?.cat === "heavy");
export const spikedArmor = (c: Character, s: Sheet) => s.items.some(({ item, base }) =>
  item.uid === c.profiles?.warrior?.spiked && item.equipped && base?.armor && base.armor.cat !== "shield");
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
export function tookDamage(c: Character) {
  if (barbarian(c)) warrior(c).damaged = true;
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

export const beastWeapon = {
  claws: { name: "Когти", d: 6, type: "slashing", reach: 5 },
  bite: { name: "Укус", d: 8, type: "piercing", reach: 5 },
  tail: { name: "Хвост", d: 8, type: "piercing", reach: 10 },
  spikes: { name: "Броня бушующего в бою", d: 4, type: "piercing", reach: 5 },
};
export function natural(s: Sheet, kind: keyof typeof beastWeapon) : AttackInfo {
  const { name, d, type, reach } = beastWeapon[kind];
  const str = s.mods.str;
  return {
    uid: "rage:" + kind, name, range: reach + " фт", reach,
    damageType: type, melee: true, critFrom: s.critFrom, ability: "str",
    toHit: calc([{ label: "СИЛ", value: str }, { label: "Бонус мастерства", value: s.prof.value }]),
    damage: add(dice(1, d), flat(str + s.rageDamage)),
    damageParts: ["1к" + d, formatMod(str) + " (СИЛ)", ...(s.rageDamage ? ["+" + s.rageDamage + " (ярость)"] : [])],
    extra: [], props: [], magical: s.features.some(f => f.feature.id === "path-of-the-beast-bestial-soul"),
    proficient: true, notes: ["Природное оружие · Ярость"],
  };
}
export function applyWarriorStats(c: Character, s: Sheet) {
  const level = barbarian(c);
  if (!level) return s;
  const state = c.profiles?.warrior;
  if (level.subclassId === "storm-herald" && level.level >= 6 && state?.terrain) {
    const resistance = { desert:"fire", sea:"lightning", tundra:"cold" }[state.terrain];
    if (!s.resists.includes(resistance)) s.resists = [...s.resists, resistance];
    if (state.terrain === "sea") s.otherSpeeds.swim = Math.max(30, s.otherSpeeds.swim ?? 0);
  }
  if (level.subclassId === "path-of-the-beast" && level.level >= 6 && state?.movement && state.movement !== "jump") {
    s.otherSpeeds[state.movement] = Math.max(s.otherSpeeds[state.movement] ?? 0, s.speed.value);
  }
  if (s.rageDamage && heavyArmor(s)) {
    for (const a of s.attacks) {
      if (!a.damageParts.some(p => p.endsWith("(ярость)"))) continue;
      a.damage = add(a.damage, flat(-s.rageDamage));
      a.damageParts = a.damageParts.filter(p => !p.endsWith("(ярость)"));
    }
    s.rageDamage = 0;
  }
  if (c.toggles.rage && state?.surge === 6)
    s.ac = calc([...s.ac.parts, { label: "Всплеск дикости", value: 1 }]);
  if (c.toggles.rage && state?.beast) {
    const hands = s.items.filter(i => i.item.equipped && (i.base?.weapon || i.base?.armor?.cat === "shield"));
    const free = hands.length < 2 && !hands.some(i => i.item.twoHanded || i.base?.weapon?.props.includes("two-handed"));
    if (state.beast !== "claws" || free) s.attacks.unshift(natural(s, state.beast));
  }
  return s;
}

export function startRage(c: Character, choice: Pick<WarriorState, "beast" | "frenzy" | "divine" | "terrain"> = {}) {
  c.toggles.rage = true;
  (c.vitals ??= {}).rageSeconds = 60;
  const state = warrior(c);
  Object.assign(state, choice);
  if (state.terrain) {
    state.tempest = true;
    state.terrainLevel = barbarian(c)?.level;
  }
  delete state.ended;
  delete state.zeal;
  delete state.furious;
}
export function needsRageEvent(c: Character) {
  const state = c.profiles?.warrior;
  return c.toggles.rage && !c.turn?.outsideTurn && (barbarian(c)?.level ?? 0) < 15 && !state?.attacked && !state?.damaged;
}
export function barbarianEnd(c: Character) {
  if (needsRageEvent(c)) endRage(c, "idle");
  const state = c.profiles?.warrior;
  if (state) {
    delete state.attacked;
    delete state.abandonOffer;
    delete state.damaged;
    delete state.tempest;
    if (!state.first) delete state.reckless;
  }
}
export function barbarianStart(c: Character) {
  const state = c.profiles?.warrior;
  if (!state) return;
  delete state.first;
  delete state.reckless;
  delete state.ancestors;
  if (state.frenzy) state.furious = true;
}
