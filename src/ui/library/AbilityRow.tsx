import type { AbilityOffer } from "../abilityOffer";
import { MechanicRow, type EffectPart, type Price } from "./Mechanics";

type FollowUp = {
  title: string;
  strike?: { bonus: number; effects: readonly EffectPart[] };
};
type Usage =
  | { view: "features"; remaining: number }
  | { view: "reference" }
  | {
      view: "combat";
      onUse: () => void;
      pending?: boolean;
      mixedTiming?: boolean;
      followUp?: FollowUp;
      opensAttack?: boolean;
      placement?: "group" | "status";
    };
export type AbilityRowProps = Usage & { offer: AbilityOffer; onInfo: () => void };

function rowPrice(props: AbilityRowProps): Price | null | undefined {
  const {price,card} = props.offer;
  if (props.view === "combat") {
    if (props.followUp) {
      const strike = props.followUp.strike;
      return strike && {kind:"attack",bonus:strike.bonus};
    }
    // A mixed group has no single action icon in the heading.
    if (props.mixedTiming && (card.economy === "reaction" || card.economy === "bonus")) {
      const timing: Price = {kind:card.economy,text:""};
      return price === undefined ? timing : {kind:"all",prices:[timing,price]};
    }
  }
  return price ?? (props.view === "features" || props.view === "combat" && props.opensAttack ? {kind:"next"} : undefined);
}

/** One visual contract for a use, a rule in the book and a link from a
 * related rule. The follow-up of a paid series cannot demand its cost again. */
export function AbilityRow(props:AbilityRowProps) {
  const {offer:{row,card,owner,reason},onInfo} = props;
  const combat = props.view === "combat" ? props : undefined;
  const next = combat?.followUp;
  const compact = combat?.placement === "status";
  const content = <MechanicRow kind={row.source==="base" ? "action" : "ability"}
    placement={compact ? "status" : undefined} size={compact ? 34 : undefined}
    title={next?.title ?? row.title} art={row.art}
    effects={next?.strike?.effects ?? row.effects}
    detail={next ? row.title + " · уже оплачено" : row.detail}
    price={rowPrice(props)} reason={next ? undefined : row.reason}
    meta={props.view === "features" ? props.remaining ? {kind:"warning",text:"Выбрать ещё "+props.remaining} : owner : undefined}
    muted={!!combat?.pending || !next && !!reason} onTap={combat?.onUse ?? onInfo}
    onInfo={onInfo} hideInfo={!combat || !combat.placement && !card.cost}/>;
  if (props.view === "reference") return content;
  return <div data-act={combat && card.key} data-ability={!combat ? row.key : undefined}
    data-variant={card.id} data-ability-view={combat?.placement ?? props.view}
    className={combat?.placement === "group" ? "game-group" : undefined}>
    {content}
  </div>;
}
