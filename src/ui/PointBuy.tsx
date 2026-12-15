import { useRef, useState } from "react";
import { POINT_BUY_COST, type Character } from "../rules/character";
import { changePointBuy, isStandardArray, pointBuyState, switchAbilityDraft, type AbilityMethod, type AbilityScores } from "../rules/pointbuy";
import { ABILITIES, type Ability } from "../rules/types";
import { formatMod } from "../rules/dice";
import { mod, type Sheet } from "../rules/derive";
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
  return <div className="pointbuy" aria-label="Покупка характеристик">
    <div className={`pb-budget${state.valid ? "" : " pb-invalid"}`} role="status" aria-live="polite" aria-atomic="true">
      <strong>{state.remaining === null ? "Значения вне диапазона" : state.remaining < 0 ? `Перерасход: ${-state.remaining}` : `Осталось: ${state.remaining} из 27`}</strong>
      <span>{state.spent === null ? "Для покупки нужны целые значения от 8 до 15." : `Потрачено: ${state.spent} из 27`}</span>
      <div className="pb-meter" aria-hidden="true"><div style={{ width: `${Math.min(100, (state.spent ?? 0) / 27 * 100)}%` }} /></div>
    </div>
    <p className="tip">Вариант по Книге игрока 2014, стр. 13, с разрешения Мастера. Покупаются базовые значения 8–15; расовые бонусы и улучшения прибавляются отдельно. Неиспользованные очки можно распределить позже.</p>
    <details className="pb-costs"><summary>Цена каждого значения</summary><div>{Object.entries(POINT_BUY_COST).map(([value, cost]) => <span key={value}><b>{value}</b> → {cost}</span>)}</div></details>
    {!state.valid && <div className="info-box">Текущие числа сохранены. Вернитесь к прежнему способу, уменьшите значения или начните покупку заново.</div>}
    <button className="small" onClick={() => upd((x) => { x.base = Object.fromEntries(ABILITIES.map((a) => [a, 8])) as AbilityScores; })}>Сбросить к 8 · вернуть все 27 очков</button>
    <div className="pb-rows">
      {ABILITIES.map((a) => {
        const value = c.base[a];
        const cost = POINT_BUY_COST[value];
        const lower = changePointBuy(c.base, a, -1);
        const higher = changePointBuy(c.base, a, 1);
        const refund = lower ? cost - POINT_BUY_COST[value - 1] : 0;
        const price = Number.isInteger(value) && value >= 8 && value < 15 ? POINT_BUY_COST[value + 1] - cost : null;
        const final = sheet.scores[a].value;
        const bonus = final - value;
        const change = (delta: -1 | 1) => upd((x) => { const next = changePointBuy(x.base, a, delta); if (next) x.base = next; });
        return <div className="pb-row" key={a} data-ability={a}>
          <div className="pb-name"><b>{FULL[a]}</b>{hints?.[a] && <span className="tip">{hints[a]}</span>}</div>
          <div className="pb-control">
            <button disabled={!lower} onClick={() => change(-1)} aria-label={`Уменьшить: ${FULL[a]}`} title={lower ? `Вернуть ${refund} очк.` : "Минимум 8"}>−</button>
            <span className="pb-base"><b>{value}</b><span className="tip">база</span></span>
            <button disabled={!higher} onClick={() => change(1)} aria-label={`Увеличить: ${FULL[a]}`} title={higher ? `Потратить ${price} очк.` : value >= 15 ? "Максимум 15 до бонусов" : `Недостаточно очков: нужно ${price ?? "—"}`}>+</button>
          </div>
          <div className="pb-price">Цена: {cost ?? "—"}<span className="tip">{value === 15 ? "Лимит 15" : price !== null ? `+1 за ${price} очк.${higher ? "" : " · не хватает"}` : "Нужна база 8–15"}{lower ? ` · −1 вернёт ${refund}` : value === 8 ? " · минимум 8" : ""}</span></div>
          <div className="pb-final">Итог <b>{final}</b> <span className="pill">{formatMod(mod(final))}</span><span className="tip">{value}{bonus ? ` ${bonus > 0 ? "+" : "−"} ${Math.abs(bonus)} бонус` : " без бонуса"}</span></div>
        </div>;
      })}
    </div>
  </div>;
}
