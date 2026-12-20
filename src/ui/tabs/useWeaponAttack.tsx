import { useState } from "react";
import { actsFor } from "../../data/personal";
import { actCards, type ActCard } from "../../rules/acts";
import { actArt } from "../../rules/abilityList";
import { aimed, hitCards, offHandAttack, quoteAttempt, sunAttack, sunBolt, type AttemptType, type Payment } from "../../rules/attempt";
import type { Character } from "../../rules/character";
import { divineSmiteDice } from "../../rules/combat";
import { availableResourceSlots, spendResourceSlot, type ResourceSlot as SlotChoice } from "../../rules/resources";
import { slotKey } from "../../rules/resourcesSlot";
import { abilityShort, derive, type AttackInfo, type Sheet } from "../../rules/derive";
import { add, criticalDice, flat, formatDice, formatMod, parseDice } from "../../rules/dice";
import { ammoFor, spendAmmo } from "../../rules/itemGear";
import type { PendingAttack } from "../../rules/pendingAttack";
import { warrior } from "../../rules/profiles/warrior";
import { planHit, turnOf, usedThisTurn } from "../../rules/turn";
import { undoChanges } from "../../rules/undo";
import { blockedTurn, getSpellEffect } from "../../rules/vitals";
import { useStore, type RollResult } from "../../state/store";
import { tableActs } from "../../table/bridge";
import { palmName, useActInfo } from "../AbilityInfo";
import { blocked, canPayResources, spendCost } from "../Acts";
import { itemArt } from "../Art";
import { SlotPrice, slotName } from "../Cost";
import { damageId } from "../library/damage";
import { EffectsPreview } from "../library/Mechanics";
import { attackProfiles, profileWeapon, type HitContext } from "../attackProfiles";
import { rollCheck, rollDamage } from "../roll";
import { damagePlan, guaranteed, hitEffects } from "./attackDamage";

type Rider = NonNullable<RollResult["riders"]>[number];
type Smite = NonNullable<PendingAttack["smite"]>;
const sameSlot = (candidate:SlotChoice, selected?:Pick<SlotChoice,"level"|"source"|"created">) =>
  candidate.level === selected?.level && slotKey(candidate) === slotKey(selected);

export function weaponArt(c: Character, a: AttackInfo) {
  if (a.uid === sunBolt) return "feature:" + sunBolt + "#0";
  for (const p of attackProfiles(c)) {
    const art = p.art?.(c, a);
    if (art) return art;
  }
  const it = c.inventory.find(i => i.uid === a.uid);
  return it ? itemArt(it) : "feature:unarmed-strike";
}

function smiteDice(k: ActCard, slot: SlotChoice, undead: boolean) {
  if (k.key !== "divine-smite" || !k.dice) return k;
  const expr = divineSmiteDice(slot.level, undead);
  return { ...k, name: `${k.name} · ${slotName(slot)}${undead ? " · нежить или исчадие" : ""}`,
    dice: { ...k.dice, expr, text: formatDice(expr) } };
}

function SmitePrice({ slots, selected, change }: { slots: SlotChoice[]; selected: () => Smite | undefined; change: (value: Smite) => void }) {
  const [pick, setPick] = useState(selected);
  const critical = useStore(s => s.lastRoll?.crit);
  const slot = slots.find(s => sameSlot(s,pick));
  const choose = (s: SlotChoice, undead: boolean) => {
    const value = { source: s.source, level: s.level, created: s.created, undead };
    setPick(value);
    change(value);
  };
  return <div className="smite-picker">
    <div className="smite-choices">
      {slots.map(s => <button key={slotKey(s)} type="button" aria-label={slotName(s) + " · " + s.left} aria-pressed={s === slot}
        onClick={() => choose(s, !!pick?.undead)}>
        <SlotPrice slot={s} mode="choice" />
      </button>)}
    </div>
    {slot && <>
      <label className="row"><input type="checkbox" checked={!!pick?.undead}
        onChange={e => choose(slot, e.target.checked)} />Нежить или исчадие</label>
      <EffectsPreview parts={[{ kind:"damage", type:"radiant",
        formula:formatDice(criticalDice(divineSmiteDice(slot.level, pick?.undead), critical)),
        note:critical ? "крит ×2" : undefined }]} />
    </>}
  </div>;
}

export function withUndo(before: Character, text: string) {
  const st = useStore.getState();
  const after = st.chars[before.id];
  if (!after || before === after || tableActs()) return;
  st.notify({ text, action: { label: "Отменить", run: () => {
    const state = useStore.getState();
    if (!tableActs() && state.currentId === before.id)
      state.update(before.id, x => undoChanges(x, before, after));
  } } });
}

export function weaponBlock(c: Character, a: AttackInfo) {
  const ammo = ammoFor(c, a.uid);
  return blockedTurn(c) ?? (ammo && !ammo.selected ? `Нужен боеприпас «${ammo.name}»` : null);
}

function hitExtras(c: Character, a: AttackInfo, cards: ActCard[]) {
  const mark = getSpellEffect(c, "hunters-mark")?.targetName;
  const hex = getSpellEffect(c, "hex")?.targetName;
  const extras = a.extra.filter(part => part.when && !guaranteed(part) &&
    part.when !== "пока клинок пылает" && !cards.some(k => part.when?.startsWith(k.name))).map((part, i) => {
      if (part.when?.startsWith("Метка охотника"))
        return { ...part, id:"mark:" + (mark ?? ""), art:"spell:hunters-mark", when: mark ? "Метка охотника · " + mark : part.when };
      return { ...part, id:"extra:" + i, art:"damage:" + part.type };
    });
  // A resumed choice belongs to the same spell and the same named target.
  if (c.concentration === "hex") extras.push({
    type:"necrotic", dice:"1к6", when:"Сглаз · " + (hex || "по отмеченной цели"),
    art:"spell:hex", id:"hex:" + (hex ?? ""),
  });
  return extras;
}

function snapshot(roll: RollResult, picked?: string[]) {
  const { id, label, dice, total, at, parts, face, faces, crit, fumble, note, applied, forcedHit, blessed, critFrom } = roll;
  return { id, label, dice, total, at, parts, face, faces, crit, fumble, note, picked, applied, forcedHit, blessed, critFrom };
}

function chosenAttack(c: Character, sheet: Sheet, uid: string, hand: boolean) {
  for (const p of attackProfiles(c)) {
    const a = p.extraWeapon?.(c, sheet, uid);
    if (a) return a;
  }
  return uid === sunBolt ? sunAttack(sheet) : hand ? offHandAttack(c, sheet, uid) : sheet.attacks.find(a => a.uid === uid);
}

function sneakRiders(riders: Rider[], mode: PendingAttack["mode"], ctx: HitContext) {
  return riders.map(r => {
    if (!r.id.startsWith("sneak-attack#")) return r;
    const value: Rider = {
      ...r, disabled: r.disabled || mode === "disadvantage",
      reason: r.reason ?? (mode === "disadvantage" ? "Помеха исключает Скрытую атаку" : undefined),
      detail: mode === "advantage" ? "Преимущество" : "Другой дееспособный враг цели в 5 фт от неё",
    };
    return attackProfiles(ctx.c).reduce((current, p) => p.sneakOptions?.(current, mode, ctx) ?? current, value);
  });
}

/** Mutations only happen on acceptance of an attempt or its outcome. The
 * persisted object contains plain roll data. Callbacks and prices are rebuilt
 * against the selected hero, never taken from roll history. */
export type WeaponInfo = AttackInfo & { reason?: string; offhand?: boolean };
export function useWeaponAttack(c: Character, sheet: Sheet, info: (a: WeaponInfo) => void) {
  const { showInfo, dialog } = useActInfo(c, sheet);
  return { ...personalAttack(c, sheet, info, showInfo), dialog };
}

export function personalAttack(c: Character, sheet: Sheet, info?: (a: WeaponInfo) => void, showInfo?: (card: ActCard) => void) {
  const current = () => {
    const st = useStore.getState();
    return st.currentId === c.id && !tableActs() ? st.chars[c.id] : undefined;
  };
  const fail = (text: string) => {
    useStore.getState().notify({ text });
    return false;
  };
  const update = (mut: (x: Character) => void, label?: string) => useStore.getState().update(c.id, mut, label);
  const miss = (id?: string) => {
    const pending = current()?.pendingAttack;
    if (!pending || pending.damage || pending.last.id !== id) return false;
    update(x => {
      for (const p of attackProfiles(x)) p.miss?.(x);
      delete x.pendingAttack;
    });
  };

  const showDamage = (pending: PendingAttack, art: string) => {
    const d = pending.damage!;
    rollDamage(`Урон: ${d.name}`, d.expr, {
      art, subtitle: "Урон", attackId: pending.uid, damageType: d.type, extraDamage: d.extra,
      crit: d.crit, criticalExtra: d.criticalExtra, partsText: d.parts, note: d.note,
      beforeRoll: () => current()?.pendingAttack?.last.id === pending.last.id,
      onResult: () => {
        const roll = useStore.getState().lastRoll;
        if (current()?.pendingAttack?.last.id === pending.last.id)
          update(x => {
            if (roll) for (const p of attackProfiles(x)) p.damage?.(x, x.pendingAttack!, roll);
            delete x.pendingAttack;
          });
      },
    });
  };

  function decision(actor: Character, s: Sheet, a: AttackInfo, payment: Payment, saved?: PendingAttack) {
    const art = payment.from === "pool" && payment.label === "Шквал ударов" ? "feature:flurry-of-blows" : weaponArt(actor, a);
    const profiles = attackProfiles(actor);
    const ctx: HitContext = { c: actor, sheet: s, payment, a, saved, showInfo, inputs: structuredClone(saved?.inputs ?? {}) };
    const snapshotInputs = () => Object.keys(ctx.inputs).length ? structuredClone(ctx.inputs) : undefined;
    const cards = hitCards(actCards(actor, s, actsFor(actor)), a, s, payment)
      .filter(k => profiles.every(p => p.allow?.(k, ctx) !== false));
    const custom = profiles.flatMap(p => p.riders?.(ctx) ?? []);
    const extra = hitExtras(actor, a, cards);
    const slots = availableResourceSlots(actor, s);
    let smite = saved?.smite;
    if (!smite && slots.length === 1) smite = { source: slots[0].source, level: slots[0].level, created: slots[0].created, undead: false };
    let acceptedId = saved?.last.id;
    const valid = () => {
      const now = current();
      return now?.pendingAttack && !now.pendingAttack.damage && now.pendingAttack.last.id === acceptedId ? now : undefined;
    };
    const riders: Rider[] = cards.map(k => {
      const cost = k.cost;
      const open = k.key === "open-hand-technique";
      const why = blocked(k, actor, s) ??
        (k.perTurn && usedThisTurn(turnOf(actor), k.key) >= k.perTurn ? "Уже применено в этом ходу" : undefined);
      const disabled = !!why;
      const choice = open ? "При попадании" : undefined;
      const damage = k.dice?.kind === "damage" && k.key !== "divine-smite" ? k.dice : undefined;
      const preview = damage && hitEffects(damage.expr,
        damageId(damage.type) ?? (k.key === "sneak-attack" ? a.damageType : undefined));
      const save = !open && k.key !== "stunning-strike" && k.save;
      return {
        id: k.id, label: open ? palmName(k) : k.name,
        art: actArt(k, actor, s, !a.melee), onInfo: showInfo && (() => showInfo(k)), choice,
        disabled, reason: why, ...preview,
        detail: open || k.key==="stunning-strike" || k.key==="divine-smite" ? undefined : [
          save && { kind:"save", ability:abilityShort(save.ability), dc:save.dc }, k.when,
        ],
        critOnly: /^критическ/i.test(k.when ?? ""),
        price: cost && "res" in cost ? { kind:"resource", id:cost.res, n:cost.n, c:actor, sheet:s } : undefined,
        control: k.key === "divine-smite" && slots.length > 0
          ? <SmitePrice slots={slots} selected={() => smite} change={value => { smite = value; }} /> : undefined,
      };
    });
    riders.push(...custom);
    extra.forEach(part => riders.push({
      id: part.id, label: part.when!, art: part.art,
      ...hitEffects(parseDice(part.dice), part.type),
    }));
    return {
      art, subtitle: "На попадание", riders: sneakRiders(riders, saved?.mode ?? "normal", ctx), onInfo: info && (() => info({ ...a, offhand: payment.from === "offhand" })),
      remember: (r: RollResult, mode: PendingAttack["mode"], thrown: boolean, long: boolean) => {
        acceptedId = r.id;
        const ammo = ammoFor(actor, a.uid);
        const arrow = ammo && { name: ammo.name, bonus: ammo.bonus };
        const p = { uid: a.uid, mode, thrown, long, payment, arrow, last: snapshot(r) };
        update(x => { x.pendingAttack = p; });
        if (riders.some(r => r.id.startsWith("sneak-attack#")))
          useStore.setState({ lastRoll: { ...r, riders: sneakRiders(riders, mode, ctx) } });
      },
      onDismiss: (r: RollResult, picked: string[]) => {
        if (!valid() || r.id !== acceptedId) return;
        // Only a fresh decision reconstructed from this snapshot may resolve it.
        acceptedId = undefined;
        update(x => {
          x.pendingAttack!.last = snapshot(r, picked);
          x.pendingAttack!.smite = smite;
          x.pendingAttack!.inputs = snapshotInputs();
        });
      },
      onMiss: () => valid() ? miss(acceptedId) : false,
      followUp: {
        label: "Урон",
        run(crit: boolean, picked: string[]) {
          const now = valid();
          if (!now) return false;
          const pending = now.pendingAttack!;
          if (pending.last.fumble) return fail("Естественная 1 · промах");
          const turn = turnOf(now);
          if (payment.from === "vigilance" ? !turn.outsideTurn || !now.profiles?.warrior?.special :
              payment.from === "reaction" ? turn.reaction !== (payment.label === "После притяжения" ? "Притяжение Стража" : payment.label) :
              turn.outsideTurn || (payment.from === "action" ? turn.attacks !== payment.n :
                payment.from === "rapid" ? !turn.once?.["rapid-paid"] :
                payment.from === "claws" ? !turn.once?.["extra-claws"] : !turn.bonus))
            return fail("Отметки хода изменились. Восстановите оплаченную попытку или отметьте промах.");
          const derived = derive(now);
          const nowCtx = { ...ctx, c: now, sheet: derived, saved: pending };
          const eligible = hitCards(actCards(now, derived, actsFor(now)), a, derived, payment)
            .filter(k => profiles.every(p => p.allow?.(k, nowCtx) !== false));
          const chosen = eligible.filter(k => picked.includes(k.id));
          if (pending.mode === "disadvantage" && chosen.some(k => k.key === "sneak-attack"))
            return fail("При помехе Скрытая атака недоступна.");
          const options = extra.filter(part => picked.includes(part.id));
          const selected = custom.filter(k => picked.includes(k.id));
          const choices = riders.flatMap(k => picked.includes(k.id) && k.choice ? [k.choice] : []);
          if (chosen.length + options.length + selected.length !== picked.length ||
              new Set(picked).size !== picked.length || new Set(choices).size !== choices.length ||
              selected.some(k => k.disabled || k.critOnly && !crit) ||
              chosen.filter(k => k.key === "open-hand-technique").length > 1 ||
              !canPayResources(now, chosen) || chosen.some(k => blocked(k, now, derived)))
            return fail("Умение недоступно. Проверьте условия и снимите выбор, чтобы бросить обычный урон.");
          const slots = availableResourceSlots(now, derived);
          const slot = slots.find(s => sameSlot(s,smite));
          const useSmite = chosen.some(k => k.key === "divine-smite");
          if (useSmite && !slot) return fail("Выберите доступную ячейку для Божественной кары.");
          // The core planner distinguishes level and pact, but treats a created
          // slot as ordinary. Reserve the explicit choice first, then verify
          // the precise bank again for every payment on the detached draft.
          const ordered = useSmite && slot ? [slot, ...slots.filter(s => s !== slot)] : slots;
          const plan = planHit(turnOf(now), chosen, derived.attacksPerAction, !!now.toggles.rage, ordered, useSmite ? slot : undefined);
          if (!plan) return fail("Проверьте остаток ячеек и ограничения приёмов на этот ход.");
          const resolved = chosen.map(k => slot ? smiteDice(k, slot, !!smite?.undead) : k);
          const damage = damagePlan({ ...a, extra: [...a.extra.filter(guaranteed), ...options] }, crit, derived, resolved);
          const spent: string[] = [];
          const draft = structuredClone(now);
          draft.turn = plan.next;
          for (const { card, slot: planned } of plan.selected) {
            if (planned) {
              const currentSheet = derive(draft);
              const pay = availableResourceSlots(draft, currentSheet).find(s => sameSlot(s,planned));
              if (!pay || card.key === "divine-smite" && !sameSlot(pay,smite) || !spendResourceSlot(draft, currentSheet, pay))
                return fail("Ячейка больше недоступна. Выберите другую.");
              spent.push(slotName(pay));
            } else {
              const price = spendCost(draft, derived, card);
              if (price) spent.push(price);
            }
          }
          for (const rider of selected) {
            const error = rider.apply(draft, damage, picked);
            if (error) return fail(error);
          }
          for (const p of profiles) {
            const error = p.hit?.(draft, damage, nowCtx, picked);
            if (error) return fail(error);
          }
          const label = [...chosen.map(k => k.name), ...selected.map(k => k.label)].join(", ") || a.name;
          draft.pendingAttack = { ...pending, last: { ...pending.last, picked }, smite, inputs: snapshotInputs(), damage };
          update(x => Object.assign(x, draft), label);
          if (spent.length || selected.length) withUndo(now, label + (spent.length ? " · −" + spent.join(", ") : ""));
          showDamage(draft.pendingAttack, art);
        },
      },
    };
  }

  function resume() {
    const actor = current();
    const p = actor?.pendingAttack;
    if (!actor || !p) return;
    const sheet = derive(actor);
    const original = chosenAttack(actor, sheet, p.uid, p.payment.from === "offhand");
    if (p.damage) return showDamage(p, original ? weaponArt(actor, original) : "");
    if (!original) return fail("Оружие снято. Верните его в руки или завершите попытку промахом.");
    let a = profileWeapon(actor, sheet, aimed(original, sheet, !!p.thrown));
    if (p.arrow) {
      const after = ammoFor(actor, p.uid)?.bonus ?? 0;
      const delta = p.arrow.bonus - after;
      if (delta) a = { ...a, damage: add(a.damage, flat(delta)),
        damageParts: [...a.damageParts, formatMod(delta) + " (использованная стрела)"] };
    }
    const { remember: _remember, ...options } = decision(actor, sheet, a, p.payment, p);
    useStore.setState({ lastRoll: { ...p.last, contextKind: "attack", attackId: p.uid, ability: a.ability, ...options } });
  }

  function shoot(attack: AttackInfo, type: AttemptType = "attack", thrown = false, long = false, label?: string) {
    const actor = current();
    if (!actor) return;
    if (actor.pendingAttack) return resume();
    const s = actor === c ? sheet : derive(actor);
    const rapid = type === "exchange" ? label?.trim() : type === "rapid" ? actor.profiles?.warrior?.rapidTarget : undefined;
    if ((type === "exchange" || type === "rapid") && !rapid) return fail("Укажите цель Стремительного удара.");
    const original = chosenAttack(actor, s, attack.uid, type === "offhand");
    if (!original) return fail("Оружие больше не в руках.");
    const a = profileWeapon(actor, s, aimed(original, s, thrown));
    const blocked = weaponBlock(actor, a);
    if (blocked) return fail(blocked);
    const profiles = attackProfiles(actor);
    const bonus = type === "bonus" && profiles.map(p => p.bonusLabel?.({ c: actor, sheet: s, a }))
      .find(v => !!v && (!label || v === label));
    const plan = quoteAttempt(turnOf(actor), s, a, type, type === "opportunity" ? label : bonus || undefined);
    if ("error" in plan) return fail(plan.error);
    const { payment } = plan;
    const ctx: HitContext = { c: actor, sheet: s, a, payment, inputs: {} };
    const denied = profiles.map(p => p.attemptReason?.(ctx)).find(Boolean);
    if (denied) return fail(denied);
    const { remember, followUp, ...options } = decision(actor, s, a, payment);
    const champion = actor.classes.find(cl => cl.subclassId === "champion" && cl.level >= 3);
    const critical = !champion ? "Критическое попадание" : champion.level >= 15 ?
      "Превосходные критические попадания" : "Улучшенные критические попадания";
    const sources = (list: (string | undefined)[]) => [...new Set(list.filter(Boolean))].join(" · ") || undefined;
    const name = payment.from === "pool" ? `${payment.label}${payment.of > 1 ? `, ${payment.n} из ${payment.of}` : ""}` : a.name;
    rollCheck(`Атака: ${name}`, a.toHit, {
      ...options, onHit: followUp, critFrom: a.critFrom, attackId: a.uid,
      context: { character: actor, sheet: s, kind: "attack", ability: a.ability },
      exchangeAdvantage: type === "exchange",
      note: [payment.from !== "pool" ? payment.label : undefined, rapid && "Цель · " + rapid,
        a.critFrom < 20 ? critical +
          " · грань " + a.critFrom + "–20" : undefined].filter(Boolean).join("\n") || undefined,
      advantage: sources(profiles.map(p => p.advantage?.(ctx))),
      disadvantage: sources([long ? "Дальняя дистанция" : undefined, ...profiles.map(p => p.disadvantage?.(ctx))]),
      beforeRoll() {
        const now = current();
        if (!now || now.pendingAttack || now !== actor) return fail("Герой изменился. Проверьте оружие и доступность атаки.");
        update(x => {
          spendAmmo(x, a.uid);
          x.turn = plan.next;
          if (type === "exchange") warrior(x).rapidTarget = rapid;
          if (type === "rapid") delete warrior(x).rapidTarget;
          for (const p of profiles) p.attempt?.(x, ctx);
          if (type === "ready") delete x.ready;
        });
      },
      onResult: result => {
        const r = useStore.getState().lastRoll;
        if (r && current()) remember(r, result.mode, thrown, long);
      },
    });
  }
  return { shoot, resume, miss };
}
