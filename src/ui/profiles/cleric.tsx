import { TextField } from "../library/Fields";
import { SystemMessage } from "../library/Notice";
import { Disclosure, DisclosureSummary } from "../library/Disclosure";
import { Button } from "../library/Button";
import { useState } from "react";
import { catalogFor } from "../../data/personal";
import { turnMut, markOnce } from "../../rules/turn";
import { rollDie } from "../../rules/dice";
import { channel } from "../../rules/divineSpells";
import { divineState } from "../../rules/profiles/divineState";
import { useStore } from "../../state/store";
import { ApplyButton, Facts, MechanicRow } from "../library/Mechanics";
import { commit, reason } from "./divineAction";
import type { AfterRollProps } from "./index";
import { DivineDie } from "./DivineDie";
import { spellDieEffect } from "./divineRoll";

import { breaker, channelCards, clericLevel, duplicate, guided, life, recovery, turn } from "../../rules/profiles/cleric";
const levels = ["—","I","II","III","IV","V","VI","VII","VIII","IX"];
export function AfterRoll({ c, sheet, roll, onBonus }: AfterRollProps) {
  const [name, set] = useState("");
  const [selected, select] = useState<number>();
  const d = roll.spellAfter;
  const has = (key: string) => sheet.features.some(f => f.feature.id === key);
  const bonus = "Направленный удар";
  const guide = has(guided) && !!roll.followUp && !roll.applied?.includes(bonus);
  const attempt = c.profiles?.divine?.afterRoll;
  const canBreak = has(breaker) && d && d.slot > 0 && d.target === "other" && !!catalogFor(c).spells[d.spellId]?.heal;
  const bless = roll.blessed && (roll.contextKind === "attack" || roll.contextKind === "save") && !roll.applied?.includes("Благословение");
  const blessing = "blessed-strikes";
  const effect = spellDieEffect(roll);
  const cantrip = d && !d.slot && (effect === "damage" || effect === "fire");
  const strike = !!cantrip && has(blessing) && !c.turn?.once?.[blessing] && !roll.applied?.includes("Благословлённые удары");
  if (!guide && !canBreak && !bless && !strike) return null;
  const blocked = reason(c, sheet, "none", { [channel]: 1 });
  return <div className="divine-response">
    {strike && <DivineDie key={roll.id} roll={roll} type="radiant" title="Благословлённые удары" art={"feature:"+blessing}
      label="Благословлённые удары · +1к8 излучением одной цели"
      beforeApply={() => commit(c,sheet,"Благословлённые удары","none",{},x=>markOnce(turnMut(x),blessing))}/>}
    {bless && <MechanicRow kind="spell" title="Благословение" art="spell:bless" label="Благословение · добавить к4"
      detail={{kind:"die",die:4,text:"добавить к4"}} onTap={() => onBonus(rollDie(4), "Благословение")}/>}
    {guide && <MechanicRow kind="ability" art={"feature:"+guided} title={bonus} label={bonus+" +10"} detail="+10 к атаке"
      price={{kind:"resource",id:channel,c,sheet}} reason={blocked} onTap={() => {
      if (useStore.getState().lastRoll?.id !== roll.id) return;
      if (commit(c, sheet, bonus, "none", { [channel]: 1 })) onBonus(10, bonus);
    }}/>}
    {canBreak && d && (attempt?.roll === roll.id ? <SystemMessage as="p" role="status">{attempt.message}</SystemMessage> : <Disclosure>
      <DisclosureSummary>Разрушитель заклинаний · до {levels[d.slot]}</DisclosureSummary>
      <div className="divine-stack">
        <TextField labelClassName="divine-target" maxLength={60} label="Заклинание на союзнике" onValueChange={set} value={name}/>
        <div className="divine-levels">{levels.map((l, n) => <Button key={l} pressed={selected === n}
          disabled={n > d.slot} onClick={() => select(n)}>{n ? l : "0"}</Button>)}</div>
        <ApplyButton intent="secondary" disabled={selected == null || !name.trim()} onClick={() => {
          if (selected == null || selected > d.slot || !name.trim() || useStore.getState().lastRoll?.id !== roll.id) return;
          const message = "На союзнике прекращено «" + name.trim() + "» · " + (levels[selected] || 0);
          commit(c, sheet, "Разрушитель заклинаний", "none", {}, x => {
            divineState(x).afterRoll = { roll: roll.id, message };
          }, [message]);
        }}>Прекратить одно заклинание</ApplyButton>
      </div>
    </Disclosure>)}
  </div>;
}

import { actsFor } from "../../data/personal";
import { actCards, type ActCard } from "../../rules/acts";
import { ResourceBar } from "../Resources";
import { useActInfo } from "../AbilityInfo";
import { DivineAction, channelCost, type Owner } from "./divineAction";
import { CircleStatus } from "./circles";
import { DruidGroup } from "./druid";
import { ClericStatus } from "./clericStatus";
import { ClericAction } from "./clericActions";

function ClericGroup({ c, sheet }: Owner) {
  const [chosen, set] = useState<ActCard>();
  const { showInfo, dialog } = useActInfo(c, sheet);
  const level = clericLevel(c);
  if (level < 2) return null;
  const cards = actCards(c, sheet, actsFor(c))
    .filter(card => channelCards.includes(card.key) && card.id.endsWith("#0"))
    .sort((a,b) => channelCards.indexOf(a.key) - channelCards.indexOf(b.key));
  if (!cards.length) return null;
  const pool = sheet.resources.find(r => r.id === channel);
  const empty = !!pool && !pool.unlimited && pool.used >= pool.max;
  return <section className="divine-group">
    <div className="divine-head">
      <div><h2>Божественный канал</h2>{empty && <Facts items={{kind:"reason",text:"После короткого отдыха"}}/>}</div>
      <ResourceBar c={c} sheet={sheet} id={channel} compact hideName/>
    </div>
    {cards.map(card => <DivineAction c={c} sheet={sheet} card={card} key={card.id}
      disabled={reason(c, sheet, card.economy, channelCost(card.key))} resetInHeader={empty ? channel : undefined}
      detail={card.key === turn ? [{kind:"range",text:"30 фт"},card.save && {kind:"save",ability:"МДР",dc:card.save.dc}] :
        card.key === life ? ["До " + (5 * level) + " хитов",{kind:"range",text:"30 фт"}] :
        card.key === duplicate ? {kind:"concentration",text:"1 мин"} : card.key === recovery ? "Вернуть ячейку" : card.duration ?? card.range} onOpen={() => set(card)}/>)}
    {chosen && <ClericAction c={c} sheet={sheet} card={chosen} onClose={() => set(undefined)} onInfo={showInfo}/>}
    {dialog}
  </section>;
}
export function DivineGroups({ c, sheet }: Owner) {
  const d = c.profiles?.divine;
  if (!c.classes.some(k => k.classId === "cleric" || k.classId === "druid")) return null;
  return <>
    <DruidGroup c={c} sheet={sheet}/>
    <ClericGroup c={c} sheet={sheet}/>
    <ClericStatus c={c} sheet={sheet}/>
    <CircleStatus c={c} sheet={sheet}/>
    {d?.last && <SystemMessage className="divine-report" role="status">
      <b>{d.last.name}</b>
      {d.last.lines.map((line, i) => <p key={i}>{line}</p>)}
      <Button variant="ghost" onClick={() => useStore.getState().update(c.id, x => { delete divineState(x).last; })}>Скрыть результат</Button>
    </SystemMessage>}
  </>;
}
