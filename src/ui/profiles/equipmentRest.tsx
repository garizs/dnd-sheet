import { useState } from "react";
import { catalogFor } from "../../data/personal";
import type { Character, InvItem } from "../../rules/character";
import { derive, inventoryName, type Sheet } from "../../rules/derive";
import { attuneLimit } from "../../rules/attune";
import { artKnown, artLevel, artLimit, artSub, infused, needsLink, type Infusion } from "../../rules/profiles/artificer";
import { alchemy, applyEquipmentRest, availableStoredSpells, canStore, elixirLimit, infusionProblem, infusionSlots,
  resistances, rescue, smithTools, vessels, toolsForWork, focusItems, type EquipmentPlan } from "../../rules/profiles/equipmentRest";
import { itemArt } from "../Art";
import { ApplyButton, MechanicRow } from "../library/Mechanics";
import { Balance } from "../Cost";
import { damageName } from "../tabs/ItemVisual";

const partNames={armor:"Панцирь",boots:"Сапоги",helmet:"Шлем",weapon:"Оружие"};
export function instanceName(c:Character,item:InvItem) {
  const name=inventoryName(item,catalogFor(c));
  const siblings=c.inventory.filter(x=>inventoryName(x,catalogFor(c))===name);
  if(siblings.length<2) return name;
  return name+" №"+(siblings.findIndex(x=>x.uid===item.uid)+1);
}
export function infusionName(c:Character,i:Infusion) {
  const item=c.inventory.find(x=>x.uid===i.uid);
  return [catalogFor(c).features[i.id]?.name,item&&instanceName(c,item),i.part&&partNames[i.part]].filter(Boolean).join(" · ");
}

type Props={c:Character;sheet:Sheet;kind:"short"|"long";plan?:EquipmentPlan;setPlan:(plan:EquipmentPlan)=>void};
export function EquipmentRest({c,sheet,kind,plan={},setPlan}:Props) {
  const [id,pick]=useState("");
  const [attune,setAttune]=useState(false);
  const [res,setRes]=useState("");
  const [msg,setMsg]=useState("");
  const [store,setStore]=useState("");
  const [spell,setSpell]=useState("");
  const level=artLevel(c);
  if(level<2) return null;
  const long=kind==="long";
  const smith=level>=3&&artSub(c)==="armorer";
  if(!long&&level<3) return null;
  const cat=catalogFor(c);
  const clone=structuredClone(c);
  const issue=applyEquipmentRest(clone,sheet,kind,plan);
  const draft=issue?c:clone;
  const limit=artLimit(draft);
  const known=artKnown(c);
  const link=needsLink(c,id);
  const preview=derive(draft);
  const room=attuneLimit(c)-preview.attuned;
  const prior=infused(draft).find(i=>i.id===id)??(infused(draft).length>=limit.max?infused(draft)[0]:undefined);
  const discarded=infused(c).filter(i=>!infused(draft).some(n=>n.id===i.id&&n.uid===i.uid));
  const remaining=plan.infusions??[];
  function edit(changes:EquipmentPlan) {setMsg("");setPlan({...plan,...changes});}
  function add(i:Infusion){
    const next={...plan,infusions:[...remaining,i]};
    const problem=applyEquipmentRest(structuredClone(c),sheet,kind,next);
    if(problem){setMsg(problem);return;}
    setPlan(next);setMsg("");pick("");setAttune(false);setRes("");
  }
  return <>
    {smith&&<details className="gear-attune">
      <summary>Модель особого доспеха</summary>
      {smithTools(c)?<>
        <label>Доспех<select value={plan.armor??c.profiles?.artificer?.armor??""} onChange={e=>edit({armor:e.target.value})}>
          <option value="">Выберите свой доспех</option>
          {sheet.items.filter(x=>x.base?.armor&&x.base.armor.cat!=="shield").map(({item:i})=><option value={i.uid} key={i.uid}>{instanceName(c,i)}</option>)}
        </select></label>
        <label>Модель<select value={plan.model??""} onChange={e=>edit({model:e.target.value as EquipmentPlan["model"]||undefined})}>
          <option value="">Без изменений</option><option value="guardian">Страж · Громовые перчатки</option>
          <option value="infiltrator">Лазутчик · Метатель молний</option>
        </select></label>
      </>:<p>Для смены модели нужны инструменты кузнеца.</p>}
    </details>}
    {long&&<details className="gear-attune">
      <summary>Инфузии · <Balance left={infused(draft).length} max={limit.max}/> на предметах</summary>
      <p>Известно <Balance left={known.length} max={limit.known}/> · настройка <Balance left={preview.attuned} max={attuneLimit(c)}/> · КД {sheet.ac.value} → {preview.ac.value}</p>
      {limit.extra>0&&<p>Два дополнительных места только для частей особого доспеха.</p>}
      {discarded.map(i=><p key={i.id}>Прекратится · {infusionName(c,i)}</p>)}
      {remaining.map((i,n)=><MechanicRow kind="choice" key={n} className="bond-choice" selected
        art={"feature:"+i.id} size={34} title={infusionName(draft,i)} detail={[i.linked&&"Настройка","Отменить выбор"]}
        onTap={()=>edit({infusions:remaining.filter((_,k)=>k!==n)})} />)}
      {known.length?<label>Известная инфузия<select value={id} onChange={e=>{pick(e.target.value);setMsg("");setAttune(false);}}>
        <option value="">Выберите инфузию</option>
        {known.map(key=><option key={key} value={key} disabled={remaining.some(i=>i.id===key)}>{cat.features[key]?.name}</option>)}
      </select></label>:<p>Выберите известные инфузии в развитии героя.</p>}
      {id&&<>
        <p>{cat.features[id]?.desc?.[0]}</p>
        {prior&&<p>При добавлении прекратится · {infusionName(draft,prior)}</p>}
        {link&&<>
          <ApplyButton intent="secondary" aria-pressed={!attune} onClick={()=>setAttune(false)}>Позже</ApplyButton>
          <ApplyButton intent="secondary" aria-pressed={attune} disabled={!room&&!prior?.linked} onClick={()=>setAttune(true)}>Настроиться сейчас</ApplyButton>
          {!room&&!prior?.linked&&<p>Все места настройки заняты.</p>}
        </>}
        {id==="infusion-resistant-armor"&&<label>Сопротивление<select value={res} onChange={e=>setRes(e.target.value)}>
          <option value="">Выберите тип</option>
          {resistances.map(k=><option key={k} value={k}>{damageName(k)}</option>)}
        </select></label>}
        {draft.inventory.flatMap(item=>infusionSlots(draft,item).map(part=>{
          const selection={uid:item.uid,id,part,linked:link&&attune,resistance:id==="infusion-resistant-armor"?res:undefined};
          const reason=infusionProblem(draft,selection);
          return <MechanicRow kind="choice" key={item.uid+"-"+part} className="bond-choice"
            disabled={!!reason} reason={reason} onTap={()=>add(selection)} art={itemArt(item)} size={32}
            title={instanceName(draft,item)+(part?" · "+partNames[part]:"")} />;
        }))}
      </>}
      {msg&&<p role="alert">{msg}</p>}
    </details>}
    {long&&artSub(c)==="alchemist"&&level>=3&&<details className="gear-attune"><summary>Экспериментальный эликсир</summary>
      {!alchemy(c)||!vessels(c).length?<p>Нужны инструменты алхимика и пустые ёмкости.</p>:<>
        <p>Для каждого эликсира при завершении отдыха выпадет к6. Прежние эликсиры исчезнут.</p>
        <label>Количество<select value={plan.bottles??0} onChange={e=>edit({bottles:Number(e.target.value)})}>
          {Array.from({length:Math.min(elixirLimit(c),vessels(c).length)+1},(_,n)=><option key={n}>{n}</option>)}
        </select></label>
      </>}
    </details>}
    {long&&level>=11&&<details className="gear-attune"><summary>Хранящий заклинания предмет</summary>
      <label>Оружие или фокусировка<select value={store} onChange={e=>setStore(e.target.value)}>
        <option value="">Выберите предмет</option>
        {draft.inventory.map(i=><option key={i.uid} value={i.uid} disabled={!canStore(draft,i)}>{instanceName(draft,i)}</option>)}
      </select></label>
      <label>Заклинание за действие<select value={spell} onChange={e=>setSpell(e.target.value)}>
        <option value="">Выберите заклинание</option>
        {availableStoredSpells(c).map(s=><option key={s.id} value={s.id}>{s.level} · {s.name}</option>)}
      </select></label>
      <ApplyButton intent="secondary" price={{kind:"quantity",text:Math.max(2,sheet.mods.int*2)+" выпусков"}} disabled={!store||!spell} onClick={()=>edit({store:{uid:store,spell}})}>Записать при завершении</ApplyButton>
      {plan.store&&<p>{cat.spells[plan.store.spell]?.name} заменит прежнюю запись. <ApplyButton intent="secondary" onClick={()=>edit({store:undefined})}>Отменить запись</ApplyButton></p>}
    </details>}
    {level>=3&&<details className="gear-attune">
      <summary>Подходящий инструмент</summary>
      <p>Час работы · прежний созданный набор исчезнет при замене.</p>
      {toolsForWork(c)?<label>Создать набор<select value={plan.tools??""} onChange={e=>edit({tools:e.target.value||undefined})}>
        <option value="">Без изменений</option>
        {cat.equipmentList.filter(i=>i.sub==="Artisan's Tools").map(i=><option key={i.id} value={i.id}>{i.name}</option>)}
      </select></label>:<p>Нужны воровские или ремесленные инструменты.</p>}
    </details>}
    {long&&level>=5&&artSub(c)==="artillerist"&&<details className="gear-attune">
      <summary>Магическое огнестрельное оружие</summary>
      <p>Нанесите символы инструментами резчика. Прежние знаки исчезнут.</p>
      <label>Палочка, жезл или посох<select value={plan.firearm??""} onChange={e=>edit({firearm:e.target.value||undefined})}>
        <option value="">Без изменений</option>
        {focusItems(c).map(i=><option key={i.uid} value={i.uid}>{instanceName(c,i)}</option>)}
      </select></label>
    </details>}
    {issue&&<p role="alert">{issue}</p>}
  </>;
}

export function EquipmentRescue({c,onChoose}:{c:Character;sheet:Sheet;onChoose:(pay:(x:Character)=>boolean)=>void}) {
  return <details className="gear-attune"><summary>Душа изобретения · 1 хит</summary>
    <p>Выберите инфузию для прекращения. Предмет останется у носителя.</p>
    {infused(c).map(i=><MechanicRow kind="choice" className="bond-choice" key={i.id}
      onTap={()=>onChoose(x=>rescue(x,i.uid,i.id))} art={"feature:"+i.id} size={36} title={infusionName(c,i)} />)}
  </details>;
}
