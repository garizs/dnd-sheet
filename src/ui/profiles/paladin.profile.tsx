import { Disclosure, DisclosureSummary } from "../library/Disclosure";
import { SystemMessage } from "../library/Notice";
import { CheckboxField, NumericField, SelectField, TextField } from "../library/Fields";
import { Button } from "../library/Button";
import { useState } from "react";
import { actsFor, catalogFor } from "../../data/personal";
import { actCards } from "../../rules/acts";
import { actArt } from "../../rules/abilityList";
import { positiveAmount, recordHit } from "../../rules/combat";
import { ROOTS, SACRED, VOW, INSPIRE, NIMBUS, GUIDE, SOUL, DEFENSE, UNDYING, profile } from "../../rules/profiles/paladin";
import { available, classDC, cost, DUPLICATE, GUARD, HANDS, handsQuote, oathCards,
  paladinReason, REDIRECT, RETALIATE, SENSE, TURN } from "../../rules/profiles/paladinActions";
import { activeEffects, endSpellEffect, healCharacter, markFeatureConcentration, markFeatureEffect,
  setManualCondition } from "../../rules/vitals";
import type { AbilityProfile, ProfileActionProps } from "../abilityProfiles";
import { abilityReason, abilityPrice, useActInfo } from "../AbilityInfo";
import { ApplyButton, Facts, MechanicCard, MechanicRow, MechanicSummary, SaveDC, weaponEffects, type FactList } from "../library/Mechanics";
import { SlotChoice } from "../Cost";
import { itemArt } from "../Art";
import { applyCard } from "../Acts";
import { concentrationCheck } from "../VitalsEditor";
import { repeatPayments, repeatUse } from "../../rules/resources";
import { useStore } from "../../state/store";
import { change, confirm, type Hero } from "./paladinActions";

export function PaladinChannel({c,sheet,onClose}: Hero & {onClose:()=>void}) {
  const [choice,setChoice] = useState<string>();
  const info = useActInfo(c,sheet);
  const cards = oathCards(c,sheet);
  const card = cards.find(k => k.id === choice);
  if (!cards.length) return null;
  return <>
    <h3>Клятва паладина</h3>
    {cards.map(k => {
      const why = abilityReason(k,c,sheet);
      return <MechanicRow kind="ability" key={k.id} art={actArt(k,c,sheet)} title={k.name} reason={why}
        detail={paladinFacts(k,sheet)} price={abilityPrice(k,c,sheet)}
        onTap={()=>setChoice(k.id)} onInfo={()=>info.showInfo(k)}/>;
    })}
    {card && <Action c={c} sheet={sheet} card={card} onClose={()=>setChoice(undefined)}
      onDone={onClose} onInfo={info.showInfo}/>}
    {info.dialog}
  </>;
}

type Props = ProfileActionProps & {onDone?:()=>void};
function Hands({c,sheet,card,onClose,onInfo,onDone}: Props) {
  const [target,setTarget] = useState("self");
  const [mode,setMode] = useState(card.id.endsWith("#1") ? "cure" : "heal");
  const [text,setText] = useState("");
  const [name,setName] = useState("");
  const [chosen,setChosen] = useState<string[]>([]);
  const [other,setOther] = useState("");
  const self = target === "self";
  const heal = mode === "heal";
  const left = available(sheet,HANDS);
  const hp = c.vitals?.form?.current ?? c.hp.current;
  const max = c.vitals?.form?.max ?? sheet.hpMax.value;
  const quote = handsQuote(left,text,self ? max-hp : undefined, heal ? undefined : chosen);
  const reason = abilityReason(card,c,sheet) || (target === "invalid" ? "Нежить и конструкты не получают лечение" :
    !self && !name.trim() ? "Назовите существо в пределах касания" : quote.reason);
  function reset() { setChosen([]); setOther(""); setText(""); }
  const submit = () => {
    if (reason) return;
    const recipient = self ? c.name : name.trim();
    const result = heal ? "+" + quote.n + " хитов" : "устранено · " + chosen.join(", ");
    const text = "Наложение рук · " + recipient + " · " + result + " · осталось " + quote.after;
    const variant = actCards(c,sheet,actsFor(c)).find(k=>k.id===HANDS+(heal?"#0":"#1"));
    if (variant && confirm({c,sheet},variant,text,x=>{
      if (self && heal) healCharacter(x,sheet,quote.n);
      if (self && chosen.includes("Яд") && !heal) setManualCondition(x,"poisoned",false);
    },quote.n)) (onDone ?? onClose)();
  };
  const options = ["Болезнь","Яд",...chosen.filter(v=>v!=="Болезнь" && v!=="Яд")];
  return <MechanicCard kind="ability" mode={abilityReason(card,c,sheet) ? "blocked" : "apply"} open className="pal-form"
    title="Наложение рук" art={actArt(card,c,sheet)} price={{kind:"stock",left,max:cost(card)?.max,id:HANDS,c,sheet}}
    detail={[{kind:"price",price:{kind:"action",text:"Действие"}},{kind:"range",text:"Касание"}]}
    onInfo={()=>onInfo(card)} onClose={onClose}
    footer={<ApplyButton onClick={submit} disabled={!!reason}>
      {heal ? "Восстановить "+quote.n+" хитов" : "Устранить за "+quote.n}
    </ApplyButton>}>
    <label>Цель касания
      <SelectField value={target} onChange={e=>{setTarget(e.target.value); reset();}}>
        <option value="self">Себя</option><option value="other">Другое существо</option>
        <option value="invalid">Нежить или конструкт</option>
      </SelectField>
    </label>
    {!self && <label>Имя цели<TextField value={name} maxLength={80} onValueChange={setName}/></label>}
    <div className="row">
      <Button pressed={heal} className={heal?"primary":""} onClick={()=>{setMode("heal");reset();}}>Лечение</Button>
      <Button pressed={!heal} disabled={left<5} className={!heal?"primary":""} onClick={()=>{setMode("cure");reset();}}>Болезни и яды</Button>
    </div>
    {heal ? <>
      <label>Сколько хитов восстановить<NumericField inputMode="numeric" value={text} onValueChange={setText}/></label>
      {self && <Facts items={{kind:"uses",text:"Хиты "+hp+(!reason ? " → "+(hp+quote.n) : "")+" из "+max}}/>}
      {left<5 && <p>Для устранения болезни или яда нужно 5 хитов из запаса.</p>}
    </> : <>
      <p>Каждая болезнь и каждый яд стоят 5 хитов из запаса.</p>
      {options.map(v=><label key={v} className="row">
        <CheckboxField checked={chosen.includes(v)} disabled={!chosen.includes(v) && left<quote.n+5}
          onChange={e=>setChosen(e.target.checked ? [...chosen,v] : chosen.filter(k=>k!==v))}/>{v}
      </label>)}
      <Disclosure><DisclosureSummary>Указать ещё один случай</DisclosureSummary>
        <TextField aria-label="Название болезни или яда" value={other} maxLength={80} onValueChange={setOther}/>
        <Button type="button" disabled={left<quote.n+5 || !other.trim() || options.includes(other.trim())}
          onClick={()=>{setChosen([...chosen,other.trim()]);setOther("");}}>Добавить за 5</Button>
      </Disclosure>
    </>}
    {!self && <p>Примените результат к союзнику вручную. Ваши хиты не изменятся.</p>}
    <SystemMessage role="status">
      {reason ? <Facts items={{kind:"reason",text:reason}}/> : <MechanicSummary
        effects={heal ? [{kind:"heal",formula:String(quote.n)}] : []}
        price={{kind:"resource",id:HANDS,n:quote.n,c,sheet}}
        detail={{kind:"uses",text:"Останется "+quote.after+" из "+cost(card)?.max}}/>}
    </SystemMessage>
  </MechanicCard>;
}

const range: Record<string,number> = {
  [ROOTS]:10,[VOW]:10,[REDIRECT]:5,[RETALIATE]:30,[GUARD]:5,[DUPLICATE]:30,[DEFENSE]:10,
};
const limits: Record<string,number> = {
  [SENSE]:12,[SACRED]:60,[VOW]:60,[NIMBUS]:60,"ancients-elder-champion":60,
  "vengeance-avenging-angel":3600,"crown-exalted-champion":3600,"glory-living-legend":60,
  "watchers-mortal-bulwark":60,"treachery-icon":60,"conquest-invincible-conqueror":60,
  "glory-channel-divinity-peerless-athlete":600,"watchers-channel-divinity-watchers-will":60,
};
function paladinFacts(card:Props["card"],sheet:Hero["sheet"]): FactList {
  if (card.key===TURN) return [{kind:"save",brief:true,ability:"МДР",dc:classDC(sheet)},{kind:"range",text:"30 фт"}];
  if (card.key===ROOTS) return [{kind:"save",brief:true,ability:"СИЛ или ЛОВ",dc:classDC(sheet)},{kind:"range",text:range[ROOTS]+" фт"}];
  if (card.id===RETALIATE) return [{kind:"save",brief:true,ability:"МДР",dc:classDC(sheet)},{kind:"range",text:range[RETALIATE]+" фт"}];
  return [card.area && {kind:"area",text:card.area},card.range && {kind:"range",text:card.range},
    card.duration && {kind:"duration",text:card.duration}];
}
function Action(props: Props) {
  const {c,sheet,card,onClose,onInfo,onDone} = props;
  const key = card.key;
  const id = card.id === RETALIATE ? card.id : key;
  const targets = [ROOTS,VOW,REDIRECT,RETALIATE,GUARD,DEFENSE].includes(id);
  const weapons = sheet.attacks.filter(a => c.inventory.some(i=>i.uid===a.uid && i.equipped));
  const [weapon,setWeapon] = useState(weapons[0]?.uid);
  const [target,setTarget] = useState("");
  const [distance,setDistance] = useState(String(range[id] ?? 0));
  const [visible,setVisible] = useState(false);
  const [damage,setDamage] = useState("");
  const [save,setSave] = useState("str");
  const [result,setResult] = useState("");
  const [replace,setReplace] = useState(false);
  const [own,setOwn] = useState(false);
  const [spell,setSpell] = useState("");
  const [ally,setAlly] = useState(false);
  const [payment,setPayment] = useState("");
  if (key===HANDS) return <Hands {...props}/>;
  const needsSave = id===ROOTS || id===RETALIATE;
  const needsDamage = id===REDIRECT || id===RETALIATE;
  const needsVisible = [ROOTS,VOW,GUARD,DUPLICATE,DEFENSE].includes(id);
  const amount = positiveAmount(damage);
  const dc = classDC(sheet);
  const attack = weapons.find(a=>a.uid===weapon);
  const selected = activeEffects(c).filter(e=>e.target==="self" && !e.id.startsWith("feature:"));
  const old = c.concentration && catalogFor(c).spells[c.concentration]?.name;
  const pool = cost(card);
  const repeats = pool && !pool.left ? repeatPayments(c,sheet,pool.res,card) : [];
  const repeat = repeats.find(p=>p.id===payment);
  const distanceTooFar = range[id] && (!distance.trim() || !Number.isFinite(+distance) || +distance<0 || +distance>range[id]);
  const why = abilityReason(card,c,sheet) ||
    (repeats.length && !repeat ? "Выберите ячейку V для повторного применения" :
      distanceTooFar ? "Допустимо до "+range[id]+" фт" :
      needsVisible && !visible ? id===DUPLICATE ? "Нужно свободное видимое место" : "Подтвердите видимость" :
      targets && !target.trim() ? "Укажите цель" :
      id===SACRED && !attack ? "Выберите оружие в руке" :
      needsDamage && !amount ? "Нужно целое число хитов больше нуля" :
      id===RETALIATE && own ? "Атака должна задеть другое существо" :
      needsSave && !result ? "Укажите исход спасброска цели" :
      id===DUPLICATE && c.concentration && !replace ? "Подтвердите замену концентрации" :
      id==="cleansing-touch" && (ally ? !target.trim() : !selected.some(e=>e.id===spell)) ? "Выберите заклинание" : "");
  const detail = id===ROOTS ? (result==="fail" ? "Опутана · повтор в конце хода" : "Успешный спасбросок")
    : id===RETALIATE ? (result==="fail" ? amount : Math.floor(amount/2))+" излучением"
    : id===REDIRECT ? amount+" урона без снижения"
    : id===GUARD ? "Помеха атакующему"
    : id===DEFENSE ? "КД +"+Math.max(1,sheet.mods.cha)+" против этого попадания · при промахе ответьте в досягаемости той же реакцией"
    : id===SACRED ? attack?.name+" · к атаке +"+Math.max(1,sheet.mods.cha)
    : id===VOW ? "Преимущество против выбранной цели"
    : id===SENSE ? "60 фт · кроме полного укрытия · до конца следующего хода"
    : id===DUPLICATE ? distance+" фт · концентрация до минуты"
    : id===NIMBUS ? "30 фт · 10 излучением в начале хода врага"
    : id==="vengeance-avenging-angel" ? "Полёт 60 фт · аура 30 фт · МДР Сл "+dc
    : id==="conquest-invincible-conqueror" ? "Сопротивление урону · +1 атака · крит 19–20"
    : id==="ancients-elder-champion" ? "В начале хода +10 хитов"
    : id===TURN ? "МДР · Сл "+dc : card.duration;
  const use = () => {
    if (why) return;
    const name = target.trim();
    const label = [card.name,name,detail].filter(Boolean).join(" · ");
    if (repeat) {
      if (change(c,label+" · "+repeat.label,x=>{
        if (!repeatUse(x,sheet,card,repeat)) return false;
        markFeatureEffect(x,id,card.name,limits[id],detail);
      })) (onDone ?? onClose)();
      return;
    }
    if (card.dice && !limits[id]) {
      if (applyCard(c,sheet,card)) (onDone ?? onClose)();
      return;
    }
    let check: number | undefined;
    const ok = confirm(props,card,label,x=>{
      if (limits[id]) markFeatureEffect(x,id,card.name,limits[id],detail);
      if (id===SACRED) profile(x).weapon=weapon;
      if (id===VOW) {profile(x).enemy=name; profile(x).targetSelected=true;}
      if (id===ROOTS && result==="fail") {
        markFeatureEffect(x,id,card.name,60,"Опутана · "+name);
        profile(x).restrained=name;
      }
      if (id===DUPLICATE) markFeatureConcentration(x,id,card.name,60,detail);
      if (id===REDIRECT) check = recordHit(x,sheet,amount);
      if (id==="cleansing-touch" && !ally) endSpellEffect(x,spell);
    });
    if (ok) {
      (onDone ?? onClose)();
      if (check) concentrationCheck(useStore.getState().chars[c.id],check);
    }
  };
  const economy = card.economy==="reaction"?"reaction":card.economy==="bonus"?"bonus":"action";
  const outcome: FactList = id===SACRED ? null : id===ROOTS ? result && detail
    : id===RETALIATE ? null : id===TURN ? paladinFacts(card,sheet)
    : id===NIMBUS ? [{kind:"area",text:"30 фт"},"В начале хода врага"]
    : id===SENSE ? [{kind:"range",text:"60 фт"},"Кроме полного укрытия",{kind:"duration",text:"До конца следующего хода"}]
    : id===DUPLICATE ? [{kind:"range",text:distance+" фт"},{kind:"concentration",text:"До минуты"}]
    : id==="vengeance-avenging-angel" ? [{kind:"speed",text:"Полёт 60 фт"},{kind:"area",text:"Аура 30 фт"},{kind:"save",brief:true,ability:"МДР",dc}]
    : id==="ancients-elder-champion" ? "В начале хода"
    : detail === card.duration ? null : detail;
  return <MechanicCard kind="ability" mode={abilityReason(card,c,sheet) ? "blocked" : "apply"} open className="pal-form"
    title={card.name} art={actArt(card,c,sheet)} onClose={onClose} onInfo={()=>onInfo(card)}
    price={!repeats.length && abilityPrice(card,c,sheet)}
    detail={[{kind:"price",price:{kind:economy,text:economy==="reaction"?"Реакция":economy==="bonus"?"Бонусное действие":"Действие"}},
      card.duration && id!==DUPLICATE && id!==SENSE && {kind:"duration",text:card.duration}]}
    footer={<ApplyButton disabled={!!why} onClick={use}>Применить</ApplyButton>}>
    <p>{card.summary}</p>
    {key===SACRED && weapons.map(a=>{
      const item = c.inventory.find(i=>i.uid===a.uid)!;
      return <MechanicRow kind="weapon" key={a.uid} art={itemArt(item)} title={a.name} selected={weapon===a.uid}
        effects={weaponEffects(a)}
        detail={["Атака",{kind:"attack",bonus:a.toHit.value},"→",{kind:"attack",bonus:a.toHit.value+Math.max(1,sheet.mods.cha)}]}
        onTap={()=>setWeapon(a.uid)}/>;
    })}
    {key==="cleansing-touch" && <>
      <label className="row"><CheckboxField checked={ally} onCheckedChange={setAlly}/>Согласная цель касанием</label>
      {!ally && <label>Заклинание на вас<SelectField value={spell} onValueChange={setSpell}>
        <option value="">Выберите</option>
        {selected.map(e=><option key={e.id} value={e.id}>{catalogFor(c).spells[e.id]?.name}</option>)}
      </SelectField></label>}
    </>}
    {(targets || ally) && <label>{ally?"Цель и заклинание":"Цель"}<TextField value={target} maxLength={80} onValueChange={setTarget}/></label>}
    {range[id] && <label>Расстояние, фт<NumericField value={distance} inputMode="numeric" onValueChange={setDistance}/></label>}
    {needsVisible && <label className="row"><CheckboxField checked={visible} onCheckedChange={setVisible}/>
      {id===DUPLICATE?"Место видно и свободно":id===GUARD?"Вижу атакующего до броска":"Вижу цель"}
    </label>}
    {id===RETALIATE && <label className="row"><CheckboxField checked={own} onCheckedChange={setOwn}/>Удар пришёлся по мне</label>}
    {needsDamage && <label>Урон от атаки<NumericField value={damage} inputMode="numeric" onValueChange={setDamage}/></label>}
    {id===ROOTS && <label>Спасбросок по выбору цели<SelectField value={save} onValueChange={setSave}>
      <option value="str">СИЛ</option><option value="dex">ЛОВ</option>
    </SelectField></label>}
    {needsSave && <>
      <p><SaveDC brief ability={id===RETALIATE?"МДР":save==="str"?"СИЛ":"ЛОВ"} dc={dc}/> · исход указывает игрок</p>
      <div className="row">{["fail","success"].map(k=><Button type="button" key={k} pressed={result===k}
        className={result===k?"primary":""} onClick={()=>setResult(k)}>{k==="fail"?"Провал":"Успех"}</Button>)}</div>
    </>}
    {key===DUPLICATE && c.concentration && <label className="row">
      <CheckboxField checked={replace} onCheckedChange={setReplace}/>
      Заменить концентрацию · {old || "Текущий эффект"}
    </label>}
    <MechanicSummary detail={outcome} effects={
      id===RETALIATE && amount>0 && result ? [{formula:String(result==="fail" ? amount : Math.floor(amount/2)),type:"radiant"}]
      : id===NIMBUS ? [{formula:"10",type:"radiant"}] : id==="ancients-elder-champion" ? [{formula:"10",kind:"heal"}] : []}/>
    {repeats.map(p=>p.slot && <SlotChoice key={p.id} slot={p.slot}
      selected={p.id===payment} preview={p.id===payment} onSelect={()=>setPayment(p.id)}/>)}
    {!!pool && !repeats.length && <Facts items={{kind:"uses",text:"Останется "+Math.max(0,pool.left-pool.n)+" из "+pool.max}}/>}
    {why && <SystemMessage as="p" role="status"><Facts items={{kind:"reason",text:why}}/></SystemMessage>}
  </MechanicCard>;
}

export default {
  classId:"paladin",
  handles:(card,c,sheet) => !!c.classes.some(k=>k.classId==="paladin") && (card.id===RETALIATE ||
    [HANDS,GUARD,ROOTS,SACRED,VOW,SENSE,TURN,DUPLICATE,INSPIRE,REDIRECT,DEFENSE,SOUL,"cleansing-touch"].includes(card.key) ||
    card.id===GUIDE || card.id===UNDYING+"#0" || Object.hasOwn(limits,card.key) ||
    (["channel-divinity","channel-divinity-paladin"].includes(cost(card)?.res ?? "") &&
      sheet.features.some(f=>f.classId==="paladin" && f.feature.id===card.key))),
  Action,
  reason: paladinReason,
  price: (card,c,sheet) => {
    const value = cost(card);
    if ([HANDS,SENSE,"cleansing-touch"].includes(card.key) && value?.max)
      return {kind:"stock",id:value.res,left:available(sheet,value.res),max:value.max,c,sheet};
  },
  row: (entry,c,sheet) => {
    const card = entry.cards[0];
    if (card.key===HANDS) return card.id.endsWith("#1") ? {hideInCombat:true}
      : {title:"Наложение рук",detail:[{kind:"range",text:"Касание"},"Хиты или очищение"]};
    if (card.key===SENSE && !cost(card)?.max) return {detail:paladinReason(card,c,sheet) || "Нет применений"};
    if (card.key===GUARD) return {title:"Защита",detail:["Щит",{kind:"target",text:"Союзник в 5 фт"},"Помеха атакующему"]};
    if (card.id===GUIDE || card.key===INSPIRE || card.key===SOUL || card.id===UNDYING+"#0") return {hideInCombat:true};
    if (card.key===TURN || card.key===ROOTS || card.id===RETALIATE) return {detail:paladinFacts(card,sheet)};
  },
} satisfies AbilityProfile;
