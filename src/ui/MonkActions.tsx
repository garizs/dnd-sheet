import { SystemMessage } from "./library/Notice";
import { CheckboxField, NumericField, SelectField, TextField } from "./library/Fields";
import { useState } from "react";
import { actArt,actEffects } from "../rules/abilityList";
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
import { abilityPrice } from "./AbilityInfo";
import { applyCard } from "./Acts";
import { ApplyButton, EffectsPreview, Facts, MechanicCard, MechanicRow, weaponEffects } from "./library/Mechanics";
import { rollDamage } from "./roll";

interface Props { c:Character; sheet:Sheet; card:ActCard; onClose:()=>void }
export function FlurryChoice({c,sheet,card,onClose,strike}:Props & {strike:()=>void}) {
  const [to,setTo] = useState("");
  const [healing,setHealing] = useState(false);
  const [self,setSelf] = useState(true);
  const [end,setEnd] = useState("");
  const [message,setMessage] = useState("");
  const [rolled,setRolled] = useState<number>();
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
        if (confirmed) setRolled(roll.total);
        if (confirmed) setMessage(roll.total + (self ?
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
  const unarmed=sheet.attacks.find(a=>a.uid==="unarmed");
  return <MechanicCard open kind="ability" mode={message?"result":"choose"}
    effects={healing && heal ? actEffects(heal).map(part=>({...part,total:rolled})) : unarmed && weaponEffects(unarmed)}
    detail={healing ? {kind:"range",text:"Касание"} : unarmed && {kind:"attack",bonus:unarmed.toHit.value}}
    title={healing ? "Исцеляющая рука" : card.name}
    art={actArt(healing && heal || card,c,sheet)} subtitle={started ? "Серия оплачена" : "Бонусное действие"} onClose={onClose}
    footer={message ? <ApplyButton intent="secondary" onClick={onClose}>Готово</ApplyButton>
      : <ApplyButton  disabled={invalid} price={!started && abilityPrice(card,c,sheet)} onClick={decide}>
        {healing ? "Исцелить" : "Бросить к20"}
      </ApplyButton>}>
    <div className="aa-form">
      {message ? <SystemMessage as="b" role="status">{message}</SystemMessage> : <>
        {mercy && <>
          <div className="aa-line">
            <ApplyButton intent="secondary" aria-pressed={!healing} onClick={()=>setHealing(false)}>Ударить</ApplyButton>
            <ApplyButton intent="secondary" disabled={!healingLeft(c)} aria-pressed={healing} onClick={()=>setHealing(true)}>Исцелить</ApplyButton>
          </div>
          {healing && heal ? <>
            <span>Заменяет один удар без дополнительного расхода ци.</span>
            <div className="aa-line">
              <ApplyButton intent="secondary" aria-pressed={self} onClick={()=>setSelf(true)}>Себя</ApplyButton>
              <ApplyButton intent="secondary" aria-pressed={!self} onClick={()=>setSelf(false)}>Союзника</ApplyButton>
            </div>
            {monkLevel(c) >= 6 && <label>Также снять
              <SelectField value={end} onValueChange={setEnd}>
                <option value="">Без снятия состояния</option>
                {Object.entries({blinded:"Ослепление",deafened:"Глухота",paralyzed:"Паралич",poisoned:"Отравление",stunned:"Ошеломление"})
                  .filter(([key])=>!self || c.conditions.includes(key)).map(([key,label])=><option key={key} value={key}>{label}</option>)}
              </SelectField>
            </label>}
          </> : <span>{healingLeft(c) ? "Вместо удара можно восстановить хиты." : "Лечение в этой серии уже использовано."}</span>}
        </>}
        {frenzy && <>
          <b>Опьяняющая ярость · до пяти разных целей</b>
          <label>Цель удара № {targets.length+1}
            <TextField value={to} maxLength={40} onValueChange={setTo}/>
          </label>
          {targets.length>0 && <span>Предыдущие цели · {targets.join(", ")}</span>}
          {repeat && <span className="aa-reason">{targets.length===1 ? "Повтор цели завершит серию после второго удара." : "Выберите новую цель."}</span>}
        </>}
      </>}
    </div>
  </MechanicCard>;
}

export function TouchOfDeath({c,sheet,card,onClose}:Props) {
  const [zero,setZero] = useState(false);
  const [distance,setDistance] = useState("");
  const value = Number(card.stats[0].value);
  const allowed = zero && /^\d+$/.test(distance) && Number(distance)<=5;
  return <MechanicCard open kind="ability" mode="choose" effects={[{kind:"temp",formula:String(value)}]}
    detail={{kind:"range",text:"5 фт"}} onClose={onClose} title={card.name} art={actArt(card,c,sheet)} subtitle="При снижении хитов цели до 0"
    footer={<>
      <ApplyButton intent="secondary" onClick={onClose}>Сохранить {c.hp.temp}</ApplyButton>
      <ApplyButton  disabled={!allowed} onClick={()=>{
        if (!allowed || tableActs()) return;
        useStore.getState().update(c.id,x=>{
          x.hp.temp=value;
          if (x.vitals) delete x.vitals.tempSeconds;
        },card.name);
        onClose();
      }}>Заменить на {value}</ApplyButton>
    </>}>
    <div className="aa-form">
      <label><CheckboxField checked={zero} onCheckedChange={setZero}/>Я довёл хиты цели до 0</label>
      <label>Расстояние до цели, фт<NumericField value={distance} inputMode="numeric" onValueChange={setDistance}/></label>
      {Number(distance)>5 ? <span className="aa-reason">Цель должна быть в пределах 5 фт.</span>
        : <span>Было {c.hp.temp} временных хитов. Новые {value} заменят их.</span>}
    </div>
  </MechanicCard>;
}

export function AstralArms({c,sheet,card,onClose}:Props) {
  const [targets,setTargets] = useState("");
  return <MechanicCard kind="ability" mode="apply" open onClose={onClose}
    effects={actEffects(card)} detail={[card.save && {kind:"save",ability:"ЛОВ",dc:card.save.dc,brief:true},
      {kind:"duration",text:"10 минут"}, {kind:"area",text:"10 фт"}]} title={card.name} art={actArt(card,c,sheet)} subtitle="Бонусное действие"
    footer={<ApplyButton  price={abilityPrice(card,c,sheet)} onClick={()=>{
      if (tableActs()) return;
      if (applyCard(c,sheet,card,undefined,{quiet:true,
        effect:x=>markFeatureEffect(x,ASTRAL,card.name,600,"+5 фт · сила от МДР"),
        insteadOfRoll:()=>{
          if (targets.trim() && card.dice) rollDamage(card.name,card.dice.expr,{
            damageType:"force",note:targets.trim()+" · ЛОВ Сл "+card.save?.dc+" · успех без урона",
          });
        },
      })) onClose();
    }}>Призвать руки</ApplyButton>}>
    <div className="aa-form">
      <label>Видимые цели в 10 фт<TextField value={targets} placeholder="Можно без целей" onValueChange={setTargets}/></label>
      <span>При успешном спасброске цель не получает урона.</span>
      <span>Руки исчезнут через 10 минут или при недееспособности.</span>
    </div>
  </MechanicCard>;
}

export function Parry({c,sheet}:Pick<Props,"c"|"sheet">) {
  const [open,setOpen]=useState(false);
  const t=turnOf(c);
  if (!hasFeature(sheet,KENSEI) || !t.once?.["attack:unarmed"] || t.outsideTurn) return null;
  const weapons=parryOptions(sheet);
  const active=t.once["agile-parry"] && weapons.some(w=>w.item.uid===c.choices["kensei-melee"]?.[0]);
  return <div className="game-group" data-act="agile-parry">
    <MechanicRow kind="ability" art={"feature:"+KENSEI+"#0"} title="Ловкое парирование"
      detail={active ? [{kind:"armor",text:"+2 КД"},{kind:"duration",text:"До начала вашего хода"}] : "Нужно рукопашное оружие кенсэя"} muted={!weapons.length} onTap={()=>setOpen(true)}/>
    {open && <MechanicCard kind="ability" mode={active?"read":"choose"} open onClose={()=>setOpen(false)} title="Ловкое парирование" art={"feature:"+KENSEI+"#0"}>
      <div className="aa-form">
        <div>После безоружного удара в действии «Атака» вы получаете +2 к КД, пока держите выбранное рукопашное оружие кенсэя и дееспособны.</div>
        {active ? <Facts items={["Учтено",{kind:"armor",text:"КД "+sheet.ac.value}]}/> : weapons.length ? weapons.map(({item,base})=>
          <ApplyButton  key={item.uid} onClick={()=>{
            if (tableActs()) return;
            useStore.getState().update(c.id,x=>{enableParry(x,sheet,item.uid);},"Ловкое парирование");
            setOpen(false);
          }}>{item.stats?.name || base?.name} <Facts items={{kind:"armor",text:"+2 КД"}}/></ApplyButton>) : "Нет подходящего оружия в руке."}
      </div>
    </MechanicCard>}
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
  const damage = palm && success!==false ? actEffects(card) : [];
  return <MechanicCard kind="ability" mode={palm?"apply":"blocked"} open onClose={onClose} art={art}
    effects={success===undefined ? damage.map(part=>({...part,conditional:true,note:"При успехе спасброска"})) : damage}
    detail={palm && card.save ? {kind:"save",ability:"ТЕЛ",dc:card.save.dc,brief:true} : undefined} title={card.name}
    footer={palm ? <ApplyButton disabled={!!blocked} onClick={end}>
      {success===undefined ? "Оборвать вибрации" : success ? <>Нанести <EffectsPreview parts={damage}/></> : "Снизить хиты цели до 0"}</ApplyButton> : null}>
    {!palm ? <p>Поставьте метку за 3 ци при попадании безоружным ударом.</p> :
      <div className="aa-form">
        <Facts items={[palm.detail,{kind:"duration",text:"до "+rest+" дн."}]}/>
        <ApplyButton intent="secondary" onClick={()=>{if(clear(true))onClose()}}>Снять без вреда · бесплатно</ApplyButton>
        <label><CheckboxField checked={same} onChange={()=>setSame(!same)}/>Цель на одном плане со мной</label>
        <div className="aa-line">{[false,true].map(ok=><ApplyButton key={String(ok)} intent="secondary" disabled={!same || !!why}
          aria-pressed={success===ok} onClick={()=>setSuccess(ok)}>{ok?"Успех":"Провал"}</ApplyButton>)}</div>
        <small>Провал уменьшает хиты до 0. При успехе цель получает некротический урон.</small>
        {(message||why) && <p className="aa-reason">{message||why}</p>}
      </div>}
  </MechanicCard>;
}
