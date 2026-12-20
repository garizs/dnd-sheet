import { ECONOMY_RU, type Economy } from "@garizs/dnd-core/acts";
import type { Economy as TurnCost } from "./model";

export const ECO_ICON: Readonly<Record<Economy, string>> = {
  action: "●", bonus: "▲", reaction: "◆", free: "✦", none: "✦", passive: "◌",
};

export function EconomyMark({ kind, spent = false }: { kind: TurnCost; spent?: boolean }) {
  const name = kind === "bonus" ? "Бонусное действие" : ECONOMY_RU[kind];
  const label = !spent ? name : name + (kind === "reaction" ? " потрачена" : " потрачено");
  return <span className="mechanic-economy" data-economy={kind} data-spent={spent || undefined}
    role="img" aria-label={label}>{ECO_ICON[kind]}</span>;
}

/** Passive and free effects have no spent state. */
export function EcoBadge({ economy, small }: { economy: Economy; small?: boolean }) {
  if (economy === "action" || economy === "bonus" || economy === "reaction")
    return <EconomyMark kind={economy}/>;
  return <span className={`eco ${economy}${small ? " small" : ""}`} data-economy={economy}
    role="img" title={ECONOMY_RU[economy]} aria-label={ECONOMY_RU[economy]}>{ECO_ICON[economy]}</span>;
}
