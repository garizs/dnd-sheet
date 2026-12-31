import { SystemSymbol } from "@garizs/dnd-ui/SystemSymbol";
import { SystemMessage } from "@garizs/dnd-ui/Notice";
import { Disclosure, DisclosureSummary } from "@garizs/dnd-ui/Disclosure";
import { IconButton } from "@garizs/dnd-ui/Button";
import { useId, useRef, useState } from "react";
import { POINT_BUY_COST, type Character } from "../rules/character";
import { changePointBuy, isStandardArray, pointBuyState, switchAbilityDraft, type AbilityMethod, type AbilityScores } from "../rules/pointbuy";
import { ABILITIES, type Ability } from "../rules/types";
import { ApplyButton, Facts, MechanicPrice } from "@garizs/dnd-ui/Mechanics";
import { StatScore } from "@garizs/dnd-ui/StatScore";
import type { Sheet } from "../rules/derive";
import "./pointbuy.css";

const FULL: Record<Ability, string> = { str: "Сила", dex: "Ловкость", con: "Телосложение", int: "Интеллект", wis: "Мудрость", cha: "Харизма" };

export function useAbilityMethod(c: Character, upd: (f: (x: Character) => void) => void) {
  const [method, setMethod] = useState<AbilityMethod>(() => isStandardArray(c.base) || ABILITIES.every((a) => c.base[a] === 10) ? "standard" : "manual");
  const drafts = useRef<Partial<Record<AbilityMethod, AbilityScores>>>({});
  const changeMethod = (next: AbilityMethod) => {
    if (method === next) return;
    const result = switchAbilityDraft(drafts.current, method, next, c.base);
    drafts.current = result.drafts;
    upd((x) => { x.base = result.base; });
    setMethod(next);
  };
  return { method, changeMethod };
}

export function PointBuy({ c, upd, sheet, hints }: { c: Character; upd: (f: (x: Character) => void) => void; sheet: Sheet; hints?: Partial<Record<Ability, string>> }) {
  const state = pointBuyState(c.base);
  const id = useId();
  return <div className="pointbuy" aria-label="Покупка характеристик">
    <SystemMessage className={`pb-budget${state.valid ? "" : " pb-invalid"}`} role="status" aria-live="polite" aria-atomic="true">
      <strong>{state.remaining === null ? "Значения вне диапазона" : state.remaining < 0 ? `Перерасход: ${-state.remaining}` : `Осталось: ${state.remaining} из 27`}</strong>
      <span>{state.spent === null ? "Для покупки нужны целые значения от 8 до 15." : `Потрачено: ${state.spent} из 27`}</span>
      <div className="pb-meter" aria-hidden="true"><div style={{ width: `${Math.min(100, (state.spent ?? 0) / 27 * 100)}%` }} /></div>
    </SystemMessage>
    <p className="tip">Вариант по Книге игрока 2014, стр. 13, с разрешения Мастера. Покупаются базовые значения 8–15; расовые бонусы и улучшения прибавляются отдельно. Неиспользованные очки можно распределить позже.</p>
    <Disclosure className="pb-costs"><DisclosureSummary>Цена каждого значения</DisclosureSummary><div>{Object.entries(POINT_BUY_COST).map(([value, cost]) => <span key={value}>{value} → <MechanicPrice value={cost}/></span>)}</div></Disclosure>
    {!state.valid && <div className="info-box">Текущие числа сохранены. Вернитесь к прежнему способу, уменьшите значения или начните покупку заново.</div>}
    <ApplyButton intent="secondary" className="small" onClick={() => upd((x) => { x.base = Object.fromEntries(ABILITIES.map((a) => [a, 8])) as AbilityScores; })}>Сбросить к 8 · вернуть все 27 очков</ApplyButton>
    <div className="pb-rows">
      {ABILITIES.map((a) => {
        const value = c.base[a];
        const cost = POINT_BUY_COST[value];
        const lower = changePointBuy(c.base, a, -1);
        const higher = changePointBuy(c.base, a, 1);
        const refund = lower ? cost - POINT_BUY_COST[value - 1] : 0;
        const price = Number.isInteger(value) && value >= 8 && value < 15 ? POINT_BUY_COST[value + 1] - cost : null;
        const why = higher ? undefined : value===15 ? "Лимит 15" : price===null ? "Нужна база 8–15"
          : state.spent===null ? "Сначала верните все значения в диапазон 8–15"
          : "Недостаточно очков · нужно "+price+", осталось "+Math.max(0,state.remaining ?? 0);
        const description = id+"-"+a;
        const final = sheet.scores[a].value;
        const bonus = final - value;
        const change = (delta: -1 | 1) => upd((x) => { const next = changePointBuy(x.base, a, delta); if (next) x.base = next; });
        return <div className="pb-row" key={a} data-ability={a}>
          <div className="pb-name"><b>{FULL[a]}</b>{hints?.[a] && <span className="tip">{hints[a]}</span>}</div>
          <div className="pb-control">
            <IconButton disabled={!lower} aria-describedby={description} onClick={() => change(-1)} aria-label={`Уменьшить: ${FULL[a]}`} title={lower ? `Вернуть ${refund} очк.` : "Минимум 8"}><SystemSymbol id="system:decrease"/></IconButton>
            <span className="pb-base"><b>{value}</b><span className="tip">база</span></span>
            <IconButton disabled={!higher} aria-describedby={description} onClick={() => change(1)} aria-label={`Увеличить: ${FULL[a]}`} title={higher ? `Потратить ${price} очк.` : value >= 15 ? "Максимум 15 до бонусов" : `Недостаточно очков: нужно ${price ?? "—"}`}><SystemSymbol id="system:increase"/></IconButton>
          </div>
          <div className="pb-price" id={description}>Цена: <MechanicPrice value={cost ?? "—"}/>
            <div className="tip">
              <Facts items={[why ? {kind:"reason",text:why} : "+1 за "+price+" очк.",
                lower ? "−1 вернёт "+refund : value===8 && "Минимум 8"]}/>
            </div>
          </div>
          <div className="pb-final">
            <StatScore label="Итог" value={sheet.mods[a]} base={final} signed
              source={sheet.casting.filter(v=>v.ability===a).map(v=>v.className).join(", ")}/>
            <span className="tip">{value}{bonus ? ` ${bonus > 0 ? "+" : "−"} ${Math.abs(bonus)} бонус` : " без бонуса"}</span>
          </div>
        </div>;
      })}
    </div>
  </div>;
}
