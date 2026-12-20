import { Counter } from "./library/Fields";
import { useState } from "react";
import { editManualPool, manualPools, manualResourceIds, type ManualPool, type SlotCorrections } from "../rules/abilitySlots";
import { slotName } from "../rules/resourcesSlot";
import type { ActCard } from "../rules/acts";
import { ECONOMY_RU } from "../rules/acts";
import type { Character } from "../rules/character";
import type { Sheet } from "../rules/derive";
import type { ActGuidance } from "../rules/manualActs";
import { economyBlocked, spendEconomy, turnMut, turnOf } from "../rules/turn";
import { useStore } from "../state/store";
import { tableActs } from "../table/bridge";
import { ApplyButton } from "./library/Mechanics";
import { Balance, SlotPrice } from "./Cost";

type Props = { card: ActCard; c: Character; sheet: Sheet; guide: ActGuidance };

export function ManualAct({ card, c, sheet, guide }: Props) {
  const { economy, cost } = card;
  const action = !guide.otherReaction && (economy === "action" || economy === "bonus" || economy === "reaction");
  const [spent,setSpent]=useState<SlotCorrections>({});
  const slots = guide.slots ? manualPools(c,sheet,spent,card.key) : [];
  const ids = manualResourceIds(sheet, cost && "res" in cost ? cost.res : undefined, guide.extra);
  const available = sheet.resources.filter(r => ids.has(r.id));
  const why = economyBlocked(turnOf(c), economy);
  const connected = tableActs();
  const edit = (change: (hero: Character) => void) => {
    if (connected !== tableActs()) return;
    useStore.getState().update(c.id, change,card.name);
  };
  const counter = (id: string, label: string, max: number, used: number, set: (x: Character, next: number) => void) => (
    <div key={id} role="group" aria-label={label} data-counter={id} className="row wrap">
      <span className="grow">{label}</span>
      <Counter max={max} value={max - used} suffix={`/${max}`} onChange={left => edit(x => set(x, max - left))} />
    </div>
  );
  const adjust=(slot:ManualPool,left:number)=>{
    if (!connected && useStore.getState().chars[c.id]!==c) return;
    let ok=false;
    edit(x=>{ok=editManualPool(x,sheet,slot,left,spent,card.key);});
    if (ok && slot.created) setSpent(prev=>({...prev,[slot.level]:(prev[slot.level] ?? 0)+slot.left-left}));
  };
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
      {(available.length > 0 || slots.length>0) && <div>Остаток. Меняйте только выбранные ресурсы, по одному за раз.</div>}
      {available.map(r => r.unlimited ? <div key={r.id}>{r.name} · <Balance id={r.id} c={c} sheet={sheet} left={r.max} unlimited/></div> :
        counter(r.id, r.name, r.max, r.used, (x, next) => { if ((x.used[r.id] ?? 0) === r.used) x.used[r.id] = next; }))}
      {slots.map(slot=>{
        const id=slot.source==="pact"?"pact":(slot.created?"created-":"level-")+slot.level;
        return <div key={id} role="group" aria-label={slotName(slot)} data-counter={id} className="row wrap">
          <span className="grow"><SlotPrice mode="cost" slot={slot}/></span>
          <Counter max={slot.max} value={slot.left} suffix={"/"+slot.max} onChange={left=>adjust(slot,left)}/>
        </div>;
      })}
      {slots.some(slot=>slot.created && slot.max>slot.left) && <p className="aa-note">Кнопка «+» вернёт созданные ячейки, потраченные в этой карточке до её закрытия.</p>}
      {(available.length !== ids.size || (guide.slots && !slots.length)) &&
        <div className="act-why">Часть счётчиков отсутствует. Проверьте доступность и отметьте недостающий расход с мастером.</div>}
    </div>
  );
}
