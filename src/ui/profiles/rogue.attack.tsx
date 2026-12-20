import { useState } from "react";
import { actCards } from "../../rules/acts";
import { actsFor } from "../../data/personal";
import { add, dice, formatMod } from "../../rules/dice";
import {
  ASSASSIN, BLADE, DUEL, GHOST, REND, VEIL, INSIGHT, REFLEXES, SCOUT, SECOND, SNEAK, STEADY, SUDDEN, WAILS,
  freeHands, has, insightTarget, marked, markValue, mindBlade, secondBladeReason, sneakDice, suddenReason,
} from "../../rules/rogueActs";
import { economyReason, markOnce, turnMut, turnOf } from "../../rules/turn";
import type { Payment } from "../../rules/attempt";
import { useStore } from "../../state/store";
import { useActInfo } from "../AbilityInfo";
import { GameRow } from "../GameRow";
import { Art } from "../Art";
import { Sheet as Modal } from "../common";
import { finishTurn } from "../../rules/attempt";
import type { AttackProfile, HitContext } from "../attackProfiles";

const targetNames = new WeakMap<Payment,string>();
const isExtra = ({payment}:HitContext) => payment.from==="bonus" && payment.label===SUDDEN;
const eligibleExtra = (ctx:HitContext) => isExtra(ctx) && turnOf(ctx.c).once?.[SNEAK];
const idScout = SNEAK+"#scout";
const bonusTarget = "scout-target";
const rolled = "steady-shot";

export default {
  classId:"rogue",
  Status:({c})=>{
    const [open,setOpen]=useState(false);
    const [name,setName]=useState("");
    const turn=turnOf(c);
    const other=marked(c,"other-turn");
    const update=useStore(s=>s.update);
    if (!turn.outsideTurn) return null;
    const change=()=>{
      if (!name.trim() || c.pendingAttack) return;
      update(c.id,x=>{
        const t=turnMut(x);
        if (!t.outsideTurn || x.pendingAttack) return;
        if (other) finishTurn(t);
        markValue(x,"other-turn",name);
      },"Ход · "+name.trim());
      setName("");
      setOpen(false);
    };
    return <>
      <button type="button" className="ghost" disabled={!!c.pendingAttack} onClick={()=>setOpen(true)}>
        {other?"Ход · "+other+" · сменить участника":"Чей ход"}
      </button>
      {open && <Modal open title="Чужой ход" onClose={()=>setOpen(false)}
        footer={<button className="primary" disabled={!name.trim() || !!c.pendingAttack} onClick={change}>
          {other?"Начать другой чужой ход":"Указать участника"}</button>}>
        <div className="aa-form">
          <label>{other?"Следующий участник":"Сейчас ходит"}<input maxLength={48} value={name}
            onChange={e=>setName(e.currentTarget.value)}/></label>
          <small>{other?"Скрытая атака снова станет доступна.":"Описание текущего хода сохранится до его конца."}
            {" "}Ваша реакция восстановится в начале вашего хода.</small>
        </div>
      </Modal>}
    </>;
  },
  Before:({c,sheet})=>{
    const once=turnOf(c).once;
    const update = useStore(s=>s.update);
    const toggle=(key:string) => update(c.id,x=>{
      const options=turnMut(x).once ??= {};
      if (options[key]) delete options[key]; else options[key]=1;
    });
    const item=(key:string,text:string) => <label className="aa-check"><input type="checkbox" checked={!!once?.[key]}
      onChange={()=>toggle(key)}/>{text}</label>;
    const initiative=c.profiles?.rogue;
    const first=initiative?.stage==="first";
    const second=initiative?.stage==="second";
    const effect=c.vitals?.features?.find(f=>f.id===GHOST);
    return <>
      {has(sheet,REFLEXES) && initiative && <div className="aa-compact">
        <Art art={"feature:"+REFLEXES} size={32}/>
        <span>{(first ? "Первый ход" : second ? "Второй ход" : "Инициатива")+" · "+(initiative.initiative-(second ? 10 : 0))}
          {first && !initiative.surprised && <small>Следующий ход при {initiative.initiative-10}</small>}
          {first && initiative.surprised && <small>Врасплох · второго хода нет</small>}</span>
      </div>}
      {effect && <small>Призрачная походка · полёт 10 фт · атаки по вам с помехой</small>}
      {has(sheet,ASSASSIN) && <details className="aa-base">
        <summary>Ликвидация</summary>
        {item("first-attack","Цель ещё не ходила")}
        {item("surprised","Цель застигнута врасплох")}
      </details>}
      {has(sheet,DUEL) && <details className="aa-base">
        <summary>Лихая удаль</summary>
        {item("duel-near","Цель в пределах 5 фт")}
        {item("duel-alone","Других существ рядом со мной нет")}
      </details>}
    </>;
  },
  After:({c,sheet,shoot})=>{
    const info = useActInfo(c,sheet);
    const [uid,setUid] = useState("");
    const once=turnOf(c).once;
    const blade=has(sheet,BLADE);
    const scout=has(sheet,SCOUT);
    if (!blade && !scout) return null;
    const read=(id:string)=>{
      const card=actCards(c,sheet,actsFor(c)).find(k=>k.id===id);
      if (card) info.showInfo(card);
    };
    const a=sheet.attacks.find(a=>a.uid===uid) ?? sheet.attacks.find(a=>a.uid!=="unarmed") ?? sheet.attacks[0];
    const blocked=suddenReason(c);
    const thrown=!!once?.["throw-blade"];
    const toggle=()=>useStore.getState().update(c.id,x=>{
      const flags=turnMut(x).once ??= {};
      if (thrown) delete flags["throw-blade"]; else flags["throw-blade"]=1;
    });
    return <>
      {blade && <div data-act={BLADE} className="game-group aa-group">
        <label className="aa-check"><input type="checkbox" checked={thrown} onChange={toggle}/>Метнуть клинок · 60 фт</label>
        {[BLADE,SECOND].map((key,i)=>{
          const attack=mindBlade(c,sheet,key)!;
          const why=i ? secondBladeReason(c,sheet) : freeHands(sheet) ? economyReason(c,"action") : "Нет свободной руки";
          const open=()=>read(BLADE+"#"+i);
          return <div key={key} data-blade={key}>
            <GameRow title={attack.name} art={"feature:"+BLADE+"#"+i}
              detail={why ?? "к20 "+formatMod(attack.toHit.value)+" · "+attack.damageParts.join(" ")+" психического"}
              price={<span className={"aa-symbol "+(i?"bonus":"action")}>{i?"▲":"●"}</span>} muted={!!why}
              onTap={why?open:()=>shoot(attack,i?"bonus":"attack")} onInfo={open}/>
          </div>;
        })}
      </div>}
      {scout && <div data-act={SCOUT} className="game-group aa-group">
        {!blocked && <select aria-label="Оружие внезапного удара" value={a.uid} onChange={e=>setUid(e.currentTarget.value)}>
          {sheet.attacks.map(a=><option key={a.uid} value={a.uid}>{a.name}</option>)}
        </select>}
        <GameRow title={SUDDEN} art={"feature:"+SCOUT} muted={!!blocked}
          detail={blocked ?? "Повтор Скрытой атаки только по другой цели"}
          onTap={blocked ? ()=>read(SCOUT+"#0") : ()=>shoot(a,"bonus")} onInfo={()=>read(SCOUT+"#0")}
          price={<span className="aa-symbol bonus">▲</span>}/>
      </div>}
      {info.dialog}
    </>;
  },
  extraWeapon:mindBlade,
  art:(_,a)=>[BLADE,SECOND].includes(a.uid) ? "feature:"+BLADE+"#"+(a.uid===SECOND?1:0) : undefined,
  bonusLabel:({c,sheet,a})=>a.uid===SECOND && !secondBladeReason(c,sheet) ? "Второй клинок" :
    has(sheet,SCOUT) && !suddenReason(c) ? SUDDEN : undefined,
  advantage:({c,sheet})=>{
    const once=turnOf(c).once;
    return once?.[STEADY] && !once[rolled] ? "Точное прицеливание" :
      has(sheet,ASSASSIN) && once?.["first-attack"] ? "Ликвидация" : undefined;
  },
  attempt:(x,{a,payment})=>{
    const t=turnMut(x);
    if (t.once?.[STEADY]) markOnce(t,rolled);
    if (a.uid===BLADE && payment.from==="action") markOnce(t,BLADE);
    if (t.once) {
      delete t.once["wails-ready"];
      delete t.once["rend-ready"];
    }
  },
  allow:(card,ctx)=>card.key!==WAILS && card.key!==REND && !(card.key===SNEAK && eligibleExtra(ctx)),
  sneakOptions:(rider,mode,ctx)=>{
    const {c,sheet,payment}=ctx, once=turnOf(c).once;
    if (rider.disabled || mode==="disadvantage") return rider;
    const target=insightTarget(c);
    const duel=mode==="normal" && has(sheet,DUEL) && once?.["duel-near"] && once["duel-alone"];
    const sight=mode==="normal" && target;
    const scout=has(sheet,SCOUT);
    const initial=targetNames.get(payment) ?? (sight || "");
    if (initial) targetNames.set(payment,initial);
    return {...rider, label:duel?"Лихая удаль · "+rider.label:rider.label,
      sub:duel ? "В 5 фт от меня только цель" : sight ? "Проницательный бой · "+target+" или другой враг рядом с целью" : rider.sub,
      control:<>
        {<label className="aa-inline">Цель{scout ? "" : " · необязательно"}
          <input placeholder="Имя или метка" maxLength={48} defaultValue={initial}
            onChange={e=>targetNames.set(payment,e.currentTarget.value.trim())}/></label>}
        {eligibleExtra(ctx) && <small>Первая цель · {marked(c,"sneak-target")}. Для повторной добавки выберите другую.</small>}
      </>};
  },
  riders:ctx=>{
    const {c,sheet,a,showInfo}=ctx;
    if (!eligibleExtra(ctx) || !has(sheet,SCOUT)) return [];
    const base=sheet.items.find(i=>i.item.uid===a.uid)?.base?.weapon;
    if (!(base?.props.includes("finesse") || base?.range==="ranged")) return [];
    const card=actCards(c,sheet,actsFor(c)).find(k=>k.key===SNEAK)!;
    const n=sneakDice(sheet);
    return [{id:idScout,label:"Скрытая атака +"+n+"к6",art:"feature:sneak-attack/"+(a.melee?"melee":"ranged"),
      onInfo:()=>showInfo?.(card), apply:(draft,damage)=>{
        if (turnOf(draft).once?.[SCOUT]) return "Повторная добавка уже использована";
        markOnce(turnMut(draft),SCOUT);
        damage.expr=add(damage.expr,dice(n,6));
        damage.parts.push("Внезапный удар · +"+n+"к6");
      }}];
  },
  hit:(x,damage,ctx,picked)=>{
    const {sheet,c,payment}=ctx;
    if (has(sheet,ASSASSIN) && turnOf(c).once?.surprised) {
      damage.crit=true;
      damage.note+=" · Ликвидация, цель застигнута врасплох";
    }
    if (!picked.some(id=>id.startsWith(SNEAK+"#"))) return;
    const name=targetNames.get(payment)?.trim() || "";
    const original=marked(x,"sneak-target");
    if (ctx.saved?.mode==="disadvantage") return "При помехе Скрытая атака недоступна";
    if (has(sheet,SCOUT) && !name) return "Укажите цель Скрытой атаки";
    if (eligibleExtra(ctx) && (!original || original.toLowerCase()===name.toLowerCase()))
      return "Скрытая атака по этой цели уже применена. Снимите добавку или укажите другую цель.";
    if (name) {
      markValue(x,eligibleExtra(ctx)?bonusTarget:"sneak-target",name);
      damage.note+=" · Скрытая атака по цели «"+name+"»";
    }
    if (has(sheet,INSIGHT) && name && insightTarget(c)===name && has(sheet,"inquisitive-eye-for-weakness")) {
      damage.expr=add(damage.expr,dice(3,6));
      damage.parts.push("Поиск слабостей · +3к6");
    }
  },
  damage:(x,pending,roll)=>{
    if (roll.total>0 && x.vitals?.features?.some(f=>f.id===VEIL)) x.vitals.features=x.vitals.features.filter(f=>f.id!==VEIL);
    const t=turnMut(x);
    if (!pending.last.picked?.some(id=>id.startsWith(SNEAK+"#"))) return;
    if (!t.outsideTurn && x.classes.some(e=>e.subclassId==="phantom" && e.level>=3)) markOnce(t,"wails-ready");
    if ([BLADE,SECOND].includes(pending.uid) && x.classes.some(e=>e.subclassId==="soulknife" && e.level>=17))
      markOnce(t,"rend-ready");
  },
  start:x=>{
    const rogue=x.profiles?.rogue;
    if (rogue) rogue.stage=rogue.stage==="first" && !rogue.surprised ? "second" : "normal";
  },
} satisfies AttackProfile;
