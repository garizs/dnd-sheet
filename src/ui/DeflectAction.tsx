import { SystemMessage } from "./library/Notice";
import { CheckboxField, NumericField } from "./library/Fields";
import { Button } from "./library/Button";
import { useState } from "react";
import { deflectResult, applyProtectiveField } from "../rules/abilityUse";
import { actArt, actEffects } from "../rules/abilityList";
import type { ActCard } from "../rules/acts";
import type { Sheet } from "../rules/derive";
import type { Character } from "../rules/character";
import { rollExpr } from "../rules/dice";
import { currentActor, tableActs } from "../table/bridge";
import { useStore } from "../state/store";
import { abilityPrice, abilityReason } from "./AbilityInfo";
import { applyCard } from "./Acts";
import { ApplyButton, EffectsPreview, Facts, MechanicCard, MechanicRow } from "./library/Mechanics";
import { rollCheck, rollDamage } from "./roll";
import { requestDamageEditor } from "./Vitals";

type Props = { c:Character; sheet:Sheet; cards:ActCard[]; onClose:()=>void; onInfo:(card:ActCard)=>void };
type Reduction = { value:number; face?:number; remaining:number; canCatch:boolean };

export function DeflectAction({c,sheet,cards,onClose,onInfo}:Props) {
  const [amount,setAmount] = useState("");
  const [entered,setEntered] = useState("");
  const [result,setResult] = useState<Reduction>();
  const [caught,setCaught] = useState(false);
  const [ally,setAlly] = useState(false);
  const [card,back] = cards;
  const field = card.id === "psi-warrior-psionic-power#0";
  const sides = card.dice?.expr.dice[0]?.d;
  const incoming = Number(amount);
  const face = Number(entered);
  const valid = /^\d+$/.test(amount) && Number.isSafeInteger(incoming) && incoming > 0 &&
    (!field || (Number.isInteger(face) && face > 0 && face <= (sides ?? 0)));
  const why = abilityReason(card,c,sheet);
  function react() {
    if (result || !valid || why || tableActs()) return;
    if (field) {
      let remaining: number | null = null;
      useStore.getState().update(c.id,x => {
        remaining = applyProtectiveField(x,sheet,incoming,face);
      }, card.name);
      if (remaining !== null) setResult({ remaining, value: Math.max(1, face + sheet.mods.int), face, canCatch:false });
      return;
    }
    applyCard(c,sheet,card,undefined,{quiet:true, insteadOfRoll: () => {
      const roll = card.dice && rollExpr(card.dice.expr);
      const value = roll?.total ?? Number(card.stats[0].value);
      const reduced = deflectResult(incoming,value);
      setResult({value,face:roll?.terms[0]?.rolls[0], ...reduced});
    }});
  }
  const backReason = back && abilityReason(back,c,sheet);
  const returnShot = () => {
    if (!result?.canCatch || !caught || !back || backReason || tableActs()) return;
    const strike = sheet.attacks.find(a => a.uid === "unarmed");
    if (!strike || !currentActor(c)) return;
    if (!applyCard(c,sheet,back)) return;
    onClose();
    rollCheck(back.name,strike.toHit,{art:actArt(back,c,sheet), note:"Бросок в рамках той же реакции · 20/60 фт",
      onHit:{label:"Урон снарядом",run:crit => { rollDamage("Пойманный снаряд",strike.damage,{crit,effectKind:"damage",art:actArt(back,c,sheet)}); }}});
  };
  return <MechanicCard open kind="ability" mode={result?"result":why?"blocked":"apply"}
    reason={result ? null : why} effects={result ? undefined : actEffects(card)} price={result ? undefined : abilityPrice(card,c,sheet)} onClose={onClose} art={actArt(card,c,sheet)} title={card.name} subtitle="Реакция"
    footer={!result ? <ApplyButton  disabled={!valid || !!why} onClick={react}>
      {field ? "Подтвердить снижение" : back ? "Отразить снаряд" : "Снизить урон"}
    </ApplyButton> : result.remaining && !ally ? <ApplyButton  onClick={() => {
      onClose();
      requestDamageEditor(c.id,result.remaining);
    }}>К хитам · −{result.remaining}</ApplyButton> : <ApplyButton intent="secondary" onClick={onClose}>Готово</ApplyButton>}>
    <div className="aa-form">
      <div className="aa-line"><span>{field ? "Бросок вручную с мастером" : "Снижение"}{!card.dice && <EffectsPreview parts={[{formula:card.stats[0]?.value,kind:"other"}]}/>} </span>
        <Button variant="ghost" className="small" onClick={() => onInfo(card)}>Правило</Button></div>
      {!result ? <>
        <span>{card.when}</span>
        <label>Входящий урон
          <NumericField inputMode="numeric" value={amount} onValueChange={setAmount} placeholder="0"/>
        </label>
        {field && <>
          <label>Грань к{String(sides)}
            <NumericField inputMode="numeric" value={entered} onValueChange={setEntered}/>
          </label>
          <label><CheckboxField checked={ally} onCheckedChange={setAlly}/>Пострадал видимый союзник в пределах 30 фт</label>
        </>}
      </> : <>
        <SystemMessage className="aa-result" role="status">
          <strong>{result.remaining}</strong><div><b>Осталось урона</b><span>{incoming} − {result.value}, минимум 0</span></div>
        </SystemMessage>
        <EffectsPreview mode="result" parts={[{kind:"other",formula:result.face ? "к" + sides + " (" + result.face + ") + " + (card.dice?.expr.flat ?? 0) + " = " + result.value : String(result.value),label:"Снижение"}]}/>
        <Facts items={{kind:"price",price:{kind:"reaction",text:"Реакция потрачена"}}}/>
        {back && result.canCatch && <>
          <label><CheckboxField checked={caught} onCheckedChange={setCaught}/>
            Поймал свободной рукой. Снаряд помещается в ладони.</label>
          <MechanicRow kind="ability" art={actArt(back,c,sheet)} title="Бросить обратно" detail={["Та же реакция",back.range && {kind:"range",text:back.range}]}
            price={abilityPrice(back,c,sheet)} muted={!caught || !!backReason}
            onTap={!caught || backReason ? () => onInfo(back) : returnShot} onInfo={() => onInfo(back)}/>
          {backReason && <span className="aa-reason">{backReason}</span>}
        </>}
      </>}
    </div>
  </MechanicCard>;
}
