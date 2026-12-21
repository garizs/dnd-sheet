import { Button } from "../library/Button";
import { useState, type ReactNode } from "react";
import type { Character } from "../../rules/character";
import type { ActCard, Economy } from "../../rules/acts";
import { actArt, cardEntry } from "../../rules/abilityList";
import type { Sheet } from "../../rules/derive";
import { economyReason, spendEconomy, turnMut } from "../../rules/turn";
import { undoChanges } from "../../rules/undo";
import { spendResources, spendResourceSlot, type ResourceSlot } from "../../rules/resources";
import { divineState } from "../../rules/profiles/divineState";
import { useStore } from "../../state/store";
import { channelCards, recovery } from "../../rules/profiles/cleric";
import { channel } from "../../rules/divineSpells";
import { ApplyButton, MechanicCard, type EffectPart, type FactList, type Price } from "../library/Mechanics";
import { AbilityRow } from "../library/AbilityRow";
import { useActInfo } from "../AbilityInfo";
import { displayedPrice, presentEntry, type ProfileActionProps } from "../abilityProfiles";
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
export const reason = (c: Character, s: Sheet, economy: Economy, prices: Record<string, number> = {}, resetInHeader?: string) => {
  const low = Object.entries(prices).flatMap(([id, n]) => {
    const r = s.resources.find(item => item.id === id);
    if (!r) return ["Недоступно"];
    if (r.unlimited || r.max - r.used >= n) return [];
    const shortage = n > 1 ? "Нужно " + n : "Нет зарядов";
    return [id === resetInHeader ? shortage : shortage + " · " + (r.reset === "short" ? "После короткого отдыха" : "После продолжительного отдыха")];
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
export function ActionModal({ c, sheet, card, onClose, onInfo, children, blocked, onAccept, button, name, bare, status, price, effects, detail, actionLabel, art }: ProfileActionProps & {
  blocked?: string | null; children: ReactNode; onAccept: () => void; button: string; name?: string; bare?: boolean; status?: ReactNode;
  price?:Price|null; effects?:EffectPart[]; detail?:FactList; actionLabel?:string; art?:string;
}) {
  const cost = price === undefined ? cardPrice(c, sheet, card) : price;
  return <MechanicCard kind="ability" mode={blocked ? "blocked" : "apply"} open title={name || title(card)} art={bare ? undefined : art ?? actArt(card,c,sheet)}
    effects={effects} detail={detail} onClose={onClose} className="divine-modal"
    footer={<div className="vital-stack">
      {status && <strong>{status}</strong>}
      <ApplyButton reason={blocked} disabled={!!blocked} onClick={onAccept} price={cost ?? undefined} aria-label={actionLabel ?? button}>{button}</ApplyButton>
    </div>}>
    <div className="divine-stack"><Button variant="ghost" className="divine-info" onClick={() => onInfo(card)}>Описание умения</Button>
      {children}
    </div>
  </MechanicCard>;
}
export function DivineAction({ card, c, sheet, detail, disabled, onOpen, name, price, effects, compact, resetInHeader }: Owner & {
  card: ActCard; detail?: FactList; disabled?: string | null; onOpen: () => void; name?: string; price?: Price | null; effects?:EffectPart[];
  compact?:boolean; resetInHeader?:string;
}) {
  const { showInfo, dialog } = useActInfo(c, sheet);
  const [showBlocked, set] = useState(false);
  const info = () => disabled ? set(true) : showInfo(card);
  const cost = price === undefined ? displayedPrice(card,c,sheet) ?? cardPrice(c,sheet,card) : price;
  const entry = presentEntry(cardEntry(c,sheet,[card],card.source),c,sheet);
  const summary = resetInHeader ? reason(c, sheet, card.economy, channelCost(card.key), resetInHeader) : disabled;
  const row = {...entry,title:name || title(card),detail:detail ?? entry.detail,effects:effects ?? entry.effects,reason:summary};
  return <>
    <AbilityRow view="combat" placement={compact ? "status" : "group"}
      offer={{card,row,reason:disabled,price:cost ?? undefined}} onUse={onOpen} onInfo={info}/>
    {showBlocked && <MechanicCard kind="ability" mode="blocked" open title={row.title} art={row.art}
      reason={disabled} price={cost} effects={row.effects} detail={row.detail} onClose={() => set(false)}>
      <p>{card.summary}</p>
      <Button variant="secondary" onClick={() => showInfo(card)}>Полное описание</Button>
    </MechanicCard>}
    {dialog}
  </>;
}
