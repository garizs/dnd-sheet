import { useState } from "react";
import { repeatPayments, repeatUse, applyDivineIntervention, type RepeatPayment } from "../rules/resources";
import { isCompanionState, defender, deflectAttack } from "../rules/companion";
import { economyReason, spendEconomy, turnMut } from "../rules/turn";
import { usePoints } from "../rules/abilityUse";
import { add, dice, flat, rollDie } from "../rules/dice";
import { rollDamage } from "./roll";
import type { Character } from "../rules/character";
import type { Sheet } from "../rules/derive";
import type { ActCard } from "../rules/acts";
import { actArt } from "../rules/abilityList";
import { useStore } from "../state/store";
import { tableActs } from "../table/bridge";
import { Sheet as Modal } from "./common";
import { GameRow } from "./GameRow";
import { AbilityPrice, abilityReason } from "./AbilityInfo";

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
  return <Modal open onClose={onClose} title={card.name} art={actArt(card,c,sheet)} subtitle="Выберите способ применения">
    <div className="aa-rule">
      <span>{card.summary}</span>
      <div className="game-group">{list.map(p => <GameRow key={p.id} art={p.art} title={p.label}
        detail={p.count ? "Останется " + (p.left-p.count) : undefined} onInfo={()=>onInfo(card)} onTap={()=>pay(p)}/>)}</div>
      {error && <b className="aa-reason">{error}</b>}
    </div>
  </Modal>;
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
  return <Modal open onClose={onClose} title={card.name} art={actArt(card,c,sheet)} subtitle="Бонусное действие · 60 фт"
    footer={done ? <button className="secondary" onClick={onClose}>Готово</button> :
      <button className="primary" disabled={!available} onClick={pay}>Отметить вручную · ▲ и {n}к6</button>}>
    <div className="aa-form">
      <div className="aa-line">
        <b>До {max}к6 за одно лечение</b>
        <button className="ghost small" onClick={()=>onInfo(card)}>Правило</button>
      </div>
      {done ? <>
        <b>Осталось {left}к6</b>
        <p>Бросьте {n}к6 за столом. Союзник восстанавливает столько же хитов.</p>
      </> : <>
        <label>Расстояние до цели, фт<input inputMode="numeric" value={range} onChange={e=>setRange(e.target.value)}/></label>
        <label><input type="checkbox" checked={seen} onChange={e=>setSeen(e.target.checked)}/>Я вижу цель</label>
        <div className="aa-line" role="group" aria-label="Число костей">
          {Array.from({length:Math.min(left,max)},(_,i)=><button key={i} className="secondary"
            aria-pressed={n === i+1} onClick={()=>setN(i+1)}>{i+1}к6</button>)}
        </div>
        <b>Останется {left-n} из {card.cost.max}</b>
        <div className="aa-note">Отметьте бонусное действие и кости одним нажатием. Бросок проводится за столом.</div>
      </>}
    </div>
  </Modal>;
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
  return <Modal open onClose={onClose} title={card.name} art={actArt(card,c,sheet)} subtitle="Действие"
    footer={result ? <button className="secondary" onClick={onClose}>Готово</button> :
      <button className="primary" disabled={!!abilityReason(card,c,sheet)} onClick={invoke}>
        Подтвердить просьбу · <AbilityPrice card={card}/>
      </button>}>
    <div className="aa-form">
      <button className="ghost" onClick={()=>onInfo(card)}>Правило</button>
      {level >= 20 ? "Успех без броска" : "Успех при результате к100 не выше " + level}
      {result ? <>
        {level < 20 && <b>к100 · {result.face}</b>}
        <div>{result.success ? "Божество вмешалось. Эффект определяет мастер. Следующая просьба через 7 дней." :
          "Вмешательства нет. Повторите после продолжительного отдыха."}</div>
      </> : "Опишите мастеру, о чём вы просите божество."}
    </div>
  </Modal>;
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
  return <Modal open onClose={onClose} title="Отражение атаки" art={actArt(card,c,sheet)} subtitle="Реакция стального защитника"
    footer={who.reaction ? <button className="secondary" onClick={onClose}>Готово</button>
      : <button className="primary" disabled={!possible} onClick={perform}>Потратить реакцию защитника</button>}>
    <div className="aa-form">
      <b>{who.name} · {who.hp}/{who.max} · КД {who.ac}</b>
      <div className="aa-line">
        <span>◆ героя · {c.turn?.reaction || "свободна"}</span>
        <span>◆ защитника · {who.reaction || "свободна"}</span>
      </div>
      {who.reaction ? <p>Защитник создаёт помеху на одну атаку. Его реакция вернётся в начале следующего хода защитника.</p> : <>
        <label>От защитника до атакующего, фт<input value={range} inputMode="numeric" onChange={e=>setRange(e.target.value)}/></label>
        <label><input type="checkbox" checked={visible} onChange={e=>setVisible(e.target.checked)}/>Защитник видит атакующего</label>
        <label><input type="checkbox" checked={self} onChange={e=>setSelf(e.target.checked)}/>Цель атаки — сам защитник</label>
        {self && <div className="aa-reason">Защитник может прикрыть только другую цель.</div>}
      </>}
      <button className="ghost" onClick={()=>onInfo(card)}>Правило</button>
    </div>
  </Modal>;
}
