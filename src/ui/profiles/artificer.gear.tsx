import { useState } from "react";
import { catalogFor } from "../../data/personal";
import type { Character, InvItem } from "../../rules/character";
import { inventoryName, type Sheet } from "../../rules/derive";
import { add, dice, flat, formatMod } from "../../rules/dice";
import { artKnown, artLevel, artLimit, carriedBySelf, giveGear, holder, infusionCharges,
  infused, linked, needsLink, replicated, sharpener, type Infusion } from "../../rules/profiles/artificer";
import { damageName } from "../tabs/ItemVisual";
import { chargeReason, dawnCharge, elixirNames, giveReagents, issueStoredSpell, pushShield, radiantWeapon,
  ring, spendCharge, strengthArmor, takeElixir, tinkeringModes } from "../../rules/profiles/artificerUse";
import { economyReason, spendEconomy, turnMut } from "../../rules/turn";
import { useStore } from "../../state/store";
import { itemArt } from "../Art";
import { Sheet as Modal } from "../common";
import { GameRow } from "../GameRow";
import type { GearProfile } from "../gearProfiles";
import { rollDamage } from "../roll";
import { ItemInfo } from "../tabs/ItemInfo";
import { infusionName, instanceName } from "./equipmentRest";

type Props={c:Character;sheet:Sheet};
function Power({c,sheet,effect}:{effect:Infusion}&Props) {
  const update=useStore(s=>s.update);
  const [test,setTest]=useState("");
  const [style,setStyle]=useState("");
  const [step,setStep]=useState(false);
  const [dawn,setDawn]=useState(false);
  const id=effect.id;
  const uid=effect.uid;
  const wearer=holder(c,uid);
  const bond=needsLink(c,id);
  const name=catalogFor(c).features[id]?.name;
  const replica=replicated(id);
  const magic=replica&&catalogFor(c).magicItems[replica];
  const max=infusionCharges(id);
  const die=id===strengthArmor?6:4;
  const why=chargeReason(c,effect,true);
  const str=chargeReason(c,effect,false);
  const lightBlock=!wearer&&economyReason(c,"bonus");
  function modify(fn:(i:Infusion,x:Character)=>void,label:string) {
    update(c.id,x=>{
      const i=linked(x,uid).find(v=>v.id===id);
      if(i) fn(i,x);
    },label);
  }
  function spend(reaction:boolean,label:string) {
    modify((_,x)=>{spendCharge(x,effect,reaction,label);},name+" · "+label);
  }
  const intelligence=wearer?effect.allyInt:sheet.mods.int;
  const dc=8+sheet.prof.value+sheet.mods.int;
  const choice=id===pushShield?style==="melee"?"Оттолкнуть до 15 фт":null
    :id===strengthArmor?"Устоять на ногах":id===radiantWeapon?`Ослепить · ТЕЛ против ${dc}`:id===sharpener&&wearer?"Сохранить концентрацию":null;
  return <div className="gear-effect">
    <GameRow title={name} detail={bond?effect.linked?"Настроено":"Нужна настройка":"Без настройки"}
      art={magic?"item:"+magic.id:"feature:"+id} price={max?`${effect.charges}/${max}`:undefined}/>
    {effect.resistance&&<p>Сопротивление · {damageName(effect.resistance)}</p>}
    <details><summary>Свойства инфузии</summary>{(magic?magic.desc:catalogFor(c).features[id]?.desc)?.map((p,n)=><p key={n}>{p}</p>)}</details>
    {wearer&&bond&&<label><input type="checkbox" checked={!!effect.linked}
      onChange={()=>modify(i=>{i.linked=!i.linked;},"Настройка носителя")}/>{wearer} настроен на предмет</label>}
    {wearer&&effect.allyReaction&&<button onClick={()=>modify(i=>{delete i.allyReaction;},"Ход носителя")}>Начать ход носителя</button>}
    {id===strengthArmor&&<>
      {wearer&&<label>Модификатор ИНТ носителя<input inputMode="numeric" type="number" min={-5} max={10}
        value={effect.allyInt??""} onChange={e=>{const v=e.target.value;modify(i=>{i.allyInt=v===""?undefined:Math.max(-5,Math.min(10,Math.floor(+v)));},"ИНТ носителя");}}/></label>}
      <label>Проверка или спасбросок СИЛ<input inputMode="numeric" type="number" value={test} onChange={e=>setTest(e.target.value)}/></label>
      <button disabled={!!str||!test||intelligence===undefined} onClick={()=>{
        spend(false,`СИЛ · ${test} ${formatMod(intelligence!)} = ${+test+intelligence!}`);setTest("");
      }}>Применить {intelligence!==undefined?formatMod(intelligence):"ИНТ"} · 1 заряд</button>
    </>}
    {id===pushShield&&<>
      <label>Попадание по носителю<select value={style} onChange={e=>setStyle(e.target.value)}>
        <option value="">Тип атаки</option><option value="ranged">Дальнобойная</option>
        <option value="melee">Рукопашная, в том числе заклинанием</option>
      </select></label>
      {!choice&&<p>Отталкивание доступно после рукопашного попадания.</p>}
    </>}
    {id==="infusion-boots-of-the-winding-path"&&effect.linked&&<>
      <label><input type="checkbox" checked={step} onChange={e=>setStep(e.target.checked)}/>
        Вижу свободное место в 15 фт, где уже был в этот ход</label>
      <button disabled={!step||!!lightBlock} onClick={()=>modify((_,x)=>{
        if(!wearer) spendEconomy(turnMut(x),"bonus","Сапоги извилистого пути");
        setStep(false);
      },"Телепортация · до 15 фт")}>Перенестись · бонусное действие</button>
    </>}
    {id===radiantWeapon&&<button disabled={!effect.linked||!!lightBlock} onClick={()=>modify((i,x)=>{
      if(!wearer) spendEconomy(turnMut(x),"bonus","Излучающее свет оружие");
      i.light=!i.light;
    },"Свет оружия")}>{effect.light?"Погасить":"Зажечь"} без затраты заряда</button>}
    {id===ring&&c.slotsUsed.slice(0,3).map((n,i)=>n>0?<button key={i} disabled={!!str||!!wearer||!!economyReason(c,"action")}
      onClick={()=>modify((_,x)=>{
        if(x.slotsUsed[i]>0&&!economyReason(x,"action")&&spendCharge(x,effect,false,"Восстановить ячейку")){
          x.slotsUsed[i]--;spendEconomy(turnMut(x),"action",name);
        }
      },name)}>Восстановить ячейку {i+1} ур.</button>:null)}
    {choice&&<button disabled={!!why} onClick={()=>spend(true,choice)}>{choice} · реакция и 1 заряд</button>}
    {why&&(choice||str)&&<p>{why}</p>}
    {max>0&&(effect.charges??0)<max&&<button className="secondary" onClick={()=>setDawn(true)}>Отметить рассвет</button>}
    {dawn&&<Modal open title="Рассвет" art={"feature:"+id} onClose={()=>setDawn(false)} footer={
      <button className="primary" onClick={()=>{
        setDawn(false);
        if(id===ring) modify((_,x)=>dawnCharge(x,effect,1),"Рассвет · "+name);
        else rollDamage("Рассвет · "+name,dice(1,die),{art:"feature:"+id,onResult:r=>modify((_,x)=>dawnCharge(x,effect,r.total),"Рассвет · "+name),
          verdict:n=>`${effect.charges} → ${Math.min(max,(effect.charges??0)+n)}/${max} зарядов`});
      }}>{id===ring?"Восстановить заряд":"Бросить 1к"+die}</button>
    }><p>Новый рассвет восстанавливает заряды один раз, до {max}.</p></Modal>}
  </div>;
}

function Item({c,sheet,item}:Props&{item:InvItem}) {
  const [to,setTo]=useState("");
  const [replace,ask]=useState(false);
  const update=useStore(s=>s.update);
  const s=c.profiles?.artificer;
  const wearer=holder(c,item.uid);
  const list=linked(c,item.uid);
  const stored=s?.stored?.uid===item.uid?s.stored:undefined;
  const spell=stored&&catalogFor(c).spells[stored.spell];
  const craft=s?.tinkering?.find(i=>i.uid===item.uid);
  const branded=s?.firearm===item.uid;
  const tools=s?.tools===item.uid;
  if(!wearer&&!list.length&&!stored&&!craft&&!branded&&!tools) return null;
  const reason=!wearer&&economyReason(c,"action");
  function give() {
    update(c.id,x=>{
      const it=x.inventory.find(i=>i.uid===item.uid);
      if(it) giveGear(x,it,wearer?"":to);
    },wearer?"Возвращение предмета":"Передача · "+to);
    setTo("");
  }
  return <>
    {tools&&<p>Подходящий инструмент · исчезнет при создании нового набора.</p>}
    {branded&&<p>Магическое огнестрельное оружие · +1к8 к одному броску урона заклинанием изобретателя через него.</p>}
    {craft&&<div className="gear-effect">
      <strong>{tinkeringModes[craft.mode]}</strong><p>{craft.text}</p>
      <button disabled={!!reason||!!wearer} onClick={()=>update(c.id,x=>{
        if(economyReason(x,"action"))return;
        spendEconomy(turnMut(x),"action","Снять свойство");
        const st=x.profiles?.artificer;
        if(st?.tinkering)st.tinkering=st.tinkering.filter(i=>i.uid!==item.uid);
      },"Снять свойство")}>Снять при касании · действие</button>
    </div>}
    <div className="gear-effect"><strong>Носитель · {wearer??c.name}</strong>
      {wearer?<button onClick={give}>Вернуть себе</button>:<details>
        <summary>Передать союзнику</summary>
        <p>Снять предмет и прекратить свою настройку. Инфузии и оставшиеся заряды сохранятся.</p>
        <label>Новый носитель<input value={to} maxLength={96} onChange={e=>setTo(e.target.value)}/></label>
        <button className="secondary" disabled={!to.trim()} onClick={give}>Подтвердить передачу</button>
      </details>}
    </div>
    {list.map(i=><Power key={i.id} c={c} sheet={sheet} effect={i}/>)}
    {stored&&spell&&<div className="gear-effect">
      <GameRow art={"spell:"+spell.id} title={spell.name} detail="Хранящий заклинания предмет" price={stored.left+"/"+stored.max}/>
      {stored.holderConcentrating&&<p>Концентрация у союзника</p>}
      {stored.left>0&&<>
        {spell.conc&&c.concentration&&!wearer&&<label><input type="checkbox" checked={replace} onChange={e=>ask(e.target.checked)}/>Завершить текущую концентрацию</label>}
        <button disabled={!!reason||!!(spell.conc&&c.concentration&&!wearer&&!replace)}
          onClick={()=>update(c.id,x=>{issueStoredSpell(x,item.uid,replace);},spell.name+" · "+(wearer??c.name))}>
          {wearer?"Отметить выпуск союзником":"Выпустить заклинание"} · действие носителя</button>
        {reason&&<p>{reason}</p>}
      </>}
    </div>}
    {s?.events?.slice(0,2).map((v,i)=><p key={i}>{v}</p>)}
  </>;
}

export function InfusionList({c,sheet,known=false}:Props&{known?:boolean}) {
  const [show,setShow]=useState("");
  const cat=catalogFor(c);
  const learned=artKnown(c);
  const all=infused(c);
  const limit=artLimit(c);
  const stored=c.profiles?.artificer?.stored;
  const it=stored&&c.inventory.find(i=>i.uid===stored.uid);
  const events=c.profiles?.artificer?.events??[];
  return <section className="game-group">
    <h3 className="game-heading">Изучено {learned.length}/{limit.known} · На предметах {all.length}/{limit.max}</h3>
    {all.map(i=>{
      const item=c.inventory.find(v=>v.uid===i.uid);
      if(!item) return null;
      const act=()=>setShow(i.uid);
      return <GameRow key={i.id} art={itemArt(item)} title={instanceName(c,item)} onTap={act} onInfo={act}
        detail={infusionName(c,i).split(" · ")[0]+" · "+(holder(c,i.uid)??c.name)}
        price={i.charges!==undefined?i.charges+"/"+infusionCharges(i.id):i.linked?"Настроено":undefined}/>;
    })}
    {it&&stored&&<GameRow title={inventoryName(it,cat)} art={"spell:"+stored.spell}
      detail={cat.spells[stored.spell]?.name+" · "+(holder(c,it.uid)??c.name)}
      price={stored.left+"/"+stored.max} onTap={()=>setShow(stored.uid)} onInfo={()=>setShow(stored.uid)}/>}
    {known&&<>
      <p>Наложение инфузий доступно при завершении продолжительного отдыха.</p>
      {learned.filter(k=>!all.some(i=>i.id===k)).map(k=><details key={k}><summary>{cat.features[k]?.name}</summary>
        {cat.features[k]?.desc.map((p,n)=><p key={n}>{p}</p>)}</details>)}
      <details><summary>Все инфузии по уровню</summary>
        {Object.values(cat.features).filter(f=>f.id.startsWith("infusion-")&&!learned.includes(f.id))
          .sort((a,b)=>a.level-b.level).map(f=><details key={f.id}><summary>{f.level} · {f.name}</summary>
            {f.desc.map((p,n)=><p key={n}>{p}</p>)}</details>)}
      </details>
    </>}
    {!!events.length&&<details><summary>История предметов</summary>{events.map((e,n)=><p key={n}>{e}</p>)}</details>}
    {show&&<ItemInfo c={c} sheet={sheet} uid={show} onClose={()=>setShow("")}/>}
  </section>;
}

export function Elixirs({c,sheet}:Props) {
  const [pick,set]=useState<number>();
  const [to,setTo]=useState("");
  const update=useStore(s=>s.update);
  const list=c.profiles?.artificer?.elixirs??[];
  const extra=c.profiles?.artificer?.reagents;
  if(!list.length&&!extra) return null;
  const bottle=pick===undefined?undefined:list[pick];
  const why=extra?"Сначала бросьте временные хиты.":
    bottle&&!c.inventory.some(i=>i.uid===bottle.uid&&carriedBySelf(c,i))?"Склянка не у вас.":economyReason(c,"action");
  function useBottle(){
    if(!bottle||pick===undefined||why) return;
    set(undefined);
    const drink=(amount?:number)=>update(c.id,x=>{takeElixir(x,sheet,pick,to,amount);},"Эликсир · "+elixirNames[bottle.kind]);
    if(bottle.kind===1) rollDamage("Эликсир лечения",add(dice(2,4),flat(sheet.mods.int)),{art:"feature:alchemist-experimental-elixir",onResult:r=>drink(r.total)});
    else drink();
  }
  return <section className="game-group">
    <h3 className="game-heading">Эликсиры · {list.length}</h3>
    {extra&&<GameRow title="Восстанавливающие реагенты" art="feature:alchemist-restorative-reagents"
      detail={(extra.target||c.name)+" · временные хиты, минимум 1"} price={"2к6 "+formatMod(extra.bonus)}
      onTap={()=>rollDamage("Восстанавливающие реагенты",add(dice(2,6),flat(extra.bonus)),{
        art:"feature:alchemist-restorative-reagents",
        verdict:t=>!extra.target&&Math.max(t,1)<=c.hp.temp?"Сохраняются прежние временные хиты.":
          (extra.target||c.name)+" · "+Math.max(1,t)+" временных хитов",
        onResult:r=>update(c.id,x=>{giveReagents(x,r.total);},"Восстанавливающие реагенты"),
      })}/>}
    {list.map((b,n)=><GameRow key={n} title={elixirNames[b.kind].replace(" + ИНТ"," "+formatMod(sheet.mods.int))}
      art="feature:alchemist-experimental-elixir" detail={"Грань к6 · "+b.kind} onTap={()=>{set(n);setTo("");}}/>)}
    {bottle&&<Modal open title="Выпить эликсир" onClose={()=>set(undefined)} footer={<button className="primary" disabled={!!why}
      onClick={useBottle}>{to.trim()?"Дать эликсир":"Выпить"} · действие</button>}>
      <p>{elixirNames[bottle.kind]}</p>
      {artLevel(c)>=9&&<p>Дополнительно 2к6 {formatMod(sheet.mods.int)} временных хитов, минимум 1. Сохраняется большее значение.</p>}
      <label>Недееспособный союзник<input maxLength={80} value={to} placeholder="Оставьте пустым для себя" onChange={e=>setTo(e.target.value)}/></label>
      {why&&<p>{why}</p>}
    </Modal>}
  </section>;
}

export default {
  classId:"artificer", Item,
  Section:({c,sheet})=>artLevel(c)<2?null:<>
    <Elixirs c={c} sheet={sheet}/><InfusionList c={c} sheet={sheet}/>
  </>,
} satisfies GearProfile;
