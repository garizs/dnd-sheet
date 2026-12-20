import { Button } from "./Button";
import { useId } from "react";
import { Art } from "../Art";
import { Facts, type FactList } from "./Mechanics";
import "./StatusGroup.css";

export type StatusMark = { art:string; title:string; reason?:string|null };
export interface StatusGroupProps {
  states: readonly StatusMark[];
  /** Stable name for the one shared tap target. Each status is described independently. */
  label:string;
  title?:string;
  detail?:FactList;
  showNames?:boolean;
  className?:string;
  onTap:()=>void;
}

/** One destination for related states. Clicking a sign never spends a use. */
export function StatusGroup({states,label,title,detail,showNames,className,onTap}:StatusGroupProps) {
  const description = useId();
  if (!states.length) return null;
  const names = states.map(s=>s.title+" · "+(s.reason || "действует"));
  return <Button type="button" data-mechanic="status-group" aria-haspopup="dialog"
    className={["mechanic-status-group",className].filter(Boolean).join(" ")}
    aria-label={label} aria-describedby={description} onClick={onTap}>
    {states.map(({art,title:name,reason},i)=><span key={art+"-"+i}
      className="mechanic-status" data-status={reason?"blocked":"active"} title={names[i]}>
      {showNames && art.startsWith("condition:")
        ? <Facts items={{kind:"condition",id:art.slice(10),text:name}}/>
        : <><Art art={art} size={26}/>{showNames && name}</>}
    </span>)}
    {title && <strong>{title}</strong>}
    <Facts items={detail}/>
    <span id={description} hidden>{names.join(". ")}</span>
  </Button>;
}
