import { useState } from "react";
import { catalogFor } from "../../data/personal";
import type { Character } from "../../rules/character";
import { calc, type Sheet } from "../../rules/derive";
import { STEEL } from "../../rules/companion";
import { add, dice, flat, formatMod } from "../../rules/dice";
import { artEvent, artLevel, artisan, infused, sharpener } from "../../rules/profiles/artificer";
import { chargeReason, prepareElixir, elixirNames, spendCharge, tinker, tinkeringModes } from "../../rules/profiles/artificerUse";
import { instanceName } from "./equipmentRest";
import { alchemy, openVial, smithTools } from "../../rules/profiles/equipmentRest";
import { availableResourceSlots, spendResourceSlot } from "../../rules/resources";
import { economyReason, spendEconomy, turnMut } from "../../rules/turn";
import { replaceTemp } from "../../rules/vitals";
import { useStore } from "../../state/store";
import type { AbilityProfile, ProfileActionProps } from "../abilityProfiles";
import type { AfterRollProps } from "../AfterRollAbilities";
import { GameRow } from "../GameRow";
import { Sheet as Modal } from "../common";
import { rollCheck, rollDamage } from "../roll";
import { CompanionDialog } from "./Companion";
import { ItemInfo } from "../tabs/ItemInfo";
import { Elixirs, InfusionList } from "./artificer.gear";

const flash="flash-of-genius";
const crafts="artificer-magical-tinkering";
const cannon="artillerist-eldritch-cannon";
const elixir="alchemist-experimental-elixir";
const infuse="artificer-infuse-item";
const store="artificer-spell-storing-item";
const flashKey="artificer-flash-of-genius";
const title="Проблеск гениальности";
const artillery="eldritch-cannon";
const modes={fire:"Огнемёт",force:"Силовая баллиста",protect:"Защитник"};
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
    {effect&&dc&&<GameRow art={"feature:"+sharpener} title="Сохранить · Усилитель разума" price={effect.charges+"/4"}
      detail="Реакция и заряд доспеха" onTap={()=>{
        let ok=false;
        update(c.id,x=>{ok=spendCharge(x,effect,true,"Усилитель разума");},"Усилитель разума");
        if(ok) onBonus(dc-total,"Усилитель разума");
      }}/>}
    {artLevel(c)>=7&&!used&&<GameRow art={"feature:"+flashKey} title={title+" "+formatMod(sheet.mods.int)}
      detail={reaction??"Реакция до определения исхода"} price={`${n-(c.used[flash]??0)}/${n}`}
      muted={!!reaction} onTap={reaction?undefined:()=>{
        let ok=false;
        update(c.id,x=>{ok=applyFlash(x,sheet,c.name);},title);
        if(ok) onBonus(sheet.mods.int,title);
      }}/>}
  </>;
}

function SpellSlot({c,sheet,index,set}:{c:Character;sheet:Sheet;index:number;set:(i:number)=>void}) {
  const slots=availableResourceSlots(c,sheet);
  return slots.length?<label>Ячейка<select value={index} onChange={e=>set(+e.target.value)}>
    {slots.map((s,i)=><option key={i} value={i}>{s.level} ур. · {s.source==="pact"?"Договор":"Заклинания"} · осталось {s.left}</option>)}
  </select></label>:<p>Свободных ячеек нет.</p>;
}

function Cannon({c,sheet,onClose}:ProfileActionProps) {
  const update=useStore(s=>s.update);
  const [mode,select]=useState<keyof typeof modes>("fire");
  const [space,setSpace]=useState(false);
  const [distance,range]=useState("5");
  const [idx,slot]=useState(0);
  const [num,pick]=useState(0);
  const [err,setErr]=useState("");
  const level=artLevel(c);
  const max=level>=15?2:1;
  const free=!c.used[artillery];
  const tools=smithTools(c)||c.inventory.some(i=>i.baseId==="woodcarvers-tools");
  const guns=(c.profiles?.artificer?.cannons??[]).filter(x=>x.hp&&x.expires>(c.vitals?.elapsed??0));
  const gun=guns[num]??guns[0];
  const slotCost=availableResourceSlots(c,sheet)[idx];
  const cost=economyReason(c,"action");
  const why=guns.length>=max?"Достигнут предел пушек.":!tools?"Нужны инструменты кузнеца или резчика.":cost||
    (!space?"Подтвердите свободную поверхность.":!free&&!slotCost?"Нужна ячейка.":null);
  const issue=economyReason(c,"bonus")||(!distance||+distance<0||+distance>60?"Пушка должна быть в пределах 60 фт.":null);
  const n=level>=9?3:2;
  const dc=8+sheet.prof.value+sheet.mods.int;
  function install(){
    if(why) return;
    update(c.id,x=>{
      const a=artisan(x);
      if(economyReason(x,"action")) return;
      if(!x.used[artillery]) x.used[artillery]=1;
      else if(!slotCost||!spendResourceSlot(x,sheet,slotCost)) return;
      a.cannons=[...guns,{mode,hp:5*level,expires:(x.vitals?.elapsed??0)+3600}];
      spendEconomy(turnMut(x),"action","Мистическая пушка");
      artEvent(x,modes[mode]+" · КД 18 · "+5*level+" хитов");
    },"Мистическая пушка · "+modes[mode]);
    range("5");setSpace(false);pick(guns.length);
  }
  function pay(){
    let ok=false;
    update(c.id,x=>{
      if(economyReason(x,"bonus")) return;
      spendEconomy(turnMut(x),"bonus",modes[gun.mode]);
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
      art,beforeRoll:pay,verdict:v=>"Союзникам в 10 фт · "+v,
      onResult:v=>{if(+distance<=10&&v.total>c.hp.temp)update(c.id,x=>replaceTemp(x,v.total),"Защитник");}
    });
  }
  return <Modal open onClose={onClose} title="Мистическая пушка" art={"feature:"+cannon}
    subtitle={`Создано ${guns.length}/${max} · бесплатно ${free?1:0}/1`}>
    <div className="aa-form">
      {gun&&<>
        {guns.length>1&&<label>Пушка<select value={num} onChange={e=>pick(+e.target.value)}>
          {guns.map((g,i)=><option key={i} value={i}>{modes[g.mode]} №{i+1}</option>)}
        </select></label>}
        <strong>{modes[gun.mode]} · КД 18 · {gun.hp}/{5*level} хитов</strong>
        <p>Осталось {Math.ceil((gun.expires-(c.vitals?.elapsed??0))/60)} мин</p>
        <p>{gun.mode==="fire"?`Конус 15 фт · ЛОВ против ${dc} · огонь ${n}к8, при успехе половина`:
          gun.mode==="force"?`Атака до 120 фт · силовое поле ${n}к8`:"Временные хиты в пределах 10 фт · 1к8 "+formatMod(sheet.mods.int)}</p>
        <label>До пушки, фт<input type="number" inputMode="numeric" value={distance} onChange={e=>range(e.target.value)}/></label>
        <button className="primary" disabled={!!issue} onClick={activate}>Активировать · бонусное действие</button>
        {issue&&<p>{issue}</p>}
        <button disabled={!!cost} onClick={()=>update(c.id,x=>{
          spendEconomy(turnMut(x),"action","Убрать пушку");
          artisan(x).cannons=guns.filter(g=>g!==gun);
        },"Убрать пушку")}>Убрать пушку · действие</button>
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
        <label><input type="checkbox" checked={space} onChange={e=>setSpace(e.target.checked)}/>Свободная поверхность в пределах 5 фт</label>
        {!free&&<SpellSlot c={c} sheet={sheet} index={idx} set={slot}/>}
        <button className="primary" disabled={!!why} onClick={install}>Создать · {free?"без ячейки":"за ячейку"}</button>
      </>}
      {why&&<p>{why}</p>}
    </div>
  </Modal>;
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
  return <Modal open title={card.name} subtitle={"На предметах "+list.length+"/"+max} art={"feature:"+crafts} onClose={onClose}
    footer={<button className="primary" disabled={!!reason} onClick={()=>{
      update(c.id,x=>{tinker(x,sheet,uid,mode,text,tiny);},card.name);onClose();
    }}>Наделить свойством · действие</button>}>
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
      {reason&&<p>{reason}</p>}
    </div>
  </Modal>;
}

function Action(props:ProfileActionProps) {
  const {c,sheet,card,onClose}=props;
  const [target,input]=useState("");
  const [idx,setIdx]=useState(0);
  const [kind,setKind]=useState(1);
  const update=useStore(s=>s.update);
  if(card.key===STEEL) return <CompanionDialog c={c} sheet={sheet} id={STEEL} onClose={onClose}/>;
  if(card.key.startsWith("infusion-")) {
    const item=infused(c).find(i=>i.id===card.key);
    if(item) return <ItemInfo c={c} sheet={sheet} uid={item.uid} onClose={onClose}/>;
    return <Modal open title={card.name} onClose={onClose} art={"feature:"+card.key}>
      <p>Инфузия изучена. Выберите подходящий предмет при завершении долгого отдыха.</p>
      {catalogFor(c).features[card.key]?.desc.map((p,n)=><p key={n}>{p}</p>)}
    </Modal>;
  }
  if(card.key===cannon) return <Cannon {...props}/>;
  if(card.key===crafts) return <TinkerDialog {...props}/>;
  const vial=openVial(c);
  const payment=availableResourceSlots(c,sheet)[idx];
  const why=!alchemy(c)?"Нужны инструменты алхимика.":!vial?"Нет свободной ёмкости.":!payment?"Нужна ячейка.":economyReason(c,"action");
  return <Modal open onClose={onClose} title={catalogFor(c).features[card.key]?.name??card.name} art={"feature:"+card.key}>
    {(card.key===infuse||card.key===store)&&<InfusionList c={c} sheet={sheet} known/>}
    {card.key===elixir&&<>
      <Elixirs c={c} sheet={sheet}/>
      <div className="aa-form"><h3>Дополнительный эликсир</h3>
        <p>Бесплатные эликсиры создаются в конце долгого отдыха.</p>
        <label>Свойство<select value={kind} onChange={e=>setKind(+e.target.value)}>
          {elixirNames.slice(1).map((s,n)=><option value={n+1} key={n}>{s}</option>)}
        </select></label>
        <SpellSlot c={c} sheet={sheet} index={idx} set={setIdx}/>
        <button disabled={!!why} className="primary" onClick={()=>{
          if(!vial||why) return;
          update(c.id,x=>{
            if(!openVial(x)||economyReason(x,"action")||!spendResourceSlot(x,sheet,payment))return;
            spendEconomy(turnMut(x),"action","Эликсир");
            prepareElixir(x,vial,kind);
          },"Дополнительный эликсир");
          onClose();
        }}>Создать за действие и ячейку</button>
        {why&&<p>{why}</p>}
      </div>
    </>}
    {card.key===flashKey&&<div className="aa-form">
      <label>Видимый союзник в пределах 30 фт<input value={target} maxLength={80} onChange={e=>input(e.target.value)}/></label>
      <p>Добавьте {formatMod(sheet.mods.int)} к его проверке или спасброску до определения исхода.</p>
      <button className="primary" disabled={!target.trim()||!!whyFlash(c,sheet)} onClick={()=>{
        update(c.id,x=>{applyFlash(x,sheet,target);},title+" · "+target);onClose();
      }}>Применить · реакция</button>
    </div>}
    {card.key==="artificer-soul-of-artifice"&&<p>Выбор инфузии открывается при падении до 0 хитов без мгновенной смерти.</p>}
  </Modal>;
}

export default {
  classId:"artificer",Action,AfterRoll,
  handles:k=>[cannon,elixir,infuse,store,flashKey,crafts,"artificer-soul-of-artifice"].includes(k.key)||k.key.startsWith("infusion-")
    ||k.key===STEEL&&!k.id.endsWith("#2")&&!k.id.endsWith("#3"),
  row:(row,c)=>{
    const k=row.cards[0];
    if(k.key===STEEL||k.key.startsWith("infusion-")||k.key===cannon&&k.id!==cannon+"#0"
      ||k.key===elixir&&k.id!==elixir+"#1") return {hideInCombat:true};
    if(k.key===flashKey) return {detail:"Реакция · до определения исхода"};
    if(k.key===cannon) return {title:"Мистическая пушка",detail:c.profiles?.artificer?.cannons?.length?"Активация или замена":"Создать в пределах 5 фт"};
    return undefined;
  },
  reason:(k,c,sheet)=>k.key===flashKey?whyFlash(c,sheet):null,
  price:(k,c)=>k.key===elixir?String(c.profiles?.artificer?.elixirs?.length??0)+" шт.":k.key===store?
    String(c.profiles?.artificer?.stored?.left??0)+" вып.":undefined,
} satisfies AbilityProfile;
