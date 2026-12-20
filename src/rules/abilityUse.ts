import { spendResource } from "@garizs/dnd-core/resources";
import type { ActCard } from "./acts";
import type { Character } from "./character";
import type { Sheet } from "./derive";
import { ATTACK_ACTION, economyReason, spendEconomy, turnMut, turnOf } from "./turn";
import { availableSlots, spendSlot } from "./combat";

export function armorRestriction(sheet: Sheet): string | null {
  const worn = sheet.items.filter(x => x.item.equipped && x.base?.armor);
  if (worn.some(x => x.base!.armor!.cat === "shield")) return "Надет щит";
  return worn.length ? "Надет доспех" : null;
}

export function martialArtsRestriction(c: Character, sheet: Sheet) {
  const armor = armorRestriction(sheet);
  if (armor) return armor;
  const t = turnOf(c);
  if (t.outsideTurn || t.action?.split(", ").at(-1) !== ATTACK_ACTION || t.attacks !== sheet.attacksPerAction)
    return "Нужна Атака. Сначала завершите действие «Атака».";
  const marks = t.once;
  if (marks?.["attack:attempt"] && !marks["attack:monk"]) return "Нужна Атака оружием монаха или безоружным ударом";
  return null;
}

export function abilityCalculation(k: string, sheet: Sheet) {
  const movement = k === "unarmored-movement-1" || k === "fast-movement";
  if (!movement && k !== "monk-unarmored-defense" && k !== "barbarian-unarmored-defense") return;
  const calc = movement ? sheet.speed : sheet.ac;
  let reason: string | null = null;
  if (k === "fast-movement") {
    if (sheet.items.some(x => x.item.equipped && x.base?.armor?.cat === "heavy")) reason = "Надет тяжёлый доспех";
  } else if (k === "barbarian-unarmored-defense") {
    if (sheet.items.some(x => x.item.equipped && x.base?.armor && x.base.armor.cat !== "shield")) reason = "Надет доспех";
  } else reason = armorRestriction(sheet);
  if (!reason && !movement && !calc.parts.some(p => p.label.startsWith("Защита без доспехов")))
    reason = "Использован другой расчёт КД";
  const expression = calc.parts.map(({ value }, i) => i > 0 ? (value < 0 ? " − " : " + ") + Math.abs(value) : String(value)).join("");
  const total = calc.value + (movement ? " фт" : " КД");
  return { reason, text: calc.parts.length === 1 ? total : expression + " = " + total, parts: calc.parts };
}

export function restHint(card: ActCard, sheet: Sheet) {
  if (!card.cost || !("res" in card.cost) || card.cost.unlimited || card.cost.max === 0) return;
  const id = card.cost.res;
  if (id === "ki") return "Короткий или продолжительный отдых с медитацией не менее 30 минут.";
  if (id === "arcane-recovery") return "Раз в день, в конце короткого отдыха.";
  const resource = sheet.resources.find(r => r.id === id);
  if (!resource) return;
  return resource.reset === "short" ? "Вернётся после короткого или продолжительного отдыха." : "Вернётся после продолжительного отдыха.";
}

// Only offline. Revalidate against the mutable copy inside update, not the price
// on a button that may already have been pressed, or a cached remaining balance.
export function usePoints(x: Character, sheet: Sheet, id: string, count: number): boolean {
  const resource = sheet.resources.find(r => r.id === id);
  if (!resource || !Number.isInteger(count) || count <= 0) return false;
  const used = spendResource({ ...resource, used: x.used[id] ?? 0 }, count);
  if (used === undefined) return false;
  x.used[id] = used;
  return true;
}

export function focusAim(x: Character, sheet: Sheet, count: number): number {
  if (count > 3 || !sheet.features.some(f => f.feature.id === "focused-aim")) return 0;
  return usePoints(x, sheet, "ki", count) ? 2 * count : 0;
}

export function canTryKnack(sheet: Sheet, skillId?: string) {
  const proficiency = skillId && sheet.skills[skillId]?.prof;
  return (proficiency === "prof" || proficiency === "expert" || !!skillId && sheet.profs.has(skillId)) &&
    sheet.features.some(f => f.feature.id === "soulknife-psionic-power");
}

export function invocationMinimum(key: string): number | undefined {
  const required: Record<string, number> = {
    "thief-of-five-fates": 1, "mire-the-mind": 3, "sign-of-ill-omen": 3,
    "bewitching-whispers": 4, "dreadful-word": 4, "sculptor-of-flesh": 4, "minions-of-chaos": 5,
  };
  return key.startsWith("eldritch-invocation-") ? required[key.slice("eldritch-invocation-".length)] : undefined;
}
export function invocationStatus(c: Character, sheet: Sheet, card: ActCard): string | null {
  const level = invocationMinimum(card.key);
  if (!level) return null;
  if (!availableSlots(c, sheet, level).some(slot => slot.source === "pact")) return "Нет ячеек договора нужного уровня";
  const k = card.cost;
  return !k || !("res" in k) || spendResource({...k, used: c.used[k.res] ?? 0}, k.n) === undefined ?
    "Воззвание потрачено до продолжительного отдыха" : null;
}

/** Invocation AND pact slot. Never allow a standard slot, even of a higher level. */
export function payInvocation(x: Character, sheet: Sheet, card: ActCard): boolean {
  const minimum = invocationMinimum(card.key);
  const k = card.cost;
  if (!minimum || !k || !("res" in k) || invocationStatus(x, sheet, card)) return false;
  const slot = availableSlots(x, sheet, minimum).find(choice => choice.source === "pact");
  const now = spendResource({...k, used: x.used[k.res] ?? 0}, k.n);
  if (!slot || now === undefined || !spendSlot(x, sheet, slot)) return false;
  x.used[k.res] = now;
  return true;
}

export function deflectResult(incoming: number, reduction: number) {
  const remaining = Math.max(0, incoming - Math.max(0, reduction));
  return { remaining, canCatch: incoming > 0 && remaining === 0 };
}


/** The player confirms a visible target in range and supplies the actual face.
 * The target, including an ally, decides how to apply the remaining damage. */
export function applyProtectiveField(x: Character, sheet: Sheet, incoming: number, face: number): number | null {
  const key = "psi-warrior-psionic-dice";
  const sides = Number(sheet.resources.find(r => r.id === key)?.die?.slice(1));
  if (!Number.isSafeInteger(incoming) || incoming < 1 || !Number.isInteger(face) || face < 1 || !(face <= sides) ||
      economyReason(x,"reaction") || !sheet.features.some(f => f.feature.id === "psi-warrior-psionic-power") ||
      !usePoints(x,sheet,key,1)) return null;
  spendEconomy(turnMut(x),"reaction","Защитное поле");
  return deflectResult(incoming, Math.max(1,face + sheet.mods.int)).remaining;
}
