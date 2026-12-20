import { useState, type ReactNode } from "react";
import type { Character } from "../../rules/character";
import type { ActCard, Economy } from "../../rules/acts";
import type { Sheet } from "../../rules/derive";
import { economyReason, spendEconomy, turnMut } from "../../rules/turn";
import { undoChanges } from "../../rules/undo";
import { spendResources } from "../../rules/resources";
import { divineState } from "../../rules/profiles/divineState";
import { useStore } from "../../state/store";
import { GameRow } from "../GameRow";
import { ResourcePrice } from "../Resources";
import { Sheet as Modal } from "../common";
import { useActInfo } from "../AbilityInfo";
import type { ProfileActionProps } from "../abilityProfiles";
import "./divine.css";

export type Owner = { c: Character; sheet: Sheet };
export const glyph = { action: "●", bonus: "▲", reaction: "◆", none: "", free: "", passive: "" };
export const title = (card: ActCard) => card.name.replace(/^Божественный канал:\s*/i, "");
export const reason = (c: Character, s: Sheet, economy: Economy, prices: Record<string, number> = {}) => {
  const low = Object.entries(prices).flatMap(([id, n]) => {
    const r = s.resources.find(item => item.id === id);
    return r?.unlimited || (r && r.max - r.used >= n) ? [] : [r ? (n > 1 ? "Нужно " + n : "Нет зарядов") + " · " + (r.reset === "short" ? "После короткого отдыха" : "После продолжительного отдыха") : "Недоступно"];
  });
  return [economyReason(c, economy), ...low].filter(Boolean).join(" · ") || null;
};
export function commit(c: Character, sheet: Sheet, label: string, economy: Economy, costs: Record<string, number>,
  apply?: (x: Character) => void, report?: string[]) {
  const state = useStore.getState();
  if (state.chars[c.id] !== c || state.currentId !== c.id || reason(c, sheet, economy, costs)) return false;
  const x = structuredClone(c);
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
export function ActionModal({ card, onClose, onInfo, children, blocked, onAccept, button, name, bare, status }: Pick<ProfileActionProps, "card" | "onClose" | "onInfo"> & {
  blocked?: string | null; children: ReactNode; onAccept: () => void; button: ReactNode; name?: string; bare?: boolean; status?: ReactNode;
}) {
  return <Modal open title={name || title(card)} art={bare ? undefined : "feature:" + card.key} onClose={onClose} className="divine-modal"
    footer={<div className="vital-stack">
      {status && <strong>{status}</strong>}
      {blocked && <small role="alert">{blocked}</small>}
      <button className="primary" disabled={!!blocked} onClick={onAccept}>{button}</button>
    </div>}>
    <div className="divine-stack"><button className="ghost divine-info" onClick={() => onInfo(card)}>Описание умения</button>
      {children}
    </div>
  </Modal>;
}
export function AbilityRow({ card, c, sheet, detail, disabled, onOpen, name, price }: Owner & {
  card: ActCard; detail: ReactNode; disabled?: string | null; onOpen: () => void; name?: string; price?: ReactNode;
}) {
  const { showInfo, dialog } = useActInfo(c, sheet);
  const [showBlocked, set] = useState(false);
  const id = card.cost && "res" in card.cost ? card.cost : undefined;
  const info = () => disabled ? set(true) : showInfo(card);
  return <div data-act={card.key}>
    <GameRow title={name || title(card)} detail={disabled || detail} muted={!!disabled} art={"feature:" + card.key}
      price={price ?? <>{glyph[card.economy]} {id && <ResourcePrice c={c} sheet={sheet} id={id.res} n={id.n}/>}</>}
      onTap={onOpen} onInfo={info}/>
    {showBlocked && <Modal open title={title(card)} art={"feature:" + card.key} onClose={() => set(false)}>
      <p role="alert">{disabled}</p><p>{card.summary}</p>
      <button className="secondary" onClick={() => showInfo(card)}>Полное описание</button>
    </Modal>}
    {dialog}
  </div>;
}
export function Target({ text, value, change }: { text: string; value: string; change: (v: string) => void }) {
  return <label className="divine-target">{text}<input value={value} maxLength={60} onChange={e => change(e.target.value)}/></label>;
}
export function Confirm({ checked, toggle, children }: { checked: boolean; toggle: (v: boolean) => void; children: ReactNode }) {
  return <label className="vital-check"><input type="checkbox" checked={checked} onChange={e => toggle(e.target.checked)} />{children}</label>;
}
