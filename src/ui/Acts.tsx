import { tableActLimit } from "../table/profile";
import { abilitySlot, slotId } from "@garizs/dnd-core/actions";
export { canPayResources } from "@garizs/dnd-core/actions";
import { spendResource } from "@garizs/dnd-core/resources";
import { damageTypeById } from "../data/catalog";
import { damageId } from "./DamageType";
// Ability cards (BG3-style): economy icon, cost, range, big numbers, a plain summary, the book text
// folded below. Plus "Использовать": spend the resource and the action / bonus / reaction, roll the
// dice, offer "Отменить".
import { useState, type ReactNode } from "react";
import type { Character } from "../rules/character";
import type { Sheet } from "../rules/derive";
import { abilityShort } from "../rules/derive";
import { ECONOMY_RU, type ActCard, type Economy } from "../rules/acts";
import { cardPlan, applyCardPlan, economyReason, turnMut, turnOf, usedThisTurn } from "../rules/turn";
import { undoChanges } from "../rules/undo";
import { setRage, type SlotChoice } from "../rules/combat";
import { AASIMAR, REVELATION, revelationAction } from "../rules/aasimar";
import { useStore } from "../state/store";
import { currentActor, tableActs, type TableActRequest } from "../table/bridge";
import { abilityAim } from "../table/abilityAim";
import { RulesText, srcLabel } from "./common";
import { rollDamage } from "./roll";
import { actGuidance, requiresManual } from "../rules/manualActs";
import { ManualAct } from "./ManualAct";

import { ApplyButton, EconomyMark, MechanicCard, MechanicRow, MechanicSummary } from "./library/Mechanics";
import { abilityPrice, abilityEffects } from "./abilityModel";
import { Balance } from "./Cost";
import { actArt, actFacts, actEffects } from "../rules/abilityList";
import { martialArtsRestriction, payInvocation, invocationMinimum, invocationStatus } from "../rules/abilityUse";
import { availableResourceSlots as availableSlots, spendResourceSlot as spendSlot } from "../rules/resources";
import { markFeatureEffect } from "../rules/vitals";
export { useActInfo } from "./AbilityInfo";
export { CombatActions } from "./CombatActions";
export const ECO_ICON: Record<Economy, string> = { action: "●", bonus: "▲", reaction: "◆", free: "✦", none: "✦", passive: "◌" };

export function EcoBadge({ economy, small }: { economy: Economy; small?: boolean }) {
  if (economy === "action" || economy === "bonus" || economy === "reaction") return <EconomyMark kind={economy}/>;
  return (
    <span className={`eco ${economy}${small ? " small" : ""}`} title={ECONOMY_RU[economy]} aria-label={ECONOMY_RU[economy]}>
      {ECO_ICON[economy]}
    </span>
  );
}

/** "1 ци · 4/5", "Ярость · 2/3", "ячейка 1+", "1 раз · 0/1" */
export function costText(card: ActCard): string | null {
  const k = card.cost;
  if (!k) return null;
  if (requiresManual(card.id)) return null; // a single counter may be only one of several options
  if ("slot" in k) return k.label;
  if (k.unlimited) return `${k.label} · ∞`;
  if (actGuidance[card.id]?.mode === "choice") return `остаток ${k.left}/${k.max}`;
  return `${paymentLabel(card, k)} · ${k.left}/${k.max}`;
}

// The card can describe a range of costs. The button submits one fixed
// amount, both to the table and to an offline hero.
function paymentLabel(card: ActCard, k: Extract<ActCard["cost"], { res: string }>): string {
  if (card.id !== "lay-on-hands#0" && !["discipline-water-whip", "discipline-fist-of-unbroken-air",
    "flexible-casting-creating-spell-slots", "metamagic-twinned-spell", "feat:metamagic-adept"].includes(card.key)) return k.label;
  return `${k.label} · кнопка спишет ${k.n}, остальное вручную`;
}

/** how many slots of at least `level` are left (spell slots and pact slots) */
export function slotsFrom(c: Character, sheet: Sheet, level: number): number {
  return availableSlots(c, sheet, level).reduce((sum, s) => sum + s.left, 0);
}

/** nothing to spend, roll or mark: a rule you apply when its condition comes up (Reckless Attack, −5/+10) */
export const inert = (k: ActCard) =>
  (k.economy === "none" || k.economy === "free") && !k.cost && !k.dice && !k.on && !k.attacks && !k.addsAction && !k.perTurn;

/** why "Использовать" is off: the action / bonus action / reaction is spent, or the resource ran out */
export function blocked(card: ActCard, c: Character, sheet: Sheet): string | null {
  if (requiresManual(card.id)) return "Ручной учёт с мастером";
  if (!tableActs()) {
    if (card.key === "martial-arts") {
      const reason = martialArtsRestriction(c, sheet);
      if (reason) return reason;
    }
    const unavailable = invocationStatus(c,sheet,card);
    if (unavailable) return unavailable;
  }
  const revelation = revelationAction(card);
  if (revelation) {
    const turn = turnOf(c);
    const form = c.choices[REVELATION]?.[0];
    if (c.raceId !== AASIMAR || sheet.level < 3 || c.choices[REVELATION]?.length !== 1 || `trait:${form}` !== card.key) return "откровение недоступно";
    // In a connected game the server owns the turn and the resource. The
    // group adjudicates duration and positioning as for other racial powers.
    const active = tableActs() ? !!c.used[REVELATION] : turn.revelation?.form === form;
    if (revelation === "start" && active) return "откровение уже использовано";
    if (revelation !== "start" && !active) return "сначала примите облик";
    if (revelation === "damage" && turn.outsideTurn) return "только в свой ход";
    if (revelation === "damage" && usedThisTurn(turn, card.key)) return "уже было в этом ходу";
  }
  const plan = cardPlan(turnOf(c), card, sheet.attacksPerAction, !!c.toggles.rage, !tableActs());
  if (typeof plan === "string") return {
    manual: "Ручной учёт с мастером", turn: "это доступно только в ваш ход", limit: "уже было в этом ходу",
    attack: "сначала завершите действие Атака", pool: "сначала завершите дополнительные атаки", rage: "ярость уже активна",
  }[plan];
  const spent = economyReason(c, card.economy);
  if (spent) return spent;
  const k = card.cost;
  if (!k) return null;
  if (card.key === "eldritch-smite" && (!sheet.pact || c.pactUsed >= sheet.pact.count)) return "нет ячеек колдуна";
  if ("slot" in k) return slotsFrom(c, sheet, k.slot) > 0 ? null : `нет ячеек ${k.slot}+ уровня`;
  if (k.unlimited) return null;
  if (k.max <= 0) return "нет ресурса";
  return spendResource({ ...k, used: c.used[k.res] ?? 0 }, k.n) !== undefined ? null : "закончилось — вернётся после отдыха";
}

/** Send one use or the whole set of on-hit effects atomically. Match spendCost's slot
 * order unless the player selected a specific Divine Smite slot. No optimistic writes. */
export function requestTableCards(c: Character, sheet: Sheet, chosen: ActCard[], confirmed: () => void, smite?: SlotChoice, pick?: true): boolean {
  if (chosen.some(card => requiresManual(card.id))) return true; // never fall back to an offline spend
  const send = tableActs();
  if (!send) return false;
  const cards: Extract<TableActRequest, { kind: "abilities" }>["cards"] = [];
  const slots = availableSlots(c, sheet);
  for (const { id, key, cost } of chosen) {
    if (!cost || !("slot" in cost)) {
      cards.push({ id });
      continue;
    }
    const selected = key === "divine-smite" && smite ? slotId(smite) : undefined;
    const slot = abilitySlot(slots, key, cost.slot, selected);
    if (!slot) {
      useStore.getState().notify({ text: "Недостаточно доступных ячеек для выбранных умений." });
      return true;
    }
    slot.left--;
    cards.push({ id, slot: slotId(slot) });
  }
  send({ kind: "abilities", cards, ...(pick && { pick }) }, confirmed);
  return true;
}

/** Spend a card's cost on a character being mutated; returns what was spent ("1 ци", "ячейка 2") */
export function spendCost(x: Character, sheet: Sheet, card: ActCard): string | null {
  if (requiresManual(card.id)) return null;
  const k = card.cost;
  if (!k) return null;
  if (invocationMinimum(card.key)) return payInvocation(x,sheet,card) ? "1 применение и ячейка договора" : null;
  if ("slot" in k) {
    // XGE p. 56. Eldritch Smite specifically spends a warlock slot.
    const slot = abilitySlot(availableSlots(x, sheet), card.key, k.slot);
    if (!slot || !spendSlot(x, sheet, slot)) return null;
    return `${"created" in slot && slot.created ? "созданная " : ""}ячейка ${slot.source === "pact" ? "колдуна " : ""}${slot.level} уровня`;
  }
  if (k.unlimited || !k.n) return k.label;
  const used = spendResource({ ...k, used: x.used[k.res] ?? 0 }, k.n);
  if (used === undefined) return null;
  x.used[k.res] = used;
  if (actGuidance[card.id]?.mode === "choice") return `${k.n} из запаса`;
  return paymentLabel(card, k) === k.label ? k.label.replace(/ · .*$/, "") : `${k.n} из запаса (${k.label})`;
}

/** A receipt is based on the actual mutation, including a last charge.
 * Do not report a deduction for an unlimited or zero-cost activation. */
export function abilityReceipt(card: ActCard, spent: string | null, before: Character, after: Character) {
  if (!spent) return null;
  const k = card.cost;
  if (k && "res" in k && !invocationMinimum(card.key)) {
    if (k.unlimited || !k.n) return null;
    if (spent.toLocaleLowerCase("ru") === card.name.toLocaleLowerCase("ru")) {
      const left = (hero: Character) => Math.max(0, k.max - (hero.used[k.res] ?? 0));
      return `${left(before)}/${k.max} → ${left(after)}/${k.max}`;
    }
  }
  return "−" + spent;
}

/** "Использовать": cost + economy + dice, with "Отменить" in a notice */
export function applyCard(c: Character, sheet: Sheet, card: ActCard, pick?: true,
  options: { insteadOfRoll?: () => void; effect?: (x: Character) => void; quiet?: boolean } = {}) {
  // A stale map button must never turn into a local resource spend.
  if (pick && (!tableActs() || !abilityAim(card, sheet))) return;
  const st = useStore.getState();
  const current = currentActor(c);
  if (!current || blocked(card, current, sheet)) return;
  const notes: string[] = [];
  if (card.area) notes.push(card.area);
  if (card.save) notes.push(`Спасбросок ${abilityShort(card.save.ability)} Сл ${card.save.dc}${card.save.effect ? `: ${card.save.effect}` : ""}`);
  if (card.attacks) notes.push(card.attacks === 1 ? "бросьте атаку в списке атак" : `${card.attacks} атаки — бросайте их в списке атак`);
  if (card.addsAction) notes.push("у вас ещё одно действие");
  const roll = () => {
    if (options.insteadOfRoll) options.insteadOfRoll();
    else if (card.dice) rollCardDice(current, sheet, card, notes.join(". "));
  };
  if (requestTableCards(current, sheet, [card], roll, undefined, pick) || pick) return;
  const snap = structuredClone(current);
  let spent: string | null = null;
  let hint: string | null = null;
  let completed = false;
  st.update(c.id, (x) => {
    const t = turnMut(x);
    const plan = cardPlan(t, card, sheet.attacksPerAction, !!x.toggles.rage, true);
    if (typeof plan === "string") return;
    spent = spendCost(x, sheet, card);
    if (card.cost && spent === null) return;
    if (plan.rage) setRage(x, true);
    const revelation = revelationAction(card);
    if (revelation === "start") t.revelation = { form: x.choices[REVELATION][0], rounds: 10 };
    if (revelation === "end") delete t.revelation;
    hint = applyCardPlan(t, card, plan);
    if (card.key === "patient-defense") markFeatureEffect(x,card.key,"Уклонение",6,"Преимущество на спасброски ЛОВ");
    if (card.key === "flurry-of-blows" && sheet.features.some(f => f.feature.id === "drunken-master-drunken-technique")) {
      (t.once ??= {})["drunken-technique"] = 1;
      markFeatureEffect(x,"drunken-master-drunken-technique","Техника пьяницы",0,"Отход · +10 фт");
    }
    options.effect?.(x);
    completed = true;
  }, card.name);
  if (!completed) return false;
  const after = structuredClone(useStore.getState().chars[c.id]);
  roll();
  if (options.quiet) return true;
  const text = [card.name, abilityReceipt(card, spent, snap, after), card.economy !== "none" && card.economy !== "passive" && card.economy !== "free" ? ECONOMY_RU[card.economy].toLowerCase() : null]
    .filter(Boolean)
    .join(" · ");
  st.notify({
    text: `${text}${hint ? ` (${hint})` : ""}${!card.dice && notes.length ? `. ${notes.join(". ")}` : ""}`,
    action: { label: "Отменить", run: () => useStore.getState().update(c.id, (x) => undoChanges(x, snap, after), "Отмена · " + card.name) },
  });
  return true;
}

const KIND_LABEL = { damage: "Урон", heal: "Лечение", temp: "Временные хиты", reduce: "Снижение урона", check: "Бросок" } as const;

export function rollCardDice(c: Character, sheet: Sheet, card: ActCard, note?: string) {
  if (requiresManual(card.id)) return;
  const d = card.dice!;
  const session = tableActs();
  // heals and temp HP on yourself: one tap to apply (the card may also be used on an ally)
  const onResult = (r: { total: number }) => {
    if (d.kind !== "heal" && d.kind !== "temp") return;
    const total = Math.max(0, r.total);
    const st = useStore.getState();
    const last = st.lastRoll;
    if (last) {
      useStore.setState({
        lastRoll: {
          ...last,
          followUp: {
            label: d.kind === "heal" ? `Себе +${total} хитов` : `Себе ${total} врем. хитов`,
            run: () => {
              if (session !== tableActs()) return;
              useStore.getState().update(c.id, (x) => {
                if (d.kind === "heal") {
                  x.hp.current = Math.min(sheet.hpMax.value, Math.max(0, x.hp.current) + total);
                  if (x.hp.current > 0) x.deathSaves = { ok: 0, fail: 0 };
                } else x.hp.temp = Math.max(x.hp.temp, total);
              });
              useStore.getState().clearRoll();
            },
          },
        },
      });
    }
  };
  rollDamage(`${KIND_LABEL[d.kind]}: ${d.label}${d.type ? ` (${damageTypeById[d.type]?.name ?? d.type})` : ""}`, d.expr, {
    art:actArt(card,c,sheet), subtitle:card.name, damageType: damageId(d.type), effectKind:d.kind==="reduce" || d.kind==="check" ? "other" : d.kind, note, onResult,
  });
}

export function Stats({ card }: { card: ActCard }) {
  return <MechanicSummary effects={actEffects(card)} detail={actFacts(card,true)}/>;
}

/** The connected table tracks payment for all cards. A card that only
 * supplies a roll still needs a decision about its effect on the target. */
function manualEffect(card: ActCard) {
  return !!tableActs() && !card.addsAction && !card.attacks &&
    !["base:dash", "base:ready", "base:disengage", "rage"].includes(card.key);
}

/** The full card: Features tab and the "more" sheet from Combat */
export function ActCardView({ card, c, sheet, showUse = true, bookOpen = false, noBook = false }: { card: ActCard; c: Character; sheet: Sheet; showUse?: boolean; bookOpen?: boolean; noBook?: boolean }) {
  const guide = actGuidance[card.id];
  const manual = guide?.mode === "manual";
  const choice = guide?.mode === "choice";
  const basic = choice && card.cost && "res" in card.cost ? card.cost.label : null;
  const why = blocked(card, c, sheet);
  const cost = card.cost;
  const once = card.perTurn ? usedThisTurn(turnOf(c), card.key) >= card.perTurn : false;
  // "on hit" abilities are picked as chips in the attack roll, a separate button would do nothing useful
  const usable = showUse && !manual && card.economy !== "passive" && !card.on && !inert(card);
  const map = tableActs() && abilityAim(card, sheet);
  return (
    <div className={`act ${card.economy}`} data-act={card.key}>
      <div className="act-head">
        <EcoBadge economy={card.economy} />
        <div className="grow" style={{ minWidth: 0 }}>
          <b className="act-name">{card.name}</b>
          <div className="faint">{ECONOMY_RU[card.economy]} · {card.source}</div>
        </div>
        {cost && "res" in cost && !manual && <Balance left={cost.left} max={cost.max} unlimited={cost.unlimited}/>}
      </div>
      {guide && <div className="warn-box"><strong>{manual ? "Вручную. " : "Проверьте. "}</strong>{guide.hint}</div>}
      <MechanicSummary effects={abilityEffects(card,sheet)}
        detail={actFacts(tableActs() ? {...card,perTurn:tableActLimit(card) ?? undefined} : card,true)}
        price={!manual && abilityPrice(card,c,sheet)}/>
      {manual && card.cost && "res" in card.cost && (guide.showCost || card.cost.n > 1) && <div>Расход по карточке · {card.cost.label}</div>}
      {manual && card.dice && <div>Итог определите по описанию.</div>}
      <div className="act-summary">{card.summary}</div>
      {basic && <div className="act-why">{basic}</div>}
      {usable && manualEffect(card) && <div className="act-why">Стол спишет стоимость. Эффект примените вместе с мастером.</div>}
      {usable && (
        <div className="row wrap" style={{ marginTop: 8 }}>
          {why && <span className="faint grow">{why}</span>}
          {!why && once && <span className="faint grow">уже было в этом ходу</span>}
          {!why && !once && <span className="grow" />}
          <ApplyButton className="small" intent={map?"secondary":"primary"} disabled={!!why} onClick={() => applyCard(c, sheet, card)}>{choice ? (basic ? "Базовый вариант" : "Дать атаку") : "Использовать"}</ApplyButton>
          {map && <ApplyButton className="small" data-testid="ability-pick" disabled={!!why}
            onClick={() => applyCard(c, sheet, card, true)}>{choice ? "Базовый на карте" : "На карте"}</ApplyButton>}
        </div>
      )}
      {showUse && guide && (manual || basic) && <ManualAct {...{ card, c, sheet, guide }} />}
      {showUse && !manual && inert(card) && <div className="act-onhit">Ничего не тратит: просто применяйте, когда выполнено условие.</div>}
      {showUse && !manual && card.on && <div className="act-onhit">Выбирается в броске атаки: после попадания появится чипом рядом с кнопкой «Урон».</div>}
      {!noBook && card.desc?.length > 0 && (
        <details className="act-book" open={bookOpen}>
          <summary>Текст книги{card.page ? ` · ${srcLabel(card.page) ?? ""}` : ""} ›</summary>
          <RulesText paras={card.desc} />
        </details>
      )}
    </div>
  );
}

/** A compact row for the turn screen: tap the row for the full card, the button uses it */
export function ActRow({ card, c, sheet }: { card: ActCard; c: Character; sheet: Sheet }) {
  const [open, setOpen] = useState(false);
  const guide = actGuidance[card.id];
  const review = guide && guide.mode !== "check";
  const map = tableActs() && abilityAim(card, sheet);
  const why = review ? null : blocked(card, c, sheet);
  const once = card.perTurn ? usedThisTurn(turnOf(c), card.key) >= card.perTurn : false;
  const openRule = () => setOpen(true);
  const special = card.on || inert(card);
  const control = review ?
    <ApplyButton intent="secondary" aria-haspopup="dialog" onClick={openRule}>
      {guide.mode === "manual" ? "Вручную" : "Выбрать"}
    </ApplyButton> : special ? undefined :
    map ? <ApplyButton data-testid="ability-pick" disabled={!!why} title={why ?? undefined}
      onClick={() => applyCard(c, sheet, card, true)}>На карте</ApplyButton>
      : <ApplyButton disabled={!!why} title={why ?? (once ? "уже было в этом ходу" : undefined)}
        onClick={() => applyCard(c, sheet, card)}>{once && !why ? "Ещё раз" : "Исп."}</ApplyButton>;
  return (
    <>
      <div data-act={card.key}>
        <MechanicRow kind="ability" title={card.name} art={actArt(card,c,sheet)}
          effects={abilityEffects(card,sheet)} detail={actFacts(card)} reason={why}
          meta={[guide?.hint,card.on ? "При попадании" : inert(card) ? "По условию" : null,
            !guide && !why && !inert(card) && !card.on && manualEffect(card) && "Эффект вручную"]}
          price={review?undefined:abilityPrice(card,c,sheet)} onTap={openRule} onInfo={openRule} hideInfo control={control}/>
      </div>
      <MechanicCard kind="ability" mode="read" open={open} onClose={() => setOpen(false)} title={card.name}>
        <ActCardView card={card} c={c} sheet={sheet} />
      </MechanicCard>
    </>
  );
}


const ECO_RANK: Record<Economy, number> = { action: 0, bonus: 1, reaction: 2, none: 3, free: 3, passive: 4 };
/** the most "active" economy of an owner's cards (a feature with a passive and a reaction card is a reaction) */
export const mainEconomy = (cards: ActCard[]): Economy | null =>
  cards.length ? cards.reduce((a, b) => (ECO_RANK[b.economy] < ECO_RANK[a.economy] ? b : a)).economy : null;

/** One feature / trait / feat in a list: economy icon, name, cost, one line of what it does */
export function AbilityLine({ name, cards, lead, after, onClick }: { name: string; cards: ActCard[]; lead?: ReactNode; after?: ReactNode; onClick: () => void }) {
  const eco = mainEconomy(cards);
  const first = cards.find((k) => k.economy === eco) ?? cards[0];
  const k = first?.cost;
  return <div data-ability={first?.key}>
    {lead}
    <MechanicRow kind="feature" title={name} art={first ? "feature:"+first.id : ""}
      effects={first && cards.length===1 ? actEffects(first) : undefined}
      detail={cards.length>1 ? cards.map(k=>k.name) : first ? actFacts(first) : undefined}
      price={k && ("res" in k ? {kind:"resource",id:k.res,n:k.n} : {kind:"slot",level:k.slot,minimum:true})}
      onTap={onClick} hideInfo control={after}/>
  </div>;
}

/** Cards on top of a feature / trait / feat sheet; the book text shows once, under the last card */
export function CardsBlock({ cards, c, sheet }: { cards: ActCard[]; c: Character; sheet: Sheet }) {
  if (!cards.length) return null;
  return (
    <div style={{ marginBottom: 10 }}>
      {cards.map((k, i) => <ActCardView key={k.id} card={k} c={c} sheet={sheet} noBook={i < cards.length - 1} />)}
    </div>
  );
}
