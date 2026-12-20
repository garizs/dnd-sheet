import { useState, type ReactNode } from "react";
import type { Character } from "../rules/character";
import type { Sheet } from "../rules/derive";
import { abilityShort } from "../rules/derive";
import { actCards, type ActCard, ECONOMY_RU } from "../rules/acts";
import { actArt, actTiming, timing } from "../rules/abilityList";
import { actGuidance, requiresManual } from "../rules/manualActs";
import { abilityCalculation, invocationMinimum, restHint } from "../rules/abilityUse";
import { defender } from "../rules/companion";
import { repeatPayments } from "../rules/resources";
import { economyReason } from "../rules/turn";
import { actsFor } from "../data/personal";
import { profileFor } from "./abilityProfiles";
import { blocked, EcoBadge } from "./Acts";
import { RulesText, Sheet as Modal, srcLabel } from "./common";
import { Art } from "./Art";
import { ResourcePrice } from "./Resources";
import { DamageType, damageId } from "./DamageType";
import "./Abilities.css";

export function AbilityPrice({ card }: {card: ActCard}) {
  const k = card.cost;
  if (!k) return null;
  if ("slot" in k) return <span className="aa-slot">{k.label}</span>;
  if (k.unlimited) return <span>∞</span>;
  if (k.max === 0 || card.key === "arcane-recovery") return null;
  return <span className="aa-price">
    <ResourcePrice id={k.res} n={k.n} />
    {invocationMinimum(card.key) && <span className="aa-slot">+ договор</span>}
  </span>;
}

export function abilityReason(card: ActCard, c: Character, sheet: Sheet) {
  const override = profileFor(card,c,sheet)?.reason?.(card,c,sheet);
  if (override !== undefined) return override;
  if (actTiming(card) === "passive") return null;
  const cost = card.cost;
  if (card.id === "battle-smith-steel-defender#2") {
    const who = defender(c,sheet);
    return !who?.hp ? "Защитник недоступен" : who.reaction ? "Реакция защитника потрачена" : null;
  }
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
  c: Character; sheet: Sheet; cards: ActCard[]; title?: ReactNode; art?: string; source?: ReactNode;
  onClose: () => void; footer?: ReactNode; children?: ReactNode; reason?: string | null;
};

const palmNames = ["Сбить с ног", "Оттолкнуть", "Лишить реакций"];
export function palmName(card: ActCard) {
  return palmNames[Number(card.id.split("#")[1])] ?? card.name;
}

function Result({ card }: { card: ActCard }) {
  const primary = card.save ? "Сл " + card.save.dc : card.stats[0]?.value ?? card.dice?.text;
  const what = card.save ? "Спасбросок " + abilityShort(card.save.ability)
    : card.id === "deflect-missiles#0" ? "Снижение урона" : card.stats[0]?.label ?? card.dice?.label;
  const condition = card.key === "stunning-strike" ? "При попадании в ближнем бою" :
    card.key === "deflect-missiles" ? "Дальнобойная атака оружием" : card.when;
  const extras = card.stats.filter((s,i) => card.save ? s.label !== "Сл" : i !== 0);
  return <>
    {(primary || condition) && <div className="aa-result">
      {primary && <strong>{primary}</strong>}
      <div>{what && <b>{what}</b>}{condition && <span>{condition}</span>}</div>
    </div>}
    {(extras.length > 0 || card.range || card.duration || card.area || card.perTurn) && <div className="aa-facts">
      {extras.map((s,i) => <span key={i}>{s.label} <b>{s.value}</b></span>)}
      {card.range && <span>{card.range}</span>}
      {card.area && <span>{card.area}</span>}
      {card.duration && <span>{card.duration}</span>}
      {card.perTurn && <span>{card.perTurn === 1 ? "Раз за ход" : card.perTurn + " за ход"}</span>}
    </div>}
    {card.dice && card.dice.text !== primary && <div>
      {card.dice.label} · <b>{card.dice.text}</b>
      {card.dice.type && <DamageType type={damageId(card.dice.type) ?? card.dice.type}/>}
    </div>}
  </>;
}

export function AbilityInfo({c,sheet,cards,art,title,source,onClose,children,footer,reason}: Details) {
  const card = cards[0];
  const when = actTiming(card);
  const calculation = abilityCalculation(card.key, sheet);
  const why = reason ?? abilityReason(card,c,sheet);
  const k = card.cost;
  const manualLight = card.key === "celestial-healing-light";
  const palm = card.key === "open-hand-technique";
  const guide = !manualLight && actGuidance[card.id];
  return <Modal open onClose={onClose} art={art ?? actArt(card,c,sheet)} title={title ?? card.name}
    subtitle={card.id === "deflect-missiles#1" ? "В рамках той же реакции" : timing[when]} className="aa-card"
    footer={footer ?? <button className="secondary" onClick={onClose}>Вернуться</button>}>
    <div className="aa-rule">
      {when !== "passive" && <div className="aa-line">
        {["action","bonus","reaction"].includes(card.economy)
          ? <span><EcoBadge economy={card.economy} small /> {ECONOMY_RU[card.economy]}</span>
          : when === "hit" ? <span>Часть атаки</span> : null}
        <AbilityPrice card={card}/>
        {k && "res" in k && !k.unlimited && <span>Осталось {k.left}/{k.max}</span>}
        {invocationMinimum(card.key) && sheet.pact && <span>Договор {sheet.pact.level} ур. · {sheet.pact.count - c.pactUsed}/{sheet.pact.count}</span>}
      </div>}
      {palm && <div>Один эффект на каждое попадание «Шквала». Дополнительная ци не нужна.</div>}
      {cards.map((variant,i) => {
        if (variant.id === "deflect-missiles#1" && i > 0) return <div key={variant.id} className="aa-continuation">
          <Art art={actArt(variant,c,sheet)} size={42}/>
          <div><b>Бросить обратно</b><span>В рамках той же реакции</span>Дистанция {variant.range}</div>
          <AbilityPrice card={variant}/>
        </div>;
        if (palm) return <div key={variant.id} className="aa-variant aa-palm">
          <Art art={actArt(variant,c,sheet)} size={42}/>
          <div>
            <b>{palmName(variant)}</b>
            <div className="aa-note">{variant.save
              ? abilityShort(variant.save.ability) + " Сл " + variant.save.dc : "Без спасброска"}</div>
            {variant.summary.replace(/^Без спасброска:\s*(.)/, (_, first: string) => first.toUpperCase())}
          </div>
        </div>;
        return <div key={variant.id} className="aa-variant">
          {(!calculation || !i && !calculation.reason) && <Result card={variant}/>}
          <div>{variant.key === "stunning-strike"
            ? "При провале цель ошеломлена до конца вашего следующего хода. Она не может действовать и двигаться, автоматически проваливает спасброски Силы и Ловкости. Атаки по ней совершаются с преимуществом."
            : manualLight ? "За одно лечение потратьте до " + Math.max(1,sheet.mods.cha) + "к6. Отметьте кости и бонусное действие вручную. Видимая цель в 60 фт восстанавливает столько хитов, сколько выпало на костях."
            : variant.summary}</div>
        </div>;
      })}
      {calculation && <div className="aa-calc">
        <b>{calculation.text}</b>
        {calculation.parts.map((p,i) => <span key={i}>{p.label} · {p.value}</span>)}
        <strong>{calculation.reason || "Учтено"}</strong>
      </div>}
      {guide && <div className="aa-note"><b>{guide.mode === "manual" ? "Вручную с мастером" : "На выбор"}</b> · {guide.hint}</div>}
      {why && <strong className="aa-reason">{why}</strong>}
      {restHint(card,sheet) && <div className="aa-note">{restHint(card,sheet)}</div>}
      {children}
      <div className="aa-source">{source ?? card.source}{card.page && <> · {srcLabel(card.page)}</>}</div>
      {card.desc.length > 0 && <details><summary>Текст книги</summary><RulesText paras={card.desc}/></details>}
    </div>
  </Modal>;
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
