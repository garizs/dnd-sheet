import { useState, type ReactNode } from "react";
import type { Character } from "../rules/character";
import type { Sheet } from "../rules/derive";
import { abilityShort } from "../rules/derive";
import { actCards, type ActCard, ECONOMY_RU } from "../rules/acts";
import { actArt, actFacts, actTiming, cardEntry, timing } from "../rules/abilityList";
import { actGuidance, requiresManual } from "../rules/manualActs";
import { abilityCalculation, invocationMinimum, restHint } from "../rules/abilityUse";
import { defender } from "../rules/companion";
import { repeatPayments } from "../rules/resources";
import { economyReason } from "../rules/turn";
import { actsFor } from "../data/personal";
import { displayedPrice, presentEntry, profileFor } from "./abilityProfiles";
import { blocked } from "./Acts";
import { RulesText, srcLabel } from "./common";
import { Balance, SlotPrice } from "./Cost";
import { Facts, MechanicCard, MechanicPrice, MechanicRow } from "./library/Mechanics";
import { manifestationSlots } from "./abilityModel";
export { abilityPrice } from "./abilityModel";
import "./Abilities.css";

export function abilityReason(card: ActCard, c: Character, sheet: Sheet) {
  const override = profileFor(card,c,sheet)?.reason?.(card,c,sheet);
  if (override !== undefined) return override;
  if (actTiming(card) === "passive") return null;
  const cost = card.cost;
  if (card.id === "battle-smith-steel-defender#2") {
    const who = defender(c,sheet);
    return !who?.hp ? "Защитник недоступен" : who.reaction ? "Реакция защитника потрачена" : null;
  }
  const retry=manifestationSlots(card,c,sheet);
  if (retry) return retry.length ? economyReason(c,card.economy) : "Не осталось применений и ячеек для повтора";
  if (cost && "res" in cost && (!cost.left || card.id === "soulknife-psionic-power#2") && repeatPayments(c,sheet,cost.res,card).length) return economyReason(c,card.economy);
  if (cost && "res" in cost && !cost.unlimited && cost.left < cost.n) {
    return cost.res === "ki" ? (cost.left ? "Не хватает ци" : "Нет ци") : "Не хватает ресурса";
  }
  if (card.key === "arcane-recovery") return null;
  if (!actGuidance[card.id]?.otherReaction) {
    const economy = economyReason(c,card.economy);
    if (economy) return economy;
  }
  if (requiresManual(card.id)) return null;
  const reason = blocked(card,c,sheet);
  return reason?.includes("завершите действие Атака") ? "Нужна Атака. Сначала завершите действие «Атака»." : reason;
}

type Details = {
  c: Character; sheet: Sheet; cards: ActCard[]; title?: ReactNode; art?: string; source?: ReactNode; interactive?: boolean;
  onClose: () => void; footer?: ReactNode; children?: ReactNode; reason?: string | null;
};

const palmNames = ["Сбить с ног", "Оттолкнуть", "Лишить реакций"];
export function palmName(card: ActCard) {
  return palmNames[Number(card.id.split("#")[1])] ?? card.name;
}

export function AbilityInfo({c,sheet,cards,art,title,source,onClose,children,footer,reason,interactive}: Details) {
  const card = cards[0];
  const row = presentEntry(cardEntry(c,sheet,cards,card.source),c,sheet);
  const when = row.when;
  const calculation = abilityCalculation(card.key, sheet);
  const why = reason ?? row.reason ?? abilityReason(card,c,sheet);
  const k = card.cost;
  const manualLight = card.key === "celestial-healing-light";
  const palm = card.key === "open-hand-technique";
  const guide = !manualLight && actGuidance[card.id];
  const economy = row.when;
  const showResult = !palm && !calculation?.reason;
  const price = when !== "passive" ? displayedPrice(card,c,sheet) : undefined;
  const showBalance = typeof price !== "object" || price.kind !== "stock";
  return <MechanicCard kind={when==="passive" ? "feature" : "ability"} mode={why ? "blocked" : interactive ? "apply" : "read"}
    open onClose={onClose} art={art ?? row.art} title={title ?? row.title}
    effects={showResult ? row.effects : undefined} detail={showResult ? actFacts(card,true) : undefined}
    subtitle={card.id === "deflect-missiles#1" ? "В рамках той же реакции" : timing[when]} className="aa-card"
    reason={why} price={price}
    footer={footer ?? <button className="secondary" onClick={onClose}>Вернуться</button>}>
    <div className="aa-rule">
      {when !== "passive" && <div className="aa-line">
        {economy === "action" || economy === "bonus" || economy === "reaction"
          ? <MechanicPrice value={{kind:economy,text:ECONOMY_RU[economy]}}/>
          : when === "hit" ? "Часть атаки" : null}
        {showBalance && k && "res" in k && !k.unlimited && <span>{card.id==="scribes-manifest-mind#0" ? "Без ячейки" : "Осталось"} <Balance left={k.left} max={k.max}/></span>}
        {invocationMinimum(card.key) && sheet.pact && <SlotPrice mode="stock" slot={{source:"pact",level:sheet.pact.level,
          left:sheet.pact.count - c.pactUsed,max:sheet.pact.count}}/>}
      </div>}
      {palm && <div>Один эффект на каждое попадание «Шквала». Дополнительная ци не нужна.</div>}
      {cards.map((variant,i) => {
        if (variant.id === "deflect-missiles#1" && i > 0) return <MechanicRow kind="ability" key={variant.id}
          title="Бросить обратно" art={actArt(variant,c,sheet)}
          detail={["В рамках той же реакции", {kind:"range",text:"Дистанция " + variant.range}]}
          price={displayedPrice(variant,c,sheet)}/>;
        if (palm) return <MechanicRow kind="ability" key={variant.id} title={palmName(variant)}
          art={actArt(variant,c,sheet)}
          detail={variant.save ? {kind:"save",ability:abilityShort(variant.save.ability),dc:variant.save.dc,brief:true} : "Без спасброска"}
          meta={variant.summary.replace(/^Без спасброска:\s*(.)/, (_, first: string) => first.toUpperCase())}/>;
        return <div key={variant.id} className="aa-variant">
          <div>{variant.key === "stunning-strike"
            ? "При провале цель ошеломлена до конца вашего следующего хода. Она не может действовать и двигаться, автоматически проваливает спасброски Силы и Ловкости. Атаки по ней совершаются с преимуществом."
            : manualLight ? "За одно лечение потратьте до " + Math.max(1,sheet.mods.cha) + "к6. Отметьте кости и бонусное действие вручную. Видимая цель в 60 фт восстанавливает столько хитов, сколько выпало на костях."
            : variant.summary}</div>
        </div>;
      })}
      {calculation && <div className="aa-calc">
        <Facts items={{kind:card.key.includes("movement")?"speed":"armor",text:calculation.text}}/>
        {calculation.parts.map((p,i) => <Facts key={i} items={[p.label,p.value]}/>)}
        <Facts items={calculation.reason ? {kind:"warning",text:calculation.reason} : {kind:"positive",text:"Учтено"}}/>
      </div>}
      {guide && <div className="aa-note">
        {(!interactive || guide.mode!=="manual") && <b>{guide.mode === "manual" ? "Вручную с мастером" : "На выбор"} · </b>}
        {guide.hint}
      </div>}
      {restHint(card,sheet) && <div className="aa-note">{restHint(card,sheet)}</div>}
      {children}
      <div className="aa-source">{source ?? card.source}{card.page && <> · {srcLabel(card.page)}</>}</div>
      {card.desc.length > 0 && <details><summary>Текст книги</summary><RulesText paras={card.desc}/></details>}
    </div>
  </MechanicCard>;
}

/** Holds a rule above the calling roll. No reconstruction of the pending roll,
 * no payment, no action controls and no changes when dismissed. */
export function useActInfo(c: Character, sheet: Sheet) {
  const [card, showInfo] = useState<ActCard | null>(null);
  const details = card?.id === "deflect-missiles#0"
    ? actCards(c,sheet,actsFor(c)).filter(k => k.key === card.key)
    : card ? [card] : [];
  return {showInfo, dialog: card && <AbilityInfo c={c} sheet={sheet} cards={details.length ? details : [card]} onClose={() => showInfo(null)}/>};
}
