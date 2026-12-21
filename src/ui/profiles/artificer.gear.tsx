import { Disclosure, DisclosureSummary } from "../library/Disclosure";
import { CheckboxField, NumericField, SelectField, TextField } from "../library/Fields";
import { useState } from "react";
import { catalogFor } from "../../data/personal";
import type { Character, InvItem } from "../../rules/character";
import { inventoryName, type Sheet } from "../../rules/derive";
import { add, dice, flat, formatDice, formatMod } from "../../rules/dice";
import { artKnown, artLevel, artLimit, carriedBySelf, giveGear, holder, infusionCharges,
  infused, linked, needsLink, replicated, sharpener, type Infusion } from "../../rules/profiles/artificer";
import { Balance, SlotPrice } from "../Cost";
import { chargeReason, dawnCharge, elixirNames, giveReagents, issueStoredSpell, pushShield, radiantWeapon,
  ring, spendCharge, spendSharpener, strengthArmor, takeElixir, tinkeringModes } from "../../rules/profiles/artificerUse";
import { economyReason, spendEconomy, turnMut } from "../../rules/turn";
import { useStore } from "../../state/store";
import { itemArt } from "../Art";
import { ApplyButton, EffectsPreview, Facts, MechanicCard, MechanicRow, SaveDC, type EffectPart, type FactList, type Price } from "../library/Mechanics";
import type { GearProfile } from "../gearProfiles";
import { rollDamage } from "../roll";
import { ItemInfo } from "../tabs/ItemInfo";
import { infusionName, instanceName } from "./equipmentRest";

type Props={c:Character;sheet:Sheet};
const action:Price={kind:"action",text:"Действие"};
const bonus:Price={kind:"bonus",text:"Бонусное действие"};
const charge:Price={kind:"quantity",text:"1 заряд"};
const reaction:Price={kind:"all",prices:[{kind:"reaction",text:"Реакция"},charge]};
const sharpenerPrice:Price={kind:"all",prices:[{kind:"reaction",text:""},charge]};

/** The charge is on an item. The reaction belongs to whoever is wearing it. */
export function SharpenerRow({c,effect,onInfo,onSave}:{
  c:Character;effect:Infusion;onInfo?:()=>void;onSave?:()=>void;
}) {
  const item=c.inventory.find(i=>i.uid===effect.uid);
  if(!item)return null;
  const wearer=holder(c,item.uid);
  const reason=chargeReason(c,effect,true)||
    (!wearer&&!onSave&&!c.concentration?"Нет концентрации.":null);
  const owner=wearer||c.name||"Герой";
  return <MechanicRow kind="item" title={onSave?"Сохранить · Усилитель разума":"Усилитель разума"}
    art={"feature:"+sharpener} price={sharpenerPrice}
    detail={[owner+" · "+instanceName(c,item),{kind:"price",price:{kind:"stock",left:effect.charges??0,max:infusionCharges(effect.id)}}]}
    meta={[wearer&&"Вручную","При провале ТЕЛ на концентрацию"]} reason={reason}
    onTap={onSave??onInfo} onInfo={onInfo}/>;
}

function Power({c,sheet,effect}:{effect:Infusion}&Props) {
  const update=useStore(s=>s.update);
  const [test,setTest]=useState("");
  const [style,setStyle]=useState("");
  const [step,setStep]=useState(false);
  const [dawn,setDawn]=useState(false);
  const [confirmed,confirm]=useState<string>();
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
    {id===sharpener?<SharpenerRow c={c} effect={effect}/>:<MechanicRow kind="feature" title={name} detail={bond?effect.linked?"Настроено":"Нужна настройка":"Без настройки"}
      art={magic?"item:"+magic.id:"feature:"+id} price={max?{kind:"stock",left:effect.charges??0,max}:undefined}/>}
    {effect.resistance&&<Facts items={["Сопротивление", {kind:"damageType", type:effect.resistance}]} />}
    <Disclosure><DisclosureSummary>Свойства инфузии</DisclosureSummary>{(magic?magic.desc:catalogFor(c).features[id]?.desc)?.map((p,n)=><p key={n}>{p}</p>)}</Disclosure>
    {wearer&&bond&&<label><CheckboxField checked={!!effect.linked}
      onChange={()=>modify(i=>{i.linked=!i.linked;},"Настройка носителя")}/>{wearer} настроен на предмет</label>}
    {wearer&&effect.allyReaction&&<ApplyButton intent="secondary" onClick={()=>modify(i=>{delete i.allyReaction;},"Ход носителя")}>Начать ход носителя</ApplyButton>}
    {id===strengthArmor&&<>
      {wearer&&<label>Модификатор ИНТ носителя<NumericField inputMode="numeric" type="number" min={-5} max={10}
        value={effect.allyInt??""} onChange={e=>{const v=e.target.value;modify(i=>{i.allyInt=v===""?undefined:Math.max(-5,Math.min(10,Math.floor(+v)));},"ИНТ носителя");}}/></label>}
      <label>Проверка или спасбросок СИЛ<NumericField inputMode="numeric" type="number" value={test} onValueChange={setTest}/></label>
      <ApplyButton intent="secondary" price={charge} aria-label={`Применить ${intelligence!==undefined?formatMod(intelligence):"ИНТ"} · 1 заряд`} disabled={!!str||!test||intelligence===undefined} onClick={()=>{
        spend(false,`СИЛ · ${test} ${formatMod(intelligence!)} = ${+test+intelligence!}`);setTest("");
      }}>Применить {intelligence!==undefined?formatMod(intelligence):"ИНТ"}</ApplyButton>
    </>}
    {id===pushShield&&<>
      <label>Попадание по носителю<SelectField value={style} onValueChange={setStyle}>
        <option value="">Тип атаки</option><option value="ranged">Дальнобойная</option>
        <option value="melee">Рукопашная, в том числе заклинанием</option>
      </SelectField></label>
      {!choice&&<p>Отталкивание доступно после рукопашного попадания.</p>}
    </>}
    {id==="infusion-boots-of-the-winding-path"&&effect.linked&&<>
      <label><CheckboxField checked={step} onCheckedChange={setStep}/>
        Вижу свободное место в 15 фт, где уже был в этот ход</label>
      <ApplyButton intent="secondary" price={bonus} aria-label="Перенестись · бонусное действие" disabled={!step||!!lightBlock} onClick={()=>modify((_,x)=>{
        if(!wearer) spendEconomy(turnMut(x),"bonus","Сапоги извилистого пути");
        setStep(false);
      },"Телепортация · до 15 фт")}>Перенестись</ApplyButton>
    </>}
    {id===radiantWeapon&&<ApplyButton intent="secondary" price={bonus} disabled={!effect.linked||!!lightBlock} onClick={()=>modify((i,x)=>{
      if(!wearer) spendEconomy(turnMut(x),"bonus","Излучающее свет оружие");
      i.light=!i.light;
    },"Свет оружия")}>{effect.light?"Погасить":"Зажечь"} без затраты заряда</ApplyButton>}
    {id===ring&&c.slotsUsed.slice(0,3).map((n,i)=>n>0?<ApplyButton intent="secondary" key={i} price={{kind:"all",prices:[action,charge]}} aria-label={"Восстановить ячейку "+(i+1)+" ур."} disabled={!!str||!!wearer||!!economyReason(c,"action")}
      onClick={()=>modify((_,x)=>{
        if(x.slotsUsed[i]>0&&!economyReason(x,"action")&&spendCharge(x,effect,false,"Восстановить ячейку")){
          x.slotsUsed[i]--;spendEconomy(turnMut(x),"action",name);
        }
      },name)}>Восстановить ячейку <SlotPrice slot={{source:"spell",level:i+1}} mode="cost" compact/></ApplyButton>:null)}
    {id===sharpener&&wearer&&!why&&<CheckboxField checked={confirmed===wearer}
      label={wearer+" носит предмет и провалил спасбросок ТЕЛ на концентрацию"}
      onCheckedChange={v=>confirm(v?wearer:undefined)}/>}
    {choice&&<ApplyButton intent="secondary" price={reaction} aria-label={choice+" · реакция и 1 заряд"}
      disabled={!!why||id===sharpener&&confirmed!==wearer} onClick={()=>{
        if(id!==sharpener){spend(true,choice);return;}
        if(!wearer||wearer!==confirmed)return;
        modify((_,x)=>{spendSharpener(x,uid,wearer);},name+" · "+choice);
        confirm(undefined);
      }}>
      {id===radiantWeapon?<>Ослепить <SaveDC ability="ТЕЛ" dc={dc}/></>:choice}</ApplyButton>}
    {why&&id!==sharpener&&(choice||str)&&<p>{why}</p>}
    {max>0&&(effect.charges??0)<max&&<ApplyButton intent="secondary" onClick={()=>setDawn(true)}>Отметить рассвет</ApplyButton>}
    {dawn&&<MechanicCard kind="resource" mode="apply" open title="Рассвет"
      effects={[{kind:"other",label:"Заряды",formula:id===ring?"1":formatDice(dice(1,die))}]} art={"feature:"+id} onClose={()=>setDawn(false)} footer={
      <ApplyButton intent="primary" onClick={()=>{
        setDawn(false);
        if(id===ring) modify((_,x)=>dawnCharge(x,effect,1),"Рассвет · "+name);
        else rollDamage("Рассвет · "+name,dice(1,die),{effectKind:"other",art:"feature:"+id,onResult:r=>modify((_,x)=>dawnCharge(x,effect,r.total),"Рассвет · "+name),
          verdict:n=>`${effect.charges} → ${Math.min(max,(effect.charges??0)+n)}/${max} зарядов`});
      }}>{id===ring?"Восстановить заряд":"Бросить 1к"+die}</ApplyButton>
    }><p>Новый рассвет восстанавливает заряды один раз, до {max}.</p></MechanicCard>}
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
    {branded&&<EffectsPreview caption="Магическое огнестрельное оружие" parts={[
      {formula:"1к8",conditional:true,note:"К одному броску урона заклинанием изобретателя через это оружие"},
    ]}/>}
    {craft&&<div className="gear-effect">
      <strong>{tinkeringModes[craft.mode]}</strong><p>{craft.text}</p>
      <ApplyButton intent="secondary" price={action} aria-label="Снять при касании · действие" disabled={!!reason||!!wearer} onClick={()=>update(c.id,x=>{
        if(economyReason(x,"action"))return;
        spendEconomy(turnMut(x),"action","Снять свойство");
        const st=x.profiles?.artificer;
        if(st?.tinkering)st.tinkering=st.tinkering.filter(i=>i.uid!==item.uid);
      },"Снять свойство")}>Снять при касании</ApplyButton>
    </div>}
    <div className="gear-effect"><strong>Носитель · {wearer??c.name}</strong>
      {wearer?<ApplyButton intent="secondary" onClick={give}>Вернуть себе</ApplyButton>:<Disclosure>
        <DisclosureSummary>Передать союзнику</DisclosureSummary>
        <p>Снять предмет и прекратить свою настройку. Инфузии и оставшиеся заряды сохранятся.</p>
        <label>Новый носитель<TextField value={to} maxLength={96} onValueChange={setTo}/></label>
        <ApplyButton intent="secondary" disabled={!to.trim()} onClick={give}>Подтвердить передачу</ApplyButton>
      </Disclosure>}
    </div>
    {list.map(i=><Power key={i.id+":"+(wearer??"")} c={c} sheet={sheet} effect={i}/>)}
    {stored&&spell&&<div className="gear-effect">
      <MechanicRow kind="spell" art={"spell:"+spell.id} title={spell.name} detail="Хранящий заклинания предмет" price={{kind:"stock",compact:true,id:"spell-storing-item",c,sheet,left:stored.left,max:stored.max}}/>
      {stored.holderConcentrating&&<Facts items={{kind:"concentration",text:"Концентрация у союзника"}}/>}
      {stored.left>0&&<>
        {spell.conc&&c.concentration&&!wearer&&<label><CheckboxField checked={replace} onCheckedChange={ask}/>Завершить текущую концентрацию</label>}
        <ApplyButton intent="secondary" price={{kind:"action",text:"Действие носителя"}}
          aria-label={(wearer?"Отметить выпуск союзником":"Выпустить заклинание")+" · действие носителя"}
          disabled={!!reason||!!(spell.conc&&c.concentration&&!wearer&&!replace)}
          onClick={()=>update(c.id,x=>{issueStoredSpell(x,item.uid,replace);},spell.name+" · "+(wearer??c.name))}>
          {wearer?"Отметить выпуск союзником":"Выпустить заклинание"}</ApplyButton>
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
    <h3 className="game-heading">Изучено <Balance left={learned.length} max={limit.known}/> · На предметах <Balance left={all.length} max={limit.max}/></h3>
    {all.map(i=>{
      const item=c.inventory.find(v=>v.uid===i.uid);
      if(!item) return null;
      const act=()=>setShow(i.uid);
      return <MechanicRow kind="item" key={i.id} art={itemArt(item)} title={instanceName(c,item)} onTap={act} onInfo={act}
        detail={infusionName(c,i).split(" · ")[0]+" · "+(holder(c,i.uid)??c.name)}
        price={i.charges!==undefined?{kind:"stock",left:i.charges,max:infusionCharges(i.id)}:i.linked?{kind:"selected",text:"Настроено"}:undefined}/>;
    })}
    {it&&stored&&<MechanicRow kind="item" title={inventoryName(it,cat)} art={"spell:"+stored.spell}
      detail={cat.spells[stored.spell]?.name+" · "+(holder(c,it.uid)??c.name)}
      price={{kind:"stock",compact:true,id:"spell-storing-item",c,sheet,left:stored.left,max:stored.max}} onTap={()=>setShow(stored.uid)} onInfo={()=>setShow(stored.uid)}/>}
    {known&&<>
      <p>Наложение инфузий доступно при завершении продолжительного отдыха.</p>
      {learned.filter(k=>!all.some(i=>i.id===k)).map(k=><Disclosure key={k}><DisclosureSummary>{cat.features[k]?.name}</DisclosureSummary>
        {cat.features[k]?.desc.map((p,n)=><p key={n}>{p}</p>)}</Disclosure>)}
      <Disclosure><DisclosureSummary>Все инфузии по уровню</DisclosureSummary>
        {Object.values(cat.features).filter(f=>f.id.startsWith("infusion-")&&!learned.includes(f.id))
          .sort((a,b)=>a.level-b.level).map(f=><Disclosure key={f.id}><DisclosureSummary>{f.level} · {f.name}</DisclosureSummary>
            {f.desc.map((p,n)=><p key={n}>{p}</p>)}</Disclosure>)}
      </Disclosure>
    </>}
    {!!events.length&&<Disclosure><DisclosureSummary>История предметов</DisclosureSummary>{events.map((e,n)=><p key={n}>{e}</p>)}</Disclosure>}
    {show&&<ItemInfo c={c} sheet={sheet} uid={show} onClose={()=>setShow("")}/>}
  </section>;
}

function elixirView(kind:number, intelligence:number): {title:string;detail:FactList; effects?:EffectPart[]} {
  const title=elixirNames[kind].split(" · ")[0];
  const duration=(text:string)=>({kind:"duration" as const,text});
  switch(kind) {
    case 1: return {title,detail:undefined,effects:[{kind:"heal",formula:formatDice(add(dice(2,4),flat(intelligence)))}]};
    case 2: return {title,detail:[{kind:"speed",text:"+10 фт"},duration("1 час")]};
    case 3: return {title,detail:[{kind:"armor",text:"КД +1"},duration("10 минут")]};
    case 4: return {title,detail:duration("1 минута"),effects:[{formula:"1к4",note:"К атакам и спасброскам"}]};
    case 5: return {title,detail:[{kind:"speed",text:"10 фт"},duration("10 минут")]};
    default: return {title,detail:["Изменение облика",duration("10 минут")]};
  }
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
    if(bottle.kind===1) rollDamage("Эликсир лечения",add(dice(2,4),flat(sheet.mods.int)),{effectKind:"heal",art:"feature:alchemist-experimental-elixir",onResult:r=>drink(r.total)});
    else drink();
  }
  return <section className="game-group">
    <h3 className="game-heading">Эликсиры · {list.length}</h3>
    {extra&&<MechanicRow kind="roll" title="Восстанавливающие реагенты" art="feature:alchemist-restorative-reagents"
      detail={{kind:"target",text:extra.target||c.name}}
      effects={[{kind:"temp",formula:formatDice(add(dice(2,6),flat(extra.bonus))),note:"Минимум 1"}]}
      onTap={()=>rollDamage("Восстанавливающие реагенты",add(dice(2,6),flat(extra.bonus)),{
        art:"feature:alchemist-restorative-reagents",effectKind:"temp",
        verdict:t=>!extra.target&&Math.max(t,1)<=c.hp.temp?"Сохраняются прежние временные хиты.":
          (extra.target||c.name)+" · "+Math.max(1,t)+" временных хитов",
        onResult:r=>update(c.id,x=>{giveReagents(x,r.total);},"Восстанавливающие реагенты"),
      })}/>}
    {list.map((b,n)=><MechanicRow key={n} kind="item" {...elixirView(b.kind,sheet.mods.int)}
      label={b.kind===1?"Лечение · "+formatDice(add(dice(2,4),flat(sheet.mods.int))):elixirNames[b.kind]}
      art="feature:alchemist-experimental-elixir" price={action}
      meta={{kind:"die",die:6,text:`Грань к6 · ${b.kind}`}} onTap={()=>{set(n);setTo("");}}/>)}
    {bottle&&<MechanicCard kind="item" mode={why?"blocked":"apply"} open title="Выпить эликсир"
      subtitle={elixirView(bottle.kind,sheet.mods.int).title} detail={elixirView(bottle.kind,sheet.mods.int).detail}
      effects={elixirView(bottle.kind,sheet.mods.int).effects} price={action} reason={why}
      onClose={()=>set(undefined)} footer={<ApplyButton intent="primary" disabled={!!why}
      aria-label={(to.trim()?"Дать эликсир":"Выпить")+" · действие"} onClick={useBottle}>{to.trim()?"Дать эликсир":"Выпить"}</ApplyButton>}>
      {artLevel(c)>=9&&<EffectsPreview mode="card" caption="Дополнительно" parts={[
        {kind:"temp",formula:formatDice(add(dice(2,6),flat(sheet.mods.int))),note:"Минимум 1. Сохраняется большее значение."}
      ]}/>}
      <label>Недееспособный союзник<TextField maxLength={80} value={to} placeholder="Оставьте пустым для себя" onValueChange={setTo}/></label>
    </MechanicCard>}
  </section>;
}

export default {
  classId:"artificer", Item,
  Section:({c,sheet})=>artLevel(c)<2?null:<>
    <Elixirs c={c} sheet={sheet}/><InfusionList c={c} sheet={sheet}/>
  </>,
} satisfies GearProfile;
