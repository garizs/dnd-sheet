import { type DieFace, type RollResult, useStore } from "./store";
import { damageTypeById } from "../data/catalog";
import { formatDice, type DiceExpr } from "../rules/dice";
import { savedRoll } from "../rules/pendingSpell";
import { physicalDamage } from "../rules/spellReroll";

/** Keep the displayed result, dice tray and outstanding paid attack in the same snapshot. */
function adjust(id: string, change: (roll: RollResult) => RollResult | undefined, beforeApply?: () => boolean) {
  const { lastRoll, currentId } = useStore.getState();
  if (!lastRoll || lastRoll.id !== id) return false;
  const updated = change(lastRoll);
  if (!updated || !savedRoll(updated) || (beforeApply && !beforeApply())) return false;
  // The approval can spend a charge or mark a feature on this hero.
  const { chars, history, lastRoll: current, currentId: owner } = useStore.getState();
  if (current !== lastRoll || owner !== currentId) return false;
  updated.verdict = updated.describe?.(updated.total) ?? updated.verdict;
  const hero = currentId ? chars[currentId] : undefined;
  const { parts, face, faces, dice, total, applied, crit, fumble, note, forcedHit,
    groups, declared, formula, damageType, effectKind } = updated;
  const resolved = { parts, face, faces, dice, total, applied, crit, fumble, note, forcedHit,
    groups, declared, formula, damageType, effectKind };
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
    // The plain modifier/undo path belongs to checks. Damage needs a type.
    if (old.groups?.length || old.declared?.length || old.damageType || old.effectKind) return;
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

const faceSum = (faces: DieFace[]) => faces.reduce((n,f) => n + (f.negative ? -f.v : f.v), 0);

/** Older saves predate formula. Preserve the exact order and signs of their rolls. */
function legacyFormula(faces: DieFace[], flat: number) {
  const dice: DiceExpr["dice"] = [];
  for (const {d,negative} of faces) {
    const n = negative ? -1 : 1;
    const last = dice.at(-1);
    if (last?.d === d && Math.sign(last.n) === n) last.n += n;
    else dice.push({d,n});
  }
  return formatDice({dice,flat});
}

/** An additional die is attached once, after the original dice have been rolled.
 * Keep the faces in group order so a later reroll still targets the right type. */
export function applyRollDie(id: string, value: number, source: string,
  die: { d: number; type: "fire" | "healing" | "radiant" }, beforeApply?: () => boolean) {
  const { d, type } = die;
  if (!source || !Number.isInteger(d) || d < 1 || d > 1000 || !Number.isInteger(value) || value < 1 || value > d) return false;
  return adjust(id, old => {
    if (old.contextKind || old.followUp || old.applied?.includes(source)) return;
    const healing = old.effectKind === "heal" || old.damageType === "healing";
    if (healing !== (type === "healing") || (old.effectKind && !["damage", "heal"].includes(old.effectKind))) return;
    const base = old.damageType;
    const mixed = old.groups?.length ? old.groups : old.declared?.length ? old.declared : undefined;
    if (mixed && healing) return;
    if (!mixed && !healing && !base && old.effectKind !== "damage") return;
    if (type === "fire" && !(mixed ? mixed.some(g => g.type === type) : base === type)) return;

    const formula = "1к" + d;
    const sum = (initial: string) => initial + " + " + formula;
    const part = { label: source + " · " + formula, value };
    const result: RollResult = { ...old, total: old.total + value, applied: [...old.applied ?? [], source],
      parts: [...old.parts, part], note: [old.note, part.label + " · +" + value].filter(Boolean).join("\n") };
    const label = damageTypeById[base ?? ""]?.name ?? "Заклинание";
    if (!old.faces?.length) {
      // A single physical total gives no evidence about the original subtotals.
      if (!physicalDamage(old.dice)?.counts.size || old.groups?.length) return;
      const previous = old.formula ?? old.dice.slice("Физический бросок · ".length);
      result.dice = sum(old.dice);
      result.formula = sum(previous);
      if (old.declared?.length || (!healing && base !== type)) {
        result.declared = [...old.declared ?? [{label, type: base, formula: previous}],
          {label: source + " · +" + value, type, formula}];
        result.damageType = undefined;
        // A separate row already shows the source, die and confirmed value.
        result.note = old.note;
      }
      return result;
    }
    if (old.declared?.length || old.faces.some(f => f.dropped)) return;
    const faces = [...old.faces];
    const flat = old.total - faceSum(faces);
    if (old.groups?.length || (!healing && base !== type)) {
      const groups = old.groups?.map(g => ({...g})) ?? [{label, type: base, count: faces.length,
        total: old.total, formula: old.formula, flat}];
      let offset = 0;
      for (const group of groups) {
        const values = faces.slice(offset, offset + group.count);
        if (group.flat + faceSum(values) !== group.total) return;
        group.formula ??= legacyFormula(values, group.flat);
        offset += group.count;
      }
      if (offset !== faces.length || groups.reduce((n,g) => n + g.total,0) !== old.total) return;
      const index = groups.findIndex(g => g.type === type);
      if (index >= 0) {
        const target = groups[index];
        const end = groups.slice(0,index + 1).reduce((n,g) => n + g.count,0);
        faces.splice(end,0,{d,v:value});
        target.formula = sum(target.formula!);
        target.count++;
        target.total += value;
      } else {
        if (type !== "radiant") return;
        groups.push({label:source, type, count:1, total:value, formula, flat:0});
        faces.push({d,v:value});
        result.note = old.note;
      }
      result.groups = groups;
      result.damageType = undefined;
      result.formula = undefined;
    } else {
      faces.push({d,v:value});
      result.formula = sum(old.formula ?? legacyFormula(old.faces,flat));
    }
    result.faces = faces;
    result.dice = old.dice + " · " + part.label + " [" + value + "]";
    return result;
  }, beforeApply);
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
