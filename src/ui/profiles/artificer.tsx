import { useState } from "react";
import { catalogFor } from "../../data/personal";
import type { Character } from "../../rules/character";
import { calc, type Sheet } from "../../rules/derive";
import { formatMod } from "../../rules/dice";
import { artLevel } from "../../rules/profiles/artificer";
import { runeActive } from "../../rules/profiles/fighter";
import type { Ability } from "../../rules/types";
import { Art } from "../Art";
import { Breakdown } from "../common";
import { ApplyButton, MechanicCard } from "../library/Mechanics";
import { rollCheck } from "../roll";

export function ToolChecks({c,sheet}:{c:Character;sheet:Sheet}) {
  const [open,setOpen]=useState(false);
  const [tool,setTool]=useState("thieves-tools");
  const [ability,setAbility]=useState<Ability>("dex");
  const knight=c.classes.some(cl=>cl.subclassId==="rune-knight");
  const fire=knight&&runeActive(c,"rune-fire");
  if(!artLevel(c)&&!knight) return null;
  const cat=catalogFor(c);
  const tools=cat.equipmentList.filter(i=>i.cat==="tools"||i.id==="thieves-tools");
  const prof=sheet.profs.has(tool)||sheet.profs.has(tool+"s")||c.extraProfs.includes(tool);
  const doubled=prof&&(fire||artLevel(c)>=6||sheet.expertise.includes(tool));
  const base=sheet.checkBonus[ability];
  const scores=calc([...base.parts,...(prof?[{
    label:fire?"Огненная руна":doubled?"Компетентность в инструментах":"Бонус мастерства",value:sheet.prof.value*(doubled?2:1),
  }]:[])]);
  function roll() {
    setOpen(false);
    rollCheck(cat.equipment[tool]?.name??"Инструменты",scores,{
      art:"item:"+tool,context:{character:c,sheet,kind:"check",ability},
    });
  }
  return <>
    <button className="secondary" onClick={()=>setOpen(true)}>Проверка инструментами</button>
    {open&&<MechanicCard kind="roll" mode="apply" open onClose={()=>setOpen(false)} title="Проверка инструментами"
      footer={<ApplyButton onClick={roll} price={{kind:"attack",bonus:scores.value}} aria-label={"Бросить к20 "+formatMod(scores.value)}>Бросить</ApplyButton>}>
      <label><Art art={"item:"+tool} size={36}/> Инструмент
        <select value={tool} onChange={e=>setTool(e.target.value)}>
          {tools.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
      </label>
      <label>Характеристика<select value={ability} onChange={e=>setAbility(e.target.value as Ability)}>
        {cat.ref.abilities.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}
      </select></label>
      {!prof&&<p>Владения нет, бонус мастерства не применяется.</p>}
      <Breakdown calc={scores} signed/>
    </MechanicCard>}
  </>;
}
