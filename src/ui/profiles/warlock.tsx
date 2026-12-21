import { SystemMessage } from "../library/Notice";
import { CheckboxField, SelectField, TextField } from "../library/Fields";
import { useState } from "react";
import { catalogFor } from "../../data/personal";
import type { Character } from "../../rules/character";
import type { Sheet } from "../../rules/derive";
import { type PatronKind, getLevel, ownPowers, profile, profileEvent, trained } from "../../rules/profiles/powers";
import { blessing, CURSE, DEFY, ENTROPIC, LIMITED, MASTERY, patronAction, patronItem, PATRONS, PRESENCE, REPEL,
  recordRitual, SECRETS, TENTACLE, TOME, WRATH, type PatronAction } from "../../rules/profiles/warlock";
import { effectTime } from "../../rules/vitals";
import { economyReason } from "../../rules/turn";
import { dice, rollDie } from "../../rules/dice";
import { type RollResult, useStore } from "../../state/store";
import { damageId } from "../library/damage";
import { rollEffects } from "../library/EffectsPreview";
import { Balance, SlotPrice } from "../Cost";
import { ApplyButton, EffectsPreview, Facts, MechanicCard, MechanicRow, SaveDC } from "../library/Mechanics";
import { Geometry } from "../library/Geometry";
import { rollCheck, rollDamage } from "../roll";
import type { ProfileActionProps } from "../abilityProfiles";
import type { AfterRollProps } from "./index";
import { Activity, distanceOK, NumberField, PowerForm, usePowerChange, validDie } from "./powers";
import { BLADE, CHAIN, TALISMAN, SMITE } from "../../rules/profiles/warlockPact";
import { TalismanGift, PactGear } from "./warlockPact";

type Props = { c: Character; sheet: Sheet };

function PactItem({ c, sheet, id, close }: Props & { id: string; close: () => void }) {
  const tome = id === TOME;
  const p = profile(c);
  const lost = tome ? !!p.bookLost : p.vessel === "lost";
  const title = tome ? "Книга теней" : "Сосуд гения";
  const catalog = catalogFor(c);
  const spells = Object.values(catalog.spells);
  const known = [...(c.choices[SECRETS] ?? c.choices[SECRETS + "#0"] ?? []), ...(p.copied ?? [])];
  const rituals = spells.filter(s => s.ritual && s.level && s.level <= Math.ceil(getLevel(c,"warlock") / 2) &&
    !known.includes(s.id)).sort((a,b) => a.level-b.level || a.name.localeCompare(b.name,"ru"));
  const [chosen,setChosen] = useState("");
  const s = catalog.spells[chosen];
  const [message,setMessage] = useState("");
  const update = useStore(s => s.update);
  const change = (action: "replace" | "lose" | "wear" | "store") => {
    let done = false;
    update(c.id, x => { done = patronItem(x, sheet, tome ? TOME : WRATH, action); }, title);
    setMessage(done ? action === "replace" ? "Замена завершена. Прошёл один час." : "" : "Состояние вещи изменилось.");
  };
  return <MechanicCard kind="item" mode="edit" open title={title} art={"feature:" + id} onClose={close} subtitle={lost ? "Потеряно" : "При вас"}>
    <div className="power-form">
      {tome && <>
        <span>Три заговора гримуара · Харизма</span>
        {(c.choices[TOME] ?? []).map(key => <MechanicRow kind="spell" key={key} size={32}
          art={"spell:"+key} title={catalog.spells[key]?.name ?? key} reason={lost?"Недоступно":undefined}/>)}
        {sheet.features.some(f=>f.feature.id===SECRETS) && <>
          <span>Книга древних секретов · только ритуалы</span>
          {known.map(k=><MechanicRow kind="spell" key={k} art={"spell:"+k} size={32} title={catalog.spells[k]?.name ?? k} reason={lost?"Недоступно":undefined}/>)}
          {!lost && <>
            <label>Найденный ритуал
              <SelectField value={chosen} onValueChange={setChosen}>
                <option value="">Выберите ритуал</option>
                {rituals.map(r=><option key={r.id} value={r.id}>{r.level} ур. · {r.name}</option>)}
              </SelectField>
            </label>
            {s && <ApplyButton type="button" intent="secondary" reason={s.level*50>c.money.gp?"Недостаточно золота":undefined}
              price={{kind:"all",prices:[{kind:"money",text:s.level*50+" зм"},{kind:"time",text:s.level*2+" ч"}]}}
              onClick={()=>{
                let ok=false;
                update(c.id,x=>{ok=recordRitual(x,sheet,chosen);},"Запись ритуала");
                if (ok) setChosen("");
                setMessage(ok ? "Записано · " + s.name : "Проверьте доступ к книге и золото.");
              }}>Вписать</ApplyButton>}
          </>}
        </>}
      </>}
      {!tome && <>
        <label>Вид гения
          <SelectField value={p.genie ?? ""} onChange={e => {
            const k=e.target.value as PatronKind;
            if (!PATRONS[k]) return;
            update(c.id,x=>{ ownPowers(x).genie=k; },"Покровитель · Гений");
          }}>
            <option value="">Укажите покровителя</option>
            {Object.entries(PATRONS).map(([k,g])=><option key={k} value={k}>{g.name} · урон {g.damage}</option>)}
          </SelectField>
        </label>
        <span>КД {8 + sheet.mods.cha + sheet.prof.value} · хиты {getLevel(c,"warlock") + sheet.prof.value}</span>
        <small>«Гнев гения» доступен при попадании раз в свой ход, пока вы касаетесь сосуда.</small>
        {!lost && <ApplyButton intent="secondary" aria-pressed={p.vessel==="held"} onClick={()=>change(p.vessel==="held"?"store":"wear")}>
          {p.vessel==="held" ? "В руках · убрать" : "Взять в руки"}</ApplyButton>}
      </>}
      {lost ? <ApplyButton price={{kind:"time",text:"1 ч"}} onClick={()=>change("replace")}>Провести церемонию замены</ApplyButton> :
        <ApplyButton intent="secondary" onClick={()=>change("lose")}>Отметить потерю</ApplyButton>}
      {message && <SystemMessage as="span" role="status">{message}</SystemMessage>}
      <Activity c={c} keys={tome?[TOME,SECRETS]:[WRATH]}/>
    </div>
  </MechanicCard>;
}

export function PactItems({c,sheet}: Props) {
  const [id,select] = useState("");
  const p = profile(c);
  const book = sheet.features.some(f=>f.feature.id===TOME);
  const vessel = sheet.features.some(f=>f.feature.id===WRATH);
  if (!book && !vessel) return <PactGear c={c} sheet={sheet}/>;
  return <section>
    <h2 className="game-heading">Дары покровителя</h2>
    <div className="game-group">
      {book && <MechanicRow kind="item" art={"feature:" + TOME} title="Книга теней"
        detail={p.bookLost ? "Потеряна · доступна церемония замены" : "Договор гримуара · при вас"} onTap={()=>select(TOME)}/>}
      {vessel && <MechanicRow kind="item" art={"feature:" + WRATH} title="Сосуд гения"
        detail={[p.genie && PATRONS[p.genie].name, p.vessel==="lost" ? "Потерян" : p.vessel==="held" ? "В руках" : "В рюкзаке"].filter(Boolean).join(" · ")}
        onTap={()=>select(WRATH)}/>}
    </div>
    {id && <PactItem c={c} sheet={sheet} id={id} close={()=>select("")}/>}
    <PactGear c={c} sheet={sheet}/>
  </section>;
}

function FiendBlessing({c,sheet}:Props) {
  const [opened,show] = useState(false);
  const [given,setGiven] = useState(false);
  const [mine,setMine] = useState(false);
  const amount = Math.max(1, getLevel(c,"warlock") + sheet.mods.cha);
  return <div className="power-form">
    <MechanicRow kind="ability" art="feature:dark-ones-blessing" effects={!given?[{kind:"temp",formula:String(amount)}]:undefined} title="Благословение Темнейшего" detail={given ?
      "Получено временных хитов · " + amount : "Если вы опустили хиты врага до 0"} onTap={()=>show(!opened)}/>
    {opened && !given && <>
      <label><CheckboxField checked={mine} onCheckedChange={setMine}/>От моего урона у врага осталось 0 хитов</label>
      <ApplyButton disabled={!mine} intent="secondary" onClick={() => {
        let ok = false;
        useStore.getState().update(c.id,x=>{ok=blessing(x,sheet,mine);},"Благословение Темнейшего");
        if (ok) setGiven(true);
      }}>Временные хиты · <Balance left={c.hp.temp} delta={amount-c.hp.temp}/></ApplyButton>
    </>}
  </div>;
}

// A physical mixed total has declared damage types, but no per-type subtotals.
// This only offers the confirmation. The player decides whether an enemy fell.
export function canConfirmDefeat(roll: RollResult) {
  if (roll.contextKind || roll.followUp || !(roll.total > 0) || roll.damageType === "healing") return false;
  if (roll.effectKind && roll.effectKind !== "damage") return false;
  return rollEffects(roll).some(part => part.kind === "damage" && (part.total ?? roll.total) > 0 &&
    part.type !== "healing" && (roll.effectKind === "damage" || !!damageId(part.type ?? undefined)));
}

export function AfterRoll({ c, sheet, roll, onBonus }: AfterRollProps) {
  const p = profile(c);
  const [face, setFace] = useState("");
  const { apply, result, error } = usePowerChange(c);
  if (trained(c,"fiend",1) && canConfirmDefeat(roll)) return <FiendBlessing key={roll.id} c={c} sheet={sheet}/>;
  if ((roll.contextKind==="check" || roll.contextKind==="save") && !p.defyDeath && sheet.features.some(f=>f.feature.id===TALISMAN))
    return <TalismanGift key={roll.id} c={c} sheet={sheet} roll={roll} onBonus={onBonus}/>;
  if (!p.defyDeath && !result) return null;
  return <div className="power-form">
    {result ? <SystemMessage as="span" role="status">{result}</SystemMessage> : <>
      <NumberField label="Отринув смерть · своя грань к8" max={8} value={face} set={setFace}/>
      <ApplyButton intent="secondary" price={{kind:"resource",id:DEFY,c,sheet}} disabled={!validDie(face,8)}
        onClick={()=>apply("Отринув смерть",x=>patronAction(x,sheet,{key:DEFY,face:face?Number(face):rollDie(8)}))}>
        Вернуть <EffectsPreview parts={[{kind:"heal",formula:"1к8 + ТЕЛ",label:"хитов"}]}/>
      </ApplyButton>
      {error && <SystemMessage as="span" role="alert">{error}</SystemMessage>}
    </>}
  </div>;
}

function strike(c: Character, sheet: Sheet, enemy: string) {
  const atk = sheet.casting.find(k=>k.classId==="warlock");
  if (!atk) return;
  const title = "Щупальце · " + enemy;
  const art = "feature:" + TENTACLE;
  const count = getLevel(c,"warlock") >= 10 ? 2 : 1;
  rollCheck(title, atk.attack, {
    art, context:{character:c,sheet,ability:"cha",kind:"attack"},
    onMiss:()=>{ useStore.getState().update(c.id,x=>profileEvent(x,TENTACLE,"Щупальце из глубин",enemy+" · промах")); },
    onHit:{ label:"Урон холодом", run:crit=>{
      rollDamage(title, dice(count,8), { art, damageType:"cold", crit, note:"Скорость −10 фт до начала вашего следующего хода",
        onResult: damage => useStore.getState().update(c.id,x=>{
          const t = profile(x).tentacle;
          if (t && t.expires > (x.vitals?.elapsed ?? 0)) t.slow = enemy;
          profileEvent(x,TENTACLE,"Щупальце из глубин",enemy+" · холод "+damage.total+" · скорость −10 фт");
        }),
      });
    }}
  });
}

export function WarlockActivation(props: ProfileActionProps) {
  const { c, sheet, card, onClose } = props;
  const [target,setTarget] = useState("");
  const [seen,setSeen] = useState(false);
  const [distance,setDistance] = useState("");
  const [face,setFace] = useState("");
  const [state,setState] = useState("");
  const [point,setPoint] = useState("");
  const [radius,setRadius] = useState("");
  const [spell,setSpell] = useState("");
  const [move,setMove] = useState(false);
  const [fear,setFear] = useState(true);
  const [attack,setAttack] = useState(true);
  const {apply, result, error} = usePowerChange(c);
  const p = profile(c);
  const current = p.tentacle && p.tentacle.expires > (c.vitals?.elapsed ?? 0);
  const key = card.key;
  const name = target.trim();
  const okTarget = !!name && name.length <= 100;
  const options = key === LIMITED ? Object.values(catalogFor(c).spells)
    .filter(s=>s.level<=6 && s.cast==="1 действие").sort((a,b)=>a.level-b.level || a.name.localeCompare(b.name,"ru")) : [];
  const visible = [CURSE,ENTROPIC,TENTACLE].includes(key);
  const needsTarget = [CURSE,ENTROPIC,PRESENCE].includes(key) || key === TENTACLE && attack;
  const maximum = key === CURSE || move ? 30 : 60;
  const dc = 8 + sheet.mods.cha + sheet.prof.value;
  const stock = sheet.resources.find(r=>r.id===(key==="eldritch-master" ? MASTERY : key));
  const blocked = (key!==DEFY && economyReason(c,key===ENTROPIC ? "reaction" : [CURSE,TENTACLE].includes(key) ? "bonus" : "action")) ||
    (stock && stock.used>=stock.max && !(key===TENTACLE && move) && !stock.unlimited &&
      (stock.reset==="short" ? "Нет применений до короткого или продолжительного отдыха" : "Нет применений до продолжительного отдыха"));
  const allowed = !blocked && (!visible || seen) && (!needsTarget || okTarget) && (
    key === CURSE ? distanceOK(distance,maximum) :
    key === ENTROPIC || key === PRESENCE ? !!state :
    key === TENTACLE ? !!point.trim() && distanceOK(distance,maximum) && (!attack || distanceOK(radius,10)) &&
      (move ? !!current : sheet.resources.some(r=>r.id===TENTACLE && r.max>r.used)) :
    key === LIMITED ? !!spell && validDie(face,4) && !p.wishRests && p.vessel==="held" :
    key === DEFY ? !!p.defyDeath && validDie(face,8) :
    key === "eldritch-master" && !!c.pactUsed);
  const choice = ():PatronAction => {
    if (key===CURSE) return {key,target:name,distance:Number(distance)};
    if (key===ENTROPIC) return {key,target:name,missed:state==="miss"};
    if (key===PRESENCE) return {key,target:name,failed:state==="fail",fear};
    if (key===TENTACLE) return {key,distance:Number(distance),point:point.trim(),move};
    if (key===DEFY) return {key,face:Number(face)||rollDie(8)};
    if (key===LIMITED) return {key,spellId:spell,face:Number(face)||rollDie(4)};
    return {key:MASTERY};
  };
  const label = key === "eldritch-master" ? "Завершить обращение · 1 мин" :
    key === TENTACLE ? (move ? "Переместить" : "Призвать") + (attack ? " и атаковать" : "") :
    key === LIMITED ? "Загадать желание" : key === DEFY ? "Отринуть смерть" :
    key === ENTROPIC ? "Применить реакцию" : key === CURSE ? "Проклясть" : "Применить";
  return <PowerForm {...props} result={result} note={error || blocked || undefined} enabled={allowed} label={label}
    price={key===TENTACLE && move ? {kind:"free",text:"Без новой траты"} :
      stock ? {kind:"resource",id:stock.id,c,sheet} : undefined}
    confirm={() => {
      const detail = apply(card.name,x=>patronAction(x,sheet,choice()));
      if (detail && key===TENTACLE && attack) {
        onClose();
        strike(useStore.getState().chars[c.id],sheet,name);
      }
    }}>
    {key===PRESENCE && <>
      <Geometry title="Куб" type="cube" origin>
        <Facts items={[{kind:"area",text:"Ребро 10 фт"},{kind:"target",text:"Вы в центре"}]}/>
      </Geometry>
      <div className="power-part">
        <ApplyButton intent="secondary" aria-pressed={fear} onClick={()=>setFear(true)}>Испуг</ApplyButton>
        <ApplyButton intent="secondary" aria-pressed={!fear} onClick={()=>setFear(false)}>Очарование</ApplyButton>
      </div>
      <small>До конца вашего следующего хода · <SaveDC ability="МДР" dc={dc} brief/></small>
    </>}
    {key===TENTACLE && <>
      {current && <div className="power-part">
        <ApplyButton intent="secondary" aria-pressed={!move} onClick={()=>setMove(false)}>Новое</ApplyButton>
        <ApplyButton intent="secondary" aria-pressed={move} onClick={()=>setMove(true)}>Переместить</ApplyButton>
      </div>}
      <TextField maxLength={100} autoComplete="off" label="Точка на поле" value={point} onValueChange={setPoint}/>
    </>}
    {(key===CURSE || key===TENTACLE) && <NumberField max={maximum} label={"Расстояние, фт · до " + maximum}
      value={distance} set={setDistance}/>}
    {key===TENTACLE && <label><CheckboxField checked={attack} onCheckedChange={setAttack}/>Сразу атаковать щупальцем</label>}
    {needsTarget && <TextField label="Цель" maxLength={100} autoComplete="off" value={target} onValueChange={setTarget}/>}
    {key===TENTACLE && attack && <NumberField value={radius} set={setRadius} label="От точки до цели, фт · до 10" max={10}/>}
    {visible && <label><CheckboxField checked={seen} onCheckedChange={setSeen}/>
      {key===TENTACLE ? "Я вижу точку призыва" : "Я вижу цель"}</label>}
    {key===ENTROPIC && <small>Враг атакует вас с помехой. Промах даёт преимущество на первую атаку по нему до конца вашего следующего хода.</small>}
    {(key===PRESENCE || key===ENTROPIC) && <div className="power-part">
      {(key===PRESENCE ? [["fail","Провал МДР"],["success","Успех МДР"]] : [["miss","Промах врага"],["hit","Попадание врага"]]).map(([v,l])=>
        <ApplyButton key={v} intent="secondary" aria-pressed={state===v} onClick={()=>setState(v)}>{l}</ApplyButton>)}
    </div>}
    {key===CURSE && <span>1 мин · крит 19–20 · +{sheet.prof.value} к броскам урона по этой цели. Без концентрации.</span>}
    {key===LIMITED && <>
      {p.vessel!=="held" && <SystemMessage as="span" role="alert">Сначала возьмите сосуд гения в руки в разделе «Вещи».</SystemMessage>}
      <label>Эффект заклинания · без компонентов
        <SelectField value={spell} onValueChange={setSpell}><option value="">Выберите заклинание</option>
          {options.map(s=><option key={s.id} value={s.id}>{s.level || "Заговор"} · {s.name}</option>)}
        </SelectField>
      </label>
      <NumberField label="Своя грань к4 · число продолжительных отдыхов" value={face} set={setFace} max={4}/>
      <small>Оставьте поле пустым, чтобы бросить к4.</small>
    </>}
    {key===DEFY && <><NumberField label="Своя грань к8" max={8} value={face} set={setFace}/>
      <small>После успешного спасброска от смерти · <EffectsPreview parts={[{kind:"heal",formula:"1к8 + ТЕЛ"}]}/></small></>}
    {key==="eldritch-master" && <>
      <span>Обратитесь к покровителю в течение минуты.</span>
      {sheet.pact && <b><SlotPrice mode="cost" slot={{source:"pact",level:sheet.pact.level}}/> · <Balance left={sheet.pact.count - c.pactUsed} delta={c.pactUsed}/></b>}
      <span>Арканумы и обычные ячейки сохраняют текущие остатки. Повторное обращение после продолжительного отдыха.</span>
    </>}
  </PowerForm>;
}

export function WarlockSection({ c, group }: Props & {group:string}) {
  const p = profile(c);
  const now = c.vitals?.elapsed ?? 0;
  const keys = [BLADE,CHAIN,TALISMAN,SMITE,TOME,SECRETS,WRATH,WRATH+"#2",REPEL,LIMITED,ENTROPIC,PRESENCE,CURSE,TENTACLE,DEFY,"eldritch-master","dark-ones-blessing"];
  if (group !== "features" && group !== "other") return null;
  const list = [
    p.curse && p.curse.expires>now && [CURSE, p.curse.target + " · крит 19–20 · " + effectTime(p.curse.expires-now)],
    p.ward && [ENTROPIC, p.ward.target + " · преимущество следующей атаки"],
    p.fey && [PRESENCE, p.fey.target + (p.fey.fear ? " · испуг" : " · очарование") + " до конца вашего следующего хода"],
    p.tentacle && p.tentacle.expires>now && [TENTACLE, [p.tentacle.point, effectTime(p.tentacle.expires-now),
      p.tentacle.slow && p.tentacle.slow + " · скорость −10 фт"].filter(Boolean).join(" · ")],
    !!p.wishRests && [LIMITED, "До возвращения желания · продолжительных отдыхов " + p.wishRests],
  ].filter((v):v is string[]=>Array.isArray(v));
  if (!list.length && !p.events?.some(e=>keys.includes(e.key))) return null;
  return <div className="power-list">
    {list.map(([key,title])=><MechanicRow kind="effect" key={key} art={"feature:"+key} size={28} title={title}/>)}
    <Activity c={c} keys={keys}/>
  </div>;
}
