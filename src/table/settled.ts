import type { HeroProfile } from "@garizs/dnd-vtt-client/protocol";
import { bodyOf } from "@garizs/dnd-core/data/forms";
import { damageTypeById } from "../data/catalog";
import type { Character } from "../rules/character";
import { withoutTimers } from "../rules/classTimers";
import { abilityShort, derive, type Sheet } from "../rules/derive";
import { formatDice, formatMod } from "../rules/dice";
import { projectRest, tableRestPlan } from "../rules/rest";
import { clean, facts, passingToggles, switchedOn } from "../rules/running";
import { ABILITIES } from "../rules/types";

// The build at the table is the hero without anything that ends by itself. The table
// cannot take a bonus back out of a number, so such a bonus never gets into one.
// Spells, conditions and exhaustion go along as effects (see profile.ts) and are counted there.
// Named choices without a duration stay: infusions, a transmuter's stone, a storm,
// a patron, created slots. They travel with the hero (see transfer.ts).

function without<T extends object>(state: T | undefined, ...names: (keyof T & string)[]): T | undefined {
  if (!state || !names.some(name => name in state)) return state;
  return Object.fromEntries(Object.entries(state).filter(([name]) => !names.some(key => key === name))) as T;
}

/** Without what the table keeps itself: the turn, rage, conditions, a hero at zero hit points.
 * It applies them on its own. In the build each would look like another hero. */
function offTurn(c: Character): Character {
  if (!c.turn && !c.toggles.rage && !c.conditions.length && c.hp.current > 0) return c;
  const { revelation } = c.turn ?? {};
  return {
    ...c, conditions: [], turn: revelation && { revelation },
    toggles: { ...c.toggles, rage: false }, hp: { ...c.hp, current: Math.max(1, c.hp.current) },
  };
}

/** `hero` is the one whose numbers go to the table, `live` still has every effect. The same
 * object when no effect is active, and the original when there was nothing to take off. */
export function atTable(source: Character): { hero: Character; live: Character } {
  const live = offTurn(source);
  const { vitals, profiles: p } = live;
  // Fields of a class that change a number for a while and have no timer of their own in vitals.
  const divine = without(p?.divine, "forge", "stars", "knowledge");
  const powers = without(p?.powers, "flourish");
  const ranger = without(p?.ranger, "first", "struck", "series");
  const profiles = divine !== p?.divine || powers !== p?.powers || ranger !== p?.ranger;
  const toggles = passingToggles(live);
  if (!live.personal?.state && !live.turn && !live.pendingSpell && !vitals?.effects?.length && !vitals?.active?.length && !vitals?.features?.length && !vitals?.form && !profiles && !toggles.length) {
    return { hero: live, live };
  }
  return { live, hero: {
    ...live, personal: undefined, concentration: null, turn: undefined, pendingSpell: undefined,
    // The clock decides whether a daily miracle is available again.
    vitals: vitals?.elapsed ? { elapsed: vitals.elapsed } : undefined,
    toggles: Object.fromEntries(Object.entries(live.toggles).filter(([id]) => !toggles.includes(id))),
    ...(profiles && { profiles: { ...p, divine, powers, ranger } }),
  } };
}
export const settled = (c: Character) => atTable(c).hero;

type Label = NonNullable<HeroProfile["effectLabels"]>[number];
const modes: Record<string, string> = { fly: "полёт", swim: "плавание", climb: "лазание", burrow: "рытьё" };

/** What the effects change, read from the two calculations and not from their names. The armor class and the
 * speeds are told as an addition: the table counts some effects itself, so a full number would disagree with
 * its own. Another shape sets them anew, there they are full. */
function difference(now: Sheet, own: Sheet, shape: boolean): string {
  const told = (value: number, before: number) => shape ? value : formatMod(value - before);
  const attacks = now.attacks.filter(a => {
    const old = own.attacks.find(b => b.uid === a.uid);
    return !old || old.toHit.value !== a.toHit.value || formatDice(old.damage) !== formatDice(a.damage) || old.critFrom !== a.critFrom;
  });
  const saves = ABILITIES.filter(id => now.saves[id].calc.value !== own.saves[id].calc.value);
  const resists = now.resists.filter(id => !own.resists.includes(id));
  return facts(
    now.ac.value !== own.ac.value && "КД " + told(now.ac.value, own.ac.value),
    now.speed.value !== own.speed.value && "скорость " + told(now.speed.value, own.speed.value),
    ...Object.entries(now.otherSpeeds).map(([mode, feet]) => {
      const before = own.otherSpeeds[mode] ?? 0;
      return feet !== before && (modes[mode] ?? mode) + " " + told(feet, before);
    }),
    now.initiative.value !== own.initiative.value && "инициатива " + formatMod(now.initiative.value),
    now.attacksPerAction !== own.attacksPerAction && "атак за действие " + now.attacksPerAction,
    ...attacks.map(a => `${a.name} ${formatMod(a.toHit.value)}, ${formatDice(a.damage)}${a.critFrom < 20 ? ", крит " + a.critFrom + "–20" : ""}`),
    !!saves.length && "спасброски " + saves.map(id => abilityShort(id) + " " + formatMod(now.saves[id].calc.value)).join(", "),
    !!resists.length && "сопротивление: " + resists.map(id => damageTypeById[id]?.name ?? id).join(", "),
  );
}

/** The body the table keeps itself, with its own hit points. An earlier save may hold a shape without a known body: it stays a caption. */
export function bodyAtTable({ vitals }: Character) {
  const form = vitals?.form, body = bodyOf(form?.id);
  return form && body && form.current > 0 && form.remaining > 0 ? { form, body } : undefined;
}
/** Its numbers go with the effect. A caption next to it would show the same beast twice and outlive it. */
const withoutBody = (c: Character): Character => bodyAtTable(c) ? { ...c, vitals: { ...c.vitals, form: undefined } } : c;

/** Captions for the GM. The table shows them and computes nothing. Only what it cannot count is here, see switchedOn.
 * Spells, received effects and conditions go to the table as effects, and rage it keeps itself. `rest` names the
 * lightest rest that ends it: the table may finish a rest without this phone and tells the same as the sheet. */
export function effectLabels(c: Character, { hero, live }: ReturnType<typeof atTable>, own: Sheet): Label[] {
  c = withoutBody(withoutTimers(c));
  live = withoutBody(withoutTimers(live));
  const rows: Label[] = switchedOn(c, own);
  if (rows.length) for (const kind of ["long", "short"] as const) {
    const { next } = projectRest(c, own, tableRestPlan(c, own, kind)), left = new Set(switchedOn(next, own).map(row => row.name));
    for (const row of rows) if (!left.has(row.name)) row.rest = kind;
  }
  // The numbers of what has stayed a caption, without those the table adds by itself.
  const changed = live !== hero && difference(derive({
    ...live, personal: undefined, concentration: null, pendingSpell: undefined, vitals: { ...live.vitals, effects: undefined, active: undefined },
  }), own, !!c.vitals?.form);
  if (changed) {
    // They become others as soon as anything of it ends.
    const rest = (["short", "long"] as const).find(kind => rows.some(row => row.rest === kind));
    rows.push({ name: "С эффектами", detail: clean(changed, 400), total: true, ...(rest && { rest }) });
  }
  return rows.slice(0, 48);
}
