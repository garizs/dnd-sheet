import { Button } from "./Button";
import { HelpTrigger } from "./Help";
import type { ProfLevel } from "../../rules/derive";
import { Modifier } from "./Dice";
import "./StatScore.css";

export const proficiencyNames: Record<ProfLevel,string> = {
  none: "Без владения", half: "Половина", prof: "Владение", expert: "Компетентность",
};

export function ProficiencyMark({ prof }: { prof: ProfLevel }) {
  return <span aria-hidden className={"main-dot " + prof} data-prof={prof} />;
}

export function InfoButton({ label, onClick }: { label: string; onClick: () => void }) {
  return <HelpTrigger className="main-info" label={"Разбор · " + label} size={17} onInfo={onClick}/>;
}

type Score = { label:string; value:number; signed?:boolean; onTap?:()=>void };
type Stat = Score & { base?:number; source?:string; onInfo?:()=>void };

/** A score, its modifier and the actual bonus of a check are distinct values.
 * The caller chooses which to show. No dice or recalculation in the tile. */
export function StatScore({label,value,signed,base,source,onTap,onInfo}:Stat) {
  const common = {
    "data-score": base !== undefined ? "ability" : "value",
    className: "main-stat" + (source ? " caster" : ""),
  };
  const body = <>
    <span className="main-stat-label">{label}</span>
    <Modifier value={value} signed={!!signed}/>
    {base !== undefined && <span>{base}</span>}
    {source && <span className="main-visually-hidden">Магия · {source}</span>}
  </>;
  return onTap ? <Button type="button" {...common} onClick={onTap} onLongPress={onInfo ?? onTap}>{body}</Button> : <span {...common}>{body}</span>;
}

type Passive = Score & ({inline?:false} | {inline:true;onTap?:never});
export function PassiveScore({label,value,signed,onTap,inline}:Passive) {
  const body = <><span>{label}</span><Modifier value={value} signed={!!signed}/></>;
  if (inline) return <span data-score="passive" data-inline>{body}</span>;
  return onTap
    ? <Button type="button" className="main-passive" data-score="passive" onClick={onTap}>{body}</Button>
    : <div className="main-passive" data-score="passive">{body}</div>;
}

type Check = { label:string; value:number; prof:ProfLevel; note?:string; onTap:()=>void; onInfo:()=>void };
export function CheckRow({label,value,prof,note,onTap,onInfo}:Check) {
  return <div className="main-row" data-score="check">
    <Button type="button" className="li tap main-check" onClick={onTap} onLongPress={onInfo}>
      <ProficiencyMark prof={prof} />
      <span>{label}{note && <small className="main-roll-note">{note}</small>}</span>
      <Modifier value={value}/>
      <span className="main-visually-hidden">{proficiencyNames[prof]}</span>
    </Button>
    <InfoButton label={label} onClick={onInfo} />
  </div>;
}
