import { SelectField } from "../library/Fields";
import { useState } from "react";
import { catalogFor } from "../../data/personal";
import { ASTRAL, CINDERS, SHADOW, TOUCH, monkLevel } from "../../rules/monkActs";
import { sunBolt } from "../../rules/attempt";
import { economyReason, turnOf } from "../../rules/turn";
import { actArt } from "../../rules/abilityList";
import { emptyBodyProjection, featureCastingSheet } from "../../rules/spellAction";
import type { AbilityProfile, ProfileActionProps } from "../abilityProfiles";
import { ApplyButton, MechanicCard, MechanicRow } from "../library/Mechanics";
import { computeSpell } from "../../rules/spellcalc";
import { spellMechanics } from "../tabs/spellMechanics";
import { usePoints } from "../../rules/abilityUse";
import { hasFeature } from "../../rules/monkActs";
import { SaveAgain } from "./WarriorControls";
import { activeEffects, endSpellEffect, markFeatureEffect, setManualCondition } from "../../rules/vitals";
import { applyCard } from "../Acts";
import { abilityPrice, abilityReason } from "../AbilityInfo";
import { AstralArms, ClosePalm, Parry, TouchOfDeath } from "../MonkActions";
import { FeatureSpellCard, SpellRead } from "../tabs/SpellCard";
import type { ReadRequest } from "../tabs/SpellView";

const disciplines: Record<string,string> = {
  [CINDERS]:"burning-hands",
  "discipline-gong-of-the-summit":"shatter",
  "discipline-breath-of-winter":"cone-of-cold",
  "discipline-wave-of-rolling-earth":"wall-of-stone",
  "discipline-fist-of-four-thunders":"thunderwave",
  "discipline-rush-of-the-gale-spirits":"gust-of-wind",
  "discipline-clench-of-the-north-wind":"hold-person",
  "discipline-ride-the-wind":"fly",
  "discipline-flames-of-the-phoenix":"fireball",
  "discipline-eternal-mountain-defense":"stoneskin",
  "discipline-river-of-hungry-flame":"wall-of-fire",
  "discipline-mist-stance":"gaseous-form",
};
const shadows = ["darkness","darkvision","pass-without-trace","silence","minor-illusion"];

function InnerDiscipline({c,sheet,card,onClose}:ProfileActionProps) {
  const [read,setRead]=useState<ReadRequest>();
  const [picked,setPicked]=useState("");
  const body=card.key==="empty-body";
  const art=actArt(card,c,sheet);
  const reason=abilityReason(card,c,sheet);
  const conditions=c.conditions.filter(id=>id==="frightened" || id==="charmed");
  const effects=activeEffects(c);
  const cat=catalogFor(c);
  const choices=conditions.flatMap(id=>{
    const title=id==="frightened"?"Испуг":"Очарование";
    const spells=effects.filter(f=>f.condition===id);
    return [
      ...(!spells.length || c.vitals?.manual?.includes(id) ? [{id,title,spell:""}] : []),
      ...spells.map(s=>({id,title:title+" · "+(cat.spells[s.id]?.name ?? s.featureName),spell:s.id})),
    ];
  });
  const selected=choices.find(({id,spell})=>picked===(spell || id)) ?? choices[0];
  if (card.id==="empty-body#1") return <>
    <FeatureSpellCard c={c} sheet={sheet} {...emptyBodyProjection} onClose={onClose} onRead={setRead}/>
    {read && <SpellRead c={c} {...read} onClose={()=>setRead(undefined)}/>}
  </>;
  const apply=()=>{
    if (reason || !body && !selected) return;
    if (applyCard(c,sheet,card,undefined,{effect:x=>{
      if (body) markFeatureEffect(x,card.key,card.name,60,"Невидимость · сопротивление всему, кроме силового поля");
      else if (selected.spell) endSpellEffect(x,selected.spell);
      else {
        setManualCondition(x,selected.id,false);
        if (x.vitals?.sources) delete x.vitals.sources[selected.id];
      }
    }})) onClose();
  };
  return <MechanicCard open kind="ability" mode={body?"apply":"choose"} reason={reason} onClose={onClose} title={card.name} art={art} subtitle="Действие"
    footer={<ApplyButton  price={abilityPrice(card,c,sheet)} disabled={!!reason || !body && !selected} onClick={apply}>
      {body?"Стать невидимым · 1 минута":"Снять эффект"}</ApplyButton>}>
    <div className="aa-form"><span>{card.summary}</span>
      {!body && (!selected ? <span>Сейчас нет испуга или очарования.</span> :
        <label>Снять один эффект<SelectField value={selected.spell || selected.id} onChange={e=>setPicked(e.currentTarget.value)}>
          {choices.map(({id,spell,title})=><option key={spell || id} value={spell || id}>{title}</option>)}
        </SelectField></label>)}
    </div>
  </MechanicCard>;
}

function CastMonkSpell({c,sheet,card,onClose}:ProfileActionProps) {
  const [spell,setSpell] = useState<{id:string; cost:number}>();
  const [info,setInfo] = useState<ReadRequest>();
  const [n,setN] = useState(0);
  const cat=catalogFor(c);
  const shadow=card.key === SHADOW;
  const ki = sheet.resources.find(r=>r.id==="ki");
  const left = ki ? ki.max-ki.used : 0;
  const level=monkLevel(c);
  const cost=card.cost && "res" in card.cost ? card.cost.n : 2;
  const limit = level<5 ? cost : level<9 ? 3 : level<13 ? 4 : level<17 ? 5 : 6;
  const ids=shadow ? shadows : [disciplines[card.key]];
  return <>
    {spell ? <FeatureSpellCard c={c} sheet={sheet} classId="monk" id={spell.id} resource="ki" ability="wis"
      cost={spell.cost} slot={cat.spells[spell.id].level+n} name={card.name} sourceKey={card.key}
      onClose={onClose} onRead={setInfo}/> :
    <MechanicCard open kind="ability" mode="choose" onClose={onClose} art={actArt(card,c,sheet)} title={card.name} subtitle="Действие">
      <div className="aa-form">
        {!shadow && <>
          <b>Расход ци · до {limit} за заклинание</b>
          <div className="aa-line">
            {Array.from({length:Math.max(1,limit-cost+1)},(_,i)=>
              <ApplyButton key={i} intent="secondary" disabled={i+cost>left} aria-pressed={n===i} onClick={()=>setN(i)} price={{kind:"resource",id:"ki",n:cost+i,c,sheet}} aria-label={cost+i+" ци"}></ApplyButton>)}
          </div>
        </>}
        <div className="game-group">
          {ids.filter(id=>cat.spells[id]).map(id=>{
            const price=cat.spells[id].level ? cost+n : 0;
            const read=()=>setInfo({id,classId:"monk",slot:cat.spells[id].level+n});
            const spell=cat.spells[id];
            const projected=featureCastingSheet(sheet,{classId:"monk",id,sourceKey:card.key,name:card.name,
              slot:spell.level+n,ability:"wis",resource:"ki",cost:price});
            const result=computeSpell(spell,c,projected,{classId:"monk",slot:spell.level+n});
            return <MechanicRow kind="spell" key={id} title={spell.name} {...spellMechanics(result,"book")}
              art={"spell:"+id} price={price>0 ? {kind:"resource",id:"ki",n:price,c,sheet} : {kind:"free"}}
              reason={price>left ? "Не хватает ци":null}
              onTap={price>left ? read : ()=>setSpell({id,cost:price})} onInfo={read}/>;
          })}
        </div>
      </div>
    </MechanicCard>}
    {info && <SpellRead c={c} {...info} onClose={()=>setInfo(undefined)}/>}
  </>;
}

export default {
  classId:"monk",
  handles: card => card.id==="quivering-palm#1" || [SHADOW,TOUCH,ASTRAL,sunBolt,"empty-body","stillness-of-mind"].includes(card.key) || !!disciplines[card.key],
  row: row => {
    if (row.key === sunBolt && row.when === "action") return {hideInCombat:true};
    if (row.key === TOUCH) return {detail:"Свести хиты цели к нулю в пределах 5 фт"};
    if (row.key === SHADOW) return {detail:"Четыре заклинания и заговор"};
  },
  reason: (card,c) => {
    if (card.key === "quivering-palm") return c.vitals?.features?.some(f=>f.id===card.key) ? null : "Нужна метка Дрожащей ладони.";
    if (card.key === SHADOW) return economyReason(c,card.economy);
    if (card.key === sunBolt && card.economy === "bonus" && !turnOf(c).once?.["attack:sun"])
      return "Сначала используйте Луч сияющего солнца в действии «Атака».";
  },
  Action: props => {
    if (["empty-body","stillness-of-mind"].includes(props.card.key)) return <InnerDiscipline {...props}/>;
    if (props.card.key==="quivering-palm") return <ClosePalm {...props}/>;
    if (props.card.key === TOUCH) return <TouchOfDeath {...props}/>;
    if (props.card.key === ASTRAL) return <AstralArms {...props}/>;
    if (props.card.key === sunBolt) return null;
    return <CastMonkSpell {...props}/>;
  },
  AfterRoll:props=>{
    const {c,sheet,kind,dc,total}=props;
    const r=sheet.resources.find(r=>r.id==="ki");
    if (kind!=="save" || !hasFeature(sheet,"diamond-soul") || dc!==undefined && total>=dc ||
      !r || r.max<=(c.used.ki??0)) return null;
    return <SaveAgain {...props} label="Алмазная душа" art="feature:diamond-soul#1" detail="Обязателен второй результат" price={{kind:"resource",id:"ki",n:1,c,sheet}}
      pay={x=>usePoints(x,sheet,"ki",1)}/>;
  },
  Section: ({c,sheet,group})=>group==="bonus" ? <Parry c={c} sheet={sheet}/> : null,
} satisfies AbilityProfile;
