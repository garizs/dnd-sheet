import { Disclosure, DisclosureSummary } from "./library/Disclosure";
import { Button } from "./library/Button";
import { useState, type ReactNode } from "react";
import type { Character } from "../rules/character";
import type { Sheet } from "../rules/derive";
import { abilityShort } from "../rules/derive";
import { actCards, type ActCard, ECONOMY_RU } from "../rules/acts";
import { actArt, actFacts, cardEntry, timing } from "../rules/abilityList";
import { actGuidance } from "../rules/manualActs";
import { abilityCalculation, invocationMinimum, restHint } from "../rules/abilityUse";
import { actsFor } from "../data/personal";
import { displayedPrice, presentEntry } from "./abilityProfiles";
import { RulesText, srcLabel } from "./common";
import { Balance, SlotPrice } from "./Cost";
import { Facts, MechanicCard, MechanicPrice, MechanicRow } from "./library/Mechanics";
import { abilityOffer } from "./abilityOffer";
export { abilityReason } from "./abilityOffer";
export { abilityPrice } from "./abilityModel";
import "./Abilities.css";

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
  const {price,reason:denied} = abilityOffer(row,c,sheet);
  const why = reason ?? denied;
  const k = card.cost;
  const manualLight = card.key === "celestial-healing-light";
  const palm = card.key === "open-hand-technique";
  const guide = !manualLight && actGuidance[card.id];
  const economy = row.when;
  const showResult = !palm && !calculation?.reason;
  const showBalance = typeof price !== "object" || price.kind !== "stock";
  return <MechanicCard kind={when==="passive" ? "feature" : "ability"} mode={why ? "blocked" : interactive ? "apply" : "read"}
    open onClose={onClose} art={art ?? row.art} title={title ?? row.title}
    effects={showResult ? row.effects : undefined} detail={showResult ? actFacts(card,true) : undefined}
    subtitle={card.id === "deflect-missiles#1" ? "В рамках той же реакции" : timing[when]} className="aa-card"
    reason={why} price={price}
    footer={footer ?? <Button variant="secondary" onClick={onClose}>Вернуться</Button>}>
    <div className="aa-rule">
      {when !== "passive" && <div className="aa-line">
        {economy === "action" || economy === "bonus" || economy === "reaction"
          ? <MechanicPrice value={{kind:economy,text:ECONOMY_RU[economy]}}/>
          : when === "hit" ? "Часть атаки" : null}
        {showBalance && k && "res" in k && !k.unlimited && <span>{card.id==="scribes-manifest-mind#0" ? "Без ячейки" : "Осталось"} <Balance compact id={k.res} c={c} sheet={sheet} left={k.left} max={k.max}/></span>}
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
      {card.desc.length > 0 && <Disclosure><DisclosureSummary>Текст книги</DisclosureSummary><RulesText paras={card.desc}/></Disclosure>}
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
