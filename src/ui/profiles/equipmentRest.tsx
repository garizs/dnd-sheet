import { Disclosure, DisclosureSummary } from "../library/Disclosure";
import { SystemMessage } from "../library/Notice";
import { SelectField } from "../library/Fields";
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
import { damageLabel } from "../library/damage";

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
    {smith&&<Disclosure className="gear-attune">
      <DisclosureSummary>Модель особого доспеха</DisclosureSummary>
      {smithTools(c)?<>
        <label>Доспех<SelectField value={plan.armor??c.profiles?.artificer?.armor??""} onChange={e=>edit({armor:e.target.value})}>
          <option value="">Выберите свой доспех</option>
          {sheet.items.filter(x=>x.base?.armor&&x.base.armor.cat!=="shield").map(({item:i})=><option value={i.uid} key={i.uid}>{instanceName(c,i)}</option>)}
        </SelectField></label>
        <label>Модель<SelectField value={plan.model??""} onChange={e=>edit({model:e.target.value as EquipmentPlan["model"]||undefined})}>
          <option value="">Без изменений</option><option value="guardian">Страж · Громовые перчатки</option>
          <option value="infiltrator">Лазутчик · Метатель молний</option>
        </SelectField></label>
      </>:<p>Для смены модели нужны инструменты кузнеца.</p>}
    </Disclosure>}
    {long&&<Disclosure className="gear-attune">
      <DisclosureSummary>Инфузии · <Balance left={infused(draft).length} max={limit.max}/> на предметах</DisclosureSummary>
      <p>Известно <Balance left={known.length} max={limit.known}/> · настройка <Balance left={preview.attuned} max={attuneLimit(c)}/> · КД {sheet.ac.value} → {preview.ac.value}</p>
      {limit.extra>0&&<p>Два дополнительных места только для частей особого доспеха.</p>}
      {discarded.map(i=><p key={i.id}>Прекратится · {infusionName(c,i)}</p>)}
      {remaining.map((i,n)=><MechanicRow kind="choice" key={n} className="bond-choice" selected
        art={"feature:"+i.id} size={34} title={infusionName(draft,i)} detail={[i.linked&&"Настройка","Отменить выбор"]}
        onTap={()=>edit({infusions:remaining.filter((_,k)=>k!==n)})} />)}
      {known.length?<label>Известная инфузия<SelectField value={id} onChange={e=>{pick(e.target.value);setMsg("");setAttune(false);}}>
        <option value="">Выберите инфузию</option>
        {known.map(key=><option key={key} value={key} disabled={remaining.some(i=>i.id===key)}>{cat.features[key]?.name}</option>)}
      </SelectField></label>:<p>Выберите известные инфузии в развитии героя.</p>}
      {id&&<>
        <p>{cat.features[id]?.desc?.[0]}</p>
        {prior&&<p>При добавлении прекратится · {infusionName(draft,prior)}</p>}
        {link&&<>
          <ApplyButton intent="secondary" aria-pressed={!attune} onClick={()=>setAttune(false)}>Позже</ApplyButton>
          <ApplyButton intent="secondary" aria-pressed={attune} disabled={!room&&!prior?.linked} onClick={()=>setAttune(true)}>Настроиться сейчас</ApplyButton>
          {!room&&!prior?.linked&&<p>Все места настройки заняты.</p>}
        </>}
        {id==="infusion-resistant-armor"&&<label>Сопротивление<SelectField value={res} onValueChange={setRes}>
          <option value="">Выберите тип</option>
          {resistances.map(k=><option key={k} value={k}>{damageLabel(k)}</option>)}
        </SelectField></label>}
        {draft.inventory.flatMap(item=>infusionSlots(draft,item).map(part=>{
          const selection={uid:item.uid,id,part,linked:link&&attune,resistance:id==="infusion-resistant-armor"?res:undefined};
          const reason=infusionProblem(draft,selection);
          return <MechanicRow kind="choice" key={item.uid+"-"+part} className="bond-choice"
            disabled={!!reason} reason={reason} onTap={()=>add(selection)} art={itemArt(item)} size={32}
            title={instanceName(draft,item)+(part?" · "+partNames[part]:"")} />;
        }))}
      </>}
      {msg&&<SystemMessage as="p" role="alert">{msg}</SystemMessage>}
    </Disclosure>}
    {long&&artSub(c)==="alchemist"&&level>=3&&<Disclosure className="gear-attune"><DisclosureSummary>Экспериментальный эликсир</DisclosureSummary>
      {!alchemy(c)||!vessels(c).length?<p>Нужны инструменты алхимика и пустые ёмкости.</p>:<>
        <p>Для каждого эликсира при завершении отдыха выпадет к6. Прежние эликсиры исчезнут.</p>
        <label>Количество<SelectField value={plan.bottles??0} onChange={e=>edit({bottles:Number(e.target.value)})}>
          {Array.from({length:Math.min(elixirLimit(c),vessels(c).length)+1},(_,n)=><option key={n}>{n}</option>)}
        </SelectField></label>
      </>}
    </Disclosure>}
    {long&&level>=11&&<Disclosure className="gear-attune"><DisclosureSummary>Хранящий заклинания предмет</DisclosureSummary>
      <label>Оружие или фокусировка<SelectField value={store} onValueChange={setStore}>
        <option value="">Выберите предмет</option>
        {draft.inventory.map(i=><option key={i.uid} value={i.uid} disabled={!canStore(draft,i)}>{instanceName(draft,i)}</option>)}
      </SelectField></label>
      <label>Заклинание за действие<SelectField value={spell} onValueChange={setSpell}>
        <option value="">Выберите заклинание</option>
        {availableStoredSpells(c).map(s=><option key={s.id} value={s.id}>{s.level} · {s.name}</option>)}
      </SelectField></label>
      <ApplyButton intent="secondary" price={{kind:"quantity",text:Math.max(2,sheet.mods.int*2)+" выпусков"}} disabled={!store||!spell} onClick={()=>edit({store:{uid:store,spell}})}>Записать при завершении</ApplyButton>
      {plan.store&&<p>{cat.spells[plan.store.spell]?.name} заменит прежнюю запись. <ApplyButton intent="secondary" onClick={()=>edit({store:undefined})}>Отменить запись</ApplyButton></p>}
    </Disclosure>}
    {level>=3&&<Disclosure className="gear-attune">
      <DisclosureSummary>Подходящий инструмент</DisclosureSummary>
      <p>Час работы · прежний созданный набор исчезнет при замене.</p>
      {toolsForWork(c)?<label>Создать набор<SelectField value={plan.tools??""} onChange={e=>edit({tools:e.target.value||undefined})}>
        <option value="">Без изменений</option>
        {cat.equipmentList.filter(i=>i.sub==="Artisan's Tools").map(i=><option key={i.id} value={i.id}>{i.name}</option>)}
      </SelectField></label>:<p>Нужны воровские или ремесленные инструменты.</p>}
    </Disclosure>}
    {long&&level>=5&&artSub(c)==="artillerist"&&<Disclosure className="gear-attune">
      <DisclosureSummary>Магическое огнестрельное оружие</DisclosureSummary>
      <p>Нанесите символы инструментами резчика. Прежние знаки исчезнут.</p>
      <label>Палочка, жезл или посох<SelectField value={plan.firearm??""} onChange={e=>edit({firearm:e.target.value||undefined})}>
        <option value="">Без изменений</option>
        {focusItems(c).map(i=><option key={i.uid} value={i.uid}>{instanceName(c,i)}</option>)}
      </SelectField></label>
    </Disclosure>}
    {issue&&<SystemMessage as="p" role="alert">{issue}</SystemMessage>}
  </>;
}

export function EquipmentRescue({c,onChoose}:{c:Character;sheet:Sheet;onChoose:(pay:(x:Character)=>boolean)=>void}) {
  return <Disclosure className="gear-attune"><DisclosureSummary>Душа изобретения · 1 хит</DisclosureSummary>
    <p>Выберите инфузию для прекращения. Предмет останется у носителя.</p>
    {infused(c).map(i=><MechanicRow kind="choice" className="bond-choice" key={i.id}
      onTap={()=>onChoose(x=>rescue(x,i.uid,i.id))} art={"feature:"+i.id} size={36} title={infusionName(c,i)} />)}
  </Disclosure>;
}
