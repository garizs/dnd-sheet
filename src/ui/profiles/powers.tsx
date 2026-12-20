import { Disclosure, DisclosureSummary } from "../library/Disclosure";
import { SystemMessage } from "../library/Notice";
import { NumericField } from "../library/Fields";
import { Button } from "../library/Button";
import { useState, type ReactNode } from "react";
import type { Character } from "../../rules/character";
import { profile } from "../../rules/profiles/powers";
import { fileForArt } from "../../data/art";
import { ApplyButton, MechanicCard, MechanicRow, type Price } from "../library/Mechanics";
import type { ProfileActionProps } from "../abilityProfiles";
import { actArt } from "../../rules/abilityList";
import { ECONOMY_RU } from "../../rules/acts";
import { useStore } from "../../state/store";
import "./powers.css";

export const distanceOK = (v:string, max:number) => /^\d+$/.test(v) && Number(v) <= max;
export const validDie = (v:string, die:number) => !v || (distanceOK(v, die) && Number(v) > 0);

export function NumberField({label, value, set, max}: {label:string; value:string; set:(v:string)=>void; max:number}) {
  return <label>{label}<NumericField inputMode="numeric" maxLength={5} value={value} onValueChange={set}
    aria-invalid={!!value && !distanceOK(value,max)}/></label>;
}

export function Activity({c, keys}: {c: Character; keys: string[]}) {
  const events = profile(c).events?.filter(e => keys.includes(e.key)) ?? [];
  if (!events.length) return null;
  return <Disclosure className="power-events">
    <DisclosureSummary>История эффектов · {events.length}</DisclosureSummary>
    <div className="game-group">{events.map((e,i) => {
      const art = "feature:" + e.key;
      const key = e.at + "/" + i;
      return fileForArt(art)
        ? <MechanicRow key={key} kind="effect" art={art} title={e.title} detail={e.detail} size={32}/>
        : <p key={key}>{e.title} · {e.detail}</p>;
    })}</div>
  </Disclosure>;
}

export function PowerForm({ c, sheet, card, onClose, onInfo, label, enabled, confirm, children, result, note, price }:
  ProfileActionProps & {
    label: ReactNode; price?:Price; enabled:boolean; confirm:() => void; children: ReactNode; result?: ReactNode; note?:string;
  }) {
  return <MechanicCard kind="ability" mode={result ? "result" : note && !enabled ? "blocked" : "apply"} open title={card.name} art={actArt(card,c,sheet)}
    subtitle={card.economy==="bonus"?"Бонусное действие":card.key==="eldritch-master"?"Обращение к покровителю":ECONOMY_RU[card.economy]} onClose={onClose}
    footer={result ? <ApplyButton onClick={onClose}>Готово</ApplyButton>
      : <ApplyButton disabled={!enabled} onClick={confirm} price={price}>{label}</ApplyButton>}>
    <div className="power-form">
      {result ? <SystemMessage as="strong" role="status">{result}</SystemMessage> : children}
      {note && !result && <span className="power-note">{note}</span>}
      <Button variant="ghost" onClick={()=>onInfo(card)}>Правило</Button>
    </div>
  </MechanicCard>;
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
