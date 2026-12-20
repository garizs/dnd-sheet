import { dieArt } from "../../data/art";
import { formatDice } from "../../rules/dice";
import { weaponGroups, type WeaponDamage } from "../../rules/weaponDamage";
import type { RollResult } from "../../state/store";
import { Art } from "../Art";
import { damageColor, damageId } from "./damage";
import { DamageType, typeCaption } from "./DamageType";
import type { EffectMode, EffectPart } from "./model";
import "./mechanics.css";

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

export { weaponGroups };

/** Both the min/max range and the preview use exactly the same guaranteed parts. */
export function weaponEffects(attack:WeaponDamage):EffectPart[] {
  return weaponGroups(attack).map(({expr,type})=>({formula:formatDice(expr),type,kind:"damage"}));
}
export function effectName(part:EffectPart) {
  if (part.kind === "temp") return part.label ?? "Временные хиты";
  if (part.kind === "heal") return part.label ?? "Лечение";
  return typeCaption(part.type ?? "",part.label);
}
function Part({part,mode,additional,compact,hasOverall}: {
  part:EffectPart; mode:EffectMode; additional:boolean; compact:boolean; hasOverall?:boolean;
}) {
  const isRow = mode === "row", isCard = mode === "card";
  const id = part.kind === "heal" || part.kind === "temp" ? undefined : damageId(part.type ?? undefined);
  const kind = part.kind ?? (part.type === "healing" ? "heal" : id ? "damage" : "other");
  const healing = kind === "heal" || kind === "temp";
  const paint = healing ? "var(--mobile-positive)" : id ? damageColor(id) : undefined;
  const label = effectName(part);
  // Dice supplied by a result describe actual faces. Preview text is read only
  // to pick the matching artwork, never to re-roll or change the expression.
  const sides = part.dice ?? [...part.formula.matchAll(/[кd](\d+)/gi)].map(m=>Number(m[1]));
  const art = Array.from(new Set(sides.map(n=>dieArt(n,healing ? "healing" : id)))).filter(Boolean);
  const dice = art.map(key=><Art key={key} art={key} size={isCard ? 30 : 17}/>);
  const times = part.times && part.times > 1 ? part.times : undefined;
  const prefix = (part.additive || additional && isRow) && !/^[+−-]/.test(part.formula) ? "+" : "";
  const expr = <>{prefix}{times ? times+" × " : ""}{times && / [+−-] /.test(part.formula) ? "("+part.formula+")" : part.formula}</>;
  const name = label && <DamageType type={id ?? ""} detail={id ? part.label : label}
    mode={isRow ? compact ? "compact" : "row" : "part"}/>;
  const className = isRow ? "play-type" : isCard ? "item-dice-line" : mode === "history" ? "history-type" : "damage-group";
  return <span className={"mechanic-part "+className} style={{color:paint}}
    data-effect={kind} data-damage-type={id} data-formula={part.formula} data-times={times}
    data-conditional={part.conditional || undefined} data-total={part.total}>
    {isRow || isCard ? <>
      {dice}<b>{expr}</b>{name}
    </> : <>
      {name || <span/>}<span className="mechanic-formula">{dice}{expr}</span>
      {part.total != null && (!hasOverall || compact) && <b>{part.total}</b>}
    </>}
    {part.note && <small className="mechanic-part-note">{part.note}</small>}
  </span>;
}

export function EffectsPreview({parts,mode="row",caption,hasOverall}: {
  parts:readonly EffectPart[]; mode?:EffectMode; caption?:string; hasOverall?:boolean;
}) {
  if (!parts.length) return null;
  const cls = mode === "result" ? " result-groups" : mode === "history" ? " history-groups" : "";
  return <span className={"mechanic-effects"+cls} data-mechanic="effects" data-mode={mode}>
    {caption && <span className="mechanic-caption">{caption}</span>}
    {parts.map((part,i)=><Part key={i} part={part} mode={mode} additional={i>0} compact={parts.length>1} hasOverall={hasOverall}/>)}
  </span>;
}
