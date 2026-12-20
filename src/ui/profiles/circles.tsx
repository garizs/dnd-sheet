import { useState } from "react";
import { actsFor } from "../../data/personal";
import { actCards } from "../../rules/acts";
import { druid, wild } from "../../rules/profiles/beast";
import { divineState, gameTime } from "../../rules/profiles/divineState";
import { economyReason } from "../../rules/turn";
import { effectTime, healCharacter, replaceTemp } from "../../rules/vitals";
import { formatMod, parseDice, rollDie } from "../../rules/dice";
import { useStore } from "../../state/store";
import { ResourceBar } from "../Resources";
import { TempChoice } from "../VitalsEditor";
import { useActInfo } from "../AbilityInfo";
import type { ProfileActionProps } from "../abilityProfiles";
import { rollCheck, rollDamage } from "../roll";
import { GameRow } from "../GameRow";
import { Sheet as Modal } from "../common";
import { ActionModal, commit, Confirm, reason, report, Target, type Owner } from "./divineAction";

export const fire = "wildfire-summon-wildfire-spirit", star = "stars-starry-form", map = "stars-star-map";
export const symbiosis = "spores-symbiotic-entity", halo = "spores-halo-of-spores", omen = "stars-cosmic-omen";
export const dreams = "dreams-balm-of-the-summer-court", shepherd = "shepherd-spirit-totem";
export const circles = [fire,star,symbiosis,halo,omen,dreams,shepherd];
const names = { dragon:"Дракон", archer:"Лучник", chalice:"Чаша" };
const sides = (n: number) => n >= 14 ? 10 : n >= 10 ? 8 : n >= 6 ? 6 : 4;
const haloDice = (c: Owner["c"]) => (c.profiles?.divine?.symbiosis ? 2 : 1) + "к" + sides(druid(c)?.level ?? 0);

export function CircleAction(props: ProfileActionProps) {
  const { c, sheet, card, onClose, onInfo } = props;
  const { key, name } = card;
  const [choice, select] = useState<keyof typeof names>("dragon");
  const [totem, choose] = useState("Медведь");
  const [visible, check] = useState(false);
  const [self, include] = useState(false);
  const [target, set] = useState("");
  const [replace, ask] = useState(false);
  const [saved, save] = useState(false);
  const [sign, selectSign] = useState(c.profiles?.divine?.omen);
  const level = druid(c)?.level ?? 0;
  const art = "feature:" + key;
  const costs = key === shepherd || key === omen ? { [key]:1 } : key === halo ? {} : { [wild]:1 };
  const dc = sheet.casting.find(x => x.classId === "druid")?.dc.value ?? (8+sheet.prof.value+sheet.mods.wis);
  const temp = key === symbiosis ? 4 * level : key === shepherd && totem === "Медведь" && self ? 5 + level : 0;
  const blocked = reason(c, sheet, card.economy, costs) ??
    ([fire, shepherd, halo, omen].includes(key) && !visible ? "Подтвердите условия" :
      key === omen && !sign ? "Укажите знак после отдыха" : null);
  const button = key === star ? "Принять форму · ▲" : key === symbiosis ? "Пробудить споры · ●" :
    key === halo ? (saved ? "Успех цели · ◆" : "Провал · " + haloDice(c) + " · ◆") :
    key === omen ? "Применить знамение · ◆" : key === fire ? "Призвать духа · ●" : "Призвать тотем · ▲";
  const record = (accept: boolean) => {
    if (blocked) return false;
    const lines: string[] = [];
    return commit(c,sheet,name,card.economy,costs,x => {
      const d = divineState(x);
      const now = gameTime(x);
      if (temp && accept) replaceTemp(x,temp);
      if (key === symbiosis && accept) d.symbiosis = now + 600;
      if (key === star) d.stars = { type:choice, expires:now+600, initial:choice === "archer" };
      if (key === fire) {
        const max = 10 + 5*level;
        d.spirit = { hp:max, max, expires:now+3600 };
      }
      if (key === shepherd) {
        d.totem = { type:totem, expires:now+60 };
        if (totem === "Медведь") lines.push((target.trim() || "Выбранные в ауре") + " · по " + (5+level) + " временных хитов при появлении");
      }
      if (key === halo && saved) lines.push("Успешный спасбросок · урона нет");
      if (key === omen) d.omen = sign;
    }, lines);
  };
  const accept = () => {
    if (blocked) return;
    if (temp && c.hp.temp) return ask(true);
    if (key === fire || key === halo && !saved || key === omen) {
      const dice = key === fire ? "2d6" : key === halo ? haloDice(c) : "1d6";
      rollDamage(name, parseDice(dice), { art, beforeRoll:() => record(true),
        damageType:key === fire ? "fire" : key === halo ? "necrotic" : undefined,
        note:key === fire ? "ЛОВ против " + dc + " · все в 10 фт кроме друида · при успехе без урона" :
          key === halo ? "Провал ТЕЛ против " + dc : "Измените бросок видимого существа",
        verdict:key === omen ? n => sign!%2 ? "Горе · вычесть " + n : "Благо · добавить " + n : undefined,
        onInfo:() => onInfo(card), onResult:onClose,
      });
    } else if (record(true)) onClose();
  };
  if (key === dreams) return <Dreams {...props}/>;
  return <ActionModal {...props} button={button} blocked={blocked} onAccept={accept}>
    <p>{card.summary}</p>
    {key === star && <>
      <div className="divine-line">{(["dragon","archer","chalice"] as const).map(k =>
        <button key={k} onClick={() => select(k)} aria-pressed={choice===k}>{names[k]}</button>)}</div>
      <p>{choice==="dragon" ? "Проверки ИНТ, МДР и концентрации · грань ниже 10 можно заменить на 10." :
        choice==="archer" ? "Атака заклинанием на 60 фт сразу и в следующие ходы за ▲." : "Дополнительное лечение при расходе ячейки на лечение."}</p>
    </>}
    {key === symbiosis && <b>{temp} временных хитов · до 10 минут или их потери</b>}
    {key === fire && <><b>КД 13 · хиты {10+5*level} · 1 час</b>
      <strong>Провал ЛОВ против {dc} · 2к6 огнём</strong>
      <Confirm checked={visible} toggle={check}>Видимое свободное место до 30 фт</Confirm>
    </>}
    {key === halo && <>
      <b>ТЕЛ против {dc} · {haloDice(c)} некротического урона</b>
      <Confirm checked={visible} toggle={check}>Видимая цель входит в 10 фт или начинает там ход</Confirm>
      <Confirm checked={saved} toggle={save}>Успешный спасбросок цели</Confirm>
    </>}
    {key === shepherd && <>
      <div className="divine-line">{["Медведь","Ястреб","Единорог"].map(t =>
        <button key={t} aria-pressed={totem===t} onClick={() => choose(t)}>{t}</button>)}</div>
      <Confirm checked={visible} toggle={check}>Видимая точка до 60 фт · радиус 30 фт</Confirm>
      {totem === "Медведь" && <>
        <Target text={"Союзники в ауре · по " + (5+level) + " временных хитов"} value={target} change={set}/>
        <Confirm checked={self} toggle={include}>Включить себя</Confirm>
      </>}
    </>}
    {key === omen && <>
      {sign ? <strong>{sign % 2 ? "Горе · −1к6" : "Благо · +1к6"}</strong> :
        <button onClick={() => selectSign(rollDie(6))}>Определить знак после отдыха</button>}
      <Confirm checked={visible} toggle={check}>Видимое существо бросает к20 в 30 фт</Confirm>
    </>}
    {replace && <TempChoice c={c} amount={temp} onClose={() => ask(false)} onChoose={yes => {
      if (key === symbiosis && !yes) { ask(false); return; }
      if (record(yes)) onClose();
    }}/>}
  </ActionModal>;
}

function Dreams(props: ProfileActionProps) {
  const { c, sheet, card, onClose } = props;
  const [name, set] = useState("");
  const [spent, count] = useState(0);
  const [paid, action] = useState(false);
  const [visible, check] = useState(false);
  const limit = Math.floor((druid(c)?.level ?? 0)/2);
  const blocked = !name.trim() || !visible ? "Укажите видимого получателя" : !paid ? "Отметьте бонусное действие" : !spent ? "Отметьте расход костей" : null;
  const apply = () => {
    if (blocked) return;
    rollDamage(card.name, parseDice(spent+"d6"), {
      art:"feature:"+dreams, damageType:"healing", verdict: total => name.trim()+" · лечение "+total+" и "+spent+" временных хитов",
      onResult:r => { report(c, card.name, name.trim()+" · лечение "+r.total+" и "+spent+" временных хитов"); onClose(); },
    });
  };
  return <ActionModal {...props} button={"Бросить " + spent + "к6"} blocked={blocked} onAccept={apply}>
    <p>Вручную с мастером · до {limit}к6 за раз. Каждый шаг меняет только выбранный счётчик.</p>
    <Target text="Получатель" value={name} change={set}/>
    <Confirm checked={visible} toggle={check}>Видна цель в 120 фт</Confirm>
    <ResourceBar id={dreams} c={c} sheet={sheet}/>
    <button disabled={!visible || !name.trim() || !!reason(c,sheet,"bonus")} onClick={() => {
      if (commit(c, sheet, card.name, "bonus", {})) action(true);
    }}>Отметить только бонусное действие</button>
    <button disabled={!paid || spent >= limit || !!reason(c,sheet,"none",{ [dreams]:1 })} onClick={() => {
      if (commit(c, sheet, card.name + " · " + name, "none", { [dreams]:1 })) count(spent+1);
    }}>Потратить к6 · {spent}/{limit}</button>
  </ActionModal>;
}

export function CircleStatus({ c, sheet }: Owner) {
  const [open, set] = useState(false);
  const [amount, change] = useState("");
  const [switching, selectStar] = useState(false);
  const [healing, choose] = useState(false);
  const [target, name] = useState("");
  const [own, include] = useState(false);
  const [near, check] = useState(false);
  const { showInfo, dialog } = useActInfo(c,sheet);
  const d = c.profiles?.divine;
  const level = druid(c)?.level ?? 0;
  if (!level || !d || !d.spirit && !d.symbiosis && !d.stars && !d.totem) return null;
  const now = gameTime(c);
  const bonus = reason(c,sheet,"bonus");
  const changeable = d.stars?.change && level >= 10 && !c.turn?.action && !c.turn?.bonus && !c.turn?.attacks && !c.turn?.outsideTurn;
  const chalice = d.healing === "chalice";
  const healName = chalice ? "Чаша" : "Дух единорога";
  const healArt = chalice ? "feature:" + star : "feature:" + shepherd;
  const finishHealing = () => { choose(false); include(false); name(""); check(false); };
  const healed = (amount: number) => {
    const list = [own ? c.name : "",target.trim()].filter(Boolean).join(", ");
    useStore.getState().update(c.id, x => {
      const state = divineState(x);
      if (!state.healing || state.healing !== d.healing) return;
      if (own) healCharacter(x,sheet,Math.max(0,amount));
      delete state.healing;
      state.last = {name:healName,lines:[list+" · лечение "+Math.max(0,amount)]};
    },healName);
    finishHealing();
  };
  const dc = sheet.casting.find(k=>k.classId === "druid");
  const atk = dc?.attack ?? sheet.checkBonus.wis;
  const info = (key:string) => {
    const card = actCards(c,sheet,actsFor(c)).find(k => k.key === key);
    if (card) showInfo(card);
  };
  const order = (command:string) => {
    const pay = () => commit(c,sheet,command,"bonus",{}, x => { divineState(x).spirit!.order = command; });
    const damage = (crit:boolean) => rollDamage(command, { ...parseDice("1d6"), flat:sheet.prof.value },
      { damageType:"fire", art:"feature:"+fire, crit, note:command === "Огненное семя" ? "60 фт" : "ЛОВ против " + dc?.dc.value + " · в 5 фт от точки отправления" });
    if (command === "Огненное семя") rollCheck(command,atk,{ art:"feature:"+fire, beforeRoll:pay,
      context:{ character:c,sheet,kind:"attack" }, onResult:() => set(false), onHit:{label:"Урон",run:crit => { damage(crit); }}, onMiss:()=>{} });
    else if (pay()) { set(false); if (command === "Телепортация") damage(false); }
  };
  return <div className="game-group">
    {d.spirit && <GameRow art={"feature:"+fire} title={"Дух огня · " + d.spirit.hp + "/" + d.spirit.max + " · КД 13"}
      detail={(d.spirit.order || "Уклонение") + " · " + effectTime(d.spirit.expires-now)}
      price="▲ Приказ" onTap={() => set(true)} onInfo={() => info(fire)}/>}
    {open && d.spirit && <Modal open title="Дух дикого огня" art={"feature:"+fire} onClose={() => set(false)}>
      <div className="divine-stack">
        <b>Хиты {d.spirit.hp}/{d.spirit.max} · {d.spirit.order || "Уклонение"}</b>
        <label>Урон духу<input value={amount} onChange={e => change(e.target.value)} inputMode="numeric"/></label>
        <button disabled={!/^\d+$/.test(amount) || +amount <= 0} onClick={() => {
          useStore.getState().update(c.id, x => {
            const s = divineState(x);
            if (s.spirit && (s.spirit.hp -= +amount) <= 0) delete s.spirit;
          }, "Урон духу");
          change("");set(false);
        }}>Применить урон духу</button>
        <p>Ходит сразу после вас. Без приказа уклоняется, пока вы дееспособны.</p>
        {bonus && <small>{bonus}</small>}
        <button disabled={!!bonus} onClick={() => order("Огненное семя")}>▲ Огненное семя · к20 {formatMod(atk.value)}</button>
        <button disabled={!!bonus} onClick={() => order("Телепортация")}>▲ Телепортация · 15 фт</button>
        <button disabled={!!bonus} onClick={() => order("Помощь")}>▲ Помощь</button>
      </div>
    </Modal>}
    {d.symbiosis && <GameRow art={"feature:"+symbiosis} title="Симбиотическая сущность" detail={"Ореол " + haloDice(c) + " · " + effectTime(d.symbiosis-now)} onInfo={() => info(symbiosis)}/>}
    {d.stars && <GameRow art={"feature:"+star} title={"Звёздная форма · "+names[d.stars.type]} detail={effectTime(d.stars.expires-now)}
      price={changeable ? "Сменить" : undefined} onTap={changeable ? () => selectStar(true) : () => info(star)}
      onInfo={() => info(star)}/>}
    {d.stars && changeable && switching && <Modal open title="Сменить созвездие" art="feature:stars-twinkling-constellations" onClose={() => selectStar(false)}>
      <div className="divine-stack"><p>В начале хода · без расхода облика и бонусного действия</p>
        {(["dragon","archer","chalice"] as const).map(type => <button key={type} disabled={type === d.stars?.type} onClick={() => {
          if (commit(c,sheet,"Созвездие · " + names[type],"none",{},x => {
            const state = divineState(x);
            if (state.stars) state.stars = {type,expires:state.stars.expires};
          })) selectStar(false);
        }}>{names[type]}</button>)}
      </div>
    </Modal>}
    {d.healing && <GameRow art={healArt} title={healName} detail={chalice ? "Дополнительное лечение в 30 фт" : "Всем выбранным в ауре"}
      price={chalice ? (level >= 10 ? "2к8" : "1к8") + " " + formatMod(sheet.mods.wis) : "+" + level}
      onTap={() => choose(true)} onInfo={() => info(chalice ? star : shepherd)}/>}
    {d.healing && healing && <Modal open title={healName} art={healArt} onClose={finishHealing}>
      <div className="divine-stack">
        <Confirm checked={near} toggle={check}>{chalice ? "Цель в 30 фт" : "Все выбранные в ауре духа"}</Confirm>
        <Confirm checked={own} toggle={value => { include(value); if (chalice && value) name(""); }}>{chalice ? "Лечить себя" : "Включить себя"}</Confirm>
        {(!chalice || !own) && <Target text={chalice ? "Цель" : "Союзники"} value={target} change={name}/>}
        <button className="primary" disabled={!near || !own && !target.trim()} onClick={() => {
          if (!chalice) return healed(level);
          rollDamage(healName,{...parseDice(level>=10?"2d8":"1d8"),flat:sheet.mods.wis},
            {art:healArt,damageType:"healing",onResult:r=>healed(r.total)});
        }}>{chalice ? "Бросить и применить" : "Применить лечение · +" + level}</button>
      </div>
    </Modal>}
    {d.stars?.type === "archer" && <GameRow art={"feature:"+star} title="Лучник" price={d.stars.initial ? "Сразу" : "▲"}
      detail={"60 фт · к20 " + formatMod(atk.value)} muted={!d.stars.initial && !!bonus} onInfo={() => info(star)} onTap={() => {
        rollCheck("Лучник",atk,{ art:"feature:"+star, context:{ character:c,sheet,kind:"attack" },
          beforeRoll:()=>commit(c,sheet,"Лучник",d.stars?.initial ? "none" : "bonus",{}, x => { delete divineState(x).stars!.initial; }),
          onHit:{label:"Урон",run:crit => { rollDamage("Лучник",{ ...parseDice(level>=10?"2d8":"1d8"),flat:sheet.mods.wis },{crit,damageType:"radiant"}); }}, onMiss:()=>{} });
      }}/>}
    {d.totem?.type === "Ястреб" && <GameRow art={"feature:"+shepherd+"#1"} title="Дух ястреба"
      detail={reason(c,sheet,"reaction") || "Преимущество на атаку цели в ауре"} price="◆"
      muted={!!reason(c,sheet,"reaction")} onInfo={() => info(shepherd)}
      onTap={() => commit(c,sheet,"Дух ястреба","reaction",{},undefined,["Атака совершается с преимуществом"])}/>}
    {d.totem && <GameRow art={"feature:"+shepherd} title={"Переместить тотем · " + d.totem.type}
      detail={economyReason(c,"bonus") || "До 60 фт · " + effectTime(d.totem.expires-now)} price="▲"
      muted={!!bonus} onInfo={() => info(shepherd)} onTap={() => commit(c,sheet,"Переместить тотем","bonus",{},undefined,
        ["Дух перемещён · " + d.totem!.type + " · радиус 30 фт"])}/>}
    {dialog}
  </div>;
}
