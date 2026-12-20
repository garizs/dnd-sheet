import { useState } from "react";
import { actsFor } from "../../data/personal";
import { damageTypeById } from "../../data/catalog";
import { actCards, type ActCard } from "../../rules/acts";
import { usePoints } from "../../rules/abilityUse";
import { hitCards, quoteAttempt } from "../../rules/attempt";
import { abilityShort, derive } from "../../rules/derive";
import { criticalDice, dice, flat, formatDice, formatMod } from "../../rules/dice";
import type { PaidDamage } from "../../rules/pendingAttack";
import {
  ARCHERY, GIANT, GUARDED, MARK, PRECISION, PSI, RAPID, RETALIATE, RIPOSTE, SHOT, STRIKE, SUPERIORITY,
  bow, die, fighterBonus, fighterEnd, fighterStart, maneuver, maneuverDC, ordinaryThisTurn, remaining,
  runeActive, shot, useShot,
} from "../../rules/profiles/fighter";
import { fighter, warrior } from "../../rules/profiles/warrior";
import { economyReason, markOnce, spendEconomy, turnMut } from "../../rules/turn";
import { activeEffects, endSpellEffect, healCharacter, setManualCondition } from "../../rules/vitals";
import { GameRow } from "../GameRow";
import { useActInfo } from "../AbilityInfo";
import type { AttackProfile, AttackRider, HitContext, Shoot } from "../attackProfiles";
import { damageId } from "../DamageType";
import { ResourcePrice } from "../Resources";
import { weaponArt, weaponBlock } from "../tabs/useWeaponAttack";
import { SurgeButton } from "./fighter.profile";
import { change, Confirmation, Target, type Hero } from "./WarriorControls";

function Status({ c, sheet }: Hero) {
  const state = c.profiles?.warrior ?? {};
  const t = c.turn;
  const mental = ["charmed","frightened"];
  const cl = fighter(c)!;
  const opening = cl.subclassId === "psi-warrior" && cl.level >= 10 && (!t || t.once?.[GUARDED] === 1) &&
    !t?.action && !t?.bonus && !t?.reaction && !t?.outsideTurn && c.conditions.some(id => mental.includes(id));
  const guard = opening && remaining(c, sheet, PSI) > 0;
  return <>
    {opening && <div className="game-group">
      <GameRow title="Защищённый разум" art={"feature:" + GUARDED}
        detail={guard ? "Начало хода · снять испуг и очарование" : "Псионические кости закончились"}
        price={<ResourcePrice id={PSI} n={1} />} muted={!guard}
        onTap={guard ? () => change(c, "Защищённый разум", x => {
          if (!usePoints(x, sheet, PSI, 1)) return;
          for (const e of activeEffects(x)) if (e.target === "self" && mental.includes(e.condition ?? "")) endSpellEffect(x, e.id);
          for (const id of mental) setManualCondition(x, id, false);
          if (x.turn?.once) delete x.turn.once[GUARDED];
          markOnce(turnMut(x), "guarded-mind-paid");
        }) : undefined} />
    </div>}
    {state.allies && <div className="play-state">{state.allies}
      <button className="ghost" onClick={() => change(c, "Вдохновляющий всплеск", x => { delete warrior(x).allies; })}>Готово</button></div>}
    {state.spirit && <div className="play-state">Боевой дух · преимущество на атаки оружием до конца хода</div>}
    {!!state.giant && <div className="play-state">Мощь великана · {state.giant} раундов · преимущество СИЛ</div>}
    {state.curse && <div className="play-state">{state.curse} · помеха на следующий спасбросок от вашего заклинания
      <button className="ghost" onClick={() => change(c, "Мистический удар", x => { delete warrior(x).curse; })}>Спасбросок сделан</button>
    </div>}
    {state.marked && <div className="game-group">
      <GameRow art={"feature:" + MARK} title={"Непоколебимая метка · " + state.marked}
        detail="В 5 фт броски атаки по другим с помехой" price={remaining(c, sheet, MARK) + "/" + Math.max(1, sheet.mods.str)} />
      {!state.markExpires && <Confirmation label="Цель ранила другое существо" checked={!!state.wounded}
        set={value => change(c, "Цель метки", x => { warrior(x).wounded = value; })} />}
    </div>}
  </>;
}

function Before({ c, sheet, shoot }: Hero & { shoot: Shoot }) {
  const [target, set] = useState("");
  const t = c.turn ?? {};
  const cl = fighter(c);
  if (cl?.subclassId !== "samurai" || cl.level < 15 || t.outsideTurn || c.pendingAttack) return null;
  const again = t.once?.["attack:rapid"] && c.profiles?.warrior?.rapidTarget;
  if (!again && t.once?.[RAPID]) return null;
  const type = again ? "rapid" : "exchange";
  const attacks = sheet.attacks.filter(a => a.uid !== "unarmed");
  if (!attacks.length) return null;
  const options = <div className="game-group">{attacks.map(a => {
    const offer = quoteAttempt(t, sheet, a, type);
    const why = weaponBlock(c, a) || ("error" in offer && offer.error);
    return <GameRow key={a.uid} title={a.name} art={weaponArt(c, a)} detail={why || formatDice(a.damage)}
      price={"к20 " + formatMod(a.toHit.value)} muted={!!why || !again && !target.trim()}
      onTap={why || !again && !target.trim() ? undefined : () => shoot(a, type, false, false, target)} />;
  })}</div>;
  return again ? <div className="aa-form" data-rapid="extra">
    <b>Стремительный удар · {again}</b><span>Ещё одна атака по той же цели</span>{options}
  </div> : <details className="aa-base" data-rapid="exchange">
    <summary>Стремительный удар · обменять преимущество</summary>
    <div className="aa-form"><Target label="Общая цель двух атак" value={target} set={set} />
      <span>Раз за ход. Первый к20 без преимущества. При помехе обмен невозможен.</span>{options}
    </div>
  </details>;
}

function After({ c, sheet, shoot }: Hero & { shoot: Shoot }) {
  const cl = fighter(c)!;
  const info = useActInfo(c, sheet);
  const cards = actCards(c, sheet, actsFor(c));
  const precision = cards.find(k => k.key === PRECISION);
  const offer = fighterBonus(c);
  const reprisal = offer === RETALIATE;
  const reason = economyReason(c, "bonus") ?? (reprisal && !remaining(c, sheet, MARK) ? "Нет применений метки" : undefined);
  const archery = cl.subclassId === "arcane-archer";
  return <>
    {offer && <div className="game-group">
      {sheet.attacks.filter(a => a.uid !== "unarmed" && (!reprisal || a.melee)).map(a => <GameRow
        key={a.uid} art={weaponArt(c, a)} title={offer + " · " + a.name}
        detail={reason || (reprisal ? c.profiles?.warrior?.reprisal + " · преимущество · +" + Math.floor(cl.level / 2) + " к урону" : "После заклинания · один удар")}
        price={"▲ " + formatMod(a.toHit.value)} muted={!!reason} onTap={reason ? undefined : () => shoot(a, "bonus", false, false, offer)} />)}
    </div>}
    {precision && <details className="aa-base">
      <summary>Варианты атаки · Сл {maneuverDC(c, sheet)}</summary>
      <div className="game-group">
        <GameRow title="Точная атака" detail={"К следующему попаданию +1к" + die(c)}
          art={"feature:" + PRECISION} selected={!!c.profiles?.warrior?.precision} price={<ResourcePrice id={SUPERIORITY} n={1} />}
          muted={!!c.pendingAttack || !remaining(c, sheet, SUPERIORITY)}
          onInfo={() => info.showInfo(precision)} onTap={c.pendingAttack || !remaining(c, sheet, SUPERIORITY) ? undefined : () => change(c, precision.name, x => {
            warrior(x).precision = !c.profiles?.warrior?.precision;
          })} />
      </div>
      <div className="play-modes">{(["str", "dex"] as const).map(stat =>
        <button key={stat} className="secondary" aria-pressed={(c.profiles?.warrior?.maneuverAbility ??
          (sheet.mods.dex > sheet.mods.str ? "dex" : "str")) === stat} onClick={() => change(c, "Сложность приёмов", x => {
          warrior(x).maneuverAbility = stat;
        })}>{abilityShort(stat)} · Сл {8 + sheet.prof.value + sheet.mods[stat]}</button>)}</div>
    </details>}
    {archery && <details className="aa-base">
      <summary>Варианты · Выстрелы {remaining(c, sheet, ARCHERY)}/2</summary>
      {cards.filter(k => shot(k.key)).map(k => <GameRow key={k.id} title={k.name} art={"feature:" + k.key}
        detail={c.turn?.once?.[ARCHERY] ? "Уже в этот ход" : k.on ? "При попадании из лука" : "Вместо атаки"}
        onInfo={() => info.showInfo(k)} />)}
    </details>}
    <SurgeButton c={c} sheet={sheet} />
    {info.dialog}
  </>;
}

function Named({ inputs, field }: Pick<HitContext, "inputs"> & { field: "curse" | "mark" }) {
  const [value, set] = useState(inputs[field] ?? "");
  return <Target value={value} set={v => { set(v); inputs[field] = v; }} />;
}
function Size({ inputs }: Pick<HitContext, "inputs">) {
  const [value, set] = useState(inputs.huge ?? false);
  return <Confirmation label="Цель крупнее Большой" checked={value} set={v => { set(v); inputs.huge = v; }} />;
}

function extraWeaponDie(d: PaidDamage, n: number, name: string) {
  const expr = dice(1, n);
  d.extra.push({ label: name, expr, type: d.type });
  d.note += "\n" + name + " · +" + formatDice(criticalDice(expr, d.crit)) + " " + (damageTypeById[d.type ?? ""]?.name ?? "");
}

function move(ctx: HitContext, card: ActCard): AttackRider {
  const { c, sheet, payment } = ctx;
  const { inputs } = ctx;
  const trip = card.key === "maneuver-trip-attack";
  const used = payment.label === "Ответный удар" || c.profiles?.warrior?.precisionUsed;
  const reason = used ? "Приём уже применён" : !remaining(c, sheet, SUPERIORITY) ? "Кости закончились" :
    economyReason(c, card.economy) ?? undefined;
  return {
    id: card.id, label: card.name, art: "feature:" + card.key,
    sub: "+1к" + die(c) + " к урону" + (card.save ? " · " + abilityShort(card.save.ability) + " против " + maneuverDC(c, sheet) : ""),
    price: <ResourcePrice id={SUPERIORITY} n={1} />, choice: "При попадании", fullRow: true,
    onInfo: () => ctx.showInfo?.(card), control: trip ? <Size inputs={inputs} /> : undefined,
    reason, disabled: !!reason,
    apply(x, d) {
      if (x.profiles?.warrior?.precisionUsed || used) return "На эту атаку уже потрачена кость превосходства.";
      if (economyReason(x, card.economy) || !usePoints(x, sheet, SUPERIORITY, 1)) return "Приём уже недоступен.";
      spendEconomy(turnMut(x), card.economy, card.name);
      const huge = trip && inputs.huge;
      if (card.dice?.kind === "damage") extraWeaponDie(d, die(c), card.name);
      if (card.save && !huge) d.note += "\nЦель · " + abilityShort(card.save.ability) + " против " + maneuverDC(c, sheet) +
        " · " + (trip ? "при провале сбита с ног" : card.save.effect ?? card.summary);
      else d.note += "\n" + (huge ? "Цель крупнее Большой · без спасброска" : card.summary);
    },
  };
}

function magicShot(ctx: HitContext, card: ActCard): AttackRider {
  const { c, sheet } = ctx;
  const reason = c.turn?.once?.[ARCHERY] ? "Уже в этот ход" : !remaining(c, sheet, ARCHERY) ? "До короткого отдыха" : undefined;
  return {
    id: card.id, label: card.name, art: "feature:" + card.key, choice: SHOT, fullRow: true,
    sub: [card.dice?.text, card.area, card.save && abilityShort(card.save.ability) + " против " + card.save.dc].filter(Boolean).join(" · "),
    onInfo: () => ctx.showInfo?.(card), disabled: !!reason, reason, price: <ResourcePrice id={ARCHERY} n={1} />,
    apply(x, d) {
      if (x.turn?.once?.[ARCHERY] || !remaining(x, sheet, ARCHERY)) return "Магический выстрел больше недоступен.";
      useShot(x);
      if (card.dice?.kind === "damage") d.extra.push({
        label: card.dice.type || card.name, type: damageId(card.dice.type), expr: card.dice.expr,
      });
      d.note += "\n" + card.name + " · " + (card.key === "arcane-shot-bursting-arrow" ?
        "Цель и все существа в 10 фт от неё получают " + card.dice?.text + " силовым полем" : card.summary);
      if (card.save) d.note += " · " + abilityShort(card.save.ability) + " против " + card.save.dc;
    },
  };
}

function riders(ctx: HitContext): AttackRider[] {
  const { c, sheet, a, payment } = ctx;
  const cl = fighter(c)!;
  const result: AttackRider[] = [];
  const all = actCards(c, sheet, actsFor(c));
  for (const card of hitCards(all, a, sheet, payment)) {
    if (maneuver(card.key)) result.push(move(ctx, card));
    if (shot(card.key) && payment.from === "action" && bow(sheet, a)) result.push(magicShot(ctx, card));
    if (card.key === MARK && a.melee) {
      result.push({
        id: card.id, label: "Непоколебимая метка", art: "feature:" + MARK, sub: "Без расхода · до конца следующего хода",
        onInfo: () => ctx.showInfo?.(card), control: <Named inputs={ctx.inputs} field="mark" />,
        apply(x, d) {
          const name = ctx.inputs.mark?.trim();
          if (!name) return "Укажите цель метки.";
          const state = warrior(x);
          state.marked = name;
          delete state.wounded;
          delete state.markExpires;
          d.note += "\nНепоколебимая метка · " + name;
        },
      });
    }
  }
  if (cl.subclassId === "eldritch-knight" && cl.level >= 10 && a.uid !== "unarmed") {
    const key = "eldritch-knight-eldritch-strike";
    result.push({
      id: key, art: "feature:" + key, label: "Мистический удар", sub: "Помеха на следующий спасбросок",
      control: <Named inputs={ctx.inputs} field="curse" />,
      apply(x, d) {
        const name = ctx.inputs.curse?.trim();
        if (!name) return "Укажите цель Мистического удара.";
        const state = warrior(x);
        state.curse = name;
        state.curseRenew = !x.turn?.outsideTurn;
        d.note += "\nМистический удар · " + name;
      },
    });
  }
  if (c.profiles?.warrior?.giant && !c.turn?.outsideTurn && !c.turn?.once?.[GIANT]) {
    const n = cl.level >= 18 ? 10 : cl.level >= 10 ? 8 : 6;
    result.push({
      id: GIANT, art: "feature:" + GIANT, label: "Мощь великана", sub: "+1к" + n + " · раз в ваш ход",
      apply(x, d) {
        if (x.turn?.once?.[GIANT] || !x.profiles?.warrior?.giant) return "Мощь великана уже недоступна.";
        markOnce(turnMut(x), GIANT); extraWeaponDie(d, n, "Мощь великана");
      },
    });
  }
  return result;
}

export default {
  classId: "fighter",
  Before, After, Status, riders,
  start(x) {
    fighterStart(x);
    const cl = fighter(x)!;
    if (cl.subclassId === "champion" && cl.level >= 18 && x.hp.current > 0) {
      const s = derive(x);
      if (x.hp.current <= s.hpMax.value / 2) healCharacter(x, s, 5 + s.mods.con);
    }
  },
  end: fighterEnd,
  allow(card, ctx) {
    if (card.key === STRIKE || card.key === MARK || maneuver(card.key) || shot(card.key)) return false;
    if (card.key.startsWith("rune-")) return runeActive(ctx.c, card.key);
    return true;
  },
  bonusLabel({ c, a, sheet }) {
    const label = fighterBonus(c);
    if (a.uid === "unarmed" || label === RETALIATE && (!a.melee || !remaining(c, sheet, MARK))) return;
    return label;
  },
  advantage({ c, payment, a }) {
    if (payment.label === RETALIATE) return "Непоколебимая метка";
    if (c.profiles?.warrior?.spirit && a.uid !== "unarmed" && !c.turn?.outsideTurn) return "Боевой дух";
  },
  attemptReason({ c, payment }) {
    if (payment.from === "vigilance" && (ordinaryThisTurn(c) || c.profiles?.warrior?.special)) return "Особая реакция недоступна.";
    if (payment.from === "reaction" && c.profiles?.warrior?.special) return "В этом ходу уже потрачена особая реакция.";
    if (payment.label === "Ответный удар" && !c.choices["battle-master-maneuvers"]?.includes(RIPOSTE)) return "Этот приём не изучен.";
  },
  attempt(x, { payment, sheet }) {
    if (payment.from === "vigilance") warrior(x).special = true;
    if (payment.label === RETALIATE) { usePoints(x, sheet, MARK, 1); delete warrior(x).reprisal; }
    if (payment.label === "Ответный удар") usePoints(x, sheet, SUPERIORITY, 1);
  },
  miss(x) {
    if (x.profiles?.warrior) delete x.profiles.warrior.precisionUsed;
  },
  hit(x, d, { payment }) {
    if (x.profiles?.warrior) delete x.profiles.warrior.precisionUsed;
    if (payment.label === "Ответный удар") extraWeaponDie(d, die(x), "Ответный удар");
    if (payment.label === RETALIATE) {
      const amount = Math.floor(fighter(x)!.level / 2);
      d.extra.push({ label: "Непоколебимая метка", expr: flat(amount), type: d.type });
      d.note += "\nНепоколебимая метка · +" + amount;
    }
  },
  damage(x, pending, result) {
    if (pending.last.picked?.includes("rune-fire#1")) {
      warrior(x).fireRoll = result.id;
      delete warrior(x).restrained;
    }
    if (fighter(x)?.subclassId === "psi-warrior" && !x.turn?.outsideTurn && !x.turn?.once?.["psionic-strike"] &&
      result.total > 0 && pending.uid !== "unarmed" && pending.payment.from !== "reaction") warrior(x).psionic = result.id;
  },
} satisfies AttackProfile;
