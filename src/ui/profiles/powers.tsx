import { useState, type ReactNode } from "react";
import type { Character } from "../../rules/character";
import { profile } from "../../rules/profiles/powers";
import { fileForArt } from "../../data/art";
import { Art } from "../Art";
import { Sheet as Modal } from "../common";
import type { ProfileActionProps } from "../abilityProfiles";
import { actArt } from "../../rules/abilityList";
import { ECONOMY_RU } from "../../rules/acts";
import { useStore } from "../../state/store";
import "./powers.css";

export const distanceOK = (v:string, max:number) => /^\d+$/.test(v) && Number(v) <= max;
export const validDie = (v:string, die:number) => !v || (distanceOK(v, die) && Number(v) > 0);

export function NumberField({label, value, set, max}: {label:string; value:string; set:(v:string)=>void; max:number}) {
  return <label>{label}<input inputMode="numeric" maxLength={5} value={value} onChange={e => set(e.target.value)}
    aria-invalid={!!value && !distanceOK(value,max)}/></label>;
}
export function TargetField({value, set, label = "Цель"}:{value:string;set:(s:string)=>void;label?:string}) {
  return <label>{label}<input maxLength={100} autoComplete="off" value={value} onChange={e=>set(e.target.value)}/></label>;
}

export function Activity({c, keys}: {c: Character; keys: string[]}) {
  const events = profile(c).events?.filter(e => keys.includes(e.key)) ?? [];
  if (!events.length) return null;
  return <details className="power-events">
    <summary>История эффектов · {events.length}</summary>
    <div className="game-group">{events.map((e,i) => {
      const art = "feature:" + e.key;
      return <div className="power-record" key={e.at + "/" + i}>
        {fileForArt(art) && <Art art={art} size={32}/>}
        <span><b>{e.title}</b><small>{e.detail}</small></span>
      </div>;
    })}</div>
  </details>;
}

export function PowerForm({ c, sheet, card, onClose, onInfo, label, enabled, confirm, children, result, note }:
  ProfileActionProps & {
    label: ReactNode; enabled:boolean; confirm:() => void; children: ReactNode; result?: ReactNode; note?:string;
  }) {
  return <Modal open title={card.name} art={actArt(card,c,sheet)}
    subtitle={card.economy==="bonus"?"Бонусное действие":card.key==="eldritch-master"?"Обращение к покровителю":ECONOMY_RU[card.economy]} onClose={onClose}
    footer={result ? <button className="primary" onClick={onClose}>Готово</button>
      : <button className="primary" disabled={!enabled} onClick={confirm}>{label}</button>}>
    <div className="power-form">
      {result ? <strong role="status">{result}</strong> : children}
      {note && !result && <span className="power-note">{note}</span>}
      <button className="ghost" onClick={()=>onInfo(card)}>Правило</button>
    </div>
  </Modal>;
}

/** Revalidate the whole draft, then either publish all changes or no changes. */
export function usePowerChange(c: Character) {
  const [error, setError] = useState("");
  const [result, setResult] = useState("");
  function apply(title:string, run:(x:Character)=>string|undefined) {
    if (result) return;
    let outcome: string | undefined;
    useStore.getState().update(c.id, x => {
      const draft = structuredClone(x);
      outcome = run(draft);
      if (outcome) Object.assign(x, draft);
    },title);
    if (outcome) { setResult(outcome); setError(""); }
    else setError("Условия изменились. Сверьте остаток и действие.");
    return outcome;
  }
  return {error, result, apply};
}
