import { stockPrice } from "../../rules/resourceView";
import { Disclosure, DisclosureSummary } from "@garizs/dnd-ui/Disclosure";
import { TextField } from "@garizs/dnd-ui/Fields";
import { useState } from "react";
import { catalogFor } from "../../data/personal";
import type { Character, InvItem } from "../../rules/character";
import { inventoryName, type Sheet } from "../../rules/derive";
import { artKnown, artLevel, artLimit, giveGear, holder, infusionCharges, infused, linked } from "../../rules/profiles/artificer";
import { Balance } from "@garizs/dnd-ui/Cost";
import { useStore } from "../../state/store";
import { itemArt } from "@garizs/dnd-ui/drawings";
import { ApplyButton, MechanicRow } from "@garizs/dnd-ui/Mechanics";
import type { GearProfile } from "../gearProfiles";
import { ItemInfo } from "../tabs/ItemInfo";
import { infusionName, instanceName } from "./equipmentRest";

type Props = { c: Character; sheet: Sheet };
function Item({c,sheet,item}:Props&{item:InvItem}) {
  const [to,setTo]=useState("");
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
  function give() {
    update(c.id,x=>{
      const it=x.inventory.find(i=>i.uid===item.uid);
      if(it) giveGear(x,it,wearer?"":to);
    },wearer?"Возвращение предмета":"Передача · "+to);
    setTo("");
  }
  return <>
    {tools&&<p>Подходящий инструмент · исчезнет при создании нового набора.</p>}
    {branded && <p>Магическое огнестрельное оружие</p>}
    {craft && <p>{craft.text}</p>}
    <div className="gear-effect"><strong>Носитель · {wearer??c.name}</strong>
      {wearer?<ApplyButton intent="secondary" onClick={give}>Вернуть себе</ApplyButton>:<Disclosure>
        <DisclosureSummary>Передать союзнику</DisclosureSummary>
        <p>Снять предмет и прекратить свою настройку. Инфузии и оставшиеся заряды сохранятся.</p>
        <label>Новый носитель<TextField value={to} maxLength={96} onValueChange={setTo}/></label>
        <ApplyButton intent="secondary" disabled={!to.trim()} onClick={give}>Подтвердить передачу</ApplyButton>
      </Disclosure>}
    </div>
    {list.map(i => <MechanicRow kind="item" key={i.id} art={"feature:"+i.id} title={infusionName(c,i)}
      price={i.charges === undefined ? undefined : { kind:"stock", left:i.charges, max:infusionCharges(i.id) }}/>)}
    {stored&&spell&&<div className="gear-effect">
      <MechanicRow kind="spell" art={"spell:"+spell.id} title={spell.name} detail="Хранилище заклинаний" price={stockPrice({compact:true,id:"spell-storing-item",c,sheet,left:stored.left,max:stored.max})}/>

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
  return <section className="game-group infusions">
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
      price={stockPrice({compact:true,id:"spell-storing-item",c,sheet,left:stored.left,max:stored.max})} onTap={()=>setShow(stored.uid)} onInfo={()=>setShow(stored.uid)}/>}
    {known&&<>
      <p>Наложение инфузий доступно при завершении долгого отдыха.</p>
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


export default {
  classId:"artificer", Item,
  Section:({c,sheet})=>artLevel(c)<2?null:<InfusionList c={c} sheet={sheet}/>,
} satisfies GearProfile;
