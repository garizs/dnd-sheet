import { applyRollBonus } from "../state/adjustRoll";
import { useEffect, useMemo, useRef, useState } from "react";
import { IconArrowRight, IconInfoCircle } from "@tabler/icons-react";
import { useCurrent, useStore, type PhysicalPrompt, type RollResult, type RollRider } from "../state/store";
import { derive } from "../rules/derive";
import { formatMod } from "../rules/dice";
import { Art } from "./Art";
import { DiceRow, prefersReducedMotion } from "./Dice";
import { Sheet } from "./common";
import { DamageBreakdown, damageId, damageLabel } from "./DamageType";
import { GameRow } from "./GameRow";
import { usePress } from "./press";
import { AfterRollAbilities } from "./AfterRollAbilities";
import { SpellAfter } from "./tabs/SpellAfter";
import { ProfileResponses } from "./profiles";
import "./RollDialog.css";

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
  return <Sheet open title="Физический бросок" subtitle={request.label} onClose={cancel}
      footer={<><button type="button" className="secondary" onClick={cancel}>Отмена</button>
        <button type="button" className="primary" onClick={apply}>Подтвердить</button></>}>
    <p>{request.formula}</p>
    <label>{request.face ? "Оставленная грань к20" : "Итог с модификаторами"} · {request.min}–{request.max}
      <input ref={field} type="text" inputMode={request.min < 0 ? "text" : "numeric"} value={input}
        aria-invalid={error} onChange={event => {setInput(event.target.value);setError(false);}}
        onKeyDown={event => { if(event.key==="Enter") { event.preventDefault(); apply(); } }} />
    </label>
    {error && <div role="alert" className="bad-box">Введите целое число от {request.min} до {request.max}.</div>}
  </Sheet>;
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

function RiderChoices({riders,picked,select,onEdit}: {riders:RollRider[]; picked:string[]; select:(ids:string[])=>void; onEdit:()=>void}) {
  function toggle(r:RollRider) {
    if (r.disabled) return;
    onEdit();
    if (picked.includes(r.id)) select(picked.filter(id=>id!==r.id));
    else select([...picked.filter(id=>!r.choice || riders.find(x=>x.id===id)?.choice!==r.choice),r.id]);
  }
  const choices=[...new Set(riders.filter(x=>!x.fullRow).map(x=>x.choice).filter(Boolean))];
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
      <GameRow className={"rider"+(picked.includes(r.id)?" on":"")} art={r.art??""} title={r.label}
        detail={r.reason ?? r.sub} size={32} price={r.price} muted={r.disabled} selected={picked.includes(r.id)}
        onTap={()=>toggle(r)} onInfo={r.onInfo} />
      {picked.includes(r.id) && r.control}
    </div>)}
  </div>;
}

function RollBody({roll, animate, landed, land}: {
  roll:RollResult; animate:boolean; landed:boolean; land:()=>void;
}) {
  const {faces,damageType,parts,total,groups} = roll;
  const isCheck=!!roll.contextKind || !!roll.followUp || !!parts[0]?.label.startsWith("к20");
  const attack=!!roll.followUp || roll.contextKind==="attack";
  const physical=roll.dice.startsWith("Физический");
  const hasMany=(faces?.length ?? 0)>2;
  const faceTotal=faces?.reduce((sum,f)=>f.dropped ? sum : sum+(f.negative ? -f.v : f.v),0);
  const bonus=isCheck && typeof parts[0]?.value==="number" ? total-parts[0].value :
    faces?.length && faceTotal!==undefined && faceTotal!==total ? total-faceTotal : null;
  const tones=groups?.flatMap(group=>Array<string | undefined>(group.count).fill(group.type ?? damageId(group.label)));
  // The dialog already announces the name. The live region only announces the final values.
  const resultText=["Итог " + total + (damageType ? " · " + damageLabel(damageType) : ""),
    ...groups?.map(g=>(g.type ? damageLabel(g.type) : g.label) + " " + g.total) ?? [], roll.verdict].filter(Boolean).join(". ");
  return <div className="box">
    <div className={"result-board"+(hasMany?" many":"")} aria-hidden="true">
      {!!faces?.length && <DiceRow faces={faces} animate={animate} tones={tones} defaultType={damageType}
        crit={attack && roll.crit} fumble={attack && roll.fumble} onLanded={land} />}
      {!faces?.length && <span className="result-formula">{physical && isCheck ? parts[0]?.value : roll.dice}</span>}
      {bonus!==null && <b className="result-bonus">{formatMod(bonus)}</b>}
      <div className="result-sum"><span>=</span><b className={"total" + (landed ? "" : " counting")}>{landed ? total : "…"}</b></div>
    </div>
    <div role="status" aria-atomic="true" className="sr-only">{landed && resultText}</div>
    {landed && <>
      {attack && roll.crit && <div className="roll-critical">Критическое попадание</div>}
      {attack && roll.fumble && <div className="roll-fumble">Естественная 1 · промах</div>}
      {physical && isCheck && <div className="faint">{roll.dice}</div>}
      {isCheck ? <div className="roll-components">
        {parts.slice(1).map((p,i)=><span key={i}>{p.label} <b>{typeof p.value==="number"?formatMod(p.value):p.value}</b></span>)}
      </div> : <DamageBreakdown roll={roll} />}
      {roll.verdict && <div className="roll-verdict">{roll.verdict}</div>}
      {roll.note && <div className="roll-note">{roll.note}</div>}
      {(!isCheck || (faces?.length ?? 0)>1) && !physical && <details className="result-details">
        <summary>Разбор броска</summary><div>{roll.dice}</div>
        {!groups && parts.map((p,i)=><div className="result-detail" key={i}><span>{p.label}</span><b>{p.value}</b></div>)}
      </details>}
    </>}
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
  return <Sheet open className="roll" title={title} art={r.art} subtitle={r.subtitle ?? (r.followUp?"На попадание":"Результат")}
    onClose={dismiss} onInfo={r.onInfo} footer={r.followUp ?
      <>
        {!r.forcedHit && <button className="secondary miss" disabled={!landed} onClick={()=>finish(r.onMiss)}>Промах</button>}
        {!r.fumble && <button className="primary hit" disabled={!landed} onClick={()=>finish(()=>r.followUp!.run(!!r.crit,picked))}>
          {r.crit?"Крит":"Попал"} <IconArrowRight size={17} aria-hidden /> {r.followUp.label}
        </button>}
      </> : r.next ?
        <button className="primary" disabled={!landed} onClick={()=>finish(r.next!.run)}>{r.next.label}</button> :
        <button className="secondary" disabled={!landed} onClick={dismiss}>Готово</button>}>
    <RollBody roll={r} animate={animate} landed={landed} land={()=>setLanded(true)}/>
    {landed && c && sheet && r.spellAfter && <SpellAfter c={c} sheet={sheet} roll={r}/>}
    {landed && c && sheet && <ProfileResponses c={c} sheet={sheet} roll={r} onBonus={bonus}/>}
    {landed && c && sheet && r.contextKind && <AfterRollAbilities c={c} sheet={sheet}
      purpose={r.purpose} dc={r.dc} ability={r.ability} face={r.face ?? r.faces?.find(f => !f.dropped)?.v} attackId={r.attackId}
      kind={r.contextKind} skillId={r.skillId} total={r.total} applied={r.applied} onBonus={bonus}/>}
    {landed && !r.fumble && riders?.length ? <RiderChoices riders={riders} picked={picked} select={select} onEdit={()=>setMessage("")}/> : null}
    {message && <div className="bad-box" role="alert">{message}</div>}
  </Sheet>;
}

export function RollDialog() {
  const current=useStore(s=>s.lastRoll);
  const request=useStore(s=>s.physicalPrompt);
  return <>
    {current && <Result key={current.id} r={current}/>}
    {request && <PhysicalEntry request={request}/>}
  </>;
}
