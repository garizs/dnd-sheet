import { type RollResult, useStore } from "./store";

/** Keep the displayed result, dice tray and outstanding paid attack in the same snapshot. */
function adjust(id: string, change: (roll: RollResult) => RollResult | undefined) {
  const { lastRoll, currentId, chars, history } = useStore.getState();
  if (!lastRoll || lastRoll.id !== id) return false;
  const updated = change(lastRoll);
  if (!updated) return false;
  updated.verdict = updated.describe?.(updated.total) ?? updated.verdict;
  const hero = currentId ? chars[currentId] : undefined;
  const { parts, face, faces, dice, total, applied, crit, fumble, note, forcedHit } = updated;
  const resolved = { parts, face, faces, dice, total, applied, crit, fumble, note, forcedHit };
  let records = chars;
  if (hero?.pendingAttack?.last.id === id) {
    const pendingAttack = { ...hero.pendingAttack, last: { ...hero.pendingAttack.last, ...resolved } };
    records = { ...chars, [hero.id]: { ...hero, pendingAttack, updatedAt: Date.now() } };
  } else if (hero?.pendingSpell?.last?.id === id) {
    const pendingSpell = { ...hero.pendingSpell, last: { ...hero.pendingSpell.last, ...resolved } };
    records = { ...chars, [hero.id]: { ...hero, pendingSpell, updatedAt: Date.now() } };
  }
  useStore.setState({ lastRoll: updated, history: history.map(r => r.id === id ? updated : r), chars: records });
  updated.onAdjust?.(total);
  return true;
}

export function applyRollBonus(id: string, value: number, source: string, intent: "apply" | "undo" = "apply") {
  if (!Number.isFinite(value) || !source) return false;
  return adjust(id, old => {
    const applied = old.applied ?? [];
    if (intent === "undo") {
      // An ability modifier can itself be negative. Undo only the matching added part.
      const index = old.parts.map(p => p.label).lastIndexOf(source);
      if (!applied.includes(source) || index < 0 || old.parts[index].value !== value) return;
      return { ...old, total: old.total - value, applied: applied.filter(s => s !== source),
        parts: old.parts.filter((_, i) => i !== index) };
    }
    if (applied.includes(source)) return;
    return { ...old, total: old.total + value, applied: [...applied, source],
      parts: [...old.parts, { label: source, value }] };
  });
}

/** Turn a missed attack into a hit without inventing a different face or a critical. */
export function markHit(id: string, source: string) {
  if (!source) return false;
  return adjust(id, old => {
    if (old.contextKind !== "attack" || !old.followUp || old.crit || old.forcedHit || old.applied?.includes(source)) return;
    return { ...old, forcedHit: source, fumble: false, applied: [...old.applied ?? [], source],
      note: [old.note, source + " · попадание"].filter(Boolean).join("\n") };
  });
}

/** A forced reroll replaces the natural value, even when that lowers the result. */
export function replaceD20(id: string, face: number, source: string) {
  if (!Number.isInteger(face) || face < 1 || face > 20 || !source) return false;
  return adjust(id, old => {
    const first = old.parts[0];
    const applied = old.applied ?? [];
    if (!old.contextKind || old.forcedHit || typeof first?.value !== "number" || applied.includes(source)) return;
    const delta = face - first.value;
    const physical = !old.faces?.length;
    const dice = (physical ? "Физический бросок · " : "") + "к20: " + face;
    return { ...old, face, total: old.total + delta, crit: face >= (old.critFrom ?? 20), fumble: face === 1,
      faces: physical ? undefined : [{ d: 20, v: face }], dice,
      parts: [{ label: "к20", value: face }, ...old.parts.slice(1)],
      note: [old.note, source + " · " + first.value + " → " + face].filter(Boolean).join("\n"),
      applied: [...applied, source] };
  });
}
