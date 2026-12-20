import { useState } from "react";
import { catalogFor } from "../../data/personal";
import { turnMut, markOnce } from "../../rules/turn";
import { rollDie } from "../../rules/dice";
import { channel } from "../../rules/divineSpells";
import { divineState } from "../../rules/profiles/divineState";
import { useStore } from "../../state/store";
import { Art } from "../Art";
import { ResourcePrice } from "../Resources";
import { commit, reason, Target } from "./divineAction";
import type { AfterRollProps } from "./index";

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
  const cantrip = d && !d.slot && catalogFor(c).spells[d.spellId]?.dmg?.length && !roll.followUp && roll.faces?.length;
  const strike = !!cantrip && has(blessing) && !c.turn?.once?.[blessing] && !roll.applied?.includes("Благословлённые удары");
  if (!guide && !canBreak && !bless && !strike) return null;
  const blocked = reason(c, sheet, "none", { [channel]: 1 });
  return <div className="divine-response">
    {strike && <button className="secondary" onClick={() => {
      if (useStore.getState().lastRoll?.id !== roll.id) return;
      if (commit(c,sheet,"Благословлённые удары","none",{},x=>markOnce(turnMut(x),blessing))) {
        onBonus(rollDie(8),"Благословлённые удары");
      }
    }}><Art art={"feature:"+blessing} size={28}/> Благословлённые удары · +1к8 излучением одной цели</button>}
    {bless && <button className="secondary" onClick={() => onBonus(rollDie(4), "Благословение")}>
      <Art art="spell:bless" size={28}/>Благословение · добавить к4
    </button>}
    {guide && <button className="secondary" disabled={!!blocked} onClick={() => {
      if (useStore.getState().lastRoll?.id !== roll.id) return;
      if (commit(c, sheet, bonus, "none", { [channel]: 1 })) onBonus(10, bonus);
    }}><Art art={"feature:" + guided} size={28} />{bonus} +10
      <ResourcePrice id={channel} c={c} sheet={sheet}/>{blocked && <small>{blocked}</small>}
    </button>}
    {canBreak && d && (attempt?.roll === roll.id ? <p role="status">{attempt.message}</p> : <details>
      <summary>Разрушитель заклинаний · до {levels[d.slot]}</summary>
      <div className="divine-stack">
        <Target text="Заклинание на союзнике" change={set} value={name}/>
        <div className="divine-line">{levels.map((l, n) => <button key={l} aria-pressed={selected === n}
          disabled={n > d.slot} onClick={() => select(n)}>{n ? l : "0"}</button>)}</div>
        <button className="secondary" disabled={selected == null || !name.trim()} onClick={() => {
          if (selected == null || selected > d.slot || !name.trim() || useStore.getState().lastRoll?.id !== roll.id) return;
          const message = "На союзнике прекращено «" + name.trim() + "» · " + (levels[selected] || 0);
          commit(c, sheet, "Разрушитель заклинаний", "none", {}, x => {
            divineState(x).afterRoll = { roll: roll.id, message };
          }, [message]);
        }}>Прекратить одно заклинание</button>
      </div>
    </details>)}
  </div>;
}

import { actsFor } from "../../data/personal";
import { actCards, type ActCard } from "../../rules/acts";
import { ResourceBar } from "../Resources";
import { useActInfo } from "../AbilityInfo";
import { AbilityRow, type Owner } from "./divineAction";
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
  return <section className="divine-group">
    <div className="divine-head"><h2>Божественный канал</h2><ResourceBar c={c} sheet={sheet} id={channel} compact/></div>
    {cards.map(card => <AbilityRow c={c} sheet={sheet} card={card} key={card.id}
      disabled={reason(c, sheet, card.economy, card.key === recovery ? { [channel]:1, [recovery]:1 } : { [channel]:1 })}
      detail={card.key === turn ? "30 фт · МДР против " + card.save?.dc :
        card.key === life ? "До " + (5 * level) + " хитов · 30 фт" :
        card.key === duplicate ? "Концентрация · 1 мин" : card.key === recovery ? "Вернуть ячейку · 1 канал" : card.duration ?? card.range} onOpen={() => set(card)}/>)}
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
    {d?.last && <div className="divine-report" role="status">
      <b>{d.last.name}</b>
      {d.last.lines.map((line, i) => <p key={i}>{line}</p>)}
      <button className="ghost" onClick={() => useStore.getState().update(c.id, x => { delete divineState(x).last; })}>Скрыть результат</button>
    </div>}
  </>;
}
