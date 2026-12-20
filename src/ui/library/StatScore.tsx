import { Info } from "lucide-react";
import type { ProfLevel } from "../../rules/derive";
import { formatMod } from "../../rules/dice";
import { usePress } from "../press";
import "./StatScore.css";

export const proficiencyNames: Record<ProfLevel,string> = {
  none: "Без владения", half: "Половина", prof: "Владение", expert: "Компетентность",
};

export function ProficiencyMark({ prof }: { prof: ProfLevel }) {
  return <span aria-hidden className={"main-dot " + prof} data-prof={prof} />;
}

export function InfoButton({ label, onClick }: { label: string; onClick: () => void }) {
  return <button className="main-info" aria-label={"Разбор · " + label} onClick={onClick} type="button">
    <Info size={17} aria-hidden />
  </button>;
}

type Score = { label:string; value:number; signed?:boolean; onTap?:()=>void };
type Stat = Score & { base?:number; source?:string; onInfo?:()=>void };

/** A score, its modifier and the actual bonus of a check are distinct values.
 * The caller chooses which to show. No dice or recalculation in the tile. */
export function StatScore({label,value,signed,base,source,onTap,onInfo}:Stat) {
  const press = usePress(onTap ?? (()=>{}), onInfo ?? onTap ?? (()=>{}));
  const common = {
    "data-score": base !== undefined ? "ability" : "value",
    className: "main-stat" + (source ? " caster" : ""),
  };
  const body = <>
    <span className="main-stat-label">{label}</span>
    <b>{signed ? formatMod(value) : value}</b>
    {base !== undefined && <span>{base}</span>}
    {source && <span className="main-visually-hidden">Магия · {source}</span>}
  </>;
  return onTap ? <button type="button" {...common} {...press}>{body}</button> : <span {...common}>{body}</span>;
}

type Passive = Score & ({inline?:false} | {inline:true;onTap?:never});
export function PassiveScore({label,value,signed,onTap,inline}:Passive) {
  const body = <><span>{label}</span><b>{signed ? formatMod(value) : value}</b></>;
  if (inline) return <span data-score="passive" data-inline>{body}</span>;
  return onTap
    ? <button type="button" className="main-passive" data-score="passive" onClick={onTap}>{body}</button>
    : <div className="main-passive" data-score="passive">{body}</div>;
}

type Check = { label:string; value:number; prof:ProfLevel; note?:string; onTap:()=>void; onInfo:()=>void };
export function CheckRow({label,value,prof,note,onTap,onInfo}:Check) {
  const press = usePress(onTap, onInfo);
  return <div className="main-row" data-score="check">
    <button type="button" className="li tap main-check" {...press}>
      <ProficiencyMark prof={prof} />
      <span>{label}{note && <small className="main-roll-note">{note}</small>}</span>
      <b>{formatMod(value)}</b>
      <span className="main-visually-hidden">{proficiencyNames[prof]}</span>
    </button>
    <InfoButton label={label} onClick={onInfo} />
  </div>;
}
