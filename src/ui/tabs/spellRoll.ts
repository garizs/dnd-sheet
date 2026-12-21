import { patronAttack, patronAttackRolled, patronHit } from "../../rules/profiles/warlock";
import { damageTypeById } from "../../data/catalog";
import { catalogFor } from "../../data/personal";
import type { Character } from "../../rules/character";
import { computeSpell, type SpellEffect, type SpellResult } from "../../rules/spellcalc";
import { divineMaximum } from "../../rules/divineSpells";
import { add, dice, flat, formatDice } from "../../rules/dice";
import { abilityShort, calc, derive, type Sheet } from "../../rules/derive";
import type { Spell } from "../../rules/types";
import { applyArtificerSpells } from "../../rules/profiles/artificer";
import { draconicType, harvest, offerHarvest } from "../../rules/profiles/arcaneSpells";
import { clearUnresolvedHarvest } from "../../rules/profiles/arcana";
import { knowsFeature } from "../../rules/profiles/caster";
import { castOutcome, labelEffect, manualSpellStep, numeral } from "../../rules/spellPlan";
import { elements, featureCastingSheet, type FeatureCasting, spellSequence, type PendingSpell, type SpellDraft } from "../../rules/spellAction";
import { getSpellEffect } from "../../rules/vitals";
import type { SavedSpellRoll } from "../../rules/pendingSpell";
import { useStore, type RollResult } from "../../state/store";
import { rollCheck, rollDamage, type DamageGroup } from "../roll";
import type { ReadRequest } from "./SpellView";

const effectKind = ({kind}:SpellEffect): RollResult["effectKind"] => kind === "heal" || kind === "temp" ? kind :
  kind === "damage" || kind === "rider" ? "damage" : "other";

type Read = (request: ReadRequest) => void;

/** Save only faces and calculated numbers. Restoring a series must not call the RNG or push history twice. */
export function snapshot(result: RollResult, picked?: string[]): SavedSpellRoll {
  const { id, label, dice, total, at, parts, faces, crit, fumble, note, applied, groups, face, blessed, forcedHit, critFrom, subtitle, formula, damageType, effectKind, declared } = result;
  return { id, label, dice, total, at, parts, faces, crit, fumble, note, picked, applied, groups, face, blessed, forcedHit, critFrom, subtitle, formula, damageType, effectKind, declared };
}

function remember(c: Character, pending?: PendingSpell) {
  useStore.getState().update(c.id, x => {
    clearUnresolvedHarvest(x);
    if (pending) {
      const previous = x.pendingSpell;
      x.pendingSpell = previous?.access === pending.access && previous.metamagicUsed
        ? { ...pending, metamagicUsed: previous.metamagicUsed } : pending;
    }
    else if (x.pendingSpell && ["attack", "damage", "explode"].includes(x.pendingSpell.stage)) delete x.pendingSpell;
  });
}

export const seriesNames = (names: string[]) => names.join(", ") + " · автоуспех, 0 урона";

export function spellVerdict(r: SpellResult, d: SpellDraft, total: number, half: boolean) {
  if (r.spell.id === "magic-missile") {
    const n = r.effects[0].count;
    const groups = new Map<string, number>();
    for (let i = 0; i < n; i++) {
      const name = d.targets?.[i]?.trim() || "Цель";
      groups.set(name, (groups.get(name) ?? 0) + total);
    }
    const detail = groups.size > 1 ? " · " + Array.from(groups, ([name, sum]) => name + " " + sum).join(", ") : "";
    return `За стрелу ${total} · всего ${n} × ${total} = ${n * total}${detail}. «Щит» блокирует стрелы.`;
  }
  if (r.spell.id === "sleep") return "Запас хитов " + total + ". Начните с наименьших текущих хитов.";
  const result = half ? "При успехе — " + Math.floor(total / 2) + (!r.spell.level ? " · Мощный заговор, без дополнительных эффектов" : "") : r.save?.success === "none" ? "При успехе — без эффекта" : "";
  const careful = d.meta === "careful" && d.protected?.length ? d.protected.join(", ") + " · автоуспех" : "";
  const hinder = d.meta === "heightened" && d.protected?.length ? d.protected.join(", ") + " · помеха первому спасброску" : "";
  return [result, d.sculpt?.length && seriesNames(d.sculpt), careful, hinder].filter(Boolean).join(" · ");
}

export function spellForDraft(spell: Spell, c: Character, sheet: Sheet, d: SpellDraft) {
  const transmuted = (d.meta === "transmuted" || d.repeat && spell.id === "produce-flame") && d.element && elements.includes(d.element);
  const adjusted = d.omitInt || transmuted ? { ...sheet, features: sheet.features.filter(f =>
    !(d.omitInt && f.feature.id === "empowered-evocation") && !(transmuted && f.feature.id === "elemental-affinity")) } : sheet;
  const r = computeSpell(spell, c, adjusted, d);
  if (spell.id === "produce-flame" && d.throwFlame) {
    r.throwFlame = true;
    r.spell = { ...r.spell, range:"30 футов", dur:"Мгновенная" };
  }
  if (spell.id === "toll-the-dead" && d.wounded && r.effects[0]) {
    const e = r.effects[0];
    e.expr = {...e.expr, dice:e.expr.dice.map(t => ({...t,d:12}))};
    e.parts[0] = formatDice(e.expr);
  }
  if (spell.id === "steel-wind-strike" && d.attackCount && r.effects[0]) r.effects[0].count = d.attackCount;
  if (transmuted || spell.id === "chromatic-orb" && d.element) {
    const changed = r.effects.find(e => e.kind === "damage" && (elements.includes(e.type ?? "") || spell.id === "chromatic-orb"));
    if (changed) {
      changed.type = d.element!;
      if (draconicType(c, sheet, d)) {
        changed.expr = add(changed.expr, flat(sheet.mods.cha));
        changed.parts.push("+" + sheet.mods.cha + " (Родство со стихией, ХАР)");
      }
    }
  }
  applyArtificerSpells(c, sheet, r, d);
  if (d.storm && r.spell.id === "call-lightning" && r.effects[0]) {
    r.effects[0].expr = add(r.effects[0].expr, dice(1, 10));
    r.effects[0].parts.push("+ 1к10 · гроза");
  }
  return r;
}
export function spellResult(c: Character, d: SpellDraft, feature?: FeatureCasting) {
  const sheet = derive(c);
  return spellForDraft(catalogFor(c).spells[d.spellId], c, feature ? featureCastingSheet(sheet, feature) : sheet, d);
}

export function resolveSpell(c: Character, d: SpellDraft, read?: Read, resume?: PendingSpell, feature?: FeatureCasting) {
  if (!catalogFor(c).spells[d.spellId]) return;
  const sheet = derive(c);
  const r = spellResult(c, d, feature);
  const sp = r.spell;
  const first = r.effects[0];
  const source = feature?.name ?? sheet.casting.find(k => k.classId === d.classId)?.className;
  const who = [source, d.slot && numeral(d.slot), d.source === "pact" && "Договор", d.source.startsWith("created:") && "Создана"].filter(Boolean).join(" · ");
  const onInfo = read && (() => read({ id: sp.id, slot: d.slot, classId: d.classId }));
  const common = {
    get spellAfter() {
      const p = useStore.getState().chars[c.id]?.pendingSpell;
      return p?.access === d.access && p.metamagicUsed ? { ...d, metamagicUsed: p.metamagicUsed } : d;
    },
    art: "spell:" + sp.id, onInfo, subtitle: who,
  };
  const half = r.save?.success === "half" || (!!r.save && !sp.level && sheet.features.some(f => f.feature.id === "potent-cantrip"));
  const beams = r.attack && d.meta === "twinned" ? 2 : r.attack && first?.count > 1 ? first.count : 1;
  const context = { character: c, sheet, kind: "attack" as const, ability: r.ability ?? undefined };
  const isKnife = sp.id === "ice-knife";
  const target = (n: number) => d.targets?.[n - 1]?.trim() || "Цель " + n;
  const title = (n: number) => beams > 1 ? `${sp.name} · ${n}/${beams} · ${target(n)}` : sp.name;
  const save = r.save ? "Спасбросок " + abilityShort(r.save.ability) + " · Сл " + r.save.dc.value : "";
  const info = (p: PendingSpell) => [who, ...p.outcomes].join(" · ");
  const keep = (p: PendingSpell, r: RollResult | null, picked?: string[]) => {
    if (r) remember(c, { ...p, last: snapshot(r, picked) });
  };
  const damageDealt = (total: number) => {
    if (total > 0 && d.slot > 0 && knowsFeature(sheet, harvest))
      useStore.getState().update(c.id, x => offerHarvest(x, sheet, d));
  };

  const hitDamage = (p: PendingSpell, crit: boolean, extra: string[]) => {
    const n = p.number;
    const e = first;
    const hasHex = extra.includes("hex");
    const next = n < beams || isKnife;
    if (!e) { remember(c); onInfo?.(); return; }
    const stage: PendingSpell = { ...p, stage: "damage", last: undefined };
    const extraDamage: DamageGroup[] = hasHex ? [{ label: "Сглаз · " + damageTypeById.necrotic.name, type:"necrotic", expr:dice(1,6) }] : [];
    if (p.stage !== "damage" && c.classes.some(k => k.classId === "warlock")) {
      useStore.getState().update(c.id, x => {
        extraDamage.push(...patronHit(x, d.targets?.[n - 1]?.trim() ?? "", extra, sp.id)
          .map(g => ({...g,type:g.type ?? e.type ?? undefined})));
      }, "Попадание · " + sp.name);
    }
    const opts = {
      ...common, subtitle: [info(p), extra.includes("eldritch-invocation-repelling-blast") && "Оттолкнуть до 10 фт"].filter(Boolean).join(" · "), maxDice: d.overchannel, crit, damageType: e.type ?? undefined, effectKind: effectKind(e), extraDamage,
      note: sp.id === "chaos-bolt" ? manualSpellStep(r) : undefined,
      next: next ? { label: isKnife ? "Взрыв · ЛОВ" : sp.id === "steel-wind-strike" || d.meta === "twinned" ? "Следующая цель" : "Следующий луч", run: () => {
        const last = useStore.getState().chars[c.id]?.pendingSpell?.last;
        const outcomes = [...p.outcomes, target(n) + " · " + (crit ? "крит " : "") + (last?.total ?? "попадание")];
        if (isKnife) explosion();
        else attack({ ...stage, stage: "attack", number: n + 1, outcomes });
      } } : undefined,
      onResult: ({total}: {total: number}) => {
        if (next) keep(stage, useStore.getState().lastRoll);
        else remember(c);
        if (e.kind === "damage") damageDealt(total);
      },
      onDismiss: next ? (r: RollResult, selected: string[]) => keep(stage, r, selected) : undefined,
    };
    if (p.stage === "damage" && p.last) {
      useStore.setState({ lastRoll: { ...p.last, spellAfter: d, art: common.art, subtitle: p.last.subtitle ?? opts.subtitle, onInfo, next: opts.next, onDismiss: opts.onDismiss, effectKind: p.last.effectKind ?? opts.effectKind,
        damageType: p.last.groups || p.last.declared ? undefined : p.last.damageType ?? opts.damageType } });
    } else {
      // A one-roll class bonus applies once, never to every ray.
      const once = n > 1 && p.outcomes.some(o => !o.endsWith(" · промах"));
      const expr = once && (d.artificerFocus || d.classId === "wizard" || d.classId === "sorcerer")
        ? spellForDraft(sp, c, {...sheet, features: sheet.features.filter(f => f.feature.id !== "elemental-affinity")},
            { ...d, artificerFocus: false, omitInt: true }).effects[0].expr : e.expr;
      rollDamage(title(n) + " · " + labelEffect(e), expr, opts);
    }
  };

  const explosion = () => {
    const cold = r.effects[1];
    const spellAfter = common.spellAfter;
    remember(c);
    if (cold) rollDamage(sp.name + " · Взрыв", cold.expr, { ...common, spellAfter, damageType: "cold", note: save + " · цель и все в 5 фт",
      verdict: () => "При успехе — без эффекта", onResult: r => damageDealt(r.total) });
  };

  const attack = (p: PendingSpell) => {
    if (!r.attack) return;
    const n = p.number;
    const live = useStore.getState().chars[c.id] ?? c;
    const hex = getSpellEffect(live, "hex");
    const name = d.targets?.[n - 1]?.trim() ?? "";
    const patron = patronAttack(live, name, sp.id);
    const marked = hex?.targetName;
    const allowHex = !!hex && (!name || !marked || marked === name);
    const powers = patron.riders.map(rider => ({ ...rider, onInfo: read && (() => read({ id: sp.id, abilityId: rider.art.replace(/^feature:/, "") })) }));
    const riders: RollResult["riders"] = [...powers];
    if (allowHex) riders.push({
      id:"hex", label:"Отмеченная цель · Сглаз", art:"spell:hex",
      effects:[{formula:formatDice(dice(1,6)),type:"necrotic",kind:"damage",additive:true}],
      criticalEffects:[{formula:formatDice(dice(2,6)),type:"necrotic",kind:"damage",additive:true}],
      onInfo:read && (() => read({id:"hex",slot:hex?.slot})),
    });
    const onHit = { label: first ? "Урон" : "Попадание", run: (crit: boolean, riders: string[]) => hitDamage(p, crit, riders) };
    const onMiss = () => {
      if (isKnife) explosion();
      else if (n < beams) attack({ ...p, number: n + 1, last: undefined, outcomes: [...p.outcomes, target(n) + " · промах"] });
      else {
        remember(c);
        if (sp.id === "acid-arrow" && first) rollDamage(sp.name, first.expr, { ...common, damageType: "acid",
          verdict: t => "При промахе — " + Math.floor(t / 2), onResult: r => damageDealt(Math.floor(r.total / 2)) });
      }
    };
    const onDismiss = (r: RollResult, selected: string[]) => keep(p, r, selected);
    const opts = { ...common, subtitle: info(p), riders, onMiss, onDismiss };
    if (p.last) useStore.setState({ lastRoll: { ...p.last, ...opts, followUp: onHit, contextKind: "attack", ability: context.ability } });
    else rollCheck(title(n), r.attack, { ...opts, context, onHit, critFrom: patron.critFrom, advantage: patron.advantage, onResult: () => {
      const store = useStore.getState();
      if (patron.advantage) store.update(c.id, x => patronAttackRolled(x, name), patron.advantage);
      keep(p, store.lastRoll);
    } });
  };

  if (resume?.stage === "damage") hitDamage(resume, !!resume.last?.crit, []);
  else if (resume?.stage === "attack") attack(resume);
  else if (castOutcome(r) === "attack") attack(spellSequence(d, "attack"));
  else if (castOutcome(r) === "roll" && first) {
    const extraDamage = r.effects.slice(1).map(e => ({ label: damageTypeById[e.type ?? ""]?.name ?? labelEffect(e), type: e.type ?? undefined, expr: e.expr }));
    rollDamage(sp.name, first.expr, { ...common, damageType: first.type ?? undefined, effectKind: effectKind(first), maxDice: d.overchannel || divineMaximum(c,d), extraDamage,
      note: [!extraDamage.length && labelEffect(first), save].filter(Boolean).join(" · "), verdict: total => spellVerdict(r, d, total, half) });
  } else if (sp.id === "counterspell" && d.triggerLevel != null && d.triggerLevel > d.slot && r.ability) {
    const dc = 10 + d.triggerLevel;
    const bonus = sheet.mods[r.ability];
    rollCheck(sp.name, calc([{ label: abilityShort(r.ability), value: bonus }]), {
      ...common, note: "Проверка · Сл " + dc, verdict: t => t >= dc ? "Наложение прервано" : "Заклинание действует",
    });
  }
}

export const manualEffect = (r: SpellResult, e: SpellEffect, crit = false) => rollDamage(r.spell.name + " · " + labelEffect(e), e.expr, {
  crit, art: "spell:" + r.spell.id, damageType: e.type ?? undefined, effectKind: effectKind(e), note: formatDice(e.expr) + (e.note ? " · " + e.note : ""),
});
