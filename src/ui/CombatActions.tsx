import { Disclosure, DisclosureSummary } from "./library/Disclosure";
import { Button } from "./library/Button";
import { useMemo, useState, type ReactNode } from "react";
import { abilityList, timing, type AbilityEntry } from "../rules/abilityList";
import type { Character } from "../rules/character";
import type { Sheet } from "../rules/derive";
import { turnOf } from "../rules/turn";
import { markFeatureEffect } from "../rules/vitals";
import { actGuidance, requiresManual } from "../rules/manualActs";
import { tableActs } from "../table/bridge";
import { FLURRY, HEALING, FRENZY, hasFeature } from "../rules/monkActs";
import { sunAttack, sunBolt, sunSeries } from "../rules/attempt";
import { turnMut } from "../rules/turn";
import { FlurryChoice } from "./MonkActions";
import { useStore } from "../state/store";
import { abilityProfiles, displayedPrice, presentEntries, profileFor } from "./abilityProfiles";
import { applyCard, ActRow, inert } from "./Acts";
import { AbilityInfo, abilityReason, useActInfo } from "./AbilityInfo";
import { abilityOffer } from "./abilityOffer";
import { AbilityRow } from "./library/AbilityRow";
import { ApplyButton, EconomyMark, Facts, MechanicCard, weaponEffects } from "./library/Mechanics";
import { DeflectAction } from "./DeflectAction";
import { ChoosePayment, DefenderReaction, HealingLight, Intervention, payments } from "./SpecificActions";
import { BardAction } from "./BardActions";
import { ManualAct } from "./ManualAct";
import { recoverPsionicDie } from "../rules/resources";
import { ResourceBar } from "./Resources";
import type { ReactionSet } from "./reactions";

type Mode = "flurry" | "martial" | "sun";
type Props = {
  c: Character; sheet: Sheet; group:"bonus" | "reaction" | "action" | "other";
  onAttack:(mode: Mode) => void; openKey?: string; onClose?: () => void;
  show?:'base'|'class'; baseActions?:ReactNode; pending?:boolean;
  reactionSet?: ReactionSet;
};

function StepOfWind({c,sheet,row,close}: { c:Character; sheet:Sheet; row:AbilityEntry; close:()=>void }) {
  const [choice,setChoice] = useState<"Рывок"|"Отход">("Рывок");
  const card = row.cards[0];
  const reason = abilityReason(card,c,sheet);
  const effect = choice === "Рывок" ? "+" + sheet.speed.value + " фт движения" : "Перемещение не провоцирует атаки";
  return <MechanicCard kind="ability" mode="choose" reason={reason} title={row.title} art={row.art} subtitle="Бонусное действие" open onClose={close}
    footer={<ApplyButton price={displayedPrice(card,c,sheet)} disabled={!!reason} onClick={() => {
      if (tableActs()) return;
      if (applyCard(c,sheet,card,undefined,{effect:x=>markFeatureEffect(x,card.key,choice,0,effect + " · прыжки ×2")})) close();
    }}>{choice}</ApplyButton>}>
    <div className="aa-form">
      <div className="aa-line">{(["Рывок","Отход"] as const).map(v => <Button variant="secondary" key={v}
        pressed={v === choice} onClick={() => setChoice(v)}>{v}</Button>)}</div>
      <Facts items={[{kind:choice==="Рывок" ? "speed":"note",text:effect},"Дальность прыжков удваивается до конца хода."]}/>
    </div>
  </MechanicCard>;
}

const recovery: Record<string,string> = {
  "psi-warrior-psionic-power#3":"psi-warrior-psionic-dice",
  "soulknife-psionic-power#0":"soulknife-psionic-dice",
};
const special = new Set(["deflect-missiles","slow-fall","step-of-the-wind","divination-portent","divine-intervention","celestial-healing-light"]);
const series: Record<string, Mode> = {[sunBolt]:"sun","flurry-of-blows":"flurry","martial-arts":"martial"};
const ownBasics = new Set(["base:grapple","base:shove","base:ready","base:opportunity-attack"]);
// The result panel owns these payments. A rule opened before a roll cannot
// consume the bonus or start a second, unconnected roll.
const resultOnly = new Set(["diamond-soul#1","soulknife-psionic-power#1","soulknife-soul-blades#0","stroke-of-luck#0"]);

export function CombatActions({c,sheet,group,onAttack,openKey,onClose,baseActions,pending,show,reactionSet}: Props) {
  const info = useActInfo(c,sheet);
  const [selection, setSelection] = useState<string>();
  const choose = hasFeature(sheet,HEALING) || hasFeature(sheet,FRENZY);
  const all = useMemo(() => presentEntries(abilityList(c,sheet),c,sheet),[c,sheet]);
  const turn = turnOf(c);
  const inspiration = (key:string) => key.startsWith("bardic-inspiration-d") || key === "cutting-words";
  const bard = c.classes[0]?.classId === "bard" && !turn.outsideTurn;
  const pair = group === "bonus" && bard ? all.filter(r=>r.cards.length && inspiration(r.key)) : [];
  const rows = all.filter(r => {
    if (show === "base" || r.hideInCombat || r.source === "base" || !r.cards[0] || r.sourceOnly) return false;
    if (bard && inspiration(r.key)) return false;
    if (group==="reaction" && reactionSet && !reactionSet.includes(r.key)) return false;
    if (group === "other") return !["bonus","reaction","action","hit","miss","short","long","passive"].includes(r.when);
    return group === r.when;
  });
  if (c.classes[0]?.classId === "paladin") {
    const hands = rows.findIndex(row=>row.cards[0].id==="lay-on-hands#0");
    if (hands > 0) rows.unshift(...rows.splice(hands,1));
  }
  const bases = show !== "class" && group === "action" && all.filter(r => r.source === "base" && !ownBasics.has(r.key));
  const key = selection || openKey;
  const opened = key ? [...pair,...rows].find(r => r.cards[0].id === key || r.key === key) : undefined;
  const close = () => {
    setSelection(undefined);
    if (openKey) onClose?.();
  };

  function renderRow(entry: AbilityEntry) {
    const offer = abilityOffer(entry,c,sheet);
    const {card} = offer;
    const id = card.id;
    const mode = series[card.key];
    const alternate = payments(c,sheet,card);
    const continuation = !!mode && turn.pool?.label === card.name && turn.pool.left > 0;
    const why = continuation ? null : offer.reason;
    const wait = pending && card.economy !== "reaction";
    const strike = mode==="sun" ? sunAttack(sheet) : mode && sheet.attacks.find(a => a.uid === "unarmed");
    const read = () => info.showInfo(card);
    const play = () => {
      if (wait || resultOnly.has(id) || tableActs() || why && card.key === "uncanny-dodge") return read();
      if (!why && profileFor(card,c,sheet)?.instant?.(card,c,sheet)) return;
      if (mode !== "sun" && profileFor(card,c,sheet)) return setSelection(id);
      if (id === "battle-smith-steel-defender#2") return setSelection(id);
      if (why) return read();
      if (choose && card.key === FLURRY) return setSelection(id);
      if (continuation) return onAttack(mode);
      if (mode === "sun") {
        if (applyCard(c,sheet,card,undefined,{quiet:true,effect:x=>{turnMut(x).pool={label:sunSeries,left:2};}})) onAttack(mode);
        return;
      }
      if (recovery[id]) {
        let done = false;
        useStore.getState().update(c.id,x => {done = recoverPsionicDie(x,sheet,recovery[id]);},card.name);
        useStore.getState().notify({text: done ? "Кость возвращена" : "Нет потраченных костей или восстановление уже использовано"});
        return;
      }
      if (inspiration(card.key) || requiresManual(id) || actGuidance[id]?.mode === "choice" ||
          special.has(card.key) || alternate.length) {
        return setSelection(id);
      }
      if (inert(card) || card.on) return read();
      if (applyCard(c,sheet,card,undefined,{quiet:!!mode}) && mode) onAttack(mode);
    };
    if (tableActs()) return <ActRow card={card} c={c} sheet={sheet} key={id}/>;
    const number = (turn.once?.["flurry-total"] ?? 2) - (turn.pool?.left ?? 0) + 1;
    const next = mode === "sun" ? "Второй луч" : number === 2 ? "Второй удар" : "Удар № " + number;
    return <AbilityRow key={id} view="combat" offer={offer} pending={wait}
      mixedTiming={inspiration(card.key)} opensAttack={mode==="martial"}
      followUp={continuation ? {title:next,strike:strike ? {bonus:strike.toHit.value,effects:weaponEffects(strike)} : undefined} : undefined}
      onUse={play} onInfo={read}/>;
  }

  function renderDialog(row: AbilityEntry) {
    const card = row.cards[0];
    const guide = actGuidance[card.id];
    const props = {c,sheet,card,onClose:close,onInfo:info.showInfo};
    if (choose && card.key === FLURRY) return <FlurryChoice {...props} strike={()=>onAttack("flurry")}/>;
    const Profile = profileFor(card,c,sheet)?.Action;
    if (Profile) return <Profile {...props}/>;
    if (card.id === "battle-smith-steel-defender#2") return <DefenderReaction {...props}/>;
    if (card.key === "celestial-healing-light") return <HealingLight {...props}/>;
    if (card.key === "divine-intervention") return <Intervention {...props}/>;
    if (payments(c,sheet,card).length) return <ChoosePayment {...props}/>;
    if (inspiration(card.key)) return <BardAction {...{c,sheet,card}} onClose={close} onInfo={info.showInfo}/>;
    if (["deflect-missiles","slow-fall"].includes(row.key) || card.id === "psi-warrior-psionic-power#0")
      return <DeflectAction {...{c,sheet}} cards={row.cards} onClose={close} onInfo={info.showInfo}/>;
    if (row.key === "step-of-the-wind") return <StepOfWind {...{c,sheet,row,close}}/>;
    return <AbilityInfo interactive c={c} sheet={sheet} cards={row.cards} onClose={close}>
      {guide && <ManualAct c={c} sheet={sheet} card={card} guide={guide}/>}
      {guide?.mode === "choice" && <ApplyButton disabled={!!abilityReason(card,c,sheet)}
        onClick={() => { if (!tableActs() && applyCard(c,sheet,card)) close(); }}>Базовый вариант</ApplyButton>}
      {row.key === "divination-portent" && <ResourceBar c={c} sheet={sheet} id="divination-portent"/>}
    </AbilityInfo>;
  }

  const groups = [...new Set(rows.map(r=>r.when))];
  const flurry = rows.find(r => r.key === "flurry-of-blows");
  return <>
    {pair.length > 0 && <div className="game-group aa-group" data-act-group="inspiration">{pair.map(renderRow)}</div>}
    {groups.map(when => <section key={when} data-act-group={when}>
      {when !== "reaction" && <h2 className="game-heading">
        {(when === "action" || when === "bonus") && <EconomyMark kind={when}/>}
        {when === "bonus" ? "Бонусное действие" : timing[when]}
      </h2>}
      {flurry && when === "bonus" && <div className="game-group aa-group aa-flurry">{renderRow(flurry)}</div>}
      {rows.some(r=>r.when === when && r !== flurry) &&
        <div className="game-group aa-group">{rows.filter(r=>r.when === when && r !== flurry).map(renderRow)}</div>}
    </section>)}
    {show !== "base" && !reactionSet?.priority && abilityProfiles().map(({Section,classId},index)=>Section && classId && c.classes.some(e=>e.classId===classId) ?
      <Section key={index} {...{c,sheet,group}}/> : null)}
    {bases && <Disclosure className="aa-base"><DisclosureSummary>Базовые действия</DisclosureSummary>
      <div className="game-group aa-group">{bases.map(renderRow)}{baseActions}</div>
    </Disclosure>}
    {opened && renderDialog(opened)}
    {info.dialog}
  </>;
}
