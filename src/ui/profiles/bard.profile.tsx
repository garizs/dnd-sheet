import { useContext, useState } from "react";
import type { AbilityProfile, ProfileActionProps } from "../abilityProfiles";
import { BARD, INFECTIOUS, availableResourceSlots, type ResourceSlot } from "../../rules/resources";
import { BardAction } from "../BardActions";
import { BATTLE_MAGIC, CREATION, MANTLE, WORDS, WHISPERS, FLOURISH, bardAction, mantleHp, creationSize,
  inspirationDie, canUseCreation } from "../../rules/profiles/bard";
import { getLevel, profile, profileEvent } from "../../rules/profiles/powers";
import { economyReason } from "../../rules/turn";
import { effectTime } from "../../rules/vitals";
import { rollDie } from "../../rules/dice";
import { useStore, type RollResult } from "../../state/store";
import { personalAttack } from "../tabs/useWeaponAttack";
import { WeaponShoot } from "../attackProfiles";
import { ApplyButton, Facts, MechanicRow, MechanicSummary } from "../library/Mechanics";
import { Balance, SlotPrice } from "../Cost";
import { Activity, distanceOK, NumberField, PowerForm, TargetField, usePowerChange, validDie } from "./powers";

const emptyTarget = () => ({name:"",range:"",see:false,move:false});
const sizeNames = ["Средний или меньше","Большой","Огромный"];
export function BardAfterSpell({ c,sheet,roll }:Pick<ProfileActionProps,"c"|"sheet">&{roll:RollResult}) {
  const shoot=useContext(WeaponShoot) ?? personalAttack(c,sheet).shoot;
  if (roll.spellAfter?.classId!=="bard" || !profile(c).battleMagic || roll.followUp ||
      economyReason(c,"bonus") || c.pendingSpell || c.pendingAttack) return null;
  return <div className="power-list">{sheet.attacks.filter(a=>a.uid!=="unarmed").map(a=>
    <MechanicRow key={a.uid} kind="ability" art={"feature:"+BATTLE_MAGIC} title={"Боевая магия · "+a.name}
      price={{kind:"bonus",text:""}} onTap={()=>{
      const store = useStore.getState();
      if (store.lastRoll?.id!==roll.id || store.chars[c.id]!==c) return;
      store.clearRoll();
      shoot(a,"bonus");
    }}/>)}</div>;
}

function Action(props:ProfileActionProps) {
  const { c, sheet, card } = props;
  const [targets,setTargets] = useState([emptyTarget()]);
  const [face,setFace] = useState("");
  const [size,setSize] = useState(0);
  const [gold,setGold] = useState("");
  const [payment,setPayment] = useState<ResourceSlot>();
  const {result,error,apply} = usePowerChange(c);
  const level = getLevel(c,"bard");
  const die = inspirationDie(sheet);
  const max = Math.max(1,sheet.mods.cha);
  const create = card.key === CREATION;
  const words = card.key === WORDS;
  const slots = availableResourceSlots(c,sheet,2);
  const paid = create && (!!c.used[CREATION] || card.id.endsWith("#1"));
  const current = profile(c).creation;
  const price = paid && payment ? slots.find(s => payment.level===s.level && payment.source===s.source &&
    payment.created===s.created && payment.left===s.left) : undefined;
  const setTarget = (index:number, patch:Partial<ReturnType<typeof emptyTarget>>) =>
    setTargets(targets.map((t,i)=>i===index ? {...t,...patch} : t));
  const first = targets[0];
  const group = targets.map(t=>({...t,name:t.name.trim(),distance:Number(t.range)}));
  const own = group.find(t=>t.name.toLowerCase()===c.name.trim().toLowerCase());
  const range = create ? 10 : 60;
  const exists = current && current.expires > (c.vitals?.elapsed ?? 0);
  const errors = economyReason(c,create ? "action" : "bonus") ||
    (!create && !sheet.resources.some(r=>r.id===BARD && r.used<r.max) && "Нет вдохновения барда") ||
    (targets.some(t=>t.range && !distanceOK(t.range,range)) && "До " + range + " фт") ||
    (new Set(group.filter(t=>t.name).map(t=>t.name.toLowerCase())).size < group.filter(t=>t.name).length && "Выбрана одна и та же цель") ||
    (create && gold && !canUseCreation(level,size,Number(gold)) && (level < 14 ? "Предел · " + level*20 + " зм" : "Проверьте цену")) ||
    (!create && !words && own?.move && economyReason(c,"reaction")) || (paid && !slots.length && "Нет ячейки II или выше") ||
    (paid && payment && !price && "Остаток изменился. Выберите ячейку снова.");
  const enabled = !errors && targets.every(t=>t.name.trim() && t.see && distanceOK(t.range,range)) &&
    (create ? /^\d+$/.test(gold) && (!paid || !!price) : !words || validDie(face,die));
  const confirm = () => enabled && apply(card.name,x=>bardAction(x,sheet,create ?
    {key:CREATION,name:first.name,distance:Number(first.range),cost:Number(gold),size,support:first.see,slot:price} :
    words ? {key:WORDS,name:first.name,distance:Number(first.range),face:Number(face)||rollDie(die),see:first.see} :
    {key:MANTLE,targets:group}));
  const title = create ? "Создать" : words ? "Вычесть " + (face || "к"+die) : "Вдохновить · " + group.length;
  return <PowerForm {...props} result={result} note={error || errors || undefined}
    enabled={!!enabled} confirm={confirm} label={title}
    price={paid ? (price ? {kind:"slot",source:price.source==="pact"?"pact":"ordinary",created:price.created,level:price.level,compact:false} :
      {kind:"slot",level:2,minimum:true}) : {kind:"resource",c,sheet,id:create ? CREATION : BARD}}>
    {words ? <Facts items={["Следующий спасбросок до начала вашего хода", {kind:"die",die,text:"−к"+die}]}/> : create ?
      <span>Максимальный размер · {["Средний","Большой","Огромный"][creationSize(level)]}
        {level<14 && " · до "+(20*level)+" зм"} · {sheet.prof.value} ч</span> :
      <MechanicSummary effects={[{kind:"temp",formula:String(mantleHp(level))}]} detail={[{kind:"target",text:"До "+max+" целей"},{kind:"range",text:"60 фт"}]}/>}
    {targets.map((t,i)=><div className="power-form" key={i}>
      <div className="power-part">
        <TargetField label={create ? "Немагический предмет" : words ? "Цель" : "Цель "+(i+1)} value={t.name} set={name=>setTarget(i,{name})}/>
        <NumberField label="Расстояние, фт" value={t.range} max={range} set={range=>setTarget(i,{range})}/>
      </div>
      <label><input type="checkbox" checked={t.see} onChange={e=>setTarget(i,{see:e.target.checked})}/>
        {create ? "Свободное место с подходящей опорой" : words ? "Я вижу цель" : "Мы видим друг друга"}</label>
      {!create && !words && <>
        <label><input type="checkbox" checked={t.move} onChange={e=>setTarget(i,{move:e.target.checked})}/>
          По выбору цели · её реакция на движение до скорости без провоцирования</label>
        {targets.length>1 && <button className="ghost" onClick={()=>setTargets(targets.filter((_,j)=>j!==i))}>Убрать цель {i+1}</button>}
      </>}
    </div>)}
    {words ? <NumberField label={"Грань к"+die+", если бросили сами"} max={die} value={face} set={setFace}/> : create ? <>
      <div className="power-part">
        <NumberField label="Цена, зм" max={level<14?level*20:99999} value={gold} set={setGold}/>
        <label>Размер<select value={size} onChange={e=>setSize(Number(e.target.value))}>
          {sizeNames.map((s,i)=><option key={s} disabled={i>creationSize(level)} value={i}>{s}</option>)}
        </select></label>
      </div>
      {exists && <span>Предыдущий предмет «{current.name}» исчезнет.</span>}
      {paid && <>
        <b>Повтор · выберите ячейку II или выше</b>
        {slots.map(s=><ApplyButton key={s.source+s.level+!!s.created} intent="secondary" aria-pressed={s===price} onClick={()=>setPayment(s)}>
          <SlotPrice slot={s} mode="choice"/>
        </ApplyButton>)}
      </>}
    </> : <>
      <ApplyButton intent="secondary" disabled={group.length>=max} onClick={()=>setTargets([...targets,emptyTarget()])}>
        Добавить цель · <Balance left={group.length} max={max}/></ApplyButton>
      {own && !!c.hp.temp && <span>Ваши временные хиты заменятся · <Balance left={c.hp.temp} delta={mantleHp(level)-c.hp.temp}/></span>}
    </>}
  </PowerForm>;
}

const keys = [WORDS,MANTLE,CREATION,WHISPERS,FLOURISH+"#1",BATTLE_MAGIC];
export const Section: NonNullable<AbilityProfile["Section"]> = ({ c, group }) => {
  if (group !== "features" && group !== "other") return null;
  const p = profile(c);
  const gift = p.creation;
  const left = gift && gift.expires - (c.vitals?.elapsed ?? 0);
  if (!p.unsettled && !p.flourish && !(left && left>0) && !p.events?.some(e=>keys.includes(e.key))) return null;
  return <div className="power-list">
    {p.unsettled && <>
      <MechanicRow kind="effect" art={"feature:"+WORDS} size={28} title={p.unsettled.target}
        detail={"−"+p.unsettled.face+" к следующему спасброску"}/>
      <ApplyButton intent="secondary" onClick={()=>useStore.getState().update(c.id,x=>{
        if (x.profiles?.powers?.unsettled) {
          profileEvent(x,WORDS,"Тревожащие слова",x.profiles.powers.unsettled.target+" · штраф применён");
          delete x.profiles.powers.unsettled;
        }
      },"Тревожащие слова · спасбросок сделан")}>Спасбросок сделан · снять штраф</ApplyButton>
    </>}
    {gift && left!=null && left>0 && <MechanicRow kind="item" art={"feature:"+CREATION+"#0"} size={30}
      title={gift.name} price={{kind:"money",text:gift.cost+" зм"}} detail={{kind:"duration",text:effectTime(left)}}/>}
    {!!p.flourish && <MechanicRow kind="effect" art={"feature:"+FLOURISH+"#1"} size={28}
      title={"КД +"+p.flourish} detail="До начала вашего следующего хода"/>}
    <Activity c={c} keys={keys}/>
  </div>;
};

export default {
  classId:"bard",
  handles:card=>[WORDS,CREATION,MANTLE,INFECTIOUS].includes(card.key),
  Action: props=>props.card.key===INFECTIOUS ? <BardAction {...props}/> : <Action {...props}/>,
  Section,
  price(card,c) {
    if (card.key===CREATION && (c.used[CREATION] || card.id.endsWith("#1"))) return {kind:"slot",level:2,minimum:true};
  },
  reason(card,c,sheet) {
    if (card.key === INFECTIOUS && !c.resourceEffects?.granted?.some(g=>g.expires>(c.vitals?.elapsed??0)))
      return "Сначала передайте кость союзнику";
    if (card.key !== CREATION) return;
    if (!card.id.endsWith("#1") && !c.used[CREATION]) return economyReason(c,"action");
    return economyReason(c,"action") || (!availableResourceSlots(c,sheet,2).length ? "Нет ячейки II или выше" : null);
  }
} satisfies AbilityProfile;
