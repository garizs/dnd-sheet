import { useState } from "react";
import { actArt } from "../../rules/abilityList";
import { calc } from "../../rules/derive";
import { formatMod } from "../../rules/dice";
import {
  BLADE, CUNNING, DODGE, GHOST, HANDS, HELP, INSIGHT, MAGIC_HAND, REFLEXES, SCOUT, SOULS, STEADY, WAILS,
  freeHands, has, insightful, marked, phantomPayment, phantomToken, soulTokens, steadyAim, stealTime,
} from "../../rules/rogueActs";
import { economyReason, turnOf, turnMut, spendEconomy } from "../../rules/turn";
import { endSpellEffect, getSpellEffect, markFeatureEffect } from "../../rules/vitals";
import { useStore } from "../../state/store";
import type { AbilityProfile, ProfileActionProps } from "../abilityProfiles";
import type { AfterRollProps } from "../AfterRollAbilities";
import { Sheet as Modal } from "../common";
import { rollCheck, rollDamage } from "../roll";
import { requestUncannyDodge } from "../Vitals";
import { GameRow } from "../GameRow";

const tools="thieves-tools";
const options:Record<string,string[]> = {
  [HANDS]:["Открыть замок","Обезвредить ловушку","Ловкость рук","Использовать предмет"],
  [MAGIC_HAND]:["Открыть замок","Обезвредить ловушку","Положить предмет","Достать предмет","Управлять рукой"],
  [CUNNING]:["Рывок","Отход","Засада"],
};
const label=(id:string)=>id===HELP?"Союзник":id===SOULS?"Имя или примета умершего":"Цель";
const visible=(id:string)=>id===HELP?"Цель видит или слышит меня":id===INSIGHT?"Цель видна и дееспособна":
  id===WAILS?"Я вижу второе существо":id===STEADY?"Я уже перемещался в этом ходу":"На моих глазах существо умерло в 30 фт";

function RogueAction({c,sheet,card,onClose,onInfo}:ProfileActionProps) {
  const id=card.key;
  const art=actArt(card,c,sheet);
  const [name,setName]=useState("");
  const [enemy,setEnemy]=useState("");
  const [choice,setChoice]=useState(0);
  const [dist,setDist]=useState("30");
  const [wis,setWis]=useState("");
  const [cha,setCha]=useState("");
  const [flag,setFlag]=useState(false);
  const [token,setToken]=useState("");
  const [message,setMessage]=useState("");
  const enabled=!!getSpellEffect(c,"mage-hand");
  const create=id===SOULS && card.economy==="reaction";
  const question=id===SOULS && !create;
  const ghost=id===GHOST && c.vitals?.features?.some(f=>f.id===GHOST);
  const targets=[INSIGHT,HELP,WAILS].includes(id) || create;
  const check=[HELP,INSIGHT,WAILS,STEADY].includes(id) || create;
  const distance=[HELP,MAGIC_HAND,WAILS].includes(id);
  const second=id===WAILS;
  const tokens=soulTokens(c);
  const cost=card.cost && "res" in card.cost ? card.cost : null;
  const paidByToken=(second || question || id===GHOST && !ghost) && tokens.length>0;
  const opponent=marked(c,"sneak-target");
  const rangeValid=!!dist.trim() && Number.isFinite(+dist) && +dist>=0;
  const vanished=id===MAGIC_HAND && rangeValid && +dist>30 && enabled;
  const useTool=(id===HANDS || id===MAGIC_HAND) && choice<2;
  const skill=id===CUNNING && choice===2 ? "stealth" : id===HANDS && choice===2 ? "sleight-of-hand" : undefined;
  const trained=sheet.profs.has(tools);
  const bonus=useTool ? calc([{label:"Ловкость",value:sheet.mods.dex},...(trained ?
    [{label:c.expertise.includes(tools)?"Компетентность":"Мастерство",value:sheet.prof.value*(c.expertise.includes(tools)?2:1)}]:[])]) :
    skill ? sheet.skills[skill]?.calc : null;
  const update=useStore(s=>s.update);
  const pick=options[id]?.[choice];
  const blocked=economyReason(c,card.economy) ||
    (id===MAGIC_HAND && !enabled ? "Сначала наложите «Волшебную руку»." :
     distance && (!rangeValid || +dist>30 && !vanished) ? "Цель за пределами 30 фт." :
     id===STEADY && flag ? "После перемещения прицеливание недоступно." :
     id===INSIGHT && (!wis.trim() || !cha.trim() || ![+wis,+cha].every(Number.isSafeInteger)) ? "Укажите итоги обеих проверок." :
     second && !turnOf(c).once?.["wails-ready"] ? "Сначала нанесите урон Скрытой атакой в свой ход." :
     second && opponent && opponent.toLowerCase()===name.trim().toLowerCase() ? "Нужно другое существо." :
     create && tokens.length>=sheet.prof.value ? "Достигнут предел безделушек." :
     create && !freeHands(sheet) ? "Нужна свободная ладонь." :
     question && !token ? "Выберите безделушку для уничтожения." :
     cost && !ghost && !cost.left && !token ? "Нет применений. Для повтора нужна безделушка." :
     targets && (!name.trim() || id===HELP && !enemy.trim()) ? "Укажите участников." :
     check && id!==STEADY && !flag ? "Подтвердите условие приёма." : "");
  const title=vanished ? "Завершить эффект руки" : ghost ? "Прекратить походку" : create ? "Создать безделушку" :
    question ? "Задать вопрос" : second ? "Урон · "+card.dice?.text : pick || card.name;
  const detail=id===HELP ? name.trim()+" против "+enemy.trim()+" · "+dist+" фт" : id===MAGIC_HAND ? dist+" фт" :
    id===CUNNING ? choice===0 ? "+"+sheet.speed.value+" фт движения" : choice===1 ? "Не провоцируете атаки" : "Скрытность" :
      id===HANDS ? pick : id===STEADY ? "Скорость 0 фт" : name.trim();
  const pay=()=>{
    if (blocked) return false;
    let ok=false;
    update(c.id,x=>{
      if (vanished) { endSpellEffect(x,"mage-hand");ok=true;return; }
      if (id===STEADY) ok=steadyAim(x,sheet,flag);
      else if (id===INSIGHT) ok=insightful(x,sheet,name,+wis,+cha);
      else if (create) ok=phantomToken(x,sheet,name);
      else if (ghost && !economyReason(x,"bonus")) {
        spendEconomy(turnMut(x),"bonus","Прекратить походку");
        if (x.vitals?.features) x.vitals.features=x.vitals.features.filter(f=>f.id!==GHOST);
        ok=true;
      }
      else if (question || id===GHOST || second) ok=phantomPayment(x,sheet,id,token);
      else if (id!==MAGIC_HAND || getSpellEffect(x,"mage-hand")) {
        ok=stealTime(x,sheet,id,pick || card.name);
        if (ok) markFeatureEffect(x,id,pick || card.name,id===HELP?6:0,detail);
      }
    },title+" · "+detail);
    if (!ok) setMessage("Условия изменились. Сверьте текущий ход.");
    return ok;
  };
  const execute=()=>{
    if (blocked) return;
    if (bonus && !vanished) {
      rollCheck(useTool ? "Воровские инструменты · "+pick : pick,bonus,{
        art,context:{character:c,sheet,kind:"check",ability:"dex",skillId:useTool?tools:skill},
        beforeRoll:pay,onResult:onClose,note:id===MAGIC_HAND?"Волшебная рука · "+dist+" фт":card.name,
      });
      return;
    }
    if (second && card.dice) {
      rollDamage(card.name+" · "+name.trim(),card.dice.expr,{art,damageType:"necrotic",
        note:(has(sheet,"phantom-deaths-friend")?"Обе цели":"Вторая цель")+" · "+dist+" фт"+
          (token?" · безделушка уничтожена":" · −1 применение"),beforeRoll:pay,onResult:onClose});
      return;
    }
    if (!pay()) return;
    if (id===INSIGHT || vanished) useStore.getState().notify({text:vanished?"Рука исчезла":
      +wis>+cha?"Проницательный бой · "+name.trim()+" · 1 минута":"Неудача. Прежняя цель сохранена."});
    onClose();
  };
  return <Modal open title={card.name} art={art} onClose={onClose} footer={
    <button className="primary" disabled={!!blocked && !vanished} onClick={execute}>
      {title}{bonus && !vanished ? " · к20 "+formatMod(bonus.value) : ""}</button>}>
    <div className="aa-form">
      <GameRow title={card.name} art={art} detail={card.summary} onTap={()=>onInfo(card)} onInfo={()=>onInfo(card)}/>
      {options[id] && <div className="aa-line">{options[id].map((o,i)=><button key={o} className="secondary" aria-pressed={choice===i}
        onClick={()=>setChoice(i)}>{o}</button>)}</div>}
      {id===HANDS && <small>Активация магического предмета сюда не входит.</small>}
      {id===MAGIC_HAND && enabled && <small>Волшебная рука активна. Дальше 30 фт она исчезнет.</small>}
      {useTool && <small>Воровские инструменты · Ловкость {formatMod(sheet.mods.dex)}{trained ?
        c.expertise.includes(tools) ? " · двойное мастерство" : " · мастерство" : " · без владения"}</small>}
      {second && opponent && <b>Первая цель · {opponent}</b>}
      {targets && <label>{label(id)}<input value={name} maxLength={48} onChange={e=>setName(e.currentTarget.value)}/></label>}
      {id===HELP && <label>Цель атаки<input value={enemy} maxLength={48} onChange={e=>setEnemy(e.currentTarget.value)}/></label>}
      {distance && <label>{second ? "Между целями, фт" : "Расстояние, фт"}<input type="number" inputMode="numeric" value={dist}
        min={0} onChange={e=>setDist(e.currentTarget.value)}/></label>}
      {check && <label><input type="checkbox" checked={flag} onChange={()=>setFlag(!flag)}/>{visible(id)}</label>}
      {id===INSIGHT && <><label>Проницательность · итог<input type="number" value={wis} inputMode="numeric" onChange={e=>setWis(e.currentTarget.value)}/></label>
        <label>Обман · итог<input type="number" value={cha} inputMode="numeric" onChange={e=>setCha(e.currentTarget.value)}/></label>
        {wis && cha && <b>{+wis>+cha ? "Успех · 1 минута" : "Провал · прежняя цель сохраняется"}</b>}</>}
      {paidByToken && <label>Цена<select value={token} onChange={e=>setToken(e.currentTarget.value)}>
        <option value="">{question?"Выберите безделушку":"Применение · "+cost?.left+" осталось"}</option>
        {tokens.map(t=><option key={t.uid} value={t.uid}>Уничтожить · {t.custom?.name}</option>)}
      </select></label>}
      {(blocked || message) && <div className="aa-reason">{message || blocked}</div>}
    </div>
  </Modal>;
}

function RogueFollow({c,sheet,purpose,total,kind,face,skillId,applied,onBonus}:AfterRollProps) {
  const [surprised,setSurprised]=useState(false);
  const [done,setDone]=useState(false);
  const update=useStore(s=>s.update);
  if (purpose==="initiative" && has(sheet,REFLEXES)) return <div className="aa-follow">
    <b>Воровские рефлексы</b>
    <label className="aa-check"><input type="checkbox" checked={surprised} disabled={done}
      onChange={()=>setSurprised(!surprised)}/>Меня застигли врасплох</label>
    <button className="secondary" disabled={done} onClick={()=>{
      update(c.id,x=>{(x.profiles ??= {}).rogue={stage:"first",initiative:total,surprised};},"Первый раунд");
      setDone(true);
    }}>{done?"Первый раунд":"Отметить ходы"} · {total}{surprised?"":" и "+(total-10)}</button>
  </div>;
  const trained=skillId && (["prof","expert"].includes(sheet.skills[skillId]?.prof) || sheet.profs.has(skillId));
  if (kind!=="check" || !trained || !face || face>=10 || !has(sheet,"reliable-talent")) return null;
  return <button className="secondary" disabled={applied?.includes("Надёжный талант")}
    onClick={()=>onBonus(10-face,"Надёжный талант")}>Надёжный талант · считать {face} за 10</button>;
}

export default {
  classId:"rogue",
  handles:card=>[CUNNING,DODGE,HANDS,HELP,INSIGHT,MAGIC_HAND,SCOUT,STEADY,WAILS,SOULS,GHOST,BLADE].includes(card.key),
  row:(entry,c)=>{
    if (entry.key===BLADE || entry.key===SCOUT) return {hideInCombat:true};
    if (entry.key===WAILS) return {when:"free",hideInCombat:!turnOf(c).once?.["wails-ready"]};
    if (entry.key===GHOST && c.vitals?.features?.some(f=>f.id===GHOST)) return {title:"Прекратить походку",detail:"Завершить полёт"};
    if (entry.key===HANDS) return {detail:"Ловкость рук, инструмент, предмет"};
    if (entry.key===CUNNING) return {detail:"Рывок, Отход, Засада"};
    if (entry.key===DODGE) return {detail:"Половина урона от атаки"};
  },
  reason:(card,c)=>{
    if (card.key===MAGIC_HAND && !getSpellEffect(c,"mage-hand")) return "Сначала наложите «Волшебную руку».";
    if (card.key===WAILS && !turnOf(c).once?.["wails-ready"]) return "Сначала нанесите урон Скрытой атакой в свой ход.";
    if ([GHOST,WAILS].includes(card.key) && (soulTokens(c).length || c.vitals?.features?.some(f=>f.id===card.key)))
      return economyReason(c,card.economy);
  },
  instant:(card,c)=>{
    if (card.key!==DODGE) return false;
    requestUncannyDodge(c.id);
    return true;
  },
  Action:RogueAction,
  AfterRoll:RogueFollow,
} satisfies AbilityProfile;
