import { useState } from "react";
import { actArt } from "../rules/abilityList";
import { actCards, type ActCard } from "../rules/acts";
import type { Sheet } from "../rules/derive";
import type { Character } from "../rules/character";
import { actsFor } from "../data/personal";
import { economyReason, spendEconomy, turnMut, turnOf } from "../rules/turn";
import { rollExpr } from "../rules/dice";
import { markFeatureEffect } from "../rules/vitals";
import {
  ASTRAL, FRENZY, HEALING, KENSEI, chooseFlurryTarget, enableParry, flurryTargets, hasFeature,
  healingLeft, monkLevel, parryOptions, replaceWithHealing,
} from "../rules/monkActs";
import { useStore } from "../state/store";
import { tableActs } from "../table/bridge";
import { AbilityPrice } from "./AbilityInfo";
import { applyCard } from "./Acts";
import { Sheet as Modal } from "./common";
import { GameRow } from "./GameRow";
import { rollDamage } from "./roll";

interface Props { c:Character; sheet:Sheet; card:ActCard; onClose:()=>void }
export function FlurryChoice({c,sheet,card,onClose,strike}:Props & {strike:()=>void}) {
  const [to,setTo] = useState("");
  const [healing,setHealing] = useState(false);
  const [self,setSelf] = useState(true);
  const [end,setEnd] = useState("");
  const [message,setMessage] = useState("");
  const pool = turnOf(c).pool;
  const started = pool?.label === card.name && !!pool.left;
  const mercy = hasFeature(sheet,HEALING);
  const frenzy = hasFeature(sheet,FRENZY);
  const targets = flurryTargets(c);
  const repeat = targets.some(n=>n.toLowerCase() === to.trim().toLowerCase());
  const invalid = frenzy && (!to.trim() || (targets.length > 1 && repeat));
  const heal = mercy && actCards(c,sheet,actsFor(c)).find(k => k.key === HEALING);
  const update = useStore(s=>s.update);
  const decide = () => {
    if (tableActs() || message || invalid) return;
    let confirmed=false;
    const act = (x:Character) => {
      if (healing && heal && heal.dice) {
        const roll = rollExpr(heal.dice.expr);
        const before = x.hp.current;
        confirmed = replaceWithHealing(x,sheet,self,roll.total,end);
        if (confirmed) setMessage(heal.dice.text + " = " + roll.total + (self ?
          " · Хиты " + before + " → " + x.hp.current : " · Лечение союзника"));
      } else if (frenzy) confirmed=chooseFlurryTarget(x,to);
      else confirmed=true;
    };
    if (started) update(c.id,act,healing ? "Исцеляющая рука" : "Шквал ударов · " + to.trim());
    else if (!applyCard(c,sheet,card,undefined,{quiet:true,effect:act})) return;
    if (!confirmed || healing) return;
    onClose();
    strike();
  };
  return <Modal open title={healing ? "Исцеляющая рука" : card.name}
    art={actArt(healing && heal || card,c,sheet)} subtitle={started ? "Серия оплачена" : "Бонусное действие"} onClose={onClose}
    footer={message ? <button className="secondary" onClick={onClose}>Готово</button>
      : <button className="primary" disabled={invalid} onClick={decide}>
        {healing ? "Исцелить" : "Бросить к20"} {!started && <AbilityPrice card={card}/>}
      </button>}>
    <div className="aa-form">
      {message ? <b role="status">{message}</b> : <>
        {mercy && <>
          <div className="aa-line">
            <button className="secondary" aria-pressed={!healing} onClick={()=>setHealing(false)}>Ударить</button>
            <button className="secondary" disabled={!healingLeft(c)} aria-pressed={healing} onClick={()=>setHealing(true)}>Исцелить</button>
          </div>
          {healing && heal ? <>
            <b>{heal.dice?.text} хитов · касание</b>
            <span>Заменяет один удар без дополнительного расхода ци.</span>
            <div className="aa-line">
              <button className="secondary" aria-pressed={self} onClick={()=>setSelf(true)}>Себя</button>
              <button className="secondary" aria-pressed={!self} onClick={()=>setSelf(false)}>Союзника</button>
            </div>
            {monkLevel(c) >= 6 && <label>Также снять
              <select value={end} onChange={e=>setEnd(e.target.value)}>
                <option value="">Без снятия состояния</option>
                {Object.entries({blinded:"Ослепление",deafened:"Глухота",paralyzed:"Паралич",poisoned:"Отравление",stunned:"Ошеломление"})
                  .filter(([key])=>!self || c.conditions.includes(key)).map(([key,label])=><option key={key} value={key}>{label}</option>)}
              </select>
            </label>}
          </> : <span>{healingLeft(c) ? "Вместо удара можно восстановить хиты." : "Лечение в этой серии уже использовано."}</span>}
        </>}
        {frenzy && <>
          <b>Опьяняющая ярость · до пяти разных целей</b>
          <label>Цель удара № {targets.length+1}
            <input value={to} maxLength={40} onChange={e=>setTo(e.target.value)}/>
          </label>
          {targets.length>0 && <span>Предыдущие цели · {targets.join(", ")}</span>}
          {repeat && <span className="aa-reason">{targets.length===1 ? "Повтор цели завершит серию после второго удара." : "Выберите новую цель."}</span>}
        </>}
      </>}
    </div>
  </Modal>;
}

export function TouchOfDeath({c,sheet,card,onClose}:Props) {
  const [zero,setZero] = useState(false);
  const [distance,setDistance] = useState("");
  const value = Number(card.stats[0].value);
  const allowed = zero && /^\d+$/.test(distance) && Number(distance)<=5;
  return <Modal open onClose={onClose} title={card.name} art={actArt(card,c,sheet)} subtitle="При снижении хитов цели до 0"
    footer={<>
      <button className="secondary" onClick={onClose}>Сохранить {c.hp.temp}</button>
      <button className="primary" disabled={!allowed} onClick={()=>{
        if (!allowed || tableActs()) return;
        useStore.getState().update(c.id,x=>{
          x.hp.temp=value;
          if (x.vitals) delete x.vitals.tempSeconds;
        },card.name);
        onClose();
      }}>Заменить на {value}</button>
    </>}>
    <div className="aa-form">
      <label><input type="checkbox" checked={zero} onChange={e=>setZero(e.target.checked)}/>Я довёл хиты цели до 0</label>
      <label>Расстояние до цели, фт<input value={distance} inputMode="numeric" onChange={e=>setDistance(e.target.value)}/></label>
      {Number(distance)>5 ? <span className="aa-reason">Цель должна быть в пределах 5 фт.</span>
        : <span>Было {c.hp.temp} временных хитов. Новые {value} заменят их.</span>}
    </div>
  </Modal>;
}

export function AstralArms({c,sheet,card,onClose}:Props) {
  const [targets,setTargets] = useState("");
  return <Modal open onClose={onClose} title={card.name} art={actArt(card,c,sheet)} subtitle="Бонусное действие · 10 минут"
    footer={<button className="primary" onClick={()=>{
      if (tableActs()) return;
      if (applyCard(c,sheet,card,undefined,{quiet:true,
        effect:x=>markFeatureEffect(x,ASTRAL,card.name,600,"+5 фт · сила от МДР"),
        insteadOfRoll:()=>{
          if (targets.trim() && card.dice) rollDamage(card.name,card.dice.expr,{
            damageType:"force",note:targets.trim()+" · ЛОВ Сл "+card.save?.dc+" · успех без урона",
          });
        },
      })) onClose();
    }}>Призвать руки · <AbilityPrice card={card}/></button>}>
    <div className="aa-form">
      <label>Видимые цели в 10 фт<input value={targets} placeholder="Можно без целей" onChange={e=>setTargets(e.target.value)}/></label>
      <span>Спасбросок ЛОВ Сл {card.save?.dc}. При провале {card.dice?.text} силовым полем, при успехе 0.</span>
      <span>Руки исчезнут через 10 минут или при недееспособности.</span>
    </div>
  </Modal>;
}

export function Parry({c,sheet}:Pick<Props,"c"|"sheet">) {
  const [open,setOpen]=useState(false);
  const t=turnOf(c);
  if (!hasFeature(sheet,KENSEI) || !t.once?.["attack:unarmed"] || t.outsideTurn) return null;
  const weapons=parryOptions(sheet);
  const active=t.once["agile-parry"] && weapons.some(w=>w.item.uid===c.choices["kensei-melee"]?.[0]);
  return <div className="game-group" data-act="agile-parry">
    <GameRow art={"feature:"+KENSEI+"#0"} title="Ловкое парирование"
      detail={active ? "+2 КД · до начала вашего хода" : "Нужно рукопашное оружие кенсэя"} muted={!weapons.length} onTap={()=>setOpen(true)}/>
    {open && <Modal open onClose={()=>setOpen(false)} title="Ловкое парирование" art={"feature:"+KENSEI+"#0"}>
      <div className="aa-form">
        <div>После безоружного удара в действии «Атака» вы получаете +2 к КД, пока держите выбранное рукопашное оружие кенсэя и дееспособны.</div>
        {active ? <b>Учтено · КД {sheet.ac.value}</b> : weapons.length ? weapons.map(({item,base})=>
          <button className="primary" key={item.uid} onClick={()=>{
            if (tableActs()) return;
            useStore.getState().update(c.id,x=>{enableParry(x,sheet,item.uid);},"Ловкое парирование");
            setOpen(false);
          }}>{item.stats?.name || base?.name} · +2 КД</button>) : "Нет подходящего оружия в руке."}
      </div>
    </Modal>}
  </div>;
}


export function ClosePalm({c,card,onClose}:Props) {
  const [same,setSame]=useState(false);
  const [success,setSuccess]=useState<boolean>();
  const [message,setMessage]=useState("");
  const palm=c.vitals?.features?.find(f=>f.id===card.key);
  const art="feature:"+card.id;
  const rest=palm ? Math.ceil(palm.remaining/86400) : 0;
  const update=useStore(s=>s.update);
  const why=economyReason(c,"action");
  const blocked=!same || why || success===undefined;
  const clear=(harmless:boolean)=>{
    if (!palm || !harmless && blocked) return false;
    let ok=false;
    update(c.id,x=>{
      const mark=x.vitals?.features?.find(f=>f.id===card.key);
      if (!mark || mark.detail!==palm.detail || !x.vitals || !harmless && economyReason(x,"action")) return;
      if (!harmless) spendEconomy(turnMut(x),"action",card.name);
      x.vitals.features=x.vitals.features?.filter(f=>f.id!==card.key);
      ok=true;
    },harmless?"Снять Дрожащую ладонь":card.name);
    if (!ok) setMessage("Метка или доступность действия изменились.");
    return ok;
  };
  const end=()=>{
    if (blocked || !palm || !card.dice) return;
    if (!success) {
      if (!clear(false)) return;
      useStore.getState().notify({text:palm.detail+" · провал спасброска, 0 хитов"});
      onClose();
    } else rollDamage("Дрожащая ладонь · "+palm.detail,card.dice.expr,{art,damageType:"necrotic",
      note:"Успешный спасбросок Телосложения",beforeRoll:()=>clear(false),onResult:onClose});
  };
  return <Modal open onClose={onClose} art={art} title={card.name}
    footer={palm ? <button className="primary" disabled={!!blocked} onClick={end}>
      {success===undefined ? "Оборвать вибрации" : success ? "Нанести 10к10" : "Снизить хиты цели до 0"}</button> : null}>
    {!palm ? <p>Поставьте метку за 3 ци при попадании безоружным ударом.</p> :
      <div className="aa-form">
        <b>{palm.detail} · до {rest} дн.</b>
        <button className="secondary" onClick={()=>{if(clear(true))onClose()}}>Снять без вреда · бесплатно</button>
        <label><input type="checkbox" checked={same} onChange={()=>setSame(!same)}/>Цель на одном плане со мной</label>
        <span>Спасбросок Телосложения · Сл {card.save?.dc}</span>
        <div className="aa-line">{[false,true].map(ok=><button key={String(ok)} className="secondary" disabled={!same || !!why}
          aria-pressed={success===ok} onClick={()=>setSuccess(ok)}>{ok?"Успех":"Провал"}</button>)}</div>
        <small>Провал уменьшает хиты до 0. При успехе цель получает 10к10 некротического урона.</small>
        {(message||why) && <p className="aa-reason">{message||why}</p>}
      </div>}
  </Modal>;
}
