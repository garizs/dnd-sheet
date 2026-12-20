import { catalogFor } from "../../data/personal";
import type { Character } from "../character";
import type { Sheet } from "../derive";
import type { SpellDraft } from "../pendingSpell";
import type { Spell } from "../types";
import { spellEconomy } from "../acts";
import { subclassSpellAccess } from "../spellselection";
import { economyReason, spendEconomy, turnMut, turnOf } from "../turn";
import { markFeatureEffect } from "../vitals";
import { arcana, awakened, knowsFeature } from "./caster";
import { spendResources } from "../resources";
import { rollDie } from "../dice";
import { recordHit } from "../combat";
import { computeSpell } from "../spellcalc";
import { castOutcome } from "../spellPlan";

export const wild = "wild-magic-wild-magic-surge";
export const tempest = "storm-sorcery-tempestuous-magic";
export const harvest = "necromancy-grim-harvest";
export const sorceryId = "sorcery-points";

/** A possible kill still needs the player's confirmation, never automatic healing. */
export function offerHarvest(c: Character, sheet: Sheet, d: SpellDraft) {
  if (!knowsFeature(sheet, harvest) || turnOf(c).once?.[harvest] || !d.classId.trim() || !d.slot) return;
  const spell = catalogFor(c).spells[d.spellId];
  if (!spell?.level || d.slot < spell.level) return;
  arcana(c).aftermath = { classId: d.classId, spellId: d.spellId, slot: d.slot };
}

/** Saves and effects resolved at the table still allow a manual kill confirmation.
 * For an attack, wait for the actual damage result (including damage on a miss). */
export function startHarvest(c: Character, sheet: Sheet, sp: Spell, d: SpellDraft, held: boolean) {
  if (!knowsFeature(sheet, harvest)) return;
  delete c.profiles?.arcana?.aftermath;
  if (held || !sp.level || !d.classId.trim()) return;
  const result = computeSpell(sp, c, sheet, d);
  if (castOutcome(result) === "attack" || sp.attack && !sp.save) return;
  if (result.effects.some(e => e.kind === "damage")) offerHarvest(c, sheet, d);
}

export function specialSource(c: Character, sheet: Sheet, classId: string, sp: Spell) {
  if (sp.level < 1 || !["sorcerer", "owner:shadow-magic-eyes-of-the-dark"].includes(classId)) return;
  if (sp.id === "darkness" && knowsFeature(sheet, "shadow-magic-eyes-of-the-dark") &&
    c.classes.some(k => k.classId === "sorcerer" && k.level >= 3)) return "eyes" as const;
  if (knowsFeature(sheet, "aberrant-mind-psionic-sorcery") && subclassSpellAccess(c, classId).always.has(sp.id)) return "psionic" as const;
}

export function effectiveComponents(sp: Spell, d: SpellDraft): Spell {
  const subtle = d.meta === "subtle";
  if (!subtle && d.special !== "psionic") return sp;
  const material = d.special !== "psionic" || /поглощ|расходу/i.test(sp.mat ?? "");
  // Legend Lore consumes only the incense. Its ivory strips are reusable.
  const mat = d.special === "psionic" && sp.id === "legend-lore" && sp.mat
    ? sp.mat.replace(/, и четыре полоски слоновой кости.+$/, ".") : sp.mat;
  return { ...sp, comp: sp.comp.filter(v => material && ["М", "M"].includes(v)), mat: material ? mat : null };
}

export function draconicType(c: Character, sheet: Sheet, d: SpellDraft) {
  if (!knowsFeature(sheet, "elemental-affinity") || d.classId !== "sorcerer") return;
  const ancestor = c.choices["dragon-ancestor"]?.find(id => id.startsWith("dragon-ancestor-"));
  const damage = ancestor?.match(/---(\w+)-damage$/)?.[1];
  const types = d.element ? [d.element] : catalogFor(c).spells[d.spellId]?.dmg?.map(a => a.type);
  return damage && types?.includes(damage) ? damage : undefined;
}

const normalized = (s: string) => s.trim().toLowerCase().replaceAll("ё", "е");
export function arcaneGate(c: Character, sheet: Sheet, sp: Spell, d: SpellDraft) {
  if (c.profiles?.arcana?.deflection && sp.level && !d.repeat)
    return "Магическое отражение · до конца следующего хода доступны только заговоры.";
  if (d.book && (!d.ritual || d.classId !== "wizard" || c.used[awakened] || !knowsFeature(sheet, awakened)))
    return "Пробуждённая книга недоступна до продолжительного отдыха.";
  if (d.special && (d.ritual || d.slot !== sp.level || d.special !== specialSource(c, sheet, d.classId, sp)))
    return "Этот способ оплаты недоступен.";
  if (d.resist && !draconicType(c, sheet, d)) return "Сопротивление доступно только стихии предка.";
  const price = (d.special ? d.slot : 0) + Number(!!d.resist);
  const points = sheet.resources.find(r => r.id === sorceryId);
  if (price && (!points || points.max - points.used < price)) return "Недостаточно единиц чародейства.";
  if (d.tempest) {
    if (!knowsFeature(sheet, tempest) || !sp.level || turnOf(c).outsideTurn || spellEconomy(sp.cast).economy === "bonus" ||
      d.ready || d.ritual || ![5,10].includes(d.tempest)) return "Для Бурной магии нужны свой ход и свободное бонусное действие.";
    const blocked = economyReason(c,"bonus");
    if (blocked) return blocked;
  }
  if (d.overchannel && (!knowsFeature(sheet, "overchannel") || d.classId !== "wizard" || !sp.dmg?.length || d.slot < 1 || d.slot > 5))
    return "Перегрузка доступна для наносящего урон заклинания волшебника I–V.";
  const sculpt = d.sculpt?.map(normalized).filter(Boolean) ?? [];
  if (sculpt.length && (!knowsFeature(sheet, "sculpt-spells") || sp.school !== "evocation" || !sp.save ||
    sculpt.length > d.slot + 1 || new Set(sculpt).size !== sculpt.length || sculpt.some(s => [normalized(c.name),"я","себя"].includes(s))))
    return "Укажите разных видимых существ, кроме себя. Максимум " + (d.slot + 1) + ".";
  const protectedNames = d.protected?.map(normalized).filter(Boolean) ?? [];
  if ((d.meta === "careful" || d.meta === "heightened") && !protectedNames.length)
    return "Укажите цель метамагии.";
  if (d.meta === "careful" && protectedNames.some(n => [normalized(c.name),"я","себя"].includes(n)))
    return "Аккуратное заклинание защищает других существ.";
  if (protectedNames.length && (d.meta !== "careful" && d.meta !== "heightened" || new Set(protectedNames).size !== protectedNames.length ||
      protectedNames.length > (d.meta === "heightened" ? 1 : Math.max(1, sheet.mods.cha))))
    return "Проверьте цели метамагии.";
  if (d.meta === "twinned") {
    const names = d.targets?.map(normalized).filter(Boolean) ?? [];
    if (new Set(names).size !== 2 || names.length !== 2) return "Укажите две разные цели в пределах дистанции.";
  }
  return null;
}

/** Commit only to the temporary cast transaction. */
export function applyArcaneSpell(x: Character, sheet: Sheet, sp: Spell, d: SpellDraft) {
  if (d.book && !spendResources(x, sheet, { [awakened]: 1 })) return "Право сокращённого ритуала уже потрачено.";
  if (d.tempest) {
    spendEconomy(turnMut(x), "bonus", "Бурная магия · " + d.tempest + " фт");
    markFeatureEffect(x, tempest, "Бурная магия", 0, "Полёт " + d.tempest + " фт без провоцированных атак");
  }
  if (d.resist) {
    const type = draconicType(x, sheet, d)!;
    markFeatureEffect(x, "draconic-resistance:" + type, "Родство со стихией", 3600, "Сопротивление · " + catalogFor(x).spells[sp.id].name);
  }
  if (d.overchannel) {
    const a = arcana(x);
    a.overloads = (a.overloads ?? 0) + 1;
    if (a.overloads > 1) {
      const faces = Array.from({ length: a.overloads * d.slot }, () => rollDie(12));
      const total = faces.reduce((sum, n) => sum + n, 0);
      recordHit(x, sheet, total);
      markFeatureEffect(x, "overchannel", "Перегрузка", 0,
        faces.length + "к12 · " + faces.join(" + ") + " = " + total + " некротической энергией");
    }
  }
  if (knowsFeature(sheet, wild)) {
    const a = arcana(x);
    if (["sorcerer","owner:shadow-magic-eyes-of-the-dark"].includes(d.classId) && sp.level > 0) a.wildSpell = sp.id;
    else delete a.wildSpell;
  }
  startHarvest(x, sheet, sp, d, !!d.ready);
  return null;
}
