import { applyRollBonus } from "../state/adjustRoll";
import { useEffect, useMemo, useRef, useState } from "react";
import { IconArrowRight, IconInfoCircle } from "@tabler/icons-react";
import { useCurrent, useStore, type PhysicalPrompt, type RollResult, type RollRider } from "../state/store";
import { derive } from "../rules/derive";
import { Art } from "./Art";
import { prefersReducedMotion } from "./Dice";
import { RollOutcome } from "./library/Outcomes";
import { ApplyButton, MechanicCard, MechanicRow } from "./library/Mechanics";
import { usePress } from "./press";
import { AfterRollAbilities } from "./AfterRollAbilities";
import { SpellAfter } from "./tabs/SpellAfter";
import { ProfileResponses } from "./profiles";

function PhysicalEntry({ request }: { request: PhysicalPrompt }) {
  const [input, setInput] = useState("");
  const [error, setError] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const cancel = () => useStore.setState({physicalPrompt:null});
  function apply() {
    if (request !== useStore.getState().physicalPrompt) return;
    if (!/^-?\d+$/.test(input.trim()) || Number(input) < request.min || Number(input) > request.max) {
      setError(true);
      field.current?.focus();
      return;
    }
    cancel();
    request.submit(Number(input));
  }
  return <MechanicCard kind="roll" mode="edit" open title="Физический бросок" subtitle={request.label} onClose={cancel}
      footer={<><button type="button" className="secondary" onClick={cancel}>Отмена</button>
        <ApplyButton onClick={apply}>Подтвердить</ApplyButton></>}>
    <p>{request.formula}</p>
    <label>{request.face ? "Оставленная грань к20" : "Итог с модификаторами"} · {request.min}–{request.max}
      <input ref={field} type="text" inputMode={request.min < 0 ? "text" : "numeric"} value={input}
        aria-invalid={error} onChange={event => {setInput(event.target.value);setError(false);}}
        onKeyDown={event => { if(event.key==="Enter") { event.preventDefault(); apply(); } }} />
    </label>
    {error && <div role="alert" className="bad-box">Введите целое число от {request.min} до {request.max}.</div>}
  </MechanicCard>;
}

function Technique({ rider, picked, choose }: { rider:RollRider; picked:boolean; choose:()=>void }) {
  const press = usePress(() => rider.disabled ? rider.onInfo?.() : choose(), () => rider.onInfo?.());
  return <div className="roll-technique">
    <button type="button" aria-pressed={picked} className={"rider" + (picked ? " on" : "")} {...press}
      aria-disabled={rider.disabled} title={rider.reason}>
      {rider.art && <Art art={rider.art} size={36} />}{rider.label}
    </button>
    {rider.onInfo && <button type="button" className="ghost technique-help" aria-label={"Описание. " + rider.label}
      onClick={rider.onInfo}><IconInfoCircle size={17} aria-hidden /></button>}
  </div>;
}

function RiderChoices({riders,picked,select,onEdit,crit}: {riders:RollRider[]; crit?:boolean; picked:string[]; select:(ids:string[])=>void; onEdit:()=>void}) {
  function toggle(r:RollRider) {
    if (r.disabled) return;
    onEdit();
    if (picked.includes(r.id)) select(picked.filter(id=>id!==r.id));
    else select([...picked.filter(id=>!r.choice || riders.find(x=>x.id===id)?.choice!==r.choice),r.id]);
  }
  const choices=[...new Set(riders.filter(x=>!x.fullRow).map(x=>x.choice).filter(Boolean))];
  const terms = (r:RollRider) => {
    const parts = crit && r.criticalEffects ? r.criticalEffects : r.effects;
    return picked.includes(r.id) ? parts : parts?.map(p=>({...p, conditional:true}));
  };
  return <div className="riders" onChangeCapture={onEdit}>
    {choices.map(choice=><section key={choice}>
      <h3>{choice}</h3>
      <div className="roll-techniques">
        {riders.filter(r=>!r.fullRow && r.choice===choice).map(r=>
          <Technique key={r.id} rider={r} picked={picked.includes(r.id)} choose={()=>toggle(r)}/>)}
      </div>
    </section>)}
    {riders.filter(r=>!r.choice || r.fullRow).map(r=><div className="roll-rider" key={r.id}>
      {r.fullRow && r.choice && riders.find(item=>item.choice===r.choice)===r && <h3>{r.choice}</h3>}
      <MechanicRow kind="ability" className={"rider"+(picked.includes(r.id)?" on":"")} art={r.art??""} title={r.label}
        detail={r.reason ?? r.detail ?? r.sub} effects={terms(r)} size={32} price={r.price} muted={r.disabled} selected={picked.includes(r.id)}
        onTap={()=>toggle(r)} onInfo={r.onInfo} />
      {picked.includes(r.id) && r.control}
    </div>)}
  </div>;
}

function Result({r}: {r:RollResult}) {
  const c=useCurrent();
  const sheet=useMemo(()=>c?derive(c):null,[c]);
  const animate=useStore(s=>s.animateDice) && !prefersReducedMotion() && !!r.faces?.length;
  const [landed,setLanded]=useState(!animate);
  const [selection,select]=useState(r.picked ?? []);
  const [message,setMessage]=useState("");
  const closed=useRef(false);
  const title=r.label.replace(/^(Атака|Урон|Попадание|Заклинание):\s*/,"");
  const riders=r.riders?.filter(x=>!x.critOnly||r.crit);
  const picked = selection.filter(id => riders?.some(rider => rider.id === id && !rider.disabled));
  useEffect(() => {
    if (picked.length === selection.length) return;
    // Spending a superiority die on the attack can invalidate a pending on-hit maneuver.
    select(picked);
    setMessage("Выбранный приём стал недоступен. Проверьте оставшиеся варианты.");
  }, [picked, selection]);
  function finish(action?:()=>boolean|void) {
    if (closed.current || useStore.getState().lastRoll?.id!==r.id) return;
    closed.current=true;
    const before=useStore.getState().notice;
    if(action?.()===false) {
      closed.current=false;
      const now=useStore.getState().notice;
      setMessage(now && now!==before ? now.text : "Условия изменились. Проверьте выбор и остатки.");
      return;
    }
    // A callback can immediately replace the check with damage or the next ray.
    if (useStore.getState().lastRoll?.id===r.id) useStore.getState().clearRoll();
  }
  const dismiss=()=>finish(()=>r.onDismiss?.(r,picked));
  const bonus = (value:number,source:string,intent?: "apply" | "undo") => applyRollBonus(r.id, value, source, intent);
  return <MechanicCard kind="roll" mode="result" open className="roll" title={title} art={r.art} subtitle={r.subtitle ?? (r.followUp?"На попадание":"Результат")}
    onClose={dismiss} onInfo={r.onInfo} footer={r.followUp ?
      <>
        {!r.forcedHit && <ApplyButton intent="secondary" className="miss" disabled={!landed} onClick={()=>finish(r.onMiss)}>Промах</ApplyButton>}
        {!r.fumble && <ApplyButton className="hit" disabled={!landed} onClick={()=>finish(()=>r.followUp!.run(!!r.crit,picked))}>
          {r.crit?"Крит":"Попал"} <IconArrowRight size={17} aria-hidden /> {r.followUp.label}
        </ApplyButton>}
      </> : r.next ?
        <ApplyButton disabled={!landed} onClick={()=>finish(r.next!.run)}>{r.next.label}</ApplyButton> :
        <button className="secondary" disabled={!landed} onClick={dismiss}>Готово</button>}>
    <RollOutcome roll={r} animate={animate} landed={landed} land={()=>setLanded(true)}/>
    {landed && c && sheet && r.spellAfter && <SpellAfter c={c} sheet={sheet} roll={r}/>}
    {landed && c && sheet && <ProfileResponses c={c} sheet={sheet} roll={r} onBonus={bonus}/>}
    {landed && c && sheet && r.contextKind && <AfterRollAbilities c={c} sheet={sheet}
      purpose={r.purpose} dc={r.dc} ability={r.ability} face={r.face ?? r.faces?.find(f => !f.dropped)?.v} attackId={r.attackId}
      kind={r.contextKind} skillId={r.skillId} total={r.total} applied={r.applied} onBonus={bonus}/>}
    {landed && !r.fumble && riders?.length ? <RiderChoices crit={r.crit} riders={riders} picked={picked} select={select} onEdit={()=>setMessage("")}/> : null}
    {message && <div className="bad-box" role="alert">{message}</div>}
  </MechanicCard>;
}

export function RollDialog() {
  const current=useStore(s=>s.lastRoll);
  const request=useStore(s=>s.physicalPrompt);
  return <>
    {current && <Result key={current.id} r={current}/>}
    {request && <PhysicalEntry request={request}/>}
  </>;
}
