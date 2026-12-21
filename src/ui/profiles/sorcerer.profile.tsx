import { CheckboxField, TextField } from "../library/Fields";
import { Button } from "../library/Button";
import { useState } from "react";
import { catalogFor } from "../../data/personal";
import type { Character } from "../../rules/character";
import { dice, rollDie } from "../../rules/dice";
import { availablePoints, sorcery } from "../../rules/spellAction";
import { numeral } from "../../rules/spellPlan";
import { economyReason, turnOf } from "../../rules/turn";
import { absorbSorcererSlot, availableResourceSlots, CREATE_COST, createSorcererSlot, spendResources } from "../../rules/resources";
import { arcana, blast, knowsFeature, spendBastion } from "../../rules/profiles/caster";
import { tempest, wild } from "../../rules/profiles/arcaneSpells";
import { absorb, balance, checkWild, create, favored, grantBastion, restoreBalance, sorcererReason, wildSurgeRule } from "../../rules/profiles/sorcerer";
import { useStore } from "../../state/store";
import { AbilityInfo } from "../AbilityInfo";
import { PowerReroll } from "../tabs/SpellPower";
import { ApplyButton, EffectsPreview, Facts, MechanicCard, MechanicPrice, MechanicRow, type Price } from "../library/Mechanics";
import { Art } from "../Art";
import type { AfterRollProps } from "../AfterRollAbilities";
import type { AbilityProfile, ProfileActionProps } from "../abilityProfiles";
import { Balance, ResourceMarker, SlotPrice, SlotChoice } from "../Cost";
import { rollDamage } from "../roll";
import { ResourceBar } from "../Resources";
import type { Hero } from "../tabs/SpellView";
import styles from "../tabs/Spells.module.css";

const creation = "Создать ячейку";
const conversion = "Получить единицы";
function update(c: Character, label: string, spend: (x: Character) => boolean) {
  const store = useStore.getState();
  if (store.chars[c.id] !== c) return false;
  let done = false;
  store.update(c.id, x => { done = spend(x); }, label);
  return done;
}

function Convert({ c, sheet, action, close }: Hero & { action: string; close: () => void }) {
  const [level, pick] = useState(1);
  const [selected, select] = useState(0);
  const [error, report] = useState("");
  const gain = action === absorb;
  const name = gain ? conversion : creation;
  const choices = availableResourceSlots(c, sheet);
  const slot = choices[selected];
  const points = sheet.resources.find(r => r.id === sorcery)!;
  const available = points.max - points.used;
  const price = CREATE_COST[level];
  const lost = gain && slot ? Math.max(0, slot.level - points.used) : 0;
  const amount = gain && slot ? Math.min(slot.level, points.used) : -price;
  const reason = sorcererReason(c, sheet, action) ?? (gain && !slot ? "Выберите ячейку." : !gain && price > available ? "Не хватает единиц класса." : null);
  const apply = () => {
    const label = name + " · " + numeral(gain ? slot.level : level);
    if (update(c, label, x => !economyReason(x, "bonus") &&
      (gain ? absorbSorcererSlot(x, sheet, slot) : createSorcererSlot(x, sheet, level)))) close();
    else report("Запасы изменились. Проверьте цену.");
  };
  const payment: Price = gain ? (slot ? {kind:"slot",source:slot.source === "pact" ? "pact" : "ordinary",level:slot.level,created:slot.created,compact:false} : "Выберите ячейку")
    : {kind:"resource",id:sorcery,n:price,c,sheet};
  return <MechanicCard kind="resource" mode={reason ? "blocked" : "apply"} open title={name} art={"feature:" + action}
    price={{kind:"all",prices:[{kind:"bonus",text:"Бонусное действие"},payment]}} onClose={close}
    footer={<ApplyButton disabled={!!reason} onClick={apply}>{name}{!gain ? " " + numeral(level) : slot && " · +" + amount}</ApplyButton>}>
    <div className="aa-form">
      <ResourceBar c={c} sheet={sheet} id={sorcery}/>
      <div className={styles.choices}>
        {gain ? choices.map((s,i) => <SlotChoice key={i} slot={s} preview selected={i === selected} onSelect={()=>select(i)}/>)
          : CREATE_COST.map((cost, n) => n > 0 && <Button key={n} pressed={level === n} disabled={cost > available}
          aria-label={numeral(n) + " · " + cost + " ед."} onClick={() => pick(n)}><SlotPrice slot={{source:"spell",level:n}} mode="cost" compact /> <MechanicPrice value={{kind:"resource",id:sorcery,n:cost,c,sheet}} /></Button>)}
      </div>
      {!reason && <b>Чародейство · <Balance compact id={sorcery} c={c} sheet={sheet} left={available} delta={amount} /> из {points.max}</b>}
      {!gain && <p>Добавится отдельная ячейка {numeral(level)} до продолжительного отдыха. Единицы черты использовать нельзя.</p>}
      {!!lost && <p className={styles.warn}>Потеря при обмене · {lost}</p>}
      {(reason || error) && <p className="aa-reason">{reason || error}</p>}
    </div>
  </MechanicCard>;
}

export const sorceryFirst = (c: Character) => c.classes[0]?.classId === "sorcerer" && !turnOf(c).outsideTurn;

export function SorceryBar({ c, sheet }: Hero) {
  const [open, show] = useState<string>();
  const points = sheet.resources.find(r => r.id === sorcery);
  if (!points) return null;
  const choices = availableResourceSlots(c,sheet);
  const pactOnly = choices.length > 0 && choices.every(slot => slot.source === "pact");
  return <div className={styles.sorcery}>
    <ResourceBar c={c} sheet={sheet} id={sorcery} />
    <div>{[create, absorb].map((key, i) => <ApplyButton key={key} intent="secondary"
      aria-label={i ? conversion : creation}
      data-muted={!!sorcererReason(c, sheet, key) || undefined} title={sorcererReason(c, sheet, key) ?? undefined} onClick={() => show(key)}>
      <Art art={"feature:" + key} size={27} /><span>{i ? conversion : creation}
        <small><MechanicPrice value={{kind:"bonus",text:i ? pactOnly ? "Договор" : "Ячейка" : CREATE_COST[1] + "–" + CREATE_COST[5] + " ед."}} />
          <ResourceMarker id={i ? pactOnly ? "pact-magic" : "spell-slot" : sorcery}/></small>
      </span></ApplyButton>)}</div>
    {open && <Convert c={c} sheet={sheet} action={open} close={() => show(undefined)}/>}
  </div>;
}

function Action({ c, sheet, card, onClose, onInfo }: ProfileActionProps) {
  const [count, select] = useState(1);
  const [other, setOther] = useState(false);
  const [target, edit] = useState("");
  const [confirm, check] = useState(false);
  const key = card.key;
  const points = availablePoints(sheet, sorcery);
  const ward = key === blast;
  const why = sorcererReason(c, sheet, key);
  const active = c.profiles?.arcana?.bastion;
  if (key === create || key === absorb) return <Convert c={c} sheet={sheet} action={key} close={onClose} />;
  if (!ward && key !== balance) return <AbilityInfo c={c} sheet={sheet} cards={[card]} onClose={onClose}/>;
  const accept = () => {
    if (why || !ward && !confirm) return;
    const label = card.name + (ward ? " · " + count + "к8" : " · обычный к20");
    if (!update(c, label, x => ward ? grantBastion(x, sheet, other ? target : "self", count) : restoreBalance(x,sheet))) return;
    if (!ward) useStore.getState().setRollMode("normal");
    onClose();
  };
  return <MechanicCard kind="ability" open mode={why ? "blocked" : "apply"} onClose={onClose} title={card.name} art={"feature:" + key}
    price={{kind:"all",prices:[
      ward ? {kind:"action",text:"Действие"} : {kind:"reaction",text:"Реакция"},
      {kind:"resource",id:ward ? sorcery : balance,n:ward ? count : 1,c,sheet}
    ]}} effects={ward ? [{formula:count + "к8",kind:"other",label:"Защита"}] : undefined}
    footer={<ApplyButton disabled={!!why || (ward ? count > points || other && !target.trim() : !confirm)} onClick={accept}>
      {ward ? "Защитить" : "Восстановить баланс · обычный к20"}
    </ApplyButton>}>
    <div className="aa-form">
      {!ward && <div className={styles.line}>Остаток <Balance compact id={balance} c={c} sheet={sheet} left={availablePoints(sheet,balance)} /></div>}
      {ward ? <>
        <div className={styles.choices}>
          <Button pressed={!other} onClick={() => setOther(false)}>На себя</Button>
          <Button pressed={other} onClick={() => setOther(true)}>Союзник в 30 фт</Button>
        </div>
        {other && <TextField aria-label="Имя союзника" value={target} maxLength={85} onValueChange={edit}/>}
        <p>Чародейство · <Balance compact id={sorcery} c={c} sheet={sheet} left={points} delta={-count} />. Число защитных костей</p>
        <div className={styles.choices}>{[1,2,3,4,5].map(n => <Button key={n} pressed={count === n} disabled={n > points} onClick={() => select(n)} aria-label={n + "к8"}><Facts items={{kind:"die",die:8,text:n + "к8"}} /></Button>)}</div>
        {active && <p>Новая защита заменит прежнюю, остаток <Facts items={{kind:"die",die:8,text:active.dice + "к8"}} />.</p>}
      </> : <label><CheckboxField checked={confirm} onCheckedChange={check}/>
        Видимое существо в 60 фт собирается бросить к20 с помехой или преимуществом. Его бросок станет обычным.
      </label>}
      {why && <p className="aa-reason">{why}</p>}
      <Button variant="ghost" onClick={() => onInfo(card)}>Правило умения</Button>
    </div>
  </MechanicCard>;
}

function AfterRoll({ c, sheet, kind, total, onBonus, applied }: AfterRollProps) {
  const [open, show] = useState(false);
  const [faces, setFaces] = useState<number[]>();
  const name = "Любимчик богов";
  if (kind === "check") {
    const roll = useStore.getState().lastRoll;
    return roll && knowsFeature(sheet,"magical-guidance") ? <PowerReroll c={c} sheet={sheet} roll={roll}/> : null;
  }
  if (!knowsFeature(sheet, favored)) return null;
  const reason = sorcererReason(c,sheet,favored);
  const pay = () => {
    if (!update(c, name, x => spendResources(x, sheet, { [favored]: 1 }))) return;
    const pair = [rollDie(4), rollDie(4)];
    setFaces(pair);
    onBonus(pair[0] + pair[1], name + " · " + pair.join(" + "));
    show(false);
  };
  return <>
    <MechanicRow kind="ability" size={32} art={"feature:" + favored} title={name} reason={reason}
      effects={[{kind:"other",formula:"2к4"}]} detail={faces ? faces.join(" + ") : kind === "save" ? "При провале" : "При промахе"}
      price={{kind:"resource",id:favored,c,sheet}} onTap={() => show(!open)} />
    {open && <ApplyButton intent="secondary" disabled={!!reason || !!faces || applied?.some(s => s.startsWith(name))} onClick={pay}>
      Подтвердить неудачу · {total} + <EffectsPreview parts={[{kind:"other",formula:"2к4"}]} />
    </ApplyButton>}
  </>;
}

function WildEvent({ c, sheet }: Hero) {
  const [open, show] = useState(false);
  const [text, setText] = useState("");
  const key = c.profiles?.arcana?.wildSpell;
  const surge = turnOf(c).once?.[wild] ? c.profiles?.arcana?.wildSurge : undefined;
  if (!key || !knowsFeature(sheet, wild)) return null;
  const name = catalogFor(c).spells[key]?.name;
  const why = sorcererReason(c,sheet,wild);
  const roll = () => {
    if (why) return;
    show(false);
    rollDamage("Волна дикой магии · " + name, dice(1, 20), {
      effectKind:"other", art: "feature:" + wild, beforeRoll: () => update(c, "Проверка волны", x => checkWild(x, sheet)),
      verdict: n => n === 1 ? "Волна · бросьте к100" : "Волна не возникла",
      onResult: r => {
        if (r.total !== 1) return;
        useStore.getState().update(c.id, x => { arcana(x).wildSurge = { face: 0, effect: "Бросьте к100" }; });
      },
    });
  };
  const surgeRoll = () => rollDamage("Волна дикой магии · эффект", dice(1, 100), {
    effectKind:"other", art: "feature:" + wild, verdict: n => wildSurgeRule(c,n) ?? "Сверьте грань с таблицей и запишите эффект",
    onResult: r => useStore.getState().update(c.id, x => { arcana(x).wildSurge = { face: r.total, effect: wildSurgeRule(x,r.total) ?? "Запишите эффект" }; }),
  });
  return <>
    <MechanicRow kind="ability" art={"feature:" + wild} title="Волна дикой магии"
      detail={surge ? [surge.face ? {kind:"die",die:100,text:"к100 · " + surge.face} : null,surge.effect] :
        [{kind:"die",die:20},why || name + " · по просьбе Мастера"]}
      onTap={() => { setText(surge?.face && surge.effect !== "Запишите эффект" ? surge.effect : ""); show(true); }}/>
    {open && <MechanicCard kind="ability" mode={why && !surge ? "blocked" : surge?.face ? "edit" : "apply"} open title="Волна дикой магии" art={"feature:" + wild} onClose={() => show(false)}>
      <div className="aa-form">
        <p>После заклинания «{name}» бросайте к20 только по просьбе Мастера. Заклинание Волны действует полный срок без метамагии и без концентрации.</p>
        {!surge ? <ApplyButton disabled={!!why} onClick={roll}>{why || <>По просьбе Мастера · <Facts items={{kind:"die",die:20}} /></>}</ApplyButton>
          : !surge.face ? <ApplyButton onClick={() => {show(false); surgeRoll();}}>Определить эффект · <Facts items={{kind:"die",die:100}} /></ApplyButton> : <>
          <p>{wildSurgeRule(c,surge.face)}</p>
          <label>к100 · {surge.face}<TextField aria-label="Эффект Волны" value={text} maxLength={250} onValueChange={setText}/></label>
          <ApplyButton disabled={!text.trim()} onClick={() => {
            useStore.getState().update(c.id,x => { arcana(x).wildSurge = { face: surge.face, effect: text.trim() }; }, "Волна · " + text.trim());
            show(false);
          }}>Записать эффект</ApplyButton>
        </>}
      </div>
    </MechanicCard>}
  </>;
}

export default {
  classId: "sorcerer",
  handles: card => [balance, blast, create, absorb, tempest, favored, "shadow-magic-strength-of-the-grave"].includes(card.key) || card.key.startsWith("metamagic-") || card.key === "magical-guidance",
  reason: (card, c, sheet) => sorcererReason(c, sheet, card.key),
  row(entry) {
    if (entry.key === balance) return { when: "reaction", detail: "До к20 · обычный бросок · 60 фт" };
    if (entry.key.startsWith("metamagic-") || entry.key === "magical-guidance" || [create, absorb, tempest, favored, "shadow-magic-strength-of-the-grave"].includes(entry.key)) return { hideInCombat: true };
    if (entry.key === blast) return { detail: "От 1 до 5 единиц · столько же к8" };
  },
  Action,
  AfterRoll,
  Section({ c, sheet, group }) {
    if (group === "features") return <SorceryBar c={c} sheet={sheet}/>;
    if (group !== "action") return null;
    const ward = c.profiles?.arcana?.bastion;
    return <>
      <WildEvent c={c} sheet={sheet}/>
      {ward && <MechanicRow kind="effect" placement="status" art={"feature:" + blast} title="Бастион закона" effects={[{kind:"other",formula:ward.dice+"к8"}]}
        detail={ward.target === "self" ? "На себе · выбрать кости при уроне" : ward.target + " · учёт вручную"}
        control={ward.target !== "self" && <ApplyButton intent="secondary" onClick={() => update(c, "Потрачена кость бастиона", x => spendBastion(x, 1))}><Facts items={{kind:"die",die:8,text:"−1к8"}} /></ApplyButton>}/>}
      {turnOf(c).once?.[wild] && !c.profiles?.arcana?.wildSpell && <small>Волна уже проверялась в этот ход</small>}
    </>;
  },
} satisfies AbilityProfile;
