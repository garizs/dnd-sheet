import { useState } from "react";
import { actsFor } from "../../data/personal";
import { actCards } from "../../rules/acts";
import { actArt } from "../../rules/abilityList";
import { active, capable, conscious, finish, NIMBUS, paladin, profile, ROOTS, SACRED, SENTINEL, VOW, WRATH } from "../../rules/profiles/paladin";
import { classDC, nimbusDamage, SENSE } from "../../rules/profiles/paladinActions";
import { endSpellEffect, getSpellEffect } from "../../rules/vitals";
import { useStore } from "../../state/store";
import type { AttackProfile } from "../attackProfiles";
import { useActInfo } from "../AbilityInfo";
import { Art } from "../Art";
import { Sheet } from "../common";
import { GameRow } from "../GameRow";
import { change, type Hero } from "./paladinActions";
import { Distribution, WrathResult } from "./paladin";

function Auras({c,sheet}: Hero) {
  const info = useActInfo(c,sheet);
  const [open,setOpen] = useState(false);
  const [ally,setAlly] = useState("");
  const [distance,setDistance] = useState("10");
  const cls = paladin(c);
  if (!cls || cls.level<6) return null;
  const radius = cls.level>=18 ? 30 : 10;
  const cards = actCards(c,sheet,actsFor(c)).filter(card=>card.key!=="aura-improvements" &&
    card.key.includes("aura-") && card.economy==="passive" &&
    sheet.features.some(f=>f.classId==="paladin" && f.feature.id===card.key));
  const aura = cards.find(k=>k.key==="aura-of-protection");
  if (!aura) return null;
  const awake = conscious(c);
  const why = awake ? "+"+Math.max(1,sheet.mods.cha)+" к спасброскам" : "Нет сознания";
  const allowed = capable(c) && !!ally.trim() && !!distance.trim() && Number(distance)>=0 && Number(distance)<=radius;
  return <>
    <button className="ghost play-state" type="button" onClick={()=>setOpen(true)}
      aria-label={"Ауры · "+why+" · "+radius+" фт"}>
      {cards.map(k=><Art key={k.id} art={actArt(k,c,sheet)} size={26}/>)}
      <span>{cards.length>1?"Ауры":"Аура защиты"} · {why} · {radius} фт</span>
    </button>
    {open && <Sheet open title="Ауры паладина" art={actArt(aura,c,sheet)} onClose={()=>setOpen(false)}>
      {cards.map(k=>{
        const enabled = ["aura-of-protection","aura-of-devotion","aura-of-courage"].includes(k.key) ? awake : capable(c);
        const feet = k.key==="glory-aura-of-alacrity" ? (cls.level>=18 ? 10 : 5) : radius;
        return <GameRow key={k.id} art={actArt(k,c,sheet)} title={k.name}
          detail={!enabled ? awake ? "Недееспособность" : "Нет сознания" : k===aura ? why : k.summary}
          muted={!enabled} price={feet+" фт"} onTap={()=>info.showInfo(k)} onInfo={()=>info.showInfo(k)}/>;
      })}
      {cards.some(k=>k.key===SENTINEL) && <div>
        <h3>Аура стража · инициатива +{capable(c)?sheet.prof.value:0}</h3>
        <label>Выбранный союзник<input maxLength={80} value={ally} onChange={e=>setAlly(e.target.value)}/></label>
        <label>Расстояние, фт<input inputMode="numeric" value={distance} onChange={e=>setDistance(e.target.value)}/></label>
        <p>{allowed ? "Примените вручную +"+sheet.prof.value+" к инициативе" : "Нужна цель в пределах "+radius+" фт и дееспособный паладин"}</p>
        <button disabled={!allowed} onClick={()=>change(c,"Аура стража · "+ally+" · инициатива +"+sheet.prof.value,()=>{})}>
          Отметить бонус союзника
        </button>
      </div>}
      {info.dialog}
    </Sheet>}
  </>;
}

function Status({c,sheet}: Hero) {
  const state = c.profiles?.paladin;
  const [distance,setDistance] = useState("15");
  const roll = useStore(s=>s.lastRoll?.id);
  const event = state?.events?.[0];
  const nimbus = active(c,NIMBUS);
  const enemy = active(c,VOW) && state?.enemy;
  return <>
    <Auras c={c} sheet={sheet}/>
    {active(c,SACRED) && <button type="button" className="ghost"
      onClick={()=>change(c,"Оружие передано · благословение завершено",x=>finish(x,SACRED))}>
      Передать оружие · прекратить эффект
    </button>}
    {enemy && <div>
      <button aria-pressed={!!state?.targetSelected} className="ghost"
        onClick={()=>change(c,"Обет вражды",x=>{profile(x).targetSelected=!state?.targetSelected;},true)}>
        {state?.targetSelected?"Атакую "+enemy+" с преимуществом":"Другая цель · без Обета"} · сменить цель
      </button>
      <button type="button" className="ghost"
        onClick={()=>change(c,"Обет завершён · "+enemy+" · 0 хитов",x=>finish(x,VOW))}>
        У цели 0 хитов
      </button>
    </div>}
    {active(c,ROOTS) && state?.restrained && <details>
      <summary>{state.restrained} · опутана · повтор в конце хода</summary>
      <p>СИЛ или ЛОВ · Сл {classDC(sheet)}</p>
      <button onClick={()=>change(c,"Гнев природы · повтор успешен · цель свободна",x=>finish(x,ROOTS))}>
        Успех · освободить
      </button>
      <button onClick={()=>change(c,"Гнев природы · снова провал",()=>{})}>Провал · оставить</button>
    </details>}
    {nimbus && <details>
      <summary>Святой нимб · ход врага</summary>
      <label>Расстояние до врага, фт<input inputMode="numeric" value={distance} onChange={e=>setDistance(e.target.value)}/></label>
      <button type="button" disabled={!distance.trim() || !(+distance>=0 && +distance<=30)}
        onClick={()=>change(c,"Святой нимб",x=>nimbusDamage(x,+distance),true)}>В ярком свете · 10 излучением</button>
    </details>}
    {state?.inspiring && state.inspiring.roll!==roll && <Distribution c={c}/>}
    {state?.wrathRoll && state.wrathRoll!==roll && <WrathResult c={c} sheet={sheet}/>}
    {state?.frightened && c.concentration===WRATH && <details>
      <summary>{state.frightened} · испуг · МДР Сл {classDC(sheet)}</summary>
      <p>Цель тратит действие на проверку Мудрости. Дополнительный урон уже нанесён.</p>
      <button onClick={()=>change(c,"Испуг снят",x=>endSpellEffect(x,WRATH))}>Успех · прекратить испуг</button>
    </details>}
    {event && <details>
      <summary>Паладин · {event.text}</summary>
      {state.events?.slice(1).map((row,i)=><p key={i}>{row.text}</p>)}
    </details>}
  </>;
}

export default {
  classId:"paladin",Status,
  advantage:({c})=>active(c,VOW) && c.profiles?.paladin?.targetSelected ? "Обет вражды" : undefined,
  hit(draft,damage,{a}) {
    if (!a.melee || draft.concentration!==WRATH) return;
    const cast = getSpellEffect(draft,WRATH)?.cast ?? 0;
    if (draft.profiles?.paladin?.wrathCast===cast) return;
    damage.extra.push({expr:{dice:[{n:1,d:6}],flat:0},type:"psychic",label:"Гневная кара"});
    profile(draft).wrathCast=cast;
  },
  damage(x,pending,roll) {
    if (pending.damage?.extra.some(e=>e.label==="Гневная кара") && x.concentration===WRATH)
      profile(x).wrathRoll=roll.id;
    if (paladin(x)?.subclassId==="glory" && pending.last.picked?.includes("divine-smite#0"))
      profile(x).smiteRoll=roll.id;
  },
  end(x) {
    const sense = active(x,SENSE);
    if (sense && sense.remaining<=6) finish(x,SENSE);
  },
} satisfies AttackProfile;
