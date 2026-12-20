import { SystemMessage } from "./library/Notice";
import { NumericField } from "./library/Fields";
import { useState } from "react";
import { actsFor } from "../data/personal";
import { actCards, type ActCard } from "../rules/acts";
import { actArt, actEffects } from "../rules/abilityList";
import { canTryKnack, focusAim, usePoints } from "../rules/abilityUse";
import type { Character } from "../rules/character";
import type { Sheet } from "../rules/derive";
import { BLADE, SECOND, has } from "../rules/rogueActs";
import { rollExpr } from "../rules/dice";
import { useStore } from "../state/store";
import { tableActs } from "../table/bridge";
import { abilityProfiles } from "./abilityProfiles";
import { ApplyButton, EffectsPreview, Facts, MechanicRow } from "./library/Mechanics";
import { useActInfo } from "./AbilityInfo";
import { AllyInspiration } from "./Resources";

export type AfterRollProps = {
  dc?:number;
  purpose?: "concentration"|"initiative"|"death";
  ability?: import("../rules/types").Ability; face?:number; attackId?:string;
  c: Character; sheet: Sheet; kind: "check" | "attack" | "save"; skillId?: string; total: number;
  onBonus: (value: number, source: string, intent?: "apply" | "undo") => void; applied?: string[];
};

export function AfterRollAbilities(props: AfterRollProps) {
  const { c, sheet, kind, skillId, total, onBonus } = props;
  if (tableActs()) return null;
  const focus = kind === "attack" && props.face!==1 && sheet.features.some(f => f.feature.id === "focused-aim");
  const knack = kind === "check" && canTryKnack(sheet,skillId);
  const homing = kind==="attack" && props.face!==1 && [BLADE,SECOND].includes(props.attackId ?? "") && has(sheet,"soulknife-soul-blades");
  const offers = [focus && "focused-aim#0",knack && "soulknife-psionic-power#1",homing && "soulknife-soul-blades#0"];
  const cards = offers.some(Boolean) ? actCards(c,sheet,actsFor(c)).filter(k => offers.includes(k.id)) : [];
  return <>
    {abilityProfiles().map(({AfterRoll,classId},i)=>AfterRoll && classId && c.classes.some(e=>e.classId===classId) ? <AfterRoll key={i} {...props}/> : null)}
    {cards.map(card=><AfterFailure {...props} key={card.id} card={card}/>)}
    {c.resourceEffects?.ally && <AllyInspiration c={c} kind={kind} total={total} applied={props.applied} onBonus={onBonus}/>}
  </>;
}

function AfterFailure({ c, sheet, total, applied, onBonus, card }: AfterRollProps & {card: ActCard}) {
  const info = useActInfo(c,sheet);
  const [expanded, setExpanded] = useState(false);
  const [count, setCount] = useState(1);
  const [face, setFace] = useState<number>();
  const physical=useStore(s=>s.physicalDice);
  const [input,setInput]=useState("");
  const sides=card.dice?.expr.dice[0]?.d ?? 0;
  const valid=/^\d{1,2}$/.test(input) && Number(input)>0 && Number(input)<=sides;
  const [message, setMessage] = useState("");
  const [paid, setPaid] = useState<{ before:number; amount: number; bonus: number }>();
  if (!card.cost || !("res" in card.cost)) return null;
  const {res, left} = card.cost;
  const focus = card.key === "focused-aim";
  const homing=card.key==="soulknife-soul-blades";
  const spent = !!paid || !!applied?.includes(card.name);
  const apply = (success: boolean) => {
    if (spent || tableActs() || (!focus && !face)) return;
    const amount = focus ? count : success ? 1 : 0;
    const before = c.used[res] ?? 0;
    let bonus = amount === 0 ? face : 0;
    if (amount) useStore.getState().update(c.id, x => {
      if ((x.used[res] ?? 0) !== before) return;
      if (focus) bonus = focusAim(x,sheet,amount);
      else if (usePoints(x,sheet,res,1)) bonus = face;
    }, card.name);
    if (!bonus) return setMessage("Запас изменился. Проверьте остаток.");
    setPaid({before, amount, bonus});
    setExpanded(false);
    setMessage(focus ? "Уточните исход атаки с мастером." : success ? "Успех. Потрачена одна кость." : "Провал. Кость сохранена.");
    onBonus(bonus,card.name);
  };
  const undo = () => {
    if (!paid || tableActs()) return;
    let reverted = paid.amount === 0;
    if (paid.amount) useStore.getState().update(c.id, x => {
      if (x.used[res] !== paid.before + paid.amount) return;
      x.used[res] = paid.before;
      reverted = true;
    }, "Отмена · " + card.name);
    if (!reverted) return setMessage("После применения запас изменился. Сверьте историю расходов.");
    onBonus(paid.bonus,card.name,"undo");
    setPaid(undefined);
    setExpanded(true);
    setMessage("");
  };
  const reveal = () => {
    if (spent || left === 0) return info.showInfo(card);
    setExpanded(!expanded);
  };
  return <div className="aa-follow">
    <MechanicRow kind="ability" art={actArt(card,c,sheet)} title={card.name} size={34}
      detail={spent ? message || "Уже учтено" : focus ? "После промаха · +2 за каждую ци" : homing ? "После промаха · кость только при попадании" : "После провала · кость только при успехе"}
      effects={focus ? undefined : actEffects(card)}
      price={focus ? {kind:"resource",id:res,n:paid?.amount || count,c,sheet} : undefined}
      muted={!spent && !left} onTap={reveal} onInfo={() => info.showInfo(card)}/>
    {!spent && expanded && (focus ? <>
      <div className="aa-line" role="group" aria-label="Сколько ци потратить">
        {[1,2,3].map(n => <ApplyButton key={n} intent="secondary" aria-pressed={n === count} disabled={n > left} onClick={() => setCount(n)} aria-label={n+" ци"}><Facts items={{kind:"price",price:{kind:"resource",id:res,n,c,sheet}}}/></ApplyButton>)}
      </div>
      <EffectsPreview mode="result" parts={[{formula:total+" + "+count*2+" = "+(total+count*2)}]}/>
      <ApplyButton  disabled={count > left} aria-label={"Отметить расход · "+count+" ци"} price={{kind:"resource",id:res,n:count,c,sheet}} onClick={() => apply(true)}>Отметить расход</ApplyButton>
    </> : face === undefined && physical ? <>
      <label className="aa-inline">Грань к{sides}<NumericField inputMode="numeric" value={input} onChange={e=>setInput(e.currentTarget.value)}/></label>
      <ApplyButton  disabled={!valid || !left} onClick={()=>setFace(Number(input))}>Учесть грань</ApplyButton>
    </> : face === undefined ? <ApplyButton  disabled={!left} onClick={() => {
      if (card.dice && !tableActs()) setFace(rollExpr(card.dice.expr).total);
    }}>{homing ? "Промах" : "Проверка провалена"} · бросить <Facts items={{kind:"die",die:sides,text:card.dice?.text}}/></ApplyButton> : <>
      <EffectsPreview mode="result" parts={[{formula:total+" + "+face+" = "+(total+face)}]}/>
      <div>{homing ? "Атака попала?" : "Проверка стала успешной?"}</div>
      <div className="aa-line">
        <ApplyButton intent="secondary" onClick={() => apply(false)}>Нет · без траты</ApplyButton>
        <ApplyButton  aria-label="Да · −1 кость" price={{kind:"resource",id:res,c,sheet}} onClick={() => apply(true)}>Да · −1 кость</ApplyButton>
      </div>
    </>)}
    {!spent && message && <SystemMessage role="status">{message}</SystemMessage>}
    {paid && <ApplyButton intent="secondary" onClick={undo}>Отменить добавление</ApplyButton>}
    {info.dialog}
  </div>;
}
