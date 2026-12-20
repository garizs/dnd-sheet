import type { Character } from "../../rules/character";
import { calc, type Sheet } from "../../rules/derive";
import { automaticDisadvantages } from "../../rules/rollcontext";
import { ABILITIES } from "../../rules/types";

export function skillOrder(sheet: Sheet) {
  // Stable sort keeps the character sheet order on ties.
  return [...ABILITIES].sort((a, b) => sheet.scores[b].value - sheet.scores[a].value);
}

export type PassiveId = keyof Sheet["passive"];

export function passiveCheck(c: Character, sheet: Sheet, id: PassiveId, advantage = false, disadvantage = false) {
  const reasons = automaticDisadvantages({ character: c, sheet, kind: "check", ability: sheet.skills[id].ability, skillId: id });
  const penalty = disadvantage || reasons.length > 0;
  const cancelled = advantage && penalty;
  // sheet.passive already contains 10 and the entire skill bonus.
  const base = sheet.passive[id];
  const result = advantage === penalty ? base : calc([...base.parts,
    advantage ? { label: "Преимущество", value: 5 } : { label: "Помеха", value: -5 },
  ]);
  return { result, reasons, cancelled };
}

// Warning objects from dnd-core currently expose a level and localised text,
// but no target ID. Match active owners by full name before falling back to the editor.
export function questionTarget(text: string, sheet: Sheet) {
  if (text.startsWith("Увеличение характеристик:") || text.includes("подкласс") || text.startsWith("Своя предыстория:"))
    return { type: "editor" } as const;
  const owner = [
    ...sheet.owners, ...sheet.features.map(f => f.feature), ...sheet.traits,
  ].filter(o => text.startsWith(o.name + ":") || text.startsWith(o.name + " · ")
    || text.startsWith("Нужно выбрать: " + o.name + " (") || text === "Нужно выбрать: " + o.name + ".")
    .sort((a, b) => b.name.length - a.name.length)[0];
  if (owner) return { type: "feature", id: owner.id } as const;
  if (text.startsWith("Таинственные воззвания:")) {
    const invocations = sheet.features.find(f => f.feature.invocations);
    if (invocations) return { type: "feature", id: invocations.feature.id } as const;
  }
  if (sheet.casting.some(k => text.startsWith(k.className + ":")) || text.includes("«Магия»"))
    return { type: "magic" } as const;
  return { type: "editor" } as const;
}
