import { useState } from "react";
import { catalogFor } from "../../data/personal";
import { ASTRAL, CINDERS, SHADOW, TOUCH, monkLevel } from "../../rules/monkActs";
import { sunBolt } from "../../rules/attempt";
import { economyReason, turnOf } from "../../rules/turn";
import { actArt } from "../../rules/abilityList";
import type { AbilityProfile, ProfileActionProps } from "../abilityProfiles";
import { Sheet as Modal } from "../common";
import { GameRow } from "../GameRow";
import { ResourcePrice } from "../Resources";
import { AstralArms, Parry, TouchOfDeath } from "../MonkActions";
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
    <Modal open onClose={onClose} art={actArt(card,c,sheet)} title={card.name} subtitle="Действие">
      <div className="aa-form">
        {!shadow && <>
          <b>Расход ци · до {limit} за заклинание</b>
          <div className="aa-line">
            {Array.from({length:Math.max(1,limit-cost+1)},(_,i)=>
              <button key={i} className="secondary" disabled={i+cost>left} aria-pressed={n===i} onClick={()=>setN(i)}>
                <ResourcePrice id="ki" n={cost+i}/>
              </button>)}
          </div>
        </>}
        <div className="game-group">
          {ids.filter(id=>cat.spells[id]).map(id=>{
            const price=cat.spells[id].level ? cost+n : 0;
            const read=()=>setInfo({id,classId:"monk",slot:cat.spells[id].level+n});
            return <GameRow key={id} title={cat.spells[id].name} detail={price>left ? "Не хватает ци" :
              cat.spells[id].level ? "Уровень " + (cat.spells[id].level+n) + (cat.spells[id].conc ? " · концентрация" : "") : "Заговор"}
              art={"spell:"+id} price={price>0 ? <ResourcePrice id="ki" n={price}/> : "›"}
              onTap={()=>setSpell({id,cost:price})} onInfo={read} muted={price>left}/>;
          })}
        </div>
      </div>
    </Modal>}
    {info && <SpellRead c={c} {...info} onClose={()=>setInfo(undefined)}/>}
  </>;
}

export default {
  classId:"monk",
  handles: card => [SHADOW,TOUCH,ASTRAL,sunBolt].includes(card.key) || !!disciplines[card.key],
  row: row => {
    if (row.key === sunBolt && row.when === "action") return {hideInCombat:true};
    if (row.key === TOUCH) return {detail:"Свести хиты цели к нулю в пределах 5 фт"};
    if (row.key === SHADOW) return {detail:"Четыре заклинания и заговор"};
  },
  reason: (card,c) => {
    if (card.key === SHADOW) return economyReason(c,card.economy);
    if (card.key === sunBolt && card.economy === "bonus" && !turnOf(c).once?.["attack:sun"])
      return "Сначала используйте Луч сияющего солнца в действии «Атака».";
  },
  Action: props => {
    if (props.card.key === TOUCH) return <TouchOfDeath {...props}/>;
    if (props.card.key === ASTRAL) return <AstralArms {...props}/>;
    if (props.card.key === sunBolt) return null;
    return <CastMonkSpell {...props}/>;
  },
  Section: ({c,sheet,group})=>group==="bonus" ? <Parry c={c} sheet={sheet}/> : null,
} satisfies AbilityProfile;
