import type { ActCard } from "../rules/acts";
import { ECONOMY_RU } from "../rules/acts";
import type { Character } from "../rules/character";
import type { Sheet } from "../rules/derive";
import type { ActGuidance } from "../rules/manualActs";
import { economyBlocked, spendEconomy, turnMut, turnOf } from "../rules/turn";
import { useStore } from "../state/store";
import { tableActs } from "../table/bridge";
import { Counter } from "./common";
import { ApplyButton } from "./library/Mechanics";
import { Balance, SlotPrice } from "./Cost";

type Props = { card: ActCard; c: Character; sheet: Sheet; guide: ActGuidance };

// Each edit is exactly one ordinary counter operation. The store either
// applies it to the offline hero or sends it through the bound session.
// Keep the two paths identical for ordinary slots and pact magic.
export function ManualAct({ card, c, sheet, guide }: Props) {
  const { economy, cost } = card;
  const action = !guide.otherReaction && (economy === "action" || economy === "bonus" || economy === "reaction");
  const slots = guide.slots && (sheet.pact || sheet.slots.some(Boolean));
  const ids = new Set([cost && "res" in cost ? cost.res : undefined, guide.extra].filter((id): id is string => !!id));
  const available = sheet.resources.filter(r => ids.has(r.id));
  const why = economyBlocked(turnOf(c), economy);
  const connected = tableActs();
  const edit = (change: (hero: Character) => void) => {
    if (connected !== tableActs()) return;
    useStore.getState().update(c.id, change);
  };
  const counter = (id: string, label: string, max: number, used: number, set: (x: Character, next: number) => void) => (
    <div key={id} role="group" aria-label={label} data-counter={id} className="row wrap">
      <span className="grow">{id === "pact" && sheet.pact ?
        <SlotPrice mode="stock" slot={{source:"pact",level:sheet.pact.level,left:max-used,max}}/> :
        id.startsWith("level-") ? <SlotPrice mode="stock" slot={{source:"spell",level:Number(id.slice(6)),left:max-used,max}}/> : label}</span>
      <Counter max={max} value={max - used} suffix={`/${max}`} onChange={left => edit(x => set(x, max - left))} />
    </div>
  );
  return (
    <div className="info-box" data-testid="manual-act">
      <strong>Вручную с мастером</strong>
      <div>Согласуйте условия, броски и результат. {guide.mode === "choice" ? "При ручном учёте пропустите базовую кнопку." : "Карточка сама ничего не списывает."}</div>
      {action && (connected ? (
        <div>Отметьте «{ECONOMY_RU[economy]}» в разделе «Действия в бою».</div>
      ) : (
        <ApplyButton intent="secondary" price={why?undefined:{kind:economy,text:""}} disabled={!!why} onClick={() => edit(x => {
          if (!tableActs() && !economyBlocked(turnOf(x), economy)) spendEconomy(turnMut(x), economy, card.name);
        })}>{why ?? `Отметить только ${economy === "bonus" ? "бонусное действие" : ECONOMY_RU[economy].toLowerCase()}`}</ApplyButton>
      ))}
      {(available.length > 0 || slots) && <div>Остаток. Меняйте только выбранные ресурсы, по одному за раз.</div>}
      {available.map(r => r.unlimited ? <div key={r.id}>{r.name} · <Balance id={r.id} left={r.max} unlimited/></div> :
        counter(r.id, r.name, r.max, r.used, (x, next) => { if ((x.used[r.id] ?? 0) === r.used) x.used[r.id] = next; }))}
      {slots && sheet.slots.map((max, i) => max > 0 &&
        counter(`level-${i + 1}`, `Ячейки · уровень ${i + 1}`, max, c.slotsUsed[i] ?? 0, (x, next) => {
          if (x.slotsUsed[i] === c.slotsUsed[i]) x.slotsUsed[i] = next;
        }))}
      {slots && sheet.pact && counter("pact", `Договор · уровень ${sheet.pact.level}`, sheet.pact.count, c.pactUsed,
        (x, next) => { if (x.pactUsed === c.pactUsed) x.pactUsed = next; })}
      {(available.length !== ids.size || (guide.slots && !slots)) &&
        <div className="act-why">Часть счётчиков отсутствует. Проверьте доступность и отметьте недостающий расход с мастером.</div>}
    </div>
  );
}
