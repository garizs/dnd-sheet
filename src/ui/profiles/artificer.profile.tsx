import { useState } from "react";
import { catalogFor } from "../../data/personal";
import { newId, type Character } from "../../rules/character";
import { calc, type Sheet } from "../../rules/derive";
import { STEEL } from "../../rules/companion";
import { add, dice, flat, formatDice, formatMod } from "../../rules/dice";
import { artEvent, artLevel, artisan, carriedBySelf, infused, sharpener, model, perfected, field, pull } from "../../rules/profiles/artificer";
import { Guardian } from "./artificerArmor";
import { EquipmentMeasure } from "./EquipmentMeasure";
import { chargeReason, prepareElixir, elixirNames, spendCharge, tinker, tinkeringModes } from "../../rules/profiles/artificerUse";
import { instanceName } from "./equipmentRest";
import { alchemy, openVial, smithTools } from "../../rules/profiles/equipmentRest";
import { availableResourceSlots, spendResourceSlot } from "../../rules/resources";
import { economyReason, spendEconomy, turnMut } from "../../rules/turn";
import { replaceTemp } from "../../rules/vitals";
import { useStore } from "../../state/store";
import type { AbilityProfile, ProfileActionProps } from "../abilityProfiles";
import type { AfterRollProps } from "../AfterRollAbilities";
import { ApplyButton, EffectsPreview, Facts, MechanicCard, MechanicRow, MechanicSummary, type EffectPart, type Fact, type Price } from "../library/Mechanics";
import { Balance, SlotPrice, slotName } from "../Cost";
import { rollCheck, rollDamage } from "../roll";
import { CompanionDialog } from "./Companion";
import { ItemInfo } from "../tabs/ItemInfo";
import { FeatureSpellCard } from "../tabs/SpellCard";
import { Elixirs, InfusionList } from "./artificer.gear";

const flash="flash-of-genius";
const crafts="artificer-magical-tinkering";
const cannon="artillerist-eldritch-cannon";
const explosive="artillerist-explosive-cannon";
const elixir="alchemist-experimental-elixir";
const reagents="alchemist-restorative-reagents";
const mastery="alchemist-chemical-mastery";
const remedies:Record<string,string>={
  [reagents+"#1"]:"lesser-restoration",
  [mastery+"#1"]:"greater-restoration",
  [mastery+"#2"]:"heal",
};
const infuse="artificer-infuse-item";
const store="artificer-spell-storing-item";
const flashKey="artificer-flash-of-genius";
const title="Проблеск гениальности";
const artillery="eldritch-cannon";
const modes={fire:"Огнемёт",force:"Силовая баллиста",protect:"Защитник"};
const action:Price={kind:"action",text:"Действие"};
const bonus:Price={kind:"bonus",text:"Бонусное действие"};
const reactionCost:Price={kind:"reaction",text:"Реакция"};
const unit=(n:number,max:number):Price=>({kind:"stock",left:n,max});
const whyFlash=(c:Character,sheet:Sheet)=>artLevel(c)<7?"Нужен 7-й уровень.":
  (c.used[flash]??0)>=Math.max(1,sheet.mods.int)?"Нет применений до долгого отдыха.":economyReason(c,"reaction");
function applyFlash(c:Character,sheet:Sheet,name:string) {
  if(whyFlash(c,sheet)) return false;
  c.used[flash]=(c.used[flash]??0)+1;
  spendEconomy(turnMut(c),"reaction",title);
  artEvent(c,name+" · "+title+" "+formatMod(sheet.mods.int));
  return true;
}
function AfterRoll({c,sheet,kind,applied,total,dc,purpose,onBonus}:AfterRollProps) {
  const update=useStore(s=>s.update);
  if(kind==="attack"||purpose==="death") return null;
  const reaction=whyFlash(c,sheet);
  const n=Math.max(1,sheet.mods.int);
  const effect=purpose==="concentration"&&dc&&total<dc&&infused(c).find(i=>i.id===sharpener&&!chargeReason(c,i,true));
  const used=applied?.includes(title);
  return <>
    {effect&&dc&&<MechanicRow kind="ability" art={"feature:"+sharpener} title="Сохранить · Усилитель разума" price={{kind:"resource",id:sharpener,c,sheet}}
      detail={[{kind:"price",price:reactionCost},"Заряды",{kind:"price",price:unit(effect.charges??0,4)}]} onTap={()=>{
        let ok=false;
        update(c.id,x=>{ok=spendCharge(x,effect,true,"Усилитель разума");},"Усилитель разума");
        if(ok) onBonus(dc-total,"Усилитель разума");
      }}/>}
    {artLevel(c)>=7&&!used&&<MechanicRow kind="ability" art={"feature:"+flashKey} title={title}
      label={title+" "+formatMod(sheet.mods.int)} effects={[{formula:formatMod(sheet.mods.int)}]}
      detail={[{kind:"price",price:reactionCost},"До определения исхода",{kind:"price",price:unit(n-(c.used[flash]??0),n)}]}
      price={{kind:"resource",id:flash,c,sheet}}
      reason={reaction} onTap={reaction?undefined:()=>{
        let ok=false;
        update(c.id,x=>{ok=applyFlash(x,sheet,c.name);},title);
        if(ok) onBonus(sheet.mods.int,title);
      }}/>}
  </>;
}

function SpellSlot({c,sheet,index,set}:{c:Character;sheet:Sheet;index:number;set:(i:number)=>void}) {
  const slots=availableResourceSlots(c,sheet);
  return slots.length?<><label>Ячейка<select value={index} onChange={e=>set(+e.target.value)}>
    {slots.map((s,i)=><option key={i} value={i}>{slotName(s)} · осталось {s.left}</option>)}
  </select></label>{slots[index]&&<SlotPrice slot={slots[index]} mode="preview"/>}</>:<p>Свободных ячеек нет.</p>;
}

export function CannonRow({c,sheet}:Pick<ProfileActionProps,"c"|"sheet">) {
  const [panel,open]=useState<"act"|"info">();
  const active=(c.profiles?.artificer?.cannons??[]).filter(x=>x.hp&&x.expires>(c.vitals?.elapsed??0));
  return <div data-variant={cannon+"#0"}>
    <MechanicRow kind="ability" title="Мистическая пушка" art={"feature:"+cannon} onTap={()=>open("act")} onInfo={()=>open("info")}
      detail={active.length?active.map(g=>modes[g.mode]+" · "+g.hp+" хитов").join(" · "):"Создать в пределах 5 фт"}
      price={active.length?{kind:"bonus",text:""}:c.used[artillery]?
        {kind:"all",prices:[{kind:"action",text:""},{kind:"slot",level:1,minimum:true}]}:{kind:"action",text:""}}/>
    {panel==="act"&&<Cannon c={c} sheet={sheet} onClose={()=>open(undefined)}/>}
    {panel==="info"&&<MechanicCard kind="ability" mode="read" open title="Мистическая пушка" art={"feature:"+cannon} onClose={()=>open(undefined)}>
      {[cannon,explosive,"artillerist-fortified-position"].map(key=>{
        const f=catalogFor(c).features[key];
        return f&&f.level<=artLevel(c)&&<section key={key}><h3>{f.name}</h3>{f.desc.map((p,n)=><p key={n}>{p}</p>)}</section>;
      })}
    </MechanicCard>}
  </div>;
}
function Cannon({c,sheet,onClose}:Pick<ProfileActionProps,"c"|"sheet"|"onClose">) {
  const update=useStore(s=>s.update);
  const [mode,select]=useState<keyof typeof modes>("fire");
  const [space,setSpace]=useState(false);
  const [distances,range]=useState<Record<string,string>>({});
  const [idx,slot]=useState(0);
  const [num,pick]=useState(0);
  const [err,setErr]=useState("");
  const level=artLevel(c);
  const max=level>=15?2:1;
  const free=!c.used[artillery];
  const tools=smithTools(c)||c.inventory.some(i=>i.baseId==="woodcarvers-tools"&&carriedBySelf(c,i));
  const guns=(c.profiles?.artificer?.cannons??[]).filter(x=>x.hp&&x.expires>(c.vitals?.elapsed??0));
  const gun=guns[num]??guns[0];
  const key=(g:typeof gun)=>g.uid??("turret-"+g.expires+"-"+guns.indexOf(g));
  const distance=gun?(distances[key(gun)]??String(gun.distance??5)):"";
  const other=guns.find(g=>g!==gun);
  const follow=(g:typeof gun)=>"artillerist:"+key(g);
  const second=!!gun&&level>=15&&c.turn?.once?.[follow(gun)]===1;
  const valid=Number.isInteger(+distance)&&+distance>=0&&+distance<=60&&distance!=="";
  const slotCost=availableResourceSlots(c,sheet)[idx];
  const cost=economyReason(c,"action");
  const why=guns.length>=max?"Достигнут предел пушек.":!tools?"Нужны инструменты кузнеца или резчика.":cost||
    (!space?"Подтвердите свободную поверхность.":!free&&!slotCost?"Нужна ячейка.":null);
  const issue=(!second&&economyReason(c,"bonus"))||(!valid?"Пушка должна быть в пределах 60 фт.":null);
  const n=level>=9?3:2;
  const dc=8+sheet.prof.value+sheet.mods.int;
  function install(){
    if(why) return;
    update(c.id,x=>{
      const a=artisan(x);
      if(economyReason(x,"action")) return;
      if(!x.used[artillery]) x.used[artillery]=1;
      else if(!slotCost||!spendResourceSlot(x,sheet,slotCost)) return;
      a.cannons=[...guns,{uid:newId(),mode,hp:5*level,distance:5,expires:(x.vitals?.elapsed??0)+3600}];
      spendEconomy(turnMut(x),"action","Мистическая пушка");
      artEvent(x,modes[mode]+" · КД 18 · "+5*level+" хитов");
    },"Мистическая пушка · "+modes[mode]);
    setSpace(false);pick(guns.length);
  }
  function pay(){
    let ok=false;
    update(c.id,x=>{
      const turn=turnMut(x);
      if(second) {
        if(!turn.once?.[follow(gun)]) return;
        delete turn.once[follow(gun)];
      } else {
        if(economyReason(x,"bonus")) return;
        spendEconomy(turn,"bonus",modes[gun.mode]);
        if(level>=15&&other) (turn.once??={})[follow(other)]=1;
      }
      artEvent(x,modes[gun.mode]+(second?" · вторая пушка":" · бонусное действие"));
      ok=true;
    },modes[gun.mode]);
    return ok;
  }
  function activate() {
    if(issue||!gun) return;
    const art="feature:"+cannon;
    if(gun.mode==="fire") rollDamage("Огнемёт · ЛОВ против "+dc,dice(n,8),{
      art,damageType:"fire",note:"Конус 15 фт от пушки",beforeRoll:pay,verdict:t=>"Успех · "+Math.floor(t/2)+" урона",
    });
    if(gun.mode==="force") rollCheck("Силовая баллиста",calc([{label:"Мастерство",value:sheet.prof.value},{label:"ИНТ",value:sheet.mods.int}]),{
      art,beforeRoll:pay,onHit:{label:"Урон",run:crit=>{rollDamage("Силовая баллиста",dice(n,8),{art,crit,damageType:"force",note:"Отталкивание на 5 фт"});}},
    });
    if(gun.mode==="protect") rollDamage("Защитник · временные хиты",add(dice(1,8),flat(sheet.mods.int)),{
      art,effectKind:"temp",beforeRoll:pay,verdict:v=>"Союзникам в 10 фт · "+v,
      onResult:v=>{if(+distance<=10&&v.total>c.hp.temp)update(c.id,x=>replaceTemp(x,v.total),"Защитник");}
    });
  }
  function explode(){
    if(!gun||level<9||cost||!valid) return;
    rollDamage("Подрыв пушки · ЛОВ против "+dc,dice(3,8),{
      art:"feature:"+cannon,damageType:"force",note:"В пределах 20 фт от пушки",
      verdict:t=>"Успех · "+Math.floor(t/2)+" урона",
      beforeRoll:()=>{
        let done=false;
        update(c.id,x=>{
          if(economyReason(x,"action")) return;
          spendEconomy(turnMut(x),"action","Подрыв пушки");
          artisan(x).cannons=guns.filter(g=>g!==gun);
          artEvent(x,"Подрыв · "+modes[gun.mode]);
          done=true;
        },"Подрыв пушки");
        return done;
      },
    });
  }
  const selected=gun?.mode??mode;
  const effects:EffectPart[]=selected==="protect"?
    [{kind:"temp",formula:formatDice(add(dice(1,8),flat(sheet.mods.int)))}]:
    [{type:selected,formula:formatDice(dice(n,8)),note:selected==="fire"?"При успехе половина":"Отталкивание на 5 фт"}];
  const details:Fact[]=selected==="force"?[{kind:"attack",bonus:sheet.prof.value+sheet.mods.int},{kind:"range",text:"120 фт"}]
    :selected==="fire"?[{kind:"save",ability:"ЛОВ",dc}]:[];
  return <MechanicCard kind="ability" mode={gun?"apply":"choose"} open onClose={onClose} title="Мистическая пушка" art={"feature:"+cannon}
    subtitle={<>Создано <Balance left={guns.length} max={max}/> · бесплатно <Balance left={free?1:0} max={1}/></>}>
    <div className="aa-form">
      {gun&&<>
        {guns.length>1&&<label>Пушка<select value={guns.indexOf(gun)} onChange={e=>pick(+e.target.value)}>
          {guns.map((g,i)=><option key={i} value={i}>{modes[g.mode]} №{i+1}</option>)}
        </select></label>}
        <Facts items={[modes[gun.mode],{kind:"armor",text:"КД 18"},{kind:"price",price:unit(gun.hp,5*level)},"хитов",
          {kind:"duration",text:`Осталось ${Math.ceil((gun.expires-(c.vitals?.elapsed??0))/60)} мин`}]} />
        {gun.mode==="fire"?<EquipmentMeasure type="cone" title="Конус 15 фт">
          <Facts items={["От пушки",...details]}/><EffectsPreview parts={effects}/>
        </EquipmentMeasure>:gun.mode==="protect"?<EquipmentMeasure type="sphere" title="Радиус 10 фт">
          <span>От пушки</span><EffectsPreview parts={effects}/>
        </EquipmentMeasure>:<MechanicSummary effects={effects} detail={details}/>}
        <label>До пушки, фт<input type="number" inputMode="numeric" value={distance}
          onChange={e=>range({...distances,[key(gun)]:e.target.value})}
          onBlur={()=>{if(distance!==""&&Number.isInteger(+distance)&&+distance>=0&&+distance<=10000&&gun.distance!==+distance)
            update(c.id,x=>{artisan(x).cannons=guns.map(g=>g===gun?{...g,distance:+distance}:g);},"Положение пушки");}}/></label>
        {level>=15&&<p>В 10 фт от пушки · укрытие наполовину, КД +2 и спасброски ЛОВ +2.</p>}
        <ApplyButton intent="primary" reason={issue} onClick={activate}
          aria-label={second?"Активировать вторую · уже оплачено":"Активировать · бонусное действие"}
          price={second?{kind:"free",text:"Уже оплачено"}:bonus}>{second?"Активировать вторую":"Активировать"}</ApplyButton>
        {other&&level>=15&&!second&&(!issue||c.turn?.once?.[follow(other)]===1)&&
          <p>Выберите вторую пушку, чтобы активировать обе за одно бонусное действие.</p>}
        {level>=9&&<MechanicRow kind="ability" title="Подорвать" art={"feature:"+explosive}
          disabled={!!cost||!valid} price={action} effects={[{formula:"3к8",type:"force"}]}
          detail={[{kind:"save",ability:"ЛОВ",dc},{kind:"range",text:"20 фт"}]} onTap={explode}/>}
        <ApplyButton intent="secondary" price={action} aria-label="Убрать пушку · действие" disabled={!!cost} onClick={()=>update(c.id,x=>{
          spendEconomy(turnMut(x),"action","Убрать пушку");
          artisan(x).cannons=guns.filter(g=>g!==gun);
        },"Убрать пушку")}>Убрать пушку</ApplyButton>
        <details><summary>Попадание по пушке</summary>
          <label>Осталось хитов<input type="number" value={gun.hp} min={0} max={5*level} onChange={e=>{
            const hp=Math.floor(+e.target.value);
            if(hp>=0&&hp<=5*level) update(c.id,x=>{artisan(x).cannons=guns.map(g=>g===gun?{...g,hp}:g);},"Хиты пушки");
            else setErr("Проверьте хиты пушки.");
          }}/></label>{err&&<p>{err}</p>}
        </details>
      </>}
      {guns.length<max&&<>
        <label>Вид пушки<select value={mode} onChange={e=>select(e.target.value as keyof typeof modes)}>
          {Object.entries(modes).map(([k,v])=><option key={k} value={k}>{v}</option>)}
        </select></label>
        {!gun&&<MechanicSummary effects={effects} detail={details}/>}
        <label><input type="checkbox" checked={space} onChange={e=>setSpace(e.target.checked)}/>Свободная поверхность в пределах 5 фт</label>
        {!free&&<SpellSlot c={c} sheet={sheet} index={idx} set={slot}/>}
        <ApplyButton intent="primary" price={action} aria-label={"Создать · "+(free?"без ячейки":"за ячейку")} disabled={!!why} onClick={install}>Создать · {free?"без ячейки":"за ячейку"}</ApplyButton>
      </>}
      {why&&<p>{why}</p>}
    </div>
  </MechanicCard>;
}

function TinkerDialog({c,sheet,card,onClose}:ProfileActionProps) {
  const update=useStore(s=>s.update);
  const [uid,select]=useState("");
  const [mode,set]=useState<keyof typeof tinkeringModes>("light");
  const [text,describe]=useState("");
  const [tiny,check]=useState(false);
  const list=c.profiles?.artificer?.tinkering??[];
  const max=Math.max(1,sheet.mods.int);
  const reason=tinker(structuredClone(c),sheet,uid,mode,text,tiny);
  const drop=list.length>=max&&!list.some(i=>i.uid===uid)&&c.inventory.find(i=>i.uid===list[0].uid);
  return <MechanicCard kind="ability" mode={reason?"blocked":"apply"} reason={reason} price={action}
    open title={card.name} subtitle={<>На предметах <Balance left={list.length} max={max}/></>} art={"feature:"+crafts} onClose={onClose}
    footer={<ApplyButton intent="primary" aria-label="Наделить свойством · действие" disabled={!!reason} onClick={()=>{
      update(c.id,x=>{tinker(x,sheet,uid,mode,text,tiny);},card.name);onClose();
    }}>Наделить свойством</ApplyButton>}>
    <div className="aa-form">
      <label>Крошечный предмет<select value={uid} onChange={e=>select(e.target.value)}>
        <option value="">Выберите предмет</option>
        {c.inventory.map(i=><option key={i.uid} value={i.uid}>{instanceName(c,i)}</option>)}
      </select></label>
      <label>Свойство<select value={mode} onChange={e=>set(e.target.value as typeof mode)}>
        {Object.entries(tinkeringModes).map(([k,v])=><option key={k} value={k}>{v}</option>)}
      </select></label>
      {mode!=="light"&&<label>Содержание<input maxLength={180} value={text} onChange={e=>describe(e.target.value)}/></label>}
      <label><input type="checkbox" checked={tiny} onChange={e=>check(e.target.checked)}/>Касаюсь Крошечного предмета</label>
      {drop&&<p>Прекратится старейшее свойство · {instanceName(c,drop)}</p>}
    </div>
  </MechanicCard>;
}

function Action(props:ProfileActionProps) {
  const {c,sheet,card,onClose}=props;
  const [target,input]=useState("");
  const [idx,setIdx]=useState(0);
  const [kind,setKind]=useState(1);
  const update=useStore(s=>s.update);
  if(card.key===STEEL) return <CompanionDialog c={c} sheet={sheet} id={STEEL} onClose={onClose}/>;
  if(card.key===model||card.key===perfected) return <Guardian c={c} sheet={sheet} onClose={onClose} power={card.key===model?field:pull}/>;
  if(remedies[card.id]&&card.cost&&"res" in card.cost) {
    if(!alchemy(c)) return <MechanicCard kind="ability" mode="blocked" open title={card.name} onClose={onClose} art={"feature:"+card.key}
      reason="Нужны инструменты алхимика. Для этого заклинания держите их в руках.">
    </MechanicCard>;
    return <FeatureSpellCard c={c} sheet={sheet} onClose={onClose}
      sourceKey={card.key} id={remedies[card.id]} ability="int" classId="artificer"
      name={card.name+" · инструменты алхимика"} cost={1} resource={card.cost.res}/>;
  }
  if(card.key.startsWith("infusion-")) {
    const item=infused(c).find(i=>i.id===card.key);
    if(item) return <ItemInfo c={c} sheet={sheet} uid={item.uid} onClose={onClose}/>;
    return <MechanicCard kind="feature" mode="read" open title={card.name} onClose={onClose} art={"feature:"+card.key}>
      <p>Инфузия изучена. Выберите подходящий предмет при завершении долгого отдыха.</p>
      {catalogFor(c).features[card.key]?.desc.map((p,n)=><p key={n}>{p}</p>)}
    </MechanicCard>;
  }
  if(card.key===cannon||card.key===explosive) return <Cannon {...props}/>;
  if(card.key===crafts) return <TinkerDialog {...props}/>;
  const vial=openVial(c);
  const payment=availableResourceSlots(c,sheet)[idx];
  const why=!alchemy(c)?"Нужны инструменты алхимика.":!vial?"Нет свободной ёмкости.":!payment?"Нужна ячейка.":economyReason(c,"action");
  return <MechanicCard kind="ability" mode={card.key===elixir||card.key===flashKey?"apply":"read"} open onClose={onClose} title={catalogFor(c).features[card.key]?.name??card.name} art={"feature:"+card.key}>
    {card.key===reagents&&<>
      <EffectsPreview mode="card" caption="После эликсира"
        parts={[{kind:"temp",formula:formatDice(add(dice(2,6),flat(sheet.mods.int))),note:"Минимум 1"}]}/>
      <Elixirs c={c} sheet={sheet}/>
    </>}
    {(card.key===infuse||card.key===store)&&<InfusionList c={c} sheet={sheet} known/>}
    {card.key===elixir&&<>
      <Elixirs c={c} sheet={sheet}/>
      <div className="aa-form"><h3>Дополнительный эликсир</h3>
        <p>Бесплатные эликсиры создаются в конце долгого отдыха.</p>
        <label>Свойство<select value={kind} onChange={e=>setKind(+e.target.value)}>
          {elixirNames.slice(1).map((s,n)=><option value={n+1} key={n}>{s}</option>)}
        </select></label>
        <SpellSlot c={c} sheet={sheet} index={idx} set={setIdx}/>
        <ApplyButton intent="primary" disabled={!!why} aria-label="Создать за действие и ячейку" price={action} onClick={()=>{
          if(!vial||why) return;
          update(c.id,x=>{
            if(!openVial(x)||economyReason(x,"action")||!spendResourceSlot(x,sheet,payment))return;
            spendEconomy(turnMut(x),"action","Эликсир");
            prepareElixir(x,vial,kind);
          },"Дополнительный эликсир");
          onClose();
        }}>Создать за ячейку</ApplyButton>
        {why&&<p>{why}</p>}
      </div>
    </>}
    {card.key===flashKey&&<div className="aa-form">
      <label>Видимый союзник в пределах 30 фт<input value={target} maxLength={80} onChange={e=>input(e.target.value)}/></label>
      <MechanicSummary effects={[{formula:formatMod(sheet.mods.int),note:"К проверке или спасброску до определения исхода"}]}
        price={{kind:"all",prices:[reactionCost,{kind:"resource",id:flash,c,sheet}]}}
        detail={{kind:"price",price:unit(Math.max(1,sheet.mods.int)-(c.used[flash]??0),Math.max(1,sheet.mods.int))}}
        reason={whyFlash(c,sheet)}/>
      <ApplyButton intent="primary" aria-label="Применить · реакция" disabled={!target.trim()||!!whyFlash(c,sheet)} onClick={()=>{
        update(c.id,x=>{applyFlash(x,sheet,target);},title+" · "+target);onClose();
      }}>Применить</ApplyButton>
    </div>}
    {card.key==="artificer-soul-of-artifice"&&<p>Выбор инфузии открывается при падении до 0 хитов без мгновенной смерти.</p>}
  </MechanicCard>;
}

export default {
  classId:"artificer",Action,AfterRoll,
  handles:k=>[cannon,explosive,elixir,reagents,infuse,store,flashKey,crafts,"artificer-soul-of-artifice"].includes(k.key)||!!remedies[k.id]||k.key.startsWith("infusion-")
    ||k.key===STEEL&&!k.id.endsWith("#2")||k.id===model+"#2"||k.id===perfected+"#0",
  row:(row,c,sheet)=>{
    const k=row.cards[0];
    if(k.key===STEEL||k.key===model||k.key===perfected||k.key.startsWith("infusion-")||k.key===cannon||k.key===explosive||k.id===reagents+"#0"
      ||k.key===elixir&&k.id!==elixir+"#1") return {hideInCombat:true};
    if(k.key===flashKey) {
      const max=Math.max(1,sheet.mods.int);
      return {detail:[formatMod(sheet.mods.int)+" до исхода ·",{kind:"price",price:unit(max-(c.used[flash]??0),max)}]};
    }
    return undefined;
  },
  reason:(k,c,sheet)=>k.key===flashKey?whyFlash(c,sheet):remedies[k.id]?
    !alchemy(c)?"Нужны инструменты алхимика.":undefined:null,
  price:(k,c)=>k.key===elixir?{kind:"quantity",text:(c.profiles?.artificer?.elixirs?.length??0)+" шт."}:
    k.key===store?{kind:"stock",left:c.profiles?.artificer?.stored?.left??0,max:c.profiles?.artificer?.stored?.max}:undefined,
} satisfies AbilityProfile;
