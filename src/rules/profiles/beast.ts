import { speedAfterExhaustion } from "@garizs/dnd-core/character";
import { calc, type Calc, type Sheet } from "@garizs/dnd-core/derive";
import forms from "../../data/beasts.json";
import type { Character } from "../character";
import type { Ability } from "../types";
import { divineState } from "./divineState";

export interface BeastAttack {
  name: string;
  id: string;
  reach: number;
  bonus?: number;
  ranged?: boolean;
  damage: { dice: string; type: string }[];
  dc?: { ability: Ability; value: number; prone?: boolean };
  multi?: { name: string; n: number }[];
}
export interface Beast {
  id: string;
  name: string;
  elemental?: boolean;
  cr: number;
  ac: number;
  hp: number;
  hd: string;
  pack?: boolean;
  profs: Record<string, number>;
  speeds: Record<string, number>;
  scores: Record<"str" | "dex" | "con", number>;
  resists: string[];
  immune: string[];
  vulnerable: string[];
  senses: Record<string, number>;
  attacks: BeastAttack[];
}
export const beasts = forms as unknown as Beast[];
export const body = (c: Character) => beasts.find(b => b.id === c.vitals?.form?.id);
export const druid = (c: Character) => c.classes.find(x => x.classId === "druid");
export const moon = (c: Character) => druid(c)?.subclassId === "moon";
export const wild = "wild-shape";
export const duration = (c: Character) => Math.floor((druid(c)?.level ?? 0) / 2) * 3600;
export const costOfForm = (b: Beast) => b.elemental ? 2 : 1;
export const crText = (value: number) => value === 0.125 ? "1/8" : value === 0.25 ? "1/4" : value === 0.5 ? "1/2" : String(value);
export const movement = (b: Beast) => Object.entries(b.speeds).map(([mode, n]) =>
  ({ fly: "Полёт ", swim: "Плавание ", climb: "Лазание ", burrow: "Рытьё " }[mode] ?? "Скорость ") + n + " фт").join(" · ");

export function formLimit(c: Character, b: Beast) {
  const level = druid(c)?.level ?? 0;
  if (level < 2) return "Дикий облик со 2 уровня";
  if (b.elemental) return moon(c) && level >= 10 ? null : "Круг Луны с 10 уровня";
  if (b.speeds.fly && level < 8) return "Полёт с 8 уровня";
  if (b.speeds.swim && level < 4) return "Плавание с 4 уровня";
  const max = moon(c) ? Math.max(1, Math.floor(level / 3)) : level >= 8 ? 1 : level >= 4 ? 0.5 : 0.25;
  return b.cr > max ? "ПО выше " + crText(max) : null;
}

export type EquipmentMode = "merged" | "ground" | "worn";
export function takeBody(c: Character, b: Beast, modes: Record<string, EquipmentMode>) {
  const d = divineState(c);
  const merged = [] as string[];
  for (const it of c.inventory) {
    if (!it.equipped) continue;
    if (modes[it.uid] === "ground") {
      it.equipped = false;
      d.ground = [...new Set([...(d.ground ?? []), it.uid])];
    } else if (modes[it.uid] !== "worn") merged.push(it.uid);
  }
  if (b.id && !b.elemental) d.wildSeen = [...new Set([...(d.wildSeen ?? []), b.id])];
  delete d.symbiosis;
  delete d.stars;
  const v = c.vitals ??= {};
  v.form = { id: b.id || undefined, name: b.name, ac: b.ac, max: b.hp, current: b.hp,
    remaining: duration(c), con: Math.floor((b.scores.con - 10) / 2), merged };
}

/** Reuse the equipment bonuses from the normal sheet. Only the base AC and
 * the physical modifiers change when an item is explicitly worn in beast form. */
export function formArmor(c: Character, sheet: Sheet): Calc {
  const form = c.vitals?.form;
  if (!form) return sheet.ac;
  const armor = sheet.items.find(x => x.item.equipped && x.base?.armor && x.base.armor.cat !== "shield")?.base?.armor;
  const { dex, con, wis } = sheet.mods;
  if (armor) {
    if (!armor.dex || !form.id) return sheet.ac;
    const value = armor.max == null ? dex : Math.min(armor.max, dex);
    return calc(sheet.ac.parts.map((part, i) => i === 1 ? { ...part, value } : part));
  }
  // Unarmored options use a base, then ability modifiers, then additive
  // bonuses. Retain the actual shield and its magic, not a second flat +2.
  const extras = sheet.ac.parts.slice(1);
  while (extras[0]?.label.startsWith("Модификатор ")) extras.shift();
  let base = [{ label: form.name, value: form.ac }];
  if (form.id) {
    const shield = sheet.items.some(x => x.item.equipped && x.base?.armor?.cat === "shield");
    const defense = c.classes.find(k => k.classId === "monk" || k.classId === "barbarian");
    if (defense && (defense.classId === "barbarian" || !shield)) {
      const second = defense.classId === "monk" ? { label: "Модификатор МДР", value: wis } : { label: "Модификатор ТЕЛ", value: con };
      if (10 + dex + second.value > form.ac) base = [
        { label: "Защита без доспехов", value: 10 }, { label: "Модификатор ЛОВ", value: dex }, second,
      ];
    }
  }
  return calc([...base, ...extras]);
}

function abilityPart(previous: Calc, value: number) {
  return calc([{ ...previous.parts[0], value }, ...previous.parts.slice(1)]);
}

/** Derive on a copy. Gear projection has already removed merged, dropped and unlinked items.
 * Keep the original maximum and hit points so overflow never reduces two copies of the same pool. */
export function applyBody(c: Character, normal: Sheet): Sheet {
  const d = c.profiles?.divine;
  const knowledge = c.vitals?.features?.some(f => f.id === "knowledge-channel-divinity-knowledge-of-the-ages") ? d?.knowledge : undefined;
  const b = body(c);
  if (!b && !knowledge && c.vitals?.form?.con == null) return normal;
  const s = { ...normal, skills: { ...normal.skills }, passive: { ...normal.passive }, profs: new Set(normal.profs),
    saves: { ...normal.saves }, mods: { ...normal.mods }, scores: { ...normal.scores }, actVars: { ...normal.actVars },
    checkBonus: { ...normal.checkBonus } };
  if (b) {
    for (const id of ["str", "dex", "con"] as const) {
      s.mods[id] = Math.floor((b.scores[id] - 10) / 2);
      s.scores[id] = calc([{ label: b.name, value: b.scores[id] }]);
      s.saves[id] = { ...s.saves[id], calc: abilityPart(s.saves[id].calc, s.mods[id]) };
      s.checkBonus[id] = abilityPart(s.checkBonus[id], s.mods[id]);
      s.actVars["score." + id] = b.scores[id];
      s.actVars["mod." + id] = s.mods[id];
    }
    s.initiative = abilityPart(s.initiative, s.mods.dex);
    s.walkBeforeExhaustion = b.speeds.walk ?? 0;
    s.speed = calc([{ label: b.name, value: speedAfterExhaustion(s.walkBeforeExhaustion, c.exhaustion) }]);
    s.actVars.walk = s.speed.value;
    s.otherSpeeds = Object.fromEntries(Object.entries(b.speeds).filter(([key]) => key !== "walk")
      .map(([key, n]) => [key, speedAfterExhaustion(n, c.exhaustion)]));
    s.resists = [...new Set([...s.resists, ...b.resists])];
    s.senses = Object.entries(b.senses).map(([id, range]) => ({ name: ({ darkvision: "Тёмное зрение", blindsight: "Слепое зрение", tremorsense: "Чувство вибрации" }[id] ?? id), range }));
    const [total, die] = b.hd.split("d").map(Number);
    s.hitDice = [{ total, die, used: c.vitals?.form?.diceUsed ?? 0 }];
  } else if (c.vitals?.form?.con != null) {
    s.mods.con = c.vitals.form.con;
    s.saves.con = { ...s.saves.con, calc: abilityPart(s.saves.con.calc, s.mods.con) };
  }
  for (const [id, sk] of Object.entries(s.skills)) {
    let updated = abilityPart(sk.calc, s.mods[sk.ability]);
    let prof = sk.prof;
    if (knowledge === id && (prof === "half" || prof === "none")) {
      updated = calc([updated.parts[0], { label: "Знания веков", value: s.prof.value }, ...updated.parts.slice(prof === "half" ? 2 : 1)]);
      prof = "prof";
      s.profs.add("skill-" + id);
    }
    const beast = b?.profs[id];
    if (b && beast != null) {
      if (beast > updated.value) updated = calc([{ label: b.name, value: beast }]);
      if (prof !== "expert") prof = "prof";
      s.profs.add("skill-" + id);
    }
    s.skills[id] = { ...sk, prof, calc: updated };
  }
  for (const id of ["perception", "insight", "investigation"] as const) {
    const old = s.passive[id];
    s.passive[id] = calc([old.parts[0], { ...old.parts[1], value: s.skills[id].calc.value }]);
  }
  return s;
}
