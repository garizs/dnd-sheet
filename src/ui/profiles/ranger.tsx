import { useState } from "react";
import type { Character } from "../../rules/character";
import { calc, type Sheet } from "../../rules/derive";
import { formatMod } from "../../rules/dice";
import { marks, rangerHas } from "../../rules/profiles/ranger";
import { Breakdown, Sheet as Modal } from "../common";
import { rollCheck } from "../roll";

export function TrackingCheck({c,sheet,onClose}:{c:Character;sheet:Sheet;onClose:()=>void}) {
  const [terrain,setTerrain]=useState(false);
  const [enemy,setEnemy]=useState(false);
  const [marked,setMarked]=useState(false);
  const survival=sheet.skills.survival;
  const canDouble=survival.prof==="prof"&&!rangerHas(sheet,"deft-explorer");
  const favored=!rangerHas(sheet,"favored-foe");
  const known=(kind:string)=>Object.entries(c.choices).filter(([id])=>id.startsWith(kind)).flatMap(([,items])=>items).join(", ");
  const lands=known("natural-explorer-"),enemies=known("favored-enemy-");
  const mark=marks(c);
  const advantage=enemy&&favored?"След избранного врага":marked&&mark?"Метка охотника":undefined;
  const bonus=calc([...survival.calc.parts,...(terrain&&canDouble?[{
    label:"Исследователь природы",value:sheet.prof.value,
  }]:[])]);
  function roll(){
    onClose();
    rollCheck("Выживание",bonus,{advantage,
      context:{character:c,sheet,kind:"check",skillId:"survival",ability:"wis"},
    });
  }
  return <Modal open onClose={onClose} title="Выживание" subtitle="Проверка Мудрости"
    footer={<button className="primary" onClick={roll}>Бросить к20 {formatMod(bonus.value)}</button>}>
    {favored&&<label className="gear-check"><input type="checkbox" checked={enemy} onChange={e=>setEnemy(e.target.checked)}/>
      Выслеживаю избранного врага{enemies?" · "+enemies:""}</label>}
    {canDouble&&<label className="gear-check"><input type="checkbox" checked={terrain} onChange={e=>setTerrain(e.target.checked)}/>
      В избранной местности{lands?" · "+lands:""}</label>}
    {mark&&<label className="gear-check"><input type="checkbox" checked={marked} onChange={e=>setMarked(e.target.checked)}/>
      Ищу отмеченную цель · {mark}</label>}
    {advantage&&<p className="gear-positive">Преимущество · {advantage}</p>}
    <Breakdown calc={bonus} signed/>
  </Modal>;
}
