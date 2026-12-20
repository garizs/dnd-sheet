import { damageTypeById } from "../data/catalog";
import type { RollResult } from "../state/store";
import { Art } from "./Art";
import { damageColor, damageId } from "./library/damage";
import type { EffectPart } from "./library/model";
import { EffectsPreview } from "./library/EffectsPreview";
import styles from "./DamageType.module.css";

export { damageColor, damageId, damageLabel } from "./library/damage";

export function DamageType({ type, detail }: { type: string; detail?: string }) {
  const id = damageId(type);
  const name = id ? damageTypeById[id]?.name ?? type : type;
  const label = !detail ? name : !id || damageId(detail) === id ? detail : detail + " · " + name;
  return <span className={styles.badge} data-damage-type={id} style={{ color: damageColor(type) }}>
    {id && <Art art={"damage:" + id} size={17} />}{label}
  </span>;
}

/** Read the exact stored result. Labels from earlier saves are read as a last
 * resort. A hand-entered total has no individual faces or allocated subtotals. */
export function rollEffects(roll:RollResult):EffectPart[] {
  const { groups, damageType, faces, parts, effectKind } = roll;
  if (roll.declared?.length) return roll.declared.map(g=>({...g,kind:"damage"}));
  if (!groups?.length) {
    const kind = effectKind ?? (damageType === "healing" ? "heal" : damageId(damageType) ? "damage" : undefined);
    if (!kind) return [];
    const formula = roll.formula ?? parts.filter(p => /^\d+к\d+/.test(p.label)).map(p=>p.label).join(" + ");
    return [{kind,formula,type:kind==="damage" ? damageType : undefined,
      dice:faces?.map(f=>f.d),total:roll.total}];
  }
  let start = 0;
  return groups.map((g,i)=>{
    const dice = faces?.slice(start,start+g.count).map(f=>f.d);
    start += g.count;
    const formula = g.formula ?? parts[i]?.label.slice(g.label.length).replace(/^\s*·\s*/,"") ?? "";
    return {kind:"damage",formula,type:g.type ?? g.label,label:g.label,total:g.total,dice};
  });
}
export function DamageBreakdown({ roll, history=false }: {roll:RollResult;history?:boolean}) {
  return <EffectsPreview parts={rollEffects(roll)} mode={history ? "history" : "result"} hasOverall/>;
}
