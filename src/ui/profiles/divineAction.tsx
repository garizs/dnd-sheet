import { useState, type ReactNode } from "react";
import type { Character } from "../../rules/character";
import type { ActCard, Economy } from "../../rules/acts";
import { actArt } from "../../rules/abilityList";
import type { Sheet } from "../../rules/derive";
import { economyReason, spendEconomy, turnMut } from "../../rules/turn";
import { undoChanges } from "../../rules/undo";
import { spendResources, spendResourceSlot, type ResourceSlot } from "../../rules/resources";
import { divineState } from "../../rules/profiles/divineState";
import { useStore } from "../../state/store";
import { channelCards, recovery } from "../../rules/profiles/cleric";
import { channel } from "../../rules/divineSpells";
import { ApplyButton, MechanicCard, MechanicRow, type EffectPart, type FactList, type Price } from "../library/Mechanics";
import { useActInfo } from "../AbilityInfo";
import type { ProfileActionProps } from "../abilityProfiles";
import "./divine.css";

export type Owner = { c: Character; sheet: Sheet };
/** Both the action group and the opened card use the same resource owners. */
export function channelCost(key: string): Record<string, number> {
  return key === recovery ? { [channel]:1, [recovery]:1 } : { [channel]:1 };
}
export function actionPrice(c: Character, sheet: Sheet, economy: Economy, costs: Record<string,number>): Price | null {
  const prices: Price[] = [];
  if (economy === "action" || economy === "reaction" || economy === "bonus") prices.push({kind:economy,text:""});
  for (const [id,n] of Object.entries(costs)) if (n > 0) prices.push({kind:"resource",id,n,c,sheet});
  return prices.length > 1 ? {kind:"all",prices} : prices[0] ?? null;
}
export function cardPrice(c: Character, sheet: Sheet, card: ActCard) {
  const cost = card.cost && "res" in card.cost ? card.cost : undefined;
  return actionPrice(c,sheet,card.economy,channelCards.includes(card.key) ? channelCost(card.key) : cost ? {[cost.res]:cost.n} : {});
}
export const title = (card: ActCard) => card.name.replace(/^Божественный канал:\s*/i, "");
export const reason = (c: Character, s: Sheet, economy: Economy, prices: Record<string, number> = {}) => {
  const low = Object.entries(prices).flatMap(([id, n]) => {
    const r = s.resources.find(item => item.id === id);
    return r?.unlimited || (r && r.max - r.used >= n) ? [] : [r ? (n > 1 ? "Нужно " + n : "Нет зарядов") + " · " + (r.reset === "short" ? "После короткого отдыха" : "После продолжительного отдыха") : "Недоступно"];
  });
  return [economyReason(c, economy), ...low].filter(Boolean).join(" · ") || null;
};
export function commit(c: Character, sheet: Sheet, label: string, economy: Economy, costs: Record<string, number>,
  apply?: (x: Character) => void, report?: string[], slot?:ResourceSlot) {
  const state = useStore.getState();
  if (state.chars[c.id] !== c || state.currentId !== c.id || reason(c, sheet, economy, costs)) return false;
  const x = structuredClone(c);
  if (slot && !spendResourceSlot(x, sheet, slot)) return false;
  if (Object.keys(costs).length && !spendResources(x, sheet, costs)) return false;
  if (economy !== "none" && economy !== "passive") spendEconomy(turnMut(x), economy, label);
  apply?.(x);
  if (report?.length) divineState(x).last = { name: label, lines: report };
  state.update(c.id, draft => Object.assign(draft, x), label);
  if (economy !== "none" && costs["channel-divinity"] > 0) {
    const after = useStore.getState().chars[c.id];
    state.notify({ text: label, action: { label: "Отменить",
      run: () => state.update(c.id, draft => undoChanges(draft,c,after), "Отмена · " + label) } });
  }
  return true;
}
export function report(c: Character, name: string, ...lines: string[]) {
  useStore.getState().update(c.id, x => { divineState(x).last = { name, lines }; }, name);
}
export function ActionModal({ c, sheet, card, onClose, onInfo, children, blocked, onAccept, button, name, bare, status, price, effects, detail, actionLabel }: ProfileActionProps & {
  blocked?: string | null; children: ReactNode; onAccept: () => void; button: string; name?: string; bare?: boolean; status?: ReactNode;
  price?:Price|null; effects?:EffectPart[]; detail?:FactList; actionLabel?:string;
}) {
  const cost = price === undefined ? cardPrice(c, sheet, card) : price;
  return <MechanicCard kind="ability" mode={blocked ? "blocked" : "apply"} open title={name || title(card)} art={bare ? undefined : actArt(card,c,sheet)}
    effects={effects} detail={detail} onClose={onClose} className="divine-modal"
    footer={<div className="vital-stack">
      {status && <strong>{status}</strong>}
      <ApplyButton reason={blocked} disabled={!!blocked} onClick={onAccept} price={cost ?? undefined} aria-label={actionLabel ?? button}>{button}</ApplyButton>
    </div>}>
    <div className="divine-stack"><button className="ghost divine-info" onClick={() => onInfo(card)}>Описание умения</button>
      {children}
    </div>
  </MechanicCard>;
}
export function AbilityRow({ card, c, sheet, detail, disabled, onOpen, name, price, effects, compact }: Owner & {
  card: ActCard; detail?: FactList; disabled?: string | null; onOpen: () => void; name?: string; price?: Price | null; effects?:EffectPart[];
  compact?:boolean;
}) {
  const { showInfo, dialog } = useActInfo(c, sheet);
  const [showBlocked, set] = useState(false);
  const info = () => disabled ? set(true) : showInfo(card);
  const cost = price === undefined ? cardPrice(c,sheet,card) : price;
  return <div data-act={card.key} className={compact ? undefined : "game-group"}>
    <MechanicRow kind="ability" placement={compact ? "status" : undefined} size={compact?34:undefined}
      title={name || title(card)} detail={detail}
      reason={disabled} effects={effects} art={actArt(card,c,sheet)} price={cost} onTap={onOpen} onInfo={info}/>
    {showBlocked && <MechanicCard kind="ability" mode="blocked" open title={name || title(card)} art={actArt(card,c,sheet)}
      reason={disabled} price={cost} effects={effects} detail={detail} onClose={() => set(false)}>
      <p>{card.summary}</p>
      <button className="secondary" onClick={() => showInfo(card)}>Полное описание</button>
    </MechanicCard>}
    {dialog}
  </div>;
}
export function Target({ text, value, change }: { text: string; value: string; change: (v: string) => void }) {
  return <label className="divine-target">{text}<input value={value} maxLength={60} onChange={e => change(e.target.value)}/></label>;
}
export function Confirm({ checked, toggle, children }: { checked: boolean; toggle: (v: boolean) => void; children: ReactNode }) {
  return <label className="vital-check"><input type="checkbox" checked={checked} onChange={e => toggle(e.target.checked)} />{children}</label>;
}
