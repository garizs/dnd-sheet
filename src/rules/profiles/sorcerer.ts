import { catalogFor } from "../../data/personal";
import type { Character } from "../character";
import type { Sheet } from "../derive";
import { economyReason, markOnce, spendEconomy, turnMut, turnOf } from "../turn";
import { availableResourceSlots, spendResources } from "../resources";
import { markFeatureEffect } from "../vitals";
import { arcana, blast, knowsFeature } from "./caster";
import { sorceryId, wild } from "./arcaneSpells";

export const create = "flexible-casting-creating-spell-slots";
export const absorb = "flexible-casting-converting-spell-slot";
export const balance = "clockwork-soul-restore-balance";
export const favored = "divine-soul-favored-by-the-gods";

export function sorcererReason(c: Character, sheet: Sheet, key: string) {
  const points = sheet.resources.find(r => r.id === sorceryId);
  if (key === create || key === absorb) {
    if (!points || !c.classes.some(k => k.classId === "sorcerer" && k.level >= 2)) return "Чародейство открывается на 2-м уровне.";
    if (key === absorb && !points.used) return "Запас единиц чародейства полон.";
    if (key === create && points.max - points.used < 2) return "Нужно хотя бы 2 единицы класса.";
    if (key === absorb && !availableResourceSlots(c, sheet).length) return "Нет доступной ячейки.";
    return economyReason(c, "bonus");
  }
  if (!knowsFeature(sheet, key)) return "Умение не получено.";
  if (key === blast) {
    if (!points || points.max <= points.used) return "Нужна хотя бы одна единица чародейства.";
    return economyReason(c, "action");
  }
  if (key === wild) {
    return turnOf(c).once?.[wild] ? "Волна уже проверялась в этот ход." :
      !c.profiles?.arcana?.wildSpell ? "Нужно заклинание чародея I уровня или выше." : null;
  }
  const resource = sheet.resources.find(r => r.id === key);
  if (!resource || resource.used >= resource.max) return "Нет применений до отдыха.";
  return key === balance ? economyReason(c, "reaction") : null;
}

export function restoreBalance(c: Character, sheet: Sheet) {
  if (sorcererReason(c, sheet, balance) || !spendResources(c, sheet, { [balance]: 1 })) return false;
  spendEconomy(turnMut(c), "reaction", "Восстановление баланса");
  markFeatureEffect(c, balance, "Восстановление баланса", 0, "Обычный к20");
  return true;
}

export function grantBastion(c: Character, sheet: Sheet, target: string, count: number) {
  if (!target.trim() || target.length > 90 || !Number.isInteger(count) || count < 1 || count > 5 ||
      sorcererReason(c, sheet, blast) || !spendResources(c, sheet, { [sorceryId]: count })) return false;
  arcana(c).bastion = { target: target.trim(), dice: count };
  spendEconomy(turnMut(c), "action", "Бастион закона · " + count + "к8");
  return true;
}

export function checkWild(c: Character, sheet: Sheet) {
  if (sorcererReason(c, sheet, wild)) return false;
  markOnce(turnMut(c), wild);
  delete arcana(c).wildSurge;
  return true;
}

/** The localized PHB table is part of the feature data, including 99–00. */
export function wildSurgeRule(c: Character, face: number) {
  if (!Number.isInteger(face) || face < 1 || face > 100) return;
  const source = catalogFor(c).features[wild]?.desc.join(" ") ?? "";
  for (const m of source.matchAll(/(\d\d)–(\d\d): (.*?)(?= \d\d–\d\d:|$)/g)) {
    if (+m[1] <= face && face <= (+m[2] || 100)) return m[3];
  }
}
