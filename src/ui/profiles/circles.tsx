import { useState } from "react";
import { actsFor } from "../../data/personal";
import { actCards } from "../../rules/acts";
import { druid, wild } from "../../rules/profiles/beast";
import { divineState, gameTime } from "../../rules/profiles/divineState";
import { effectTime, healCharacter, replaceTemp } from "../../rules/vitals";
import { formatMod, parseDice, rollDie } from "../../rules/dice";
import { useStore } from "../../state/store";
import { ResourceBar } from "../Resources";
import { TempChoice } from "../VitalsEditor";
import { useActInfo } from "../AbilityInfo";
import type { ProfileActionProps } from "../abilityProfiles";
import { rollCheck, rollDamage } from "../roll";
import { ApplyButton, MechanicCard, MechanicRow, EffectsPreview, type EffectPart } from "../library/Mechanics";
import { Balance } from "../Cost";
import { ChoiceTile } from "../library/ChoiceTile";
import { ActionModal, actionPrice, commit, Confirm, reason, report, Target, type Owner } from "./divineAction";

export const fire = "wildfire-summon-wildfire-spirit", star = "stars-starry-form", map = "stars-star-map";
export const symbiosis = "spores-symbiotic-entity", halo = "spores-halo-of-spores", omen = "stars-cosmic-omen";
export const dreams = "dreams-balm-of-the-summer-court", shepherd = "shepherd-spirit-totem";
export const circles = [fire,star,symbiosis,halo,omen,dreams,shepherd];
const names = { dragon:"Дракон", archer:"Лучник", chalice:"Чаша" };
const stars = ["dragon","archer","chalice"] as const;
const starArt = (k:keyof typeof names) => "feature:"+star+"#"+({archer:1,chalice:2,dragon:3}[k]);
// The catalog has a separate hawk, but no image for the unicorn.
const totemArt = (type:string) => type==="Медведь" ? "feature:"+shepherd+"#0" :
  type==="Ястреб" ? "feature:"+shepherd+"#1" : "";
const spiritArt = "feature:"+fire+"#1";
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
  const effects: EffectPart[] = key === fire ? [{formula:"2к6",type:"fire",note:"При провале"}]
    : key === halo ? [{formula:haloDice(c),type:"necrotic"}] : temp ? [{kind:"temp",formula:String(temp)}] : [];
  return <ActionModal {...props} actionLabel={button} blocked={blocked} onAccept={accept} effects={effects}
    price={actionPrice(c,sheet,card.economy,costs)}
    detail={key === fire ? [{kind:"armor",text:"КД 13"},(10+5*level)+" хитов",{kind:"duration",text:"1 час"},{kind:"save",ability:"ЛОВ",dc}]
      : key === halo ? {kind:"save",ability:"ТЕЛ",dc} : key === symbiosis ? {kind:"duration",text:"До 10 минут или потери временных хитов"} : null}
    button={key===star?"Принять форму":key===symbiosis?"Пробудить споры":key===halo?(saved?"Успех цели":"Провал цели"):
      key===omen?"Применить знамение":key===fire?"Призвать духа":"Призвать тотем"}>
    <p>{card.summary}</p>
    {key === star && <>
      <div className="roll-techniques">{stars.map(k =>
        <ChoiceTile key={k} title={names[k]} art={starArt(k)} onTap={() => select(k)} selected={choice===k}/>)}</div>
      <p>{choice==="dragon" ? "Проверки ИНТ, МДР и концентрации · грань ниже 10 можно заменить на 10." :
        choice==="archer" ? "Атака заклинанием на 60 фт сразу и в следующие ходы за ▲." : "Дополнительное лечение при расходе ячейки на лечение."}</p>
    </>}
    {key === fire && <>
      <Confirm checked={visible} toggle={check}>Видимое свободное место до 30 фт</Confirm>
    </>}
    {key === halo && <>
      <Confirm checked={visible} toggle={check}>Видимая цель входит в 10 фт или начинает там ход</Confirm>
      <Confirm checked={saved} toggle={save}>Успешный спасбросок цели</Confirm>
    </>}
    {key === shepherd && <>
      <div className="roll-techniques">{["Медведь","Ястреб","Единорог"].map(t =>
        <ChoiceTile key={t} title={t} art={totemArt(t)} selected={totem===t} onTap={() => choose(t)}/>)}</div>
      <Confirm checked={visible} toggle={check}>Видимая точка до 60 фт · радиус 30 фт</Confirm>
      {totem === "Медведь" && <>
        <Target text={"Союзники в ауре · по " + (5+level) + " временных хитов"} value={target} change={set}/>
        <Confirm checked={self} toggle={include}>Включить себя</Confirm>
      </>}
    </>}
    {key === omen && <>
      {sign ? <EffectsPreview parts={[{formula:sign%2?"−1к6":"+1к6",label:sign%2?"Горе":"Благо"}]}/> :
        <ApplyButton intent="secondary" onClick={() => selectSign(rollDie(6))}>Определить знак после отдыха</ApplyButton>}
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
  return <ActionModal {...props} actionLabel={"Бросить " + spent + "к6"} button="Бросить" price={null} blocked={blocked} onAccept={apply}
    effects={spent ? [{formula:spent+"к6",kind:"heal"},{formula:String(spent),kind:"temp"}] : undefined}>
    <p>Вручную с мастером · до {limit}к6 за раз. Каждый шаг меняет только выбранный счётчик.</p>
    <Target text="Получатель" value={name} change={set}/>
    <Confirm checked={visible} toggle={check}>Видна цель в 120 фт</Confirm>
    <ResourceBar id={dreams} c={c} sheet={sheet}/>
    <ApplyButton intent="secondary" aria-label="Отметить только бонусное действие" price={{kind:"bonus",text:""}} disabled={!visible || !name.trim() || !!reason(c,sheet,"bonus")} onClick={() => {
      if (commit(c, sheet, card.name, "bonus", {})) action(true);
    }}>Отметить только бонусное действие</ApplyButton>
    <ApplyButton intent="secondary" price={{kind:"resource",id:dreams,c,sheet}} aria-label={"Потратить к6 · "+spent+"/"+limit} disabled={!paid || spent >= limit || !!reason(c,sheet,"none",{ [dreams]:1 })} onClick={() => {
      if (commit(c, sheet, card.name + " · " + name, "none", { [dreams]:1 })) count(spent+1);
    }}>Потратить к6 · <Balance left={spent} max={limit}/></ApplyButton>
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
  const rolled = (level>=10 ? "2к8" : "1к8")+" "+formatMod(sheet.mods.wis);
  const healingParts:EffectPart[] = [{kind:"heal",formula:chalice ? rolled : String(level)}];
  const healArt = chalice ? starArt("chalice") : totemArt("Единорог");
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
      { damageType:"fire", art:spiritArt, crit, note:command === "Огненное семя" ? "60 фт" : "ЛОВ против " + dc?.dc.value + " · в 5 фт от точки отправления" });
    if (command === "Огненное семя") rollCheck(command,atk,{ art:spiritArt, beforeRoll:pay,
      context:{ character:c,sheet,kind:"attack" }, onResult:() => set(false), onHit:{label:"Урон",run:crit => { damage(crit); }}, onMiss:()=>{} });
    else if (pay()) { set(false); if (command === "Телепортация") damage(false); }
  };
  return <div className="game-group">
    {d.spirit && <MechanicRow kind="companion" art={spiritArt} title="Дух огня"
      detail={[{kind:"price",price:{kind:"stock",left:d.spirit.hp,max:d.spirit.max}},{kind:"armor",text:"КД 13"},
        d.spirit.order || "Уклонение",{kind:"duration",text:effectTime(d.spirit.expires-now)}]}
      price={{kind:"bonus",text:"Приказ"}} onTap={() => set(true)} onInfo={() => info(fire)}/>}
    {open && d.spirit && <MechanicCard kind="companion" mode="apply" open title="Дух дикого огня" art={spiritArt} onClose={() => set(false)}>
      <div className="divine-stack">
        <b>Хиты <Balance left={d.spirit.hp} max={d.spirit.max}/> · {d.spirit.order || "Уклонение"}</b>
        <label>Урон духу<input value={amount} onChange={e => change(e.target.value)} inputMode="numeric"/></label>
        <ApplyButton intent="danger" disabled={!/^\d+$/.test(amount) || +amount <= 0} onClick={() => {
          useStore.getState().update(c.id, x => {
            const s = divineState(x);
            if (s.spirit && (s.spirit.hp -= +amount) <= 0) delete s.spirit;
          }, "Урон духу");
          change("");set(false);
        }}>Применить урон духу</ApplyButton>
        <p>Ходит сразу после вас. Без приказа уклоняется, пока вы дееспособны.</p>
        <MechanicRow kind="companion" title="Огненное семя" art={spiritArt} label={"▲ Огненное семя · к20 "+formatMod(atk.value)}
          disabled={!!bonus} reason={bonus} effects={[{type:"fire",formula:"1к6 "+formatMod(sheet.prof.value)}]} detail={{kind:"range",text:"60 фт"}}
          price={{kind:"all",prices:[{kind:"bonus",text:""},{kind:"attack",bonus:atk.value}]}} onTap={() => !bonus && order("Огненное семя")}/>
        <MechanicRow kind="companion" title="Телепортация" art={spiritArt} label="▲ Телепортация · 15 фт"
          disabled={!!bonus} reason={bonus} effects={[{type:"fire",formula:"1к6 "+formatMod(sheet.prof.value)}]}
          detail={[{kind:"range",text:"15 фт"},dc && {kind:"save",ability:"ЛОВ",dc:dc.dc.value}]}
          price={{kind:"bonus",text:""}} onTap={() => !bonus && order("Телепортация")}/>
        <ApplyButton intent="secondary" aria-label="▲ Помощь" price={{kind:"bonus",text:""}} disabled={!!bonus}
          onClick={() => order("Помощь")}>Помощь</ApplyButton>
      </div>
    </MechanicCard>}
    {d.symbiosis && <MechanicRow kind="effect" art={"feature:"+symbiosis} title="Симбиотическая сущность"
      effects={[{formula:haloDice(c),type:"necrotic",label:"Ореол"}]} detail={{kind:"duration",text:effectTime(d.symbiosis-now)}} onInfo={() => info(symbiosis)}/>}
    {d.stars && <MechanicRow kind="effect" art={starArt(d.stars.type)} title={"Звёздная форма · "+names[d.stars.type]} detail={{kind:"duration",text:effectTime(d.stars.expires-now)}}
      price={changeable ? "Сменить" : undefined} onTap={changeable ? () => selectStar(true) : () => info(star)}
      onInfo={() => info(star)}/>}
    {d.stars && changeable && switching && <MechanicCard kind="ability" mode="choose" open title="Сменить созвездие" art="feature:stars-twinkling-constellations" onClose={() => selectStar(false)}>
      <div className="divine-stack"><p>В начале хода · без расхода облика и бонусного действия</p>
        <div className="roll-techniques">{stars.map(type => <ChoiceTile key={type} title={names[type]} selected={type===d.stars?.type}
          art={starArt(type)} disabled={type === d.stars?.type} onTap={() => {
          if (commit(c,sheet,"Созвездие · " + names[type],"none",{},x => {
            const state = divineState(x);
            if (state.stars) state.stars = {type,expires:state.stars.expires};
          })) selectStar(false);
        }}/>)}</div>
      </div>
    </MechanicCard>}
    {d.healing && <MechanicRow kind="ability" art={healArt} title={healName} detail={chalice ? "Дополнительное лечение в 30 фт" : "Всем выбранным в ауре"}
      effects={healingParts}
      onTap={() => choose(true)} onInfo={() => info(chalice ? star : shepherd)}/>}
    {d.healing && healing && <MechanicCard kind="ability" mode="apply" open effects={healingParts} title={healName} art={healArt} onClose={finishHealing}>
      <div className="divine-stack">
        <Confirm checked={near} toggle={check}>{chalice ? "Цель в 30 фт" : "Все выбранные в ауре духа"}</Confirm>
        <Confirm checked={own} toggle={value => { include(value); if (chalice && value) name(""); }}>{chalice ? "Лечить себя" : "Включить себя"}</Confirm>
        {(!chalice || !own) && <Target text={chalice ? "Цель" : "Союзники"} value={target} change={name}/>}
        <ApplyButton disabled={!near || !own && !target.trim()} onClick={() => {
          if (!chalice) return healed(level);
          rollDamage(healName,{...parseDice(level>=10?"2d8":"1d8"),flat:sheet.mods.wis},
            {art:healArt,damageType:"healing",onResult:r=>healed(r.total)});
        }}>{chalice ? "Бросить и применить" : "Применить лечение · +" + level}</ApplyButton>
      </div>
    </MechanicCard>}
    {d.stars?.type === "archer" && <MechanicRow kind="ability" art={starArt("archer")} title="Лучник"
      price={{kind:"all",prices:[d.stars.initial ? {kind:"free",text:"Сразу"} : {kind:"bonus",text:""},{kind:"attack",bonus:atk.value}]}}
      effects={[{formula:rolled,type:"radiant"}]} detail={{kind:"range",text:"60 фт"}} reason={!d.stars.initial ? bonus : null} onInfo={() => info(star)} onTap={() => {
        rollCheck("Лучник",atk,{ art:starArt("archer"), context:{ character:c,sheet,kind:"attack" },
          beforeRoll:()=>commit(c,sheet,"Лучник",d.stars?.initial ? "none" : "bonus",{}, x => { delete divineState(x).stars!.initial; }),
          onHit:{label:"Урон",run:crit => { rollDamage("Лучник",{ ...parseDice(level>=10?"2d8":"1d8"),flat:sheet.mods.wis },{art:starArt("archer"),crit,damageType:"radiant"}); }}, onMiss:()=>{} });
      }}/>}
    {d.totem?.type === "Ястреб" && <MechanicRow kind="ability" art={"feature:"+shepherd+"#1"} title="Дух ястреба"
      detail="Преимущество на атаку цели в ауре" price={{kind:"reaction",text:""}}
      reason={reason(c,sheet,"reaction")} onInfo={() => info(shepherd)}
      onTap={() => commit(c,sheet,"Дух ястреба","reaction",{},undefined,["Атака совершается с преимуществом"])}/>}
    {d.totem && <MechanicRow kind="ability" art={totemArt(d.totem.type)} title={"Переместить тотем · " + d.totem.type}
      detail={[{kind:"range",text:"До 60 фт"},{kind:"duration",text:effectTime(d.totem.expires-now)}]} price={{kind:"bonus",text:""}}
      reason={bonus} onInfo={() => info(shepherd)} onTap={() => commit(c,sheet,"Переместить тотем","bonus",{},undefined,
        ["Дух перемещён · " + d.totem!.type + " · радиус 30 фт"])}/>}
    {dialog}
  </div>;
}
