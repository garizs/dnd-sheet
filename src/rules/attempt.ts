import { hitMatches } from "@garizs/dnd-core/acts";
import type { ActCard } from "./acts";
import type { Character } from "./character";
import { calc, derive } from "./derive";
import { add, dice, flat, formatMod } from "./dice";
import { offHandReason } from "./itemGear";
import type { AttackInfo, Sheet } from "./derive";
import {
  ATTACK_ACTION, attackStep, economyBlocked, endCreatureTurn, markOnce, spendEconomy, type Turn,
} from "./turn";

export type AttemptType = "attack" | "contest" | "opportunity" | "ready" | "offhand" | "bonus" | "riposte" | "vigilance" | "grasp" | "exchange" | "rapid";
export type Payment = { from: "action" | "pool" | "reaction" | "offhand" | "bonus" | "claws" | "vigilance" | "rapid"; n: number; of: number; label: string };
export type Attempt = { error: string } | { next: Turn; payment: Payment };
export const sunBolt = "sun-soul-radiant-sun-bolt";
export const sunSeries = "Луч сияющего солнца: ещё два";

/** This ranged spell attack replaces one attempt, not the whole action.
 * It does not use spell slots or the attack modifier of a casting class. */
export function sunAttack(sheet: Sheet): AttackInfo | undefined {
  if (!sheet.features.some(f => f.feature.id === sunBolt)) return;
  const die = sheet.actVars["cs.monk.martial_arts.dice_value"] || sheet.actVars.martial;
  if (!die) return;
  const dex = sheet.mods.dex;
  return {
    uid: sunBolt, name: "Луч сияющего солнца", range: "30 фт", ranged: { normal: 30 },
    toHit: calc([{ label: "ЛОВ", value: dex }, { label: "Бонус мастерства", value: sheet.prof.value }]),
    damage: add(dice(1, die), flat(dex)), damageType: "radiant", ability: "dex",
    damageParts: [`1к${die} (Боевые искусства)`, formatMod(dex) + " (ЛОВ)"],
    extra: [], props: [], notes: ["Дальнобойная атака заклинанием вместо одной атаки. Ячейка не нужна."],
    magical: true, proficient: true, melee: false, critFrom: 20,
  };
}

/** For an unmarked pair, derive the off-hand modifier using the same engine
 * as the inventory, without changing how the item is equipped. */
export function offHandAttack(c: Character, sheet: Sheet, uid: string) {
  if (offHandReason(c, uid)) return;
  const marked = c.inventory.find(i => i.equipped && i.offHand);
  if (marked && marked.uid !== uid) return;
  const view = marked ? sheet : derive({
    ...c, inventory: c.inventory.map(i => i.uid === uid ? { ...i, offHand: true } : i),
  });
  return view.attacks.find(a => a.uid === uid);
}

function eligibleOtherHand(t: Turn, sheet: Sheet, uid: string) {
  return sheet.items.some(({ item }) => item.equipped && item.uid !== uid && !!t.once?.["attack:light:" + item.uid]);
}

export function otherHandOptions(c: Character, sheet: Sheet) {
  const t = c.turn;
  if (!t?.once?.["attack:light"] || t.outsideTurn) return [];
  return sheet.attacks.filter(a => eligibleOtherHand(t, sheet, a.uid)).flatMap(a => offHandAttack(c, sheet, a.uid) ?? []);
}

const attacking = (t: Turn) => t.action?.split(", ").at(-1) === ATTACK_ACTION;

/** Count attempts from one Attack. A grant and an extra action stay separate. */
export function attemptsLeft(t: Turn, perAction: number) {
  if (t.outsideTurn) return 0;
  if (attacking(t) && (t.attacks ?? 0) < perAction) return perAction - (t.attacks ?? 0);
  return economyBlocked(t, "action") ? 0 : perAction;
}

export function canSkip(t: Turn, perAction: number) {
  return !t.outsideTurn && attacking(t) && (t.attacks ?? 0) > 0 && (t.attacks ?? 0) < perAction;
}

export function releaseAction(t: Turn, type: "action" | "bonus" | "reaction") {
  t[type] = null;
  if (t.spells) t.spells = t.spells.filter(spell => spell.economy !== type);
  if (type === "bonus") t.pool = null;
  if (type === "action") {
    delete t.attacks;
    for (const key of Object.keys(t.once ?? {})) if (key.startsWith("attack:")) delete t.once![key];
  }
}

export function finishTurn(t: Turn) {
  t.outsideTurn = true;
  delete t.attacks;
  delete t.pool;
  delete t.extraActions;
  endCreatureTurn(t);
  // Leave all three expenditures for review. A reaction is refreshed only by newTurn.
}

function markAttempt(t: Turn, sheet: Sheet, attack?: AttackInfo) {
  markOnce(t, "attack:attempt");
  if (!attack) return;
  if (attack.uid === sunBolt) {
    markOnce(t, "attack:sun");
    return;
  }
  const punch = attack.uid === "unarmed";
  markOnce(t, punch ? "attack:unarmed" : "attack:weapon");
  const base = sheet.items.find(({ item }) => item.uid === attack.uid)?.base;
  const w = base?.weapon;
  if (punch || base?.id === "shortsword" || (w?.cat === "simple" && w.range === "melee" &&
      !w.props.some(p => p === "two-handed" || p === "heavy"))) markOnce(t, "attack:monk");
  if (w?.range === "melee" && w.props.includes("light")) {
    markOnce(t, "attack:light");
    markOnce(t, "attack:light:" + attack.uid);
  }
}

/** Quote on a detached turn. The caller commits it once, after accepting the d20.
 * A shove never uses a punch granted by a bonus action. A reaction never uses
 * Extra Attack, even if the trigger happened while resolving our own action. */
export function quoteAttempt(t: Turn, sheet: Sheet, a: AttackInfo, type: AttemptType = "attack", bonusLabel?: string): Attempt {
  const next: Turn = { ...t, ...(t.pool && { pool: { ...t.pool } }) };
  if (type === "grasp") {
    if (!t.outsideTurn || t.reaction !== "Притяжение Стража" || !t.once?.["armorer-grasp"] || !a.melee)
      return { error: "После притяжения нужна одна рукопашная атака" };
    next.once = { ...t.once };
    delete next.once["armorer-grasp"];
    return { next, payment: { from:"reaction", n:1, of:1, label:"После притяжения" } };
  }
  if (type === "vigilance") {
    if (!t.outsideTurn || !a.melee || !sheet.features.some(f => f.feature.id === "cavalier-vigilant-defender"))
      return { error: "Особая реакция доступна на чужом ходу" };
    return { next, payment: { from: "vigilance", n: 1, of: 1, label: "Особая провоцированная атака" } };
  }
  if (type === "opportunity" || type === "ready" || type === "riposte") {
    if (type !== "ready" && !a.melee) return { error: "Выберите рукопашную атаку" };
    const reason = economyBlocked(t, "reaction");
    if (reason) return { error: reason };
    if (type === "riposte" && !sheet.resources.some(r => r.id === "superiority-dice" && r.max > r.used))
      return { error: "Нет костей превосходства" };
    const label = type === "ready" ? "Подготовленная атака" : type === "riposte" ? "Ответный удар" : bonusLabel || "Провоцированная атака";
    spendEconomy(next, "reaction", label);
    return { next, payment: { from: "reaction", n: 1, of: 1, label } };
  }
  if (t.outsideTurn) return { error: "Доступно в свой ход" };
  if (type === "exchange" || type === "rapid") {
    if (!sheet.features.some(f => f.feature.id === "samurai-rapid-strike") || a.uid === "unarmed")
      return { error: "Стремительный удар доступен с оружием" };
    if (type === "rapid") {
      if (!attacking(t) || !t.once?.["attack:rapid"] || t.once["rapid-paid"])
        return { error: "Стремительный удар уже недоступен" };
      markOnce(next, "rapid-paid");
      return { next, payment: { from: "rapid", n: 1, of: 1, label: "Стремительный удар" } };
    }
    if (t.once?.["samurai-rapid-strike"]) return { error: "Стремительный удар уже применён в этом ходу" };
  }
  if (type === "attack" && a.uid === "rage:claws" && t.once?.["attack:claws"] && !t.once["extra-claws"]) {
    markOnce(next, "extra-claws");
    return { next, payment: { from: "claws", n: 1, of: 1, label: "Дополнительная атака когтями" } };
  }
  if (type === "bonus") {
    const reason = economyBlocked(t, "bonus");
    if (reason || !bonusLabel) return { error: reason || "Нет доступной атаки за бонусное действие" };
    spendEconomy(next, "bonus", bonusLabel);
    return { next, payment: { from: "bonus", n: 1, of: 1, label: bonusLabel } };
  }
  if (type === "offhand") {
    const reason = economyBlocked(t, "bonus");
    if (reason) return { error: reason };
    if (!eligibleOtherHand(t, sheet, a.uid)) return { error: "Сначала атакуйте другим лёгким оружием" };
    const label = "Удар второй рукой";
    spendEconomy(next, "bonus", label);
    return { next, payment: { from: "offhand", n: 1, of: 1, label } };
  }
  const contest = type === "contest";
  const ownPool = t.pool?.label === sunSeries;
  const bypassPool = contest || type === "exchange" || ownPool !== (a.uid === sunBolt);
  if (bypassPool) delete next.pool;
  const step = attackStep(next, sheet.attacksPerAction, !contest && a.uid === "unarmed" ? "unarmed" : "weapon");
  if (bypassPool && t.pool) next.pool = { ...t.pool };
  if (step.from === "none") return { error: step.hint ?? "Нет доступных атак" };
  if (step.from === "pool") {
    const label = step.hint ?? "Дополнительная атака";
    const left = t.pool!.left;
    const of = label === "Шквал ударов" ? Math.max(2, left, t.once?.["flurry-total"] ?? 0)
      : ownPool ? Math.max(2, left) : left;
    return { next, payment: { from: "pool", n: of - left + 1, of, label } };
  }
  if (step.n === 1 && next.once) {
    next.once = { ...next.once };
    for (const key of Object.keys(next.once)) if (key.startsWith("attack:")) delete next.once[key];
  }
  markAttempt(next, sheet, contest ? undefined : a);
  if (type === "exchange") {
    markOnce(next, "samurai-rapid-strike");
    markOnce(next, "attack:rapid");
  }
  if (!contest && a.uid === "rage:claws") markOnce(next, "attack:claws");
  const origin = next.action?.includes(", ") ? "Всплеск · " : "";
  const label = origin + (step.of > 1 ? `Атака ${step.n} из ${step.of}` : "Действие Атака");
  return { next, payment: { from: "action", n: step.n, of: step.of, label } };
}

/** Thrown weapons keep the ability of the weapon, but cease to be melee attacks. */
export function aimed(a: AttackInfo, sheet: Sheet, thrown: boolean): AttackInfo {
  if (!thrown || !a.melee || !a.ranged) return a;
  const rage = a.ability === "str" ? sheet.rageDamage : 0;
  return {
    ...a, melee: false, reach: undefined,
    range: [a.ranged.normal, a.ranged.long].filter(Boolean).join("/") + " фт",
    damage: rage ? { ...a.damage, flat: a.damage.flat - rage } : a.damage,
    damageParts: a.damageParts.filter(p => !p.endsWith("(ярость)")),
  };
}

export function hitCards(cards: ActCard[], a: AttackInfo, sheet: Sheet, payment: Payment) {
  const weapon = sheet.items.find(({ item }) => item.uid === a.uid);
  const flurry = payment.from === "pool" && payment.label === "Шквал ударов";
  return cards.filter(card => {
    if (a.uid === sunBolt && card.on !== "hit") return false;
    if (!card.on || !hitMatches(card.on, a, flurry)) return false;
    // The 2014 unarmed strike is a melee weapon attack, but not a weapon.
    if (card.key === "divine-smite" && a.uid === "unarmed") return false;
    if (card.key === "sneak-attack") {
      const w = weapon?.base?.weapon;
      return w?.range === "ranged" || w?.props.includes("finesse") || weapon?.magic?.id === "sun-blade" ||
        a.uid === "soulknife-psychic-blades" || a.uid === "soulknife-second-blade";
    }
    return true;
  });
}
