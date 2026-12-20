import { Disclosure, DisclosureSummary } from "../library/Disclosure";
import { CheckboxField, NumericField, TextField } from "../library/Fields";
import { Button } from "../library/Button";
import { useState } from "react";
import { actsFor } from "../../data/personal";
import { actCards } from "../../rules/acts";
import { actArt } from "../../rules/abilityList";
import { active, capable, conscious, EMISSARY, finish, markExempt, NIMBUS, paladin, profile, ROOTS,
  SACRED, SENTINEL, SOUL, VOW, WRATH } from "../../rules/profiles/paladin";
import { classDC, nimbusDamage, SENSE } from "../../rules/profiles/paladinActions";
import { endSpellEffect, getSpellEffect, healCharacter } from "../../rules/vitals";
import { derive } from "../../rules/derive";
import { useStore } from "../../state/store";
import { attackProfiles, type AttackProfile, type Shoot } from "../attackProfiles";
import { useActInfo } from "../AbilityInfo";
import { StatusGroup } from "../library/StatusGroup";
import { Art, itemArt } from "../Art";
import { ApplyButton, EffectsPreview, Facts, MechanicCard, MechanicRow, SaveDC, weaponEffects } from "../library/Mechanics";
import { change, type Hero } from "./paladinActions";
import { Distribution, WrathResult } from "./paladin";
import "./paladin.css";

function Auras({c,sheet}: Hero) {
  const info = useActInfo(c,sheet);
  const [open,setOpen] = useState(false);
  const [ally,setAlly] = useState("");
  const [distance,setDistance] = useState("10");
  const cls = paladin(c);
  if (!cls || cls.level<6) return null;
  const radius = cls.level>=18 ? 30 : 10;
  const cards = actCards(c,sheet,actsFor(c)).filter(card=>card.key!=="aura-improvements" &&
    (card.key.includes("aura-") || card.key==="treachery-aura") && card.economy==="passive" &&
    sheet.features.some(f=>f.classId==="paladin" && f.feature.id===card.key));
  const aura = cards.find(k=>k.key==="aura-of-protection");
  if (!aura) return null;
  const awake = conscious(c);
  const why = awake ? "+"+Math.max(1,sheet.mods.cha)+" к спасброскам" : "Нет сознания";
  const allowed = capable(c) && !!ally.trim() && !!distance.trim() && Number(distance)>=0 && Number(distance)<=radius;
  const list = cards.map(k=>{
    const aware = ["aura-of-protection","aura-of-devotion","aura-of-courage"].includes(k.key);
    const feet = k.key==="glory-aura-of-alacrity" ? cls.level>=18 ? 10 : 5 : k.key==="treachery-aura" ? 5 : radius;
    const reason = !awake ? "Нет сознания" : !aware && !capable(c) ? "Недееспособность" : null;
    return {card:k,title:k.name,art:actArt(k,c,sheet),feet,reason};
  });
  const separate = list.filter(entry=>entry.feet!==radius);
  const shared = list.filter(entry=>entry.feet===radius);
  const sharedReason = shared.find(entry=>entry.reason && entry.card!==aura);
  return <>
    <StatusGroup className="play-state pal-aura" states={shared} onTap={()=>setOpen(true)}
      label={"Ауры · "+why+" · "+radius+" фт"} title={shared.length>1?"Ауры":"Аура защиты"}
      detail={[{kind:awake?"check":"reason",text:why},{kind:"area",text:radius+" фт"},
        awake && sharedReason && {kind:"reason",text:sharedReason.title+" · "+sharedReason.reason}]}/>
    {separate.map(entry=><StatusGroup key={entry.card.id} className="play-state pal-aura" states={[entry]}
      title={entry.title} label={entry.title+" · "+entry.feet+" фт"} onTap={()=>setOpen(true)}
      detail={[{kind:"area",text:entry.feet+" фт"},entry.reason && {kind:"reason",text:entry.reason}]}/>)}
    {open && <MechanicCard kind="effect" mode="read" open title="Ауры паладина" art={actArt(aura,c,sheet)} onClose={()=>setOpen(false)}>
      {list.map(({card:k,title,art,feet,reason})=><MechanicRow kind="effect" key={k.id} art={art} title={title}
        detail={[!reason && (k===aura ? why : k.summary),{kind:"area",text:feet+" фт"}]}
        effects={k.key==="conquest-aura-of-conquest" && !reason
          ? [{formula:String(Math.floor(cls.level/2)),type:"psychic",conditional:true}] : []}
        reason={reason} onTap={()=>info.showInfo(k)} onInfo={()=>info.showInfo(k)}/>)}
      {cards.some(k=>k.key===SENTINEL) && <div>
        <h3>Аура стража · инициатива +{capable(c)?sheet.prof.value:0}</h3>
        <label>Выбранный союзник<TextField maxLength={80} value={ally} onValueChange={setAlly}/></label>
        <label>Расстояние, фт<NumericField inputMode="numeric" value={distance} onValueChange={setDistance}/></label>
        <p>{allowed ? "Примените вручную +"+sheet.prof.value+" к инициативе" : "Нужна цель в пределах "+radius+" фт и дееспособный паладин"}</p>
        <ApplyButton disabled={!allowed} onClick={()=>change(c,"Аура стража · "+ally+" · инициатива +"+sheet.prof.value,()=>{})}>
          Отметить бонус союзника
        </ApplyButton>
      </div>}
      {info.dialog}
    </MechanicCard>}
  </>;
}

function Emissary({c}: Pick<Hero,"c">) {
  const [target,setTarget]=useState("");
  const [hit,setHit]=useState("");
  const name=target.trim();
  const exempt=c.profiles?.paladin?.exempt?.targets ?? [];
  const lost=exempt.some(t=>t.toLowerCase()===name.toLowerCase());
  const valid=/^\d+$/.test(hit) && Number.isSafeInteger(+hit);
  return <Disclosure className="pal-form">
    <DisclosureSummary><Art art={"feature:"+EMISSARY} size={24}/> Эмиссар искупления</DisclosureSummary>
    <label>Существо<TextField maxLength={80} value={target} onValueChange={setTarget}/></label>
    {lost ? <p>Сопротивление и ответный урон против этой цели не действуют до продолжительного отдыха.</p> : <>
      <p>Сопротивление урону от существа. При попадании оно получает излучением половину нанесённого вам урона.</p>
      <label>Урон после сопротивления<NumericField inputMode="numeric" value={hit} onValueChange={setHit}/></label>
      {valid && <EffectsPreview caption="Отметьте у цели вручную" mode="card"
        parts={[{type:"radiant",formula:String(Math.floor(+hit/2))}]}/>}
      {!name && <Facts items={{kind:"reason",text:"Укажите существо"}}/>}
      {exempt.length>=100 && <Facts items={{kind:"reason",text:"Список исключений заполнен"}}/>}
      <ApplyButton intent="secondary" disabled={!name || exempt.length>=100} onClick={()=>change(c,
        "Эмиссар искупления · защита от "+name+" прекратилась",x=>markExempt(x,name))}>
        Атаковал, применил заклинание или нанёс иной урон
      </ApplyButton>
    </>}
    {!!exempt.length && <p>Исключения до продолжительного отдыха · {exempt.join(", ")}</p>}
  </Disclosure>;
}

function Vengeance({c,sheet,shoot}: Hero & {shoot: Shoot}) {
  const [trigger,setTrigger]=useState(false);
  const [distance,setDistance]=useState("5");
  const attacks=sheet.attacks.filter(a=>a.melee && a.uid!=="unarmed");
  if (!c.profiles?.paladin?.targetSelected || !attacks.length || !capable(c)) return null;
  return <Disclosure className="pal-form">
    <DisclosureSummary><Art art={"feature:"+SOUL} size={24}/> Душа мести · реакция</DisclosureSummary>
    <label className="row"><CheckboxField checked={trigger} onCheckedChange={setTrigger}/>
      Цель Обета совершает атаку
    </label>
    <label>Расстояние до цели, фт<NumericField inputMode="numeric" value={distance} onValueChange={setDistance}/></label>
    {attacks.map(a=>{
      const far=!distance.trim() || !(+distance>=0 && +distance<=(a.reach ?? 5));
      const why=c.turn?.reaction ? "Реакция потрачена" : far ? "Цель вне досягаемости" : !trigger ? "Подтвердите событие" : "";
      const item = c.inventory.find(i=>i.uid===a.uid);
      const art = item ? itemArt(item) : attackProfiles(c).map(p=>p.art?.(c,a)).find(Boolean);
      const blocked = why || (c.pendingAttack ? "Завершите предыдущую атаку" : "");
      return <MechanicRow className="pal-reaction" key={a.uid} kind="weapon" art={art ?? ""} title={a.name}
        effects={weaponEffects(a)} detail={[{kind:"attack",bonus:a.toHit.value},{kind:"range",text:(a.reach??5)+" фт"}]}
        price={{kind:"reaction",text:"Реакция"}} muted={!!blocked}
        control={<ApplyButton disabled={!!blocked} onClick={()=>{
          setTrigger(false);shoot(a,"opportunity",false,false,"Душа мести");
        }}>{blocked || "Атаковать реакцией"}</ApplyButton>}/>;
    })}
  </Disclosure>;
}

function Status({c,sheet,shoot}: Hero & {shoot: Shoot}) {
  const state = c.profiles?.paladin;
  const cls = paladin(c);
  const [distance,setDistance] = useState("15");
  const roll = useStore(s=>s.lastRoll?.id);
  const event = state?.events?.[0];
  const nimbus = active(c,NIMBUS);
  const enemy = active(c,VOW) && state?.enemy;
  return <>
    <Auras c={c} sheet={sheet}/>
    {cls?.subclassId==="redemption" && cls.level===20 && <Emissary c={c}/>}
    {active(c,SACRED) && <ApplyButton intent="secondary"
      onClick={()=>change(c,"Оружие передано · благословение завершено",x=>finish(x,SACRED))}>
      Передать оружие · прекратить эффект
    </ApplyButton>}
    {enemy && <div>
      <Button pressed={!!state?.targetSelected} variant="ghost"
        onClick={()=>change(c,"Обет вражды",x=>{profile(x).targetSelected=!state?.targetSelected;},true)}>
        {state?.targetSelected?"Атакую "+enemy+" с преимуществом":"Другая цель · без Обета"} · сменить цель
      </Button>
      <ApplyButton intent="secondary"
        onClick={()=>change(c,"Обет завершён · "+enemy+" · 0 хитов",x=>finish(x,VOW))}>
        У цели 0 хитов
      </ApplyButton>
      {!!cls && cls.level>=15 && <Vengeance c={c} sheet={sheet} shoot={shoot}/>}
    </div>}
    {active(c,ROOTS) && state?.restrained && <Disclosure>
      <DisclosureSummary>{state.restrained} · опутана · повтор в конце хода</DisclosureSummary>
      <SaveDC brief ability="СИЛ или ЛОВ" dc={classDC(sheet)}/>
      <ApplyButton intent="secondary" onClick={()=>change(c,"Гнев природы · повтор успешен · цель свободна",x=>finish(x,ROOTS))}>
        Успех · освободить
      </ApplyButton>
      <ApplyButton intent="secondary" onClick={()=>change(c,"Гнев природы · снова провал",()=>{})}>Провал · оставить</ApplyButton>
    </Disclosure>}
    {nimbus && <Disclosure>
      <DisclosureSummary>Святой нимб · ход врага</DisclosureSummary>
      <label>Расстояние до врага, фт<NumericField inputMode="numeric" value={distance} onValueChange={setDistance}/></label>
      <ApplyButton reason={!distance.trim() || !(+distance>=0 && +distance<=30) ? "Допустимо до 30 фт" : undefined}
        onClick={()=>change(c,"Святой нимб",x=>nimbusDamage(x,+distance),true)}>
        В ярком свете <EffectsPreview parts={[{formula:"10",type:"radiant"}]}/>
      </ApplyButton>
    </Disclosure>}
    {state?.inspiring && state.inspiring.roll!==roll && <Distribution c={c}/>}
    {state?.wrathRoll && state.wrathRoll!==roll && <WrathResult c={c} sheet={sheet}/>}
    {state?.frightened && c.concentration===WRATH && <Disclosure>
      <DisclosureSummary>{state.frightened} · испуг · <SaveDC brief ability="МДР" dc={classDC(sheet)}/></DisclosureSummary>
      <p>Цель тратит действие на проверку Мудрости. Дополнительный урон уже нанесён.</p>
      <ApplyButton intent="secondary" onClick={()=>change(c,"Испуг снят",x=>endSpellEffect(x,WRATH))}>Успех · прекратить испуг</ApplyButton>
    </Disclosure>}
    {event && <Disclosure>
      <DisclosureSummary>Паладин · {event.text}</DisclosureSummary>
      {state.events?.slice(1).map((row,i)=><p key={i}>{row.text}</p>)}
    </Disclosure>}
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
  start(x) {
    if (active(x,"ancients-elder-champion") && paladin(x)?.subclassId==="ancients")
      healCharacter(x,derive(x),10);
  },
} satisfies AttackProfile;
