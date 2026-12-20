import { SystemMessage } from "../library/Notice";
import { CheckboxField, SelectField, TextField } from "../library/Fields";
import { useState } from "react";
import type { AttackProfile, AttackRider, HitContext } from "../attackProfiles";
import { economyReason, markOnce, turnMut } from "../../rules/turn";
import { BARD } from "../../rules/resources";
import { BATTLE_MAGIC, FLOURISH, WHISPERS, flourishHit, flourishNames,
  inspirationDie, whisperDice, whisperHit } from "../../rules/profiles/bard";
import { getLevel, profile, profileEvent, trained } from "../../rules/profiles/powers";
import { dice, rollDie } from "../../rules/dice";
import { NumberField, validDie } from "./powers";
import { ApplyButton, EffectsPreview, Facts, MechanicRow } from "../library/Mechanics";
import { hitEffects } from "../tabs/attackDamage";

function FlourishControl({options, ctx}: {options:ReturnType<typeof optionsFor>;ctx:HitContext}) {
  const {c,sheet} = ctx;
  const [state,setState] = useState(options);
  const update = (change:Partial<typeof options>) => {
    Object.assign(options,change);
    ctx.inputs.flourish=options;
    setState({...options});
  };
  const sides = state.master ? 6 : inspirationDie(sheet);
  return <div className="power-form">
    <label>Цветение<SelectField value={state.type} onChange={e=>update({type:Number(e.target.value)})}>
      {flourishNames.map((label,i)=><option key={i} value={i}>{label}</option>)}
    </SelectField></label>
    {trained(c,"swords",14) && <div className="power-part">
      <ApplyButton intent="secondary" aria-pressed={state.master} onClick={()=>update({master:true,manual:""})}>
        Мастерское · <Facts items={{kind:"die",die:6}}/> без затрат</ApplyButton>
      <ApplyButton intent="secondary" price={{kind:"resource",id:BARD,c,sheet}} aria-pressed={!state.master} disabled={!hasDie(ctx)}
        onClick={()=>update({master:false,manual:""})}>
        Вдохновение · <Facts items={{kind:"die",die:inspirationDie(sheet)}}/>
      </ApplyButton>
    </div>}
    {trained(c,"swords",14) && <EffectsPreview parts={[{formula:"1к"+sides,type:ctx.a.damageType,kind:"damage"}]}/>}
    <NumberField label={"Грань к"+sides+", если бросили сами"} value={state.manual} set={manual=>update({manual})} max={sides}/>
    {!validDie(state.manual,sides) && <SystemMessage as="span" role="alert">Укажите число от 1 до {sides}</SystemMessage>}
    {state.type===0 ? <small>Одна грань к урону и КД до начала вашего следующего хода.</small> :
      state.type===1 ? <TextField maxLength={100} autoComplete="off" label="Вторая цель в 5 фт от вас, если есть" value={state.other} onValueChange={other=>update({other})}/> :
      <><small>Оттолкнуть цель на расстояние до 5 фт плюс выпавшая грань.</small>
        <label><CheckboxField checked={state.follow} disabled={!!economyReason(c,"reaction")}
          onChange={e=>update({follow:e.target.checked})}/>Пройти за реакцию в свободное место в 5 фт от цели</label></>}
  </div>;
}

const hasDie = ({sheet}:HitContext) => sheet.resources.some(r=>r.id===BARD && r.max>r.used);
const optionsFor = (ctx:HitContext) => ctx.inputs.flourish ?? ({
  type:0,master:trained(ctx.c,"swords",14) && !hasDie(ctx),manual:"",other:"",follow:false
});
function bardRiders(ctx:HitContext):AttackRider[] {
  const { c, sheet, payment, a } = ctx;
  if (c.turn?.outsideTurn || a.uid==="unarmed") return [];
  const swords = trained(c,"swords",3) && payment.from==="action";
  const whispers = trained(c,"whispers",3);
  if (!swords && !whispers) return [];
  const id = swords ? FLOURISH : WHISPERS;
  const master = swords && trained(c,"swords",14);
  const reason = c.turn?.once?.[id] ? "Уже в этот ход" : !master && !hasDie(ctx) ? "Нет вдохновения барда" : undefined;
  const options = optionsFor(ctx);
  return [{
    id, label:swords ? "Цветение клинков" : "Психические клинки",
    art:"feature:"+id+(swords ? "#1" : ""),
    ...(swords ? {sub:master ? "Вдохновение или мастерское цветение" : "Одна грань к урону и эффекту",
      effects:master ? undefined : [{formula:"1к"+inspirationDie(sheet),type:a.damageType,kind:"damage" as const}]} :
      hitEffects(dice(whisperDice(getLevel(c,"bard")),6),"psychic")),
    disabled:!!reason, reason,
    price:master ? {kind:"choose"} : {kind:"resource",id:BARD,c,sheet},
    control:swords ? <FlourishControl ctx={ctx} options={options}/> : undefined,
    apply(draft,damage) {
      if (whispers) {
        if (!whisperHit(draft,sheet,damage)) return "Проверьте вдохновение и ход.";
        return;
      }
      const die = options.master ? 6 : inspirationDie(sheet);
      if (!validDie(options.manual,die)) return "Укажите грань от 1 до " + die;
      if (!flourishHit(draft,sheet,damage,{...options,face:Number(options.manual)||rollDie(die)}))
        return "Проверьте грань, вдохновение и доступность реакции.";
    },
  }];
}

const available = (c:HitContext["c"]) => !!profile(c).battleMagic && trained(c,"valor",14) && !economyReason(c,"bonus");

export default {
  classId:"bard",
  allow:card=>card.key!==FLOURISH && card.key!==WHISPERS,
  weapon({a,c}) {
    if (!trained(c,"whispers",3)) return a;
    return {...a,extra:a.extra.filter(x=>!x.when?.startsWith("Психические клинки"))};
  },
  riders:bardRiders,
  bonusLabel:({c})=>available(c)?"Боевая магия":undefined,
  After({c,sheet,shoot}) {
    if (!available(c)) return null;
    return <div className="power-list">{sheet.attacks.filter(a=>a.uid!=="unarmed").map(a=>
      <MechanicRow kind="ability" title={"Боевая магия · " + a.name} key={a.uid} art={"feature:"+BATTLE_MAGIC}
        price={{kind:"bonus",text:""}} onTap={()=>shoot(a,"bonus")}/>)}</div>;
  },
  attempt(c,{payment,a}) {
    if (trained(c,"swords",3) && payment.from==="action" && !c.turn?.outsideTurn)
      markOnce(turnMut(c),FLOURISH+":speed");
    if (payment.from==="bonus" && payment.label==="Боевая магия" && c.profiles?.powers?.battleMagic) {
      delete c.profiles.powers.battleMagic;
      profileEvent(c,BATTLE_MAGIC,"Боевая магия",a.name+" · одна атака за бонусное действие");
    }
  },
  end(c) {
    if (c.profiles?.powers) delete c.profiles.powers.battleMagic;
  },
} satisfies AttackProfile;
