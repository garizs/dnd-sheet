import type { EffectPart } from "@garizs/dnd-ui/model";
import { abilityShort, type Sheet } from "../../rules/derive";
import { formatMod } from "../../rules/dice";
import type { Spell } from "../../rules/types";

/** Число из листа на место модификатора заклинателя. Заклинание не из классов героя числа не имеет, и строка так и говорит. */
function withModifier(formula: string, mod: number | undefined) {
  if (mod === undefined) return formula.replace("MOD", "модификатор");
  return mod === 0 ? formula.replace(/ \+ MOD/, "").replace("MOD", "0")
    : mod < 0 ? formula.replace("+ MOD", "− " + -mod).replace("MOD", formatMod(mod)) : formula.replace("MOD", String(mod));
}
/** Урон заговора растёт с уровнем героя: берётся последняя достигнутая ступень. */
const atLevel = (steps: Record<string, string> | null | undefined, level: number) =>
  Object.entries(steps ?? {}).filter(([from]) => +from <= level).sort(([a], [b]) => +b - +a)[0]?.[1];

// В списке подготовки нужны источник, круг и параметры, доступные до выбора цели.
export function spellSummary(spell: Spell, sheet: Sheet, classId: string) {
  const caster = sheet.casting.find(c => c.classId === classId);
  const detail = [spell.range, spell.dur].filter(Boolean);
  if (spell.save && (spell.save.dc != null || caster)) detail.push(abilityShort(spell.save.ability) + " Сл " + (spell.save.dc ?? caster!.dc.value));
  if (spell.attack && caster) detail.push("Атака " + formatMod(caster.attack.value));
  const meta = [...spell.conc ? ["Концентрация"] : [], ...spell.ritual ? ["Ритуал"] : []];
  const effects: EffectPart[] = [], mod = caster && sheet.mods[caster.ability];
  const words = (formula: string) => withModifier(formula.replaceAll(" OR ", " или "), mod);
  for (const part of spell.dmg ?? []) {
    const formula = part.slot?.[spell.level] ?? atLevel(part.char, sheet.level);
    if (formula) effects.push({ formula: words(formula), kind: "damage", type: part.type, note: part.note });
  }
  const heal = spell.heal?.[spell.level];
  if (heal) effects.push({ formula: words(heal), kind: "heal" });
  return { detail, meta, effects };
}
