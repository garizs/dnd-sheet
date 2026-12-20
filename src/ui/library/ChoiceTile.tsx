import { useId } from "react";
import { IconInfoCircle } from "@tabler/icons-react";
import { Art } from "../Art";
import { usePress } from "../press";
import { Facts, type FactList } from "./Mechanics";
import "../RollDialog.css";

/** Compact alternatives to one decision, such as the three Open Hand techniques. */
interface ChoiceTileProps {
  art?:string; title:string; selected:boolean; disabled?:boolean; reason?:string;
  detail?:FactList; onTap:()=>void; onInfo?:()=>void;
}
export function ChoiceTile({art,title,selected,disabled,reason,detail,onTap,onInfo}:ChoiceTileProps) {
  const id = useId();
  const run = disabled ? onInfo : onTap;
  const press = usePress(()=>run?.(),()=>onInfo?.());
  return <div className="roll-technique" data-mechanic="choice-tile" data-muted={disabled || undefined}>
    <button type="button" aria-pressed={selected} className={"rider" + (selected ? " on" : "")}
      {...(onInfo ? press : {onClick:run})} aria-disabled={disabled} disabled={disabled && !onInfo}
      aria-describedby={reason ? id : undefined}>
      {art && <Art art={art} size={36}/>}{title}<Facts items={detail}/>
    </button>
    {onInfo && <button type="button" className="ghost technique-help" aria-label={"Описание. " + title}
      aria-haspopup="dialog" onClick={onInfo}><IconInfoCircle size={17} aria-hidden/></button>}
    {reason && <span id={id} className="mechanic-blocked">{reason}</span>}
  </div>;
}
