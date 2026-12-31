import { rollView } from "../ui/rollView";
import { HeroBalance } from "../ui/Cost";
import { NumericField } from "@garizs/dnd-ui/Fields";
import { Button } from "@garizs/dnd-ui/Button";
import { useState } from "react";
import { ApplyButton, MechanicCard, MechanicRow, type MechanicCardProps } from "@garizs/dnd-ui/Mechanics";
import { RollHistoryEntry, RollOutcome } from "@garizs/dnd-ui/Outcomes";
import { Balance, SlotChoice, SlotPrice } from "@garizs/dnd-ui/Cost";
import { Geometry } from "@garizs/dnd-ui/Geometry";
import { fire, point, rolls, third, weapons, monk } from "./cases";

export type Reading = Omit<MechanicCardProps,"open"|"onClose"|"mode">;
export type Inspect = (info:Reading) => void;
export const dagger:Reading={kind:"weapon",title:"Психический кинжал",art:"item:dagger",
  subtitle:"Кинжал · Лев",effects:weapons,detail:[{kind:"range",text:"Ближний бой, 5 фт"},{kind:"attack",bonus:6}],
  children:<p>Обычное попадание наносит 7–27 урона. В первой части уже учтена Ловкость.</p>};
export const fireball:Reading={kind:"spell",title:"Огненный шар",art:"spell:fireball",
  subtitle:"Воплощение · III",effects:fire,price:{kind:"all",prices:[{kind:"action",text:"Действие"},third]},
  detail:[{kind:"save",ability:"ЛОВ",dc:15,full:true},{kind:"area",text:"Сфера, радиус 20 фт"},{kind:"range",text:"150 фт"}],
  children:<><Geometry title="Сфера" type="sphere"><span>Радиус 20 фт</span><span>Дистанция 150 фт</span></Geometry>
    <p>Один бросок на область. При успешном спасброске цель получает половину урона.</p></>};
export const stun:Reading={kind:"ability",title:"Ошеломляющий удар",art:"feature:stunning-strike",
  subtitle:"При попадании",price:point,detail:[{kind:"save",ability:"ТЕЛ",dc:14,brief:true},"Ближний бой"],
  children:<p>При провале цель ошеломлена до конца вашего следующего хода.</p>};
export const flurry:Reading={kind:"ability",title:"Шквал ударов",art:"feature:flurry-of-blows",
  subtitle:"Бонусное действие",price:point,effects:[{type:"bludgeoning",times:2,formula:"1к6 + 3"}],
  detail:["Два безоружных удара"],children:<p>Одна ци на всю серию после действия «Атака».</p>};
export function ReadingCard({info,close}:{info?:Reading;close:()=>void}) {
  if(!info) return null;
  return <MechanicCard {...info} open mode={info.reason?"blocked":"read"} onClose={close}
    footer={<Button variant="secondary" onClick={close}>Вернуться</Button>}/>;
}

export function OutcomeExample({id,close,read,whenHit}:{
  id:string;close:()=>void;read:Inspect;whenHit?:(used:boolean)=>void;
}) {
  const [key,set]=useState(id==="nested" ? "hit" : id);
  const [selected,pick]=useState(id==="nested");
  const r=rolls[key];
  const attack=r.contextKind==="attack";
  const title=key==="advantage"?"Преимущество":key==="disadvantage"?"Помеха":r.label;
  return <MechanicCard open mode="result" kind="roll" art={r.art} className="roll" title={title}
    onClose={close} subtitle={r.subtitle || (r.crit ? "Критический урон" : "Результат")}
    footer={attack ? <>
      <ApplyButton intent="secondary" onClick={close}>Промах</ApplyButton>
      {!r.fumble && <ApplyButton onClick={()=>{whenHit?.(selected);set(r.crit?"doubled":"mixed");}}>
        {r.crit?"Крит":"Попал"} → Урон
      </ApplyButton>}
    </>:<Button variant="secondary" onClick={close}>Готово</Button>}>
    <RollOutcome roll={rollView(r)} animate={false} landed land={()=>{}}/>
    {attack && !r.fumble && <div className="riders"><MechanicRow kind="ability" art="feature:stunning-strike"
      title="Ошеломляющий удар" selected={selected} onTap={()=>pick(!selected)} onInfo={()=>read(stun)} price={point}/></div>}
    {!attack && selected && <p>Оглушение · ци <Balance left={3} max={5} delta={-1}/>. Цель совершает спасбросок.</p>}
  </MechanicCard>;
}

export function Payment() {
  const [source,select]=useState(0);
  const [balances,set]=useState([2,1,1]);
  const [last,show]=useState<number>();
  const [open,edit]=useState(false);
  const slots=[{level:2,source:"spell" as const,max:3,left:balances[0]},
    {level:2,source:"pact" as const,max:2,left:balances[1]},
    {level:2,source:"spell" as const,max:1,created:true,left:balances[2]}];
  const snapshot=slots[source];
  const result={...rolls.healing,subtitle:"Бард · II"+(last===1?" · Договор":last===2?" · Созданная":"")};
  return <>
    <div className="demo-stack">{slots.map((s,i)=><SlotPrice slot={s} key={i} mode="stock"/>)}</div>
    <div className="game-group"><MechanicRow kind="spell" art="spell:healing-word" title="Лечащее слово"
      effects={[{kind:"heal",formula:"2к4 + 4"}]} detail={{kind:"range",text:"60 фт"}}
      price={{kind:"bonus",text:"Бонус"}} onTap={()=>edit(true)}/></div>
    {last!==undefined && <div className="list dice-history"><RollHistoryEntry roll={result}/></div>}
    <MechanicCard kind="spell" mode="choose" open={open} title="Лечащее слово" art="spell:healing-word"
      effects={[{kind:"heal",formula:"2к4 + 4"}]} source="Бард · Харизма" onClose={()=>edit(false)}
      footer={<ApplyButton reason={!balances[source]?"В этом запасе нет ячеек":undefined}
        onClick={()=>{if(balances[source]>0){set(bs=>bs.map((v,i)=>i===source?v-1:v));show(source);edit(false);}}}>
        Наложить и бросить 2к4
      </ApplyButton>}>
      <h3>Чем оплатить</h3>
      <div className="demo-stack">{slots.map((s,i)=>
        <SlotChoice key={i} slot={s} selected={source===i} announce="capacity" onSelect={()=>select(i)}/>)}</div>
      <p><SlotPrice slot={snapshot} mode="preview"/></p>
    </MechanicCard>
  </>;
}

export function CardExample({id,read,outcome,onUse}:{id:string;read:Inspect;outcome:(id:string)=>void;onUse?:()=>void}) {
  const [open,show]=useState(false);
  const [tier,choose]=useState(1);
  const [value,enter]=useState("");
  const [invalid,error]=useState(false);
  const [paid,pay]=useState(false);
  const close=()=>{show(false);enter("");error(false);choose(1);};
  const blocked=id==="blocked",stale=id==="stale",physical=id==="edit",select=id==="choose";
  const data:Reading=physical ? {title:"Физический бросок",subtitle:"Психический кинжал",kind:"roll",effects:weapons} :
    select ? {kind:"spell",title:"Волшебная стрела",art:"spell:magic-missile",subtitle:"Воплощение",
      price:{kind:"slot",level:tier},effects:[{formula:"1к4 + 1",type:"force",times:tier+2}],
      detail:["Одна общая кость","Автопопадание"]} :
    blocked || id==="confirm" ? {...flurry,reason:blocked?"Сначала совершите действие «Атака».":undefined} :
    id==="read"?dagger:fireball;
  const submit=()=>{
    if(physical && (!/^\d+$/.test(value) || +value<7 || +value>27)){error(true); return;}
    if(paid||stale||blocked||canRead)return;
    onUse?.();
    if(id==="apply"){pay(true);close();outcome("area");return;}
    pay(true);show(false);
  };
  const canRead = id==="read";
  const mode=physical?"edit":blocked || stale?"blocked":canRead?"read":select?"choose":"apply";
  return <>
    <MechanicRow kind={data.kind} title={String(data.title)} art={data.art ?? ""} effects={data.effects}
      onTap={paid?undefined:()=>show(true)} onInfo={()=>read(data)} price={data.price} reason={data.reason}
      detail={paid ? {kind:"positive",text:"Подтверждено"}:undefined}/>
    {paid ? <div role="status" className="demo-stack">
      {physical ? <RollHistoryEntry roll={{...rolls.manual,total:Number(value)}}/> :
        id==="apply" ? <><SlotPrice slot={{level:3,source:"spell",left:1,max:2}} mode="stock"/><RollHistoryEntry roll={rolls.area}/></> :
        select ? <><SlotPrice slot={{level:tier,source:"spell"}} mode="cost"/> · {tier+2} стрелы</> :
        <><b>Два удара</b><HeroBalance {...monk} left={3} max={5} id="ki" delta={-1}/></>}
    </div> : <Button type="button" variant="secondary" data-open-card onClick={()=>show(true)}>Открыть карточку</Button>}
    <MechanicCard {...data} open={open} onClose={close} mode={mode}
      footer={canRead || blocked ? <Button type="button" variant="secondary" onClick={close}>Вернуться</Button> :
        <><Button type="button" variant="secondary" onClick={close}>Отмена</Button>
        <ApplyButton disabled={stale||paid} onClick={submit}>
          {physical ? "Подтвердить" : select ? "Наложить и бросить 1к4" : id==="confirm" ? "Начать Шквал" : "Наложить и бросить 8к6"}
        </ApplyButton></>}>
      {data.children}
      {select && <div className="demo-stack">{[1,2].map(level=>
        <SlotChoice key={level} selected={level===tier} onSelect={()=>choose(level)}
          slot={{source:"spell",level,left:level===1?3:2,max:level===1?4:3}}/>)}</div>}
      {stale && <div role="alert" className="bad-box">Выбранная ячейка III уже занята. Закройте карточку и проверьте запас.</div>}
      {physical && <label>Итог с модификаторами · 7–27
        <NumericField type="text" value={value} inputMode="numeric" aria-invalid={invalid}
          onChange={e=>{enter(e.target.value);error(false);}}/>
        {invalid && <span role="alert" className="bad-box">Введите целое число от 7 до 27.</span>}
      </label>}
    </MechanicCard>
  </>;
}
