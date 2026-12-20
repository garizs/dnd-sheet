import { CheckboxField, NumericField } from "./library/Fields";
import { Button } from "./library/Button";
import { useState } from "react";
import { repeatPayments, repeatUse, applyDivineIntervention, type RepeatPayment } from "../rules/resources";
import { isCompanionState, defender, deflectAttack } from "../rules/companion";
import { economyReason, spendEconomy, turnMut } from "../rules/turn";
import { usePoints } from "../rules/abilityUse";
import { add, dice, flat, formatDice, rollDie } from "../rules/dice";
import { rollDamage } from "./roll";
import type { Character } from "../rules/character";
import type { Sheet } from "../rules/derive";
import type { ActCard } from "../rules/acts";
import { actArt } from "../rules/abilityList";
import { useStore } from "../state/store";
import { tableActs } from "../table/bridge";
import { ApplyButton, EconomyMark, EffectsPreview, Facts, MechanicCard, MechanicRow } from "./library/Mechanics";
import { alternativePrice } from "./abilityModel";
import { Balance } from "./Cost";
import { abilityPrice, abilityReason } from "./AbilityInfo";

type Props = {
  c:Character; sheet: Sheet; card: ActCard; onClose:()=>void; onInfo:(card:ActCard)=>void;
};
export function payments(c: Character, sheet: Sheet, card: ActCard) {
  return !tableActs() && card.cost && "res" in card.cost && (!card.cost.left || card.id === "soulknife-psionic-power#2")
    ? repeatPayments(c,sheet,card.cost.res,card) : [];
}

export function ChoosePayment({c,sheet,card,onClose,onInfo}:Props) {
  const list = payments(c,sheet,card);
  const [error,setError] = useState("");
  const pay = (payment:RepeatPayment) => {
    if (tableActs()) return;
    let accepted = false;
    useStore.getState().update(c.id,x => {
      accepted = repeatUse(x,sheet,card,payment);
    }, card.name);
    if (accepted) {
      useStore.getState().notify({text:card.name + " · " + payment.label});
      onClose();
    } else setError("Выбранный способ оплаты уже недоступен.");
  };
  return <MechanicCard open kind="ability" mode="choose" reason={error} onClose={onClose} title={card.name} art={actArt(card,c,sheet)} subtitle="Выберите способ применения">
    <div className="aa-rule">
      <span>{card.summary}</span>
      <div className="game-group">{list.map(p => <MechanicRow kind="choice" key={p.id} art={p.art} title={p.label} price={alternativePrice(p,c,sheet)}
        detail={p.count ? "Останется " + (p.left-p.count) : undefined} onInfo={()=>onInfo(card)} onTap={()=>pay(p)}/>)}</div>
    </div>
  </MechanicCard>;
}

export function HealingLight({c,sheet,card,onClose,onInfo}:Props) {
  const [range,setRange] = useState("");
  const [seen,setSeen] = useState(false);
  const [n,setN] = useState(1);
  const [done,setDone] = useState(false);
  if (!card.cost || !("res" in card.cost)) return null;
  const {res,left} = card.cost;
  const max = Math.max(1,sheet.mods.cha);
  const available = !abilityReason(card,c,sheet) && seen && /^\d+$/.test(range) && Number(range) <= 60 && n <= left && n <= max;
  const pay = () => {
    if (!available || done || tableActs()) return;
    let ok = false;
    useStore.getState().update(c.id,x => {
      if (economyReason(x,"bonus") || !usePoints(x,sheet,res,n)) return;
      spendEconomy(turnMut(x),"bonus",card.name);
      ok = true;
    },card.name + " · вручную " + n + "к6");
    if (ok) setDone(true);
  };
  return <MechanicCard open kind="ability" mode={done?"result":"apply"} effects={[{kind:"heal",formula:n+"к6"}]} detail={{kind:"range",text:"60 фт"}} onClose={onClose} title={card.name} art={actArt(card,c,sheet)} subtitle="Бонусное действие"
    footer={done ? <ApplyButton intent="secondary" onClick={onClose}>Готово</ApplyButton> :
      <ApplyButton  disabled={!available} onClick={pay} price={{kind:"all",prices:[{kind:"bonus",text:""},{kind:"resource",id:res,n,c,sheet}]}}>Отметить вручную</ApplyButton>}>
    <div className="aa-form">
      <div className="aa-line">
        <span>До {max} костей за одно лечение</span>
        <Button variant="ghost" className="small" onClick={()=>onInfo(card)}>Правило</Button>
      </div>
      {done ? <>
        <div>Осталось <Balance compact id={res} c={c} sheet={sheet} left={left} max={card.cost.max} die={6}/></div>
        <p>Бросьте {n}к6 за столом. Союзник восстанавливает столько же хитов.</p>
      </> : <>
        <label>Расстояние до цели, фт<NumericField inputMode="numeric" value={range} onValueChange={setRange}/></label>
        <label><CheckboxField checked={seen} onCheckedChange={setSeen}/>Я вижу цель</label>
        <div className="aa-line" role="group" aria-label="Число костей">
          {Array.from({length:Math.min(left,max)},(_,i)=><ApplyButton key={i} intent="secondary"
            aria-pressed={n === i+1} onClick={()=>setN(i+1)} aria-label={i+1+"к6"}><EffectsPreview parts={[{kind:"heal",formula:i+1+"к6"}]}/></ApplyButton>)}
        </div>
        <div>Останется <Balance compact id={res} c={c} sheet={sheet} left={left} delta={-n} max={card.cost.max} die={6}/></div>
        <div className="aa-note">Отметьте бонусное действие и кости одним нажатием. Бросок проводится за столом.</div>
      </>}
    </div>
  </MechanicCard>;
}

export function Intervention({c,sheet,card,onClose,onInfo}:Props) {
  const [result,setResult] = useState<{success:boolean;face:number}>();
  const level = c.classes.find(x=>x.classId==="cleric")?.level ?? 0;
  const invoke = () => {
    if (result || tableActs()) return;
    const face = level >= 20 ? 100 : rollDie(100);
    useStore.getState().update(c.id,x => {
      const outcome = applyDivineIntervention(x,sheet,face);
      if (outcome) setResult({success:outcome==="success",face});
    },card.name);
  };
  return <MechanicCard open kind="ability" mode={result?"result":"apply"} onClose={onClose} title={card.name} art={actArt(card,c,sheet)} subtitle="Действие"
    footer={result ? <ApplyButton intent="secondary" onClick={onClose}>Готово</ApplyButton> :
      <ApplyButton  disabled={!!abilityReason(card,c,sheet)} price={abilityPrice(card,c,sheet)} onClick={invoke}>
        Подтвердить просьбу
      </ApplyButton>}>
    <div className="aa-form">
      <Button variant="ghost" onClick={()=>onInfo(card)}>Правило</Button>
      {level >= 20 ? "Успех без броска" : "Успех при результате к100 не выше " + level}
      {result ? <>
        {level < 20 && <Facts items={{kind:"die",die:100,text:"к100 · "+result.face}}/>}
        <div>{result.success ? "Божество вмешалось. Эффект определяет мастер. Следующая просьба через 7 дней." :
          "Вмешательства нет. Повторите после продолжительного отдыха."}</div>
      </> : "Опишите мастеру, о чём вы просите божество."}
    </div>
  </MechanicCard>;
}

export function DefenderReaction({c,sheet,card,onClose,onInfo}:Props) {
  const [range,setRange] = useState("");
  const [visible,setVisible] = useState(false);
  const [self,setSelf] = useState(false);
  const who = defender(c,sheet);
  if (!who || !isCompanionState(who)) return null;
  const possible = who.hp > 0 && !who.reaction && !self && visible && /^\d+$/.test(range) && Number(range) <= 5;
  const perform = () => {
    if (!possible || tableActs()) return;
    let paid=false;
    useStore.getState().update(c.id,x => {paid=deflectAttack(x,sheet,self,visible,Number(range));},card.name);
    if (paid && c.classes.some(cl=>cl.classId==="artificer" && cl.level>=15)) {
      rollDamage("Улучшенный защитник",add(dice(1,4),flat(sheet.mods.int)),{
        damageType:"force",art:"feature:battle-smith-improved-defender",
      });
    }
  };
  const improved=c.classes.some(cl=>cl.classId==="artificer" && cl.level>=15);
  return <MechanicCard open kind="companion" mode={who.reaction?"result":"apply"}
    effects={improved ? [{kind:"damage",type:"force",formula:formatDice(add(dice(1,4),flat(sheet.mods.int))),label:"Улучшенный защитник"}]:undefined} onClose={onClose} title="Отражение атаки" art={actArt(card,c,sheet)} subtitle="Реакция стального защитника"
    footer={who.reaction ? <ApplyButton intent="secondary" onClick={onClose}>Готово</ApplyButton>
      : <ApplyButton  disabled={!possible} onClick={perform}>Потратить реакцию защитника</ApplyButton>}>
    <div className="aa-form">
      <Facts items={[who.name,{kind:"price",price:{kind:"stock",left:who.hp,max:who.max}},{kind:"armor",text:"КД "+who.ac}]}/>
      <div className="aa-line">
        <span><EconomyMark kind="reaction" spent={!!c.turn?.reaction}/> героя · {c.turn?.reaction || "свободна"}</span>
        <span><EconomyMark kind="reaction" spent={!!who.reaction}/> защитника · {who.reaction || "свободна"}</span>
      </div>
      {who.reaction ? <p>Защитник создаёт помеху на одну атаку. Его реакция вернётся в начале следующего хода защитника.</p> : <>
        <label>От защитника до атакующего, фт<NumericField value={range} inputMode="numeric" onValueChange={setRange}/></label>
        <label><CheckboxField checked={visible} onCheckedChange={setVisible}/>Защитник видит атакующего</label>
        <label><CheckboxField checked={self} onCheckedChange={setSelf}/>Цель атаки — сам защитник</label>
        {self && <div className="aa-reason">Защитник может прикрыть только другую цель.</div>}
      </>}
      <Button variant="ghost" onClick={()=>onInfo(card)}>Правило</Button>
    </div>
  </MechanicCard>;
}
