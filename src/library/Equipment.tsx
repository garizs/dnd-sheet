import { weaponEffects, damagePreview } from "../rules/weaponDamage";
import { useState } from "react";
import { catalog } from "../data/catalog";
import { blankCharacter, type Character, type InvItem } from "../rules/character";
import { attuneLimit, attuneReason, linkedItems, applyAttune, type AttuneChoice } from "../rules/attune";
import { gearItem, setEquipped, setOffHand, offHandReason } from "../rules/itemGear";
import { derive } from "../rules/derive";
import { equipmentAction } from "../rules/itemEquipment";
import { Balance } from "@garizs/dnd-ui/Cost";
import { ApplyButton, Facts, MechanicCard, MechanicRow } from "@garizs/dnd-ui/Mechanics";
import { RulesText } from "@garizs/dnd-ui/RulesText";
import { EquipmentButton, EquipmentCondition, hasItemControls, ItemControls, SecondHandChoice, WeaponGrip } from "@garizs/dnd-ui/ItemControls";
import { DamagePreview } from "@garizs/dnd-ui/DamagePreview";
import "../ui/tabs/ItemsTab.css";

// A private fixture. Use the actual inventory and attunement rules so that
// changing a check mark can never free a bond or spend a different copy.
const examples = [
  {art:"item:cloak-of-protection",equipped:true,attuned:true},
  {art:"item:rod-of-absorption",equipped:false,attuned:false},
  {art:"item:stone-of-good-luck-luckstone",equipped:false,attuned:true},
  {art:"item:ioun-stone-of-protection",equipped:false,attuned:false},
  {art:"item:spell-scroll-2nd",equipped:false,attuned:false},
  {art:"item:spell-scroll-1st",equipped:true,attuned:false},
];
function hero(): Character {
  const c=blankCharacter();
  c.classes=[{classId:"wizard",subclassId:"evocation",level:5,hpRolls:[]}];
  c.inventory=examples.map(({art,equipped,attuned})=>({
    ...gearItem(null,art.slice(5)),equipped,attuned,
  }));
  return c;
}
function description(item: InvItem) {
  const magic=catalog.magicItems[item.magicId!];
  const action=equipmentAction({magic,equipped:item.equipped,attuned:item.attuned});
  return {magic,action,art:"item:"+magic.id};
}

export function DaggerControl({equipped,onToggle}:{equipped:boolean;onToggle:()=>void}){
  const action=equipmentAction({base:catalog.equipment.dagger,equipped});
  return <ItemControls name="Психический кинжал" action={action} equipped={equipped} onToggle={onToggle} onBond={()=>{}}/>;
}

export function SecondHandExample() {
  const [c,set]=useState(()=>{
    const h=blankCharacter();
    h.name="Рада";
    h.classes=[{classId:"rogue",subclassId:"thief",level:5,hpRolls:[]}];
    h.raceId="human";
    h.base.dex=15;
    h.inventory=["shortsword","dagger"].map(id=>({...gearItem(id),equipped:true}));
    return h;
  });
  const [panel,choose]=useState<"inventory"|"attack">();
  const item=c.inventory[1],sheet=derive(c);
  const main=sheet.attacks.find(a=>a.uid===item.uid)!;
  const second=derive({ ...c, inventory: c.inventory.map(i => i.uid === item.uid ? { ...i, offHand: true } : i) }).attacks.find(a=>a.uid===item.uid)!;
  const shown=panel==="attack"?second:main;
  const close=()=>choose(undefined);
  return <>
    <div className="game-group">
      <MechanicRow kind="weapon" art="item:dagger" title="Кинжал" source="Вещи" effects={weaponEffects(main)}
        onTap={()=>choose("inventory")}/>
      <MechanicRow kind="weapon" art="item:dagger" title="Вторая рука · Кинжал" source="Бой"
        effects={weaponEffects(second)} price={{kind:"bonus",text:""}} onTap={()=>choose("attack")}/>
    </div>
    <p>Рада уже атаковала коротким мечом. У второго клинка к урону не добавляется +3 от Ловкости.</p>
    <MechanicCard open={!!panel} onClose={close} kind="weapon" mode="read" className="item-card" title="Кинжал"
      art="item:dagger" subtitle={panel==="attack"?"Вторая атака":"Оружие"}
      footer={<ApplyButton intent="secondary" onClick={close}>Вернуться</ApplyButton>}>
      <WeaponGrip item={item} proficient={shown.proficient} secondAttack={panel==="attack"}/>
      <DamagePreview {...damagePreview(shown)} name={c.name}/>
      <SecondHandChoice selected={!!item.offHand} reason={offHandReason(c,item.uid)} onSelect={selected=>{
        const next=structuredClone(c);
        setOffHand(next,item.uid,selected);
        set(next);
      }}/>
    </MechanicCard>
  </>;
}

export function EquipmentExample(){
  const [c,set]=useState(hero);
  const [open,show]=useState<{uid:string;bond:boolean}>();
  const close=()=>show(undefined);
  const edit=(item:InvItem,bond=false)=>show({uid:item.uid,bond});
  function equip(item:InvItem){
    const next=structuredClone(c);
    setEquipped(next,item.uid,!item.equipped);
    set(next);
    close();
  }
  function row(item:InvItem){
    const {action,magic,art}=description(item);
    const legacy=action.kind==="stow";
    return <div className="gear-entry" key={item.uid} data-gear-uid={magic.id}>
      <MechanicRow kind="item" size={40} className="li item-line" title={magic.name} art={art}
        meta={[{kind:"rarity",rarity:magic.rarity,text:magic.rarityName}]}
        detail={legacy?"Отметка из старого сохранения":undefined}
        onTap={()=>edit(item)} onInfo={()=>edit(item)} hideInfo
        control={hasItemControls(action,magic.attune)?<ItemControls action={action} name={magic.name}
          equipped={item.equipped} attuned={item.attuned} requiresAttunement={magic.attune}
          onToggle={()=>equip(item)} onBond={()=>edit(item,true)}/>:undefined}/>
    </div>;
  }
  const occupied=<Balance left={linkedItems(c).length} max={attuneLimit(c)}/>;
  function panel(item:InvItem){
    const {action,magic,art}=description(item);
    if(open?.bond) {
      const choice:AttuneChoice={uid:item.uid,mode:item.attuned?"end-attunement":"attune"};
      const reason=attuneReason(c,choice);
      function confirm(){
        const next=structuredClone(c);
        if(!applyAttune(next,choice)){ set(next);close(); }
      }
      return <MechanicCard open kind="item" mode={reason?"blocked":"apply"} onClose={close} reason={reason}
        title={item.attuned?"Прекратить связь":"Настроить предмет"} art={art} subtitle={magic.name}
        footer={!reason&&<ApplyButton onClick={confirm}>{item.attuned?"Подтвердить прекращение":"Подтвердить настройку"}</ApplyButton>}>
        <p>Занято мест {occupied}</p>
        {!reason&&<p>Учебный герой уже посвятил предмету короткий отдых. Отметьте состоявшееся изменение связи.</p>}
      </MechanicCard>;
    }
    return <MechanicCard open kind="item" mode="read" className="item-card" title={magic.name} art={art} onClose={close}
      subtitle={<Facts items={["Магический предмет",{kind:"rarity",rarity:magic.rarity,text:magic.rarityName}]}/>}
      footer={action.command&&<EquipmentButton action={action} onClick={()=>equip(item)}/>}>
      {item.attuned&&<p>Предмет настроен.</p>}
      <EquipmentCondition action={action}/>
      {action.kind==="stow"&&<p>Сохранённую отметку можно убрать. Свиток останется в рюкзаке.</p>}
      <RulesText paras={magic.desc}/>
    </MechanicCard>;
  }
  const current=c.inventory.find(i=>i.uid===open?.uid);
  return <>
    <div className="demo-stock">Настройка {occupied}</div>
    <div className="game-group gear-group">{c.inventory.map(row)}</div>
    {current&&panel(current)}
  </>;
}
