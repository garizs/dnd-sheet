import { rollView } from "../ui/rollView";
import { useState } from "react";
import type { RollResult } from "../state/store";
import { ApplyButton, MechanicCard, MechanicRow } from "@garizs/dnd-ui/Mechanics";
import { RollHistoryEntry, RollOutcome } from "@garizs/dnd-ui/Outcomes";
import type { EffectPart, Price } from "@garizs/dnd-ui/model";

// Equal damage at the moment of a hit, in distinct legal situations. The
// conditional movement damage of Booming Blade belongs to a different event.
type Source = {
  kind:"item"|"weapon"|"ability"|"spell";
  title:string; source:string; art:string; note:string; price?:Price;
};
const sources:Source[]=[
  {kind:"item",title:"Громовой меч",source:"Вещи · личная настройка",art:"item:shortsword",
    note:"В редакторе у короткого меча задана добавка 1к8 звуком. Здесь показано попадание с учётом Ловкости +3."},
  {kind:"weapon",title:"Короткий меч",source:"Бой · оружие в руке",art:"item:shortsword",price:{kind:"attack",bonus:6},
    note:"Тот же личный меч в бою. Бонус +6 относится к попаданию. К урону оружия прибавляется только +3."},
  {kind:"spell",title:"Громовой клинок",source:"Заклинание · уровень героя 5",art:"spell:booming-blade",
    price:{kind:"action",text:"Действие"},
    note:"Обычный короткий меч. Заговор добавляет 1к8 при попадании. Ещё 2к8 при добровольном перемещении цели рассчитываются отдельно."},
  {kind:"ability",title:"Божествен\u00adный удар",source:"Умение · жрец Бури 8",art:"feature:tempest-divine-strike",
    note:"Обычный короткий меч. Жрец уже выбрал добавку 1к8 после попадания в свой ход. Такой выбор доступен раз за ход."},
];
const effects:EffectPart[]=[{formula:"1к6 + 3",type:"piercing"},{formula:"1к8",type:"thunder"}];

function hit(s:Source):RollResult {
  return {id:"same-"+s.kind,at:0,label:s.title,subtitle:s.source,art:s.art,total:12,
    dice:"1к6 + 3 [4] · 1к8 [5]",faces:[{d:6,v:4},{d:8,v:5}],
    parts:[{label:"Колющий · 1к6 + 3",value:7},{label:"Звук · 1к8",value:5}],
    groups:[{label:"Колющий",type:"piercing",formula:"1к6 + 3",flat:3,total:7,count:1},
      {label:"Звук",type:"thunder",formula:"1к8",flat:0,total:5,count:1}]};
}

export function DamageComparison() {
  const [view,show]=useState<Source>();
  const [rolled,land]=useState(false);
  const [last,remember]=useState<RollResult>();
  const close=()=>show(undefined);
  return <>
    <p>Сравните урон одного попадания. Во всех примерах Ловкость даёт +3.</p>
    <div className="game-group">{sources.map(s=>
      <MechanicRow key={s.kind} kind={s.kind} art={s.art} title={s.title} effects={effects} source={s.source}
        price={s.price} onTap={()=>{land(false);show(s);}}/>
    )}</div>
    {last && <div className="list dice-history">
      <h3>Последний бросок</h3><RollHistoryEntry roll={last}/>
    </div>}
    {view && !rolled && <MechanicCard open mode="read" kind={view.kind} title={view.title} subtitle={view.source}
      effects={effects} price={view.price} art={view.art} onClose={close}
      footer={<ApplyButton onClick={()=>{remember(hit(view));land(true);}}>Показать бросок</ApplyButton>}>
      <p>{view.note}</p>
    </MechanicCard>}
    {view && rolled && last && <MechanicCard open mode="result" kind="roll" title={last.label}
      className="roll" subtitle={last.subtitle} art={last.art} onClose={close}
      footer={<ApplyButton intent="secondary" onClick={close}>К сравнению</ApplyButton>}>
      <RollOutcome roll={rollView(last)} landed animate={false} land={()=>{}}/>
    </MechanicCard>}
  </>;
}
