import { rollView } from "./rollView";
import { SystemSymbol } from "@garizs/dnd-ui/SystemSymbol";
import { SystemMessage } from "@garizs/dnd-ui/Notice";
import { NumericField } from "@garizs/dnd-ui/Fields";
import { Button } from "@garizs/dnd-ui/Button";
import { useEffect, useRef, useState } from "react";
import { useStore, type PhysicalPrompt, type RollResult, type RollRider } from "../state/store";
import { ChoiceTile } from "@garizs/dnd-ui/ChoiceTile";
import { prefersReducedMotion } from "@garizs/dnd-ui/RolledDice";
import { RollOutcome } from "@garizs/dnd-ui/Outcomes";
import { ApplyButton, ConfirmButtons, MechanicCard, MechanicRow } from "@garizs/dnd-ui/Mechanics";
import { OwnDice } from "./OwnDice";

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
  return <MechanicCard kind="roll" mode="edit" open title="Физический бросок" art={request.art} effects={request.effects}
      detail={request.face ? {kind:"die",die:20,text:request.formula} : undefined} subtitle={request.label} onClose={cancel}
      footer={<ConfirmButtons onCancel={cancel} onConfirm={apply}>Подтвердить</ConfirmButtons>}>
    {!request.face && !request.effects?.length && <p>{request.formula}</p>}
    <NumericField ref={field} type="text" inputMode={request.min < 0 ? "text" : "numeric"} value={input}
      label={(request.ask ?? (request.face ? "Оставленная грань к20" : "Итог с модификаторами")) + " · " + request.min + "–" + request.max}
      error={error ? "Введите целое число от " + request.min + " до " + request.max + "." : null}
      onValueChange={value => {setInput(value);setError(false);}}
      onKeyDown={event => { if(event.key==="Enter") { event.preventDefault(); apply(); } }} />
  </MechanicCard>;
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
          <ChoiceTile key={r.id} title={r.label} art={r.art} selected={picked.includes(r.id)}
            reason={r.reason} disabled={r.disabled} onTap={()=>toggle(r)} onInfo={r.onInfo}/>)}
      </div>
    </section>)}
    {riders.filter(r=>!r.choice || r.fullRow).map(r=><div className="roll-rider" key={r.id}>
      {r.fullRow && r.choice && riders.find(item=>item.choice===r.choice)===r && <h3>{r.choice}</h3>}
      <MechanicRow kind="ability" className={"rider"+(picked.includes(r.id)?" on":"")} art={r.art??""} title={r.label}
        detail={r.detail ?? r.sub} reason={r.reason} effects={terms(r)} size={32} price={r.price} muted={r.disabled} selected={picked.includes(r.id)}
        onTap={()=>toggle(r)} onInfo={r.onInfo} />
      {picked.includes(r.id) && r.control}
    </div>)}
  </div>;
}

function Result({r}: {r:RollResult}) {
  const animate=useStore(s=>s.animateDice) && !prefersReducedMotion() && !!r.faces?.length && !rollView(r).physical;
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
  // Hit points given by an ability of the hero never miss.
  const given = r.effectKind==="heal" || r.effectKind==="temp";
  return <MechanicCard kind="roll" mode="result" open className="roll" title={title} art={r.art} subtitle={r.subtitle ?? (r.followUp&&!given?"На попадание":"Результат")}
    onClose={dismiss} onInfo={r.onInfo} footer={r.followUp && given ?
      <>
        <ApplyButton intent="secondary" disabled={!landed} onClick={dismiss}>Готово</ApplyButton>
        <ApplyButton disabled={!landed} onClick={()=>finish(()=>r.followUp!.run(false,picked))}>{r.followUp.label}</ApplyButton>
      </> : r.followUp ?
      <>
        {!r.forcedHit && <ApplyButton intent="secondary" className="miss" disabled={!landed} onClick={()=>finish(r.onMiss)}>Промах</ApplyButton>}
        {!r.fumble && <ApplyButton className="hit" disabled={!landed} onClick={()=>finish(()=>r.followUp!.run(!!r.crit,picked))}>
          {r.crit?"Крит":"Попал"} <SystemSymbol id="system:arrow-right" size={17}/> {r.followUp.label}
        </ApplyButton>}
      </> : r.next ?
        <ApplyButton disabled={!landed} onClick={()=>finish(r.next!.run)}>{r.next.label}</ApplyButton> :
        <Button variant="secondary" disabled={!landed} onClick={dismiss}>Готово</Button>}>
    <RollOutcome roll={rollView(r)} animate={animate} landed={landed} land={()=>setLanded(true)}/>
    {landed && !r.fumble && riders?.length ? <RiderChoices crit={r.crit} riders={riders} picked={picked} select={select} onEdit={()=>setMessage("")}/> : null}
    {message && <SystemMessage className="bad-box" role="alert">{message}</SystemMessage>}
  </MechanicCard>;
}

export function RollDialog() {
  const current=useStore(s=>s.lastRoll);
  const request=useStore(s=>s.physicalPrompt);
  return <>
    {current && <Result key={current.id} r={current}/>}
    {request && (request.plan ? <OwnDice request={request} plan={request.plan}/>
      : <PhysicalEntry key={request.label + (request.ask ?? "")} request={request}/>)}
  </>;
}
