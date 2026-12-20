import { catalogFor } from "../../data/personal";
import type { Character } from "../character";
import type { Sheet } from "../derive";
import { spendResources } from "../resources";
import { economyReason, markOnce, spendEconomy, turnMut, turnOf } from "../turn";
import { advanceTime, healCharacter, markFeatureEffect } from "../vitals";
import { arcana, bladeBlocked, bladeSong, knowsFeature, stone } from "./caster";
import type { ArcanaState } from "./arcana";
import { harvest } from "./arcaneSpells";

export const transpose = "conjuration-benign-transposition";
export const gaze = "enchantment-hypnotic-gaze";
export const deflect = "war-magic-arcane-deflection";
export const availableStone = {
  con: "Владение спасбросками ТЕЛ", speed: "Скорость +10 фт", darkvision: "Тёмное зрение 60 фт",
  acid: "Сопротивление кислоте", cold: "Сопротивление холоду", fire: "Сопротивление огню",
  lightning: "Сопротивление электричеству", thunder: "Сопротивление звуку",
};

export function wizardReason(c: Character, sheet: Sheet, key: string): string | null {
  if (!knowsFeature(sheet, key)) return "Умение недоступно.";
  const r = sheet.resources.find(a => a.id === key);
  if (r && r.used >= r.max) return "Нет применений до восстановления.";
  if (key === bladeSong) {
    if (bladeBlocked(sheet)) return "Снимите щит, средний или тяжёлый доспех.";
    if (c.toggles.bladesong) return "Песнь клинка уже действует.";
    return economyReason(c,"bonus");
  }
  if (key === deflect) return economyReason(c,"reaction");
  if (key === harvest) {
    if (turnOf(c).once?.[harvest]) return "Уже применено в этом ходу.";
    return c.profiles?.arcana?.aftermath ? null : "Сначала убейте противника заклинанием I уровня или выше.";
  }
  return key === stone ? null : economyReason(c,"action");
}

export function useWizardFeature(c: Character, sheet: Sheet, key: string, options: {
  target?: string; success?: boolean; attack?: boolean; stone?: ArcanaState["stone"]; defeated?: boolean;
} = {}): string | null {
  const reason = wizardReason(c, sheet, key);
  if (reason) return reason;
  const turn = turnMut(c);
  if (key === transpose) {
    if (!spendResources(c, sheet, { [key]: 1 })) return "Запас изменился.";
    spendEconomy(turn, "action", "Безопасное перемещение");
    markFeatureEffect(c, key, "Безопасное перемещение", 0, "Видимое свободное место в 30 фт");
  } else if (key === bladeSong) {
    if (!spendResources(c, sheet, { [key]: 1 })) return "Песнь уже недоступна.";
    spendEconomy(turn, "bonus", "Песнь клинка");
    c.toggles.bladesong = true;
    markFeatureEffect(c, key, "Песнь клинка", 60, "КД +" + Math.max(1, sheet.mods.int) + " · скорость +10 фт · преимущество на Акробатику");
  } else if (key === gaze) {
    const state = arcana(c);
    const name = options.target?.trim();
    if (!name || name.length > 90 || state.gaze && state.gaze !== name) return "Выберите видимую цель.";
    if (!state.gaze && state.gazeUsed?.some(n => n.toLowerCase() === name.toLowerCase()))
      return "Эта цель уже недоступна до продолжительного отдыха.";
    spendEconomy(turn, "action", "Гипнотический взгляд · " + name);
    if (!state.gaze) (state.gazeUsed ??= []).push(name);
    if (!options.success) {
      state.gaze = name;
      markOnce(turn, gaze);
    }
  } else if (key === harvest) {
    const last = c.profiles?.arcana?.aftermath;
    if (!last || !options.defeated) return "Подтвердите гибель живого противника.";
    const spell = catalogFor(c).spells[last.spellId];
    if (!spell || last.slot < 1) return "Проверьте источник урона.";
    healCharacter(c, sheet, last.slot * (spell.school === "necromancy" ? 3 : 2));
    markOnce(turn, harvest);
    delete arcana(c).aftermath;
  } else if (key === deflect) {
    spendEconomy(turn, "reaction", "Магическое отражение");
    arcana(c).deflection = "current";
    markFeatureEffect(c, key, "Магическое отражение", 0, options.attack ? "+2 КД только против одной атаки" : "+4 к одному спасброску");
  } else if (key === stone) {
    if (!options.stone || !Object.hasOwn(availableStone, options.stone)) return "Выберите свойство камня.";
    advanceTime(c, 8 * 3600);
    arcana(c).stone = options.stone;
    arcana(c).stoneHeld = true;
  } else return "Недоступное умение.";
  return null;
}

export function endBladeSong(c: Character) {
  delete c.toggles.bladesong;
  if (c.vitals?.features) c.vitals.features = c.vitals.features.filter(f => f.id !== bladeSong);
}
