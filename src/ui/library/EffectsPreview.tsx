import { dieArt } from "../../data/art";
import { formatDice, parseDice } from "../../rules/dice";
import type { AttackInfo } from "../../rules/derive";
import { Art } from "../Art";
import { guaranteed } from "../tabs/attackDamage";
import { damageColor, damageId, damageLabel } from "./damage";
import type { EffectMode, EffectPart } from "./model";
import "./mechanics.css";

/** Only the rule's guaranteed parts belong to a preview before a hit. */
export function weaponEffects(attack:AttackInfo):EffectPart[] {
  return [{formula:formatDice(attack.damage),type:attack.damageType,kind:"damage"},
    ...attack.extra.filter(guaranteed).map(e=>({
      formula:formatDice(parseDice(e.dice)), type:e.type, kind:"damage" as const,
    }))];
}
const short: Record<string,string> = {
  piercing:"кол.", bludgeoning:"дроб.", slashing:"руб.", psychic:"псих.",
  necrotic:"некрот.", radiant:"излуч.", lightning:"электр.", force:"сил.",
};
function partName(value:EffectPart,id:string|undefined) {
  const plain = id ? damageLabel(id) : value.kind === "heal" ? "Лечение"
    : value.kind === "temp" ? "Временные хиты" : value.type ?? "";
  if (!value.label) return plain;
  if (id && damageId(value.label) !== id) return value.label + " · " + plain;
  return value.label;
}
function Part({part,mode,additional,compact,hasOverall}: {
  part:EffectPart; mode:EffectMode; additional:boolean; compact:boolean; hasOverall?:boolean;
}) {
  const isRow = mode === "row", isCard = mode === "card";
  const id = damageId(part.type ?? undefined);
  const kind = part.kind ?? (part.type === "healing" ? "heal" : id ? "damage" : "other");
  const healing = kind === "heal" || kind === "temp";
  const paint = healing ? "var(--mobile-positive)" : id ? damageColor(id) : undefined;
  const label = partName({...part,kind},id);
  // Dice supplied by a result describe actual faces. Preview text is read only
  // to pick the matching artwork, never to re-roll or change the expression.
  const sides = part.dice ?? [...part.formula.matchAll(/[кd](\d+)/gi)].map(m=>Number(m[1]));
  const art = Array.from(new Set(sides.map(n=>dieArt(n,healing ? "healing" : id)))).filter(Boolean);
  const dice = art.map(key=><Art key={key} art={key} size={isCard ? 30 : 17}/>);
  const times = part.times && part.times > 1 ? part.times : undefined;
  const prefix = (part.additive || additional && isRow) && !/^[+−-]/.test(part.formula) ? "+" : "";
  const expr = <>{prefix}{times ? times+" × " : ""}{times && / [+−-] /.test(part.formula) ? "("+part.formula+")" : part.formula}</>;
  const sign = id && <Art art={"damage:"+id} size={isRow ? 16 : 18}/>;
  const name = label && <span className="item-dice-type" aria-label={isRow ? undefined : label}>
    {sign}{isRow ? <span className="play-type-label" aria-label={label}>
      {compact && id && label === damageLabel(id) ? short[id] ?? label : label}
    </span> : label}
  </span>;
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
