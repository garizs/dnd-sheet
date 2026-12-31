import { catalog } from "../data/catalog";
import { BEAST, companion } from "../rules/companion";
import { SURGE, WARD } from "../rules/resourcesBase";
import { describe, expect, it } from "vitest";
import { sameBuild, heroProfile as profileSchema } from "@garizs/dnd-vtt-client/protocol";
import type { Rest } from "@garizs/dnd-core/resources";
import { unpackEffects } from "@garizs/dnd-core/travel";
import { blankCharacter, type Character, type InvItem } from "../rules/character";
import { derive } from "../rules/derive";
import { projectRest, spendHitDie, tableRestPlan, type RestPlan } from "../rules/rest";
import { getSpellEffect, markFeatureEffect, markSpellEffect } from "../rules/vitals";
import { normalizeCharacter } from "../state/saves";
import { heroProfile } from "./profile";
import { projectResources, type ConfirmedResources } from "./resources";
import {
  applyTableRests, fitTableRest, hasRestChoice, ownLimit, projectTableRest, restSong, rollTableRest,
  tableRestResult, type RestDie, type TableRestMark, type TableRestPlan,
} from "./tableRest";
import { campaignCharacter, campaignHero } from "./transfer";

const klass = (classId: string, level: number, subclassId: string | null = null) => ({ classId, level, subclassId, hpRolls: [] });
const thing = (uid: string, baseId: string | null, more: Partial<InvItem> = {}): InvItem =>
  ({ uid, baseId, magicId: null, custom: null, qty: 1, equipped: true, attuned: false, ...more });
function hero(classes: Character["classes"], change: (c: Character) => void = () => {}): Character {
  const c = blankCharacter();
  Object.assign(c, { name: "Мира", created: true, xp: 0, classes });
  c.base = { str: 10, dex: 12, con: 12, int: 16, wis: 14, cha: 14 };
  c.hp.current = 10;
  change(c);
  return c;
}
/** What the server answers once it has taken this profile, as in transfer.test.ts. */
function seated(p: ReturnType<typeof heroProfile>): ConfirmedResources {
  const effects = unpackEffects(p.effects ?? [], p.characterId, "seat", { round: 40, turn: "", n: 1 });
  const hold = effects.find(e => e.uid === e.concentration)?.rule;
  return { ...p, self: "seat", turn: null, exhaustion: p.travel?.conditions?.exhaustion ?? 0, raging: false, clock: 40,
    focus: hold?.startsWith("feature:") ? hold : null,
    token: { kind: "hero", id: "seat", health: p.hp, movement: { conditions: p.travel?.conditions }, inspiration: false, effects,
      slots: { levels: p.slots.max.flatMap((max, i) => max ? [{ level: i + 1, max, current: max - p.slots.used[i] }] : []) } } };
}

type Choice = Partial<TableRestPlan>;
interface Case { kind: Rest; edit?: Choice; dice?: RestDie[]; song?: RestDie }
const planOf = (c: Character, { kind, edit }: Case): TableRestPlan => ({ ...tableRestPlan(c, derive(c), kind), ...edit });
/** The same steps as finish() of the dialog at home. */
function atHome(c: Character, x: Case): Character {
  const d: RestPlan = planOf(c, x), { next } = projectRest(c, derive(c), d);
  x.dice?.forEach(({ die, face }, i) => spendHitDie(next, derive(next), die, face, i ? 0 : x.song?.face ?? 0));
  return next;
}
function atTable(local: Character, x: Case) {
  const c = projectResources(local, seated(heroProfile(local, undefined, true)));
  const { next, problem } = projectTableRest(c, planOf(c, x), x.dice ?? [], x.song);
  expect(problem).toBeNull();
  const result = tableRestResult(c, next, "rest-1");
  const mark: TableRestMark = { id: "rest-1", kind: x.kind, dice: x.dice ?? [], song: x.song, own: result.own };
  const taken = applyTableRests(local, [mark]);
  return { result, mark, taken, live: projectResources(taken, seated(result.profile)) };
}
/** Empty lists, spent zeros and switches turned off mean the same as no field at all. */
function numbers({ updatedAt: _at, log: _log, tableRest: _rest, resourceHistory: _history, turn: _turn, ...c }: Character) {
  const spent = (x: Record<string, number>) => Object.fromEntries(Object.entries(x).filter(([id, n]) => n && id !== "arcane-recovery"));
  const { effects = [], active = [], manual = [], events: _events, ...vitals } = c.vitals ?? {};
  const toggles = Object.fromEntries(Object.entries(c.toggles).filter(([, on]) => on));
  return { ...c, toggles, used: spent(c.used), hitDiceUsed: spent(c.hitDiceUsed), conditions: [...c.conditions].sort(), vitals: { ...vitals, effects, active, manual } };
}

const wizard = () => hero([klass("wizard", 5, "evocation")], c => { c.slotsUsed = [2, 1, 0, 0, 0, 0, 0, 0, 0]; });
const cases: [string, () => Character, Case, (next: Character, before: Character) => void][] = [
  ...([["short", 7, 7, 4], ["long", 7, 20, 0], ["long", 0, 0, 0]] as const).map(([kind, hp, current, temp]): [string, () => Character, Case, (c: Character) => void] => [
    "Хиты зверя после отдыха · " + kind + " · " + hp,
    () => hero([klass("ranger", 5, "beast-master")], c => {
      c.companions = { [BEAST]: { ...companion(c, derive(c), BEAST)!, hp, temp: 4 } };
    }),
    { kind },
    next => expect(heroProfile(next).companionHp).toEqual({ [BEAST]: { current, temp } }),
  ]),
  ["a wizard takes back slots of levels I and II and spends a die", wizard, { kind: "short", edit: { slots: [1, 1, 0, 0, 0] }, dice: [{ die: 6, face: 4 }] },
    (next, before) => {
      expect(next.hp.current).toBe(before.hp.current + 5);
      expect(next.hitDiceUsed[6]).toBe(1);
      expect(next.slotsUsed.slice(0, 2)).toEqual([1, 0]);
      expect(next.used["arcane-recovery"]).toBe(1);
    }],
  ["a warlock 3 and fighter 2", () => hero([klass("warlock", 3), klass("fighter", 2)], c => { c.pactUsed = 2; c.used["second-wind"] = 1; }), { kind: "short" },
    next => { expect(next.pactUsed).toBe(0); expect(next.used["second-wind"] ?? 0).toBe(0); }],
  ["a monk meditates for 30 minutes", () => hero([klass("monk", 4, "open-hand")], c => { c.used.ki = 4; }), { kind: "short", edit: { meditation: 30 } },
    next => expect(next.used.ki ?? 0).toBe(0)],
  ["a monk who has not meditated", () => hero([klass("monk", 4, "open-hand")], c => { c.used.ki = 4; }), { kind: "short", edit: { meditation: 10 } },
    next => expect(next.used.ki).toBe(4)],
  ["a cleric prepares other spells", () => hero([klass("cleric", 5, "life")], c => { c.spells = [{ id: "cure-wounds", classId: "cleric", prepared: true }]; c.slotsUsed[2] = 1; }),
    { kind: "long", edit: { prepare: [{ id: "bane", classId: "cleric", prepared: true }] } },
    next => { expect(next.spells.map(s => s.id)).toEqual(["bane"]); expect(next.slotsUsed[2]).toBe(0); }],
  ["a fighter 3 and barbarian 2 chooses which dice return", () => hero([klass("fighter", 3), klass("barbarian", 2)], c => { c.hitDiceUsed = { 10: 2, 12: 2 }; }),
    { kind: "long", edit: { regain: { 10: 0, 12: 2 } } }, next => expect(next.hitDiceUsed).toEqual({ 10: 2, 12: 0 })],
  ["exhaustion 2 without food", () => hero([klass("fighter", 5)], c => { c.exhaustion = 2; }), { kind: "long", edit: { fed: false } }, next => expect(next.exhaustion).toBe(2)],
  ["exhaustion 2 with food", () => hero([klass("fighter", 5)], c => { c.exhaustion = 2; }), { kind: "long" }, next => expect(next.exhaustion).toBe(1)],
  ["a sorcerer 20 gets 4 points", () => hero([klass("sorcerer", 20)], c => { c.used["sorcery-points"] = 10; }), { kind: "short" }, next => expect(next.used["sorcery-points"]).toBe(6)],
  ["a song adds to the first die only", () => hero([klass("fighter", 10)]), { kind: "short", dice: [{ die: 10, face: 3 }, { die: 10, face: 2 }], song: { die: 6, face: 5 } },
    (next, before) => { expect(next.hp.current).toBe(before.hp.current + 3 + 1 + 5 + 2 + 1); expect(next.hitDiceUsed[10]).toBe(2); }],
  ["created slots, a ward and a shape do not outlive the night", () => hero([klass("sorcerer", 5)], c => { c.resourceEffects = { createdSlots: [1, 0, 0, 0, 0, 0, 0, 0, 0] }; }), { kind: "long" },
    next => expect(next.resourceEffects?.createdSlots).toBeUndefined()],
  ["a blade song ends with the rest", () => hero([klass("wizard", 5, "bladesinging")], c => { c.toggles.bladesong = true; markFeatureEffect(c, "bladesinging-bladesong", "Песнь клинка", 60); }), { kind: "short" },
    next => { expect(!!next.toggles.bladesong).toBe(false); expect(next.vitals?.features).toEqual([]); }],
  ["spells run out by their own time", () => hero([klass("wizard", 5)], c => { markSpellEffect(c, "mage-armor", 1); c.concentration = "web"; c.concentrationSlot = 2; markSpellEffect(c, "web", 2); c.hp.temp = 4; }), { kind: "short" },
    next => { expect(getSpellEffect(next, "mage-armor")?.remaining).toBe(7 * 3600); expect(next.concentration).toBeNull(); expect(next.hp.temp).toBe(4); }],
  ["an attuned ring", () => hero([klass("fighter", 5)], c => { c.inventory = [thing("ring", null, { magicId: "ring-of-protection", notes: "Подарок" })]; }),
    { kind: "short", edit: { attune: { uid: "ring", mode: "attune" } } }, next => expect(next.inventory).toMatchObject([{ uid: "ring", attuned: true, notes: "Подарок" }])],
  ["a forge blessing goes to another thing", () => hero([klass("cleric", 5, "forge")], c => { c.inventory = [thing("mace", "mace"), thing("mail", "chain-mail")]; c.profiles = { divine: { forge: "mace" } }; }),
    { kind: "long", edit: { forge: "mail" } }, next => expect(next.profiles?.divine?.forge).toBe("mail")],
];

describe("a rest at the table gives the same as at home", () => {
  it.each(cases)("%s", (_name, make, x, check) => {
    const local = make(), untouched = structuredClone(local), home = atHome(local, x);
    const { result, mark, taken, live } = atTable(local, x);
    expect(local).toEqual(untouched);
    check(live, local);
    expect(numbers(live)).toEqual(numbers(home));
    expect(profileSchema.safeParse(result.profile).success).toBe(true);
    // The phone recognises its own hero, so it never asks which version is right.
    expect(sameBuild(heroProfile(taken, undefined, true), result.profile)).toBe(true);
    expect(sameBuild(heroProfile(live, undefined, true), result.profile)).toBe(true);

    // Once and only once, then back, then again.
    expect(applyTableRests(taken, [mark])).toBe(taken);
    const undone = applyTableRests(taken, [{ ...mark, undone: true }]);
    expect(numbers(undone)).toEqual(numbers(local));
    expect(undone.tableRest).toMatchObject({ id: "rest-1", undone: true });
    expect(applyTableRests(undone, [{ ...mark, undone: true }])).toBe(undone);
    const again = applyTableRests(undone, [mark]);
    expect(numbers(again)).toEqual(numbers(taken));
    expect(again.tableRest?.undone).toBeUndefined();
  });
});

/* PHB p. 186. Everything a hero of the class can spend is spent, then the night or the hour gives back the same in both places. */
describe("every class rests alike at home and at the table", () => {
  it.each(catalog.classList.map(cls => [cls.name, cls] as const))("%s", (_name, cls) => {
    expect(cls.subclasses.length).toBeGreaterThan(0);
    for (const sub of cls.subclasses) for (const level of [3, 11]) for (const kind of ["short", "long"] as const) {
      const local = hero([klass(cls.id, level, sub)], c => {
        const sheet = derive(c);
        c.hp.current = 1;
        c.exhaustion = 1;
        c.slotsUsed = [...sheet.slots];
        c.pactUsed = sheet.pact?.count ?? 0;
        c.used = Object.fromEntries(sheet.resources.filter(r => !r.unlimited && r.max > 0).map(r => [r.id, r.max]));
        c.hitDiceUsed = { [cls.hitDie]: level };
        if (c.used[WARD]) c.resourceEffects = { ward: true };
      }), at = `${sub} ${level} ${kind}`;
      const home = atHome(local, { kind }), { live, result } = atTable(local, { kind });
      // Without a ward both sheets show it as gone, only one of them writes that down.
      for (const c of [home, live]) if (!c.resourceEffects?.ward) delete c.used[WARD];
      expect(numbers(live), at).toEqual(numbers(home));
      expect(profileSchema.safeParse(result.profile).success, at).toBe(true);
      const sheet = derive(live), left = sheet.resources.filter(r => r.used && !r.unlimited && (kind === "long" || r.reset === "short"))
        // A long rest ends the ward, leaves the war mage one surge (XGE p. 59) and brings elixirs only to those who have set out the bottles.
        // The stored spell stays as it was until a new one is stored (TCE p. 14).
        .map(r => r.id).filter(id => kind === "short" || ![WARD, SURGE, "experimental-elixir", "spell-storing-item"].includes(id));
      if (kind === "long") expect([sheet.slots.map((_, i) => live.slotsUsed[i]).every(n => !n), live.pactUsed, live.exhaustion, live.hp.current], at).toEqual([true, 0, 0, sheet.hpMax.value]);
      expect({ at, left }).toEqual({ at, left: [] });
    }
  });
});

describe("what travels with a rest", () => {
  it("carries neither the numbers of the table nor the journals and the notes of the phone", () => {
    const secret = "Запись только для владельца", journal = "Журнал умений";
    const c = hero([klass("artificer", 6, "alchemist")], c => {
      c.inventory = [thing("kit", "alchemists-supplies"), thing("vial", "vial", { qty: 3, notes: secret })];
      c.profiles = { artificer: { events: [journal], tinkering: [{ uid: "toy", mode: "record", text: journal }] } };
      c.ready = { trigger: secret, response: secret };
      c.conditions = ["poisoned"];
      c.vitals = { elapsed: 60, manual: ["poisoned"], events: [{ at: 1, label: journal, changes: [journal] }] };
      c.used = { "defender-repairs": 2 };
      c.hitDiceUsed = { 8: 2 };
    });
    const d = { ...tableRestPlan(c, derive(c), "long"), equipment: { bottles: 2 }, elixirs: [3, 5, 1] };
    const { next, problem } = projectTableRest(c, d, []);
    expect(problem).toBeNull();
    expect(next.profiles?.artificer?.elixirs).toEqual([{ kind: 3, uid: "vial" }, { kind: 5, uid: "vial" }]);
    const { own, hero: copy } = tableRestResult(c, next, "rest-1"), fields = JSON.parse(own);
    for (const text of [secret, journal]) expect(own).not.toContain(text);
    expect(Object.keys(fields).sort()).toEqual(["hitDiceUsed", "profiles", "ready", "used", "vitals"]);
    expect(fields).toMatchObject({ hitDiceUsed: { 8: 0 }, ready: null, used: { "defender-repairs": null }, vitals: { elapsed: 60 + 8 * 3600, lastLongRest: 60 + 8 * 3600 } });
    for (const name of ["effects", "active", "manual", "events"]) expect(fields.vitals).not.toHaveProperty(name);
    expect(fields.profiles.artificer).toEqual({ elixirs: next.profiles!.artificer!.elixirs });
    // The phone keeps the readied action for an undone rest, the copy for the table does not. The journals of the hero go along.
    expect(copy.tableRest?.before).toContain(secret);
    const text = campaignCharacter(copy);
    expect(text).not.toContain(secret);
    expect(text).toContain(journal);
    const profile = heroProfile(next, undefined, true);
    const back = campaignHero({ characterId: c.id, character: text }, seated(profile));
    expect(back.tableRest?.id).toBe("rest-1");
    expect(JSON.parse(back.tableRest!.before).hitDiceUsed).toEqual({ 8: 2 });
    // Another phone gets the hero already rested.
    expect(applyTableRests(back, [{ id: "rest-1", kind: "long", dice: [], own }])).toBe(back);
    expect(back.hitDiceUsed).toEqual({ 8: 0 });
  });

  it("keeps the things of a hero whose personal sheet is at the table", () => {
    // Such a table never hears of his things, so it cannot return a ring that has been attuned.
    const local = hero([klass("fighter", 5)], c => {
      c.inventory = [thing("ring", null, { magicId: "ring-of-protection", notes: "Подарок" }), thing("rope", "rope-hempen-50-feet")]; c.exhaustion = 2;
    });
    const mine = (c: Character) => { const { inventory: _i, money: _m, xp: _x, ...p } = heroProfile(c, undefined, true); return seated(p); };
    const c = projectResources(local, mine(local)), d = { ...tableRestPlan(c, derive(c), "short"), attune: { uid: "ring", mode: "attune" as const } };
    const { next } = projectTableRest(c, d, []), { own } = tableRestResult(c, next, "rest-1");
    expect(Object.keys(JSON.parse(own).inventory)).toEqual(["ring"]);
    expect(own).not.toContain("Подарок");
    const taken = applyTableRests(local, [{ id: "rest-1", kind: "short", dice: [], own }]);
    const live = projectResources(taken, mine(next));
    expect(live.inventory).toEqual([{ ...local.inventory[0], attuned: true }, local.inventory[1]]);
    expect(derive(live).ac.value).toBe(derive(local).ac.value + 1);
  });

  it("refuses an answer that the table could not store whole", () => {
    const c = wizard(), prepare = Array.from({ length: 1500 }, (_, i) => ({ id: "spell-of-a-very-long-name-" + i, classId: "wizard", prepared: false }));
    const { next } = projectTableRest(c, { ...tableRestPlan(c, derive(c), "long"), prepare }, []);
    expect(JSON.stringify(prepare).length).toBeGreaterThan(ownLimit);
    expect(() => tableRestResult(c, next, "rest-1")).toThrow(/64 КиБ/);
  });

  it("drops a damaged mark of a saved hero and accepts a sound one", () => {
    const c = { ...wizard(), tableRest: { id: "rest-1", before: "{}" } };
    expect(normalizeCharacter(JSON.parse(JSON.stringify(c))).tableRest).toEqual(c.tableRest);
    for (const tableRest of [{ id: "", before: "{}" }, { id: "rest-1", before: "[" }, { id: "rest-1", before: "{}", undone: false }]) {
      expect(() => normalizeCharacter({ ...c, tableRest })).toThrow(/tableRest/);
    }
  });
});

describe("the phone was off", () => {
  const mark: TableRestMark = { id: "rest-1", kind: "long", dice: [] };

  it("takes the common part of a long rest", () => {
    const c = hero([klass("wizard", 5)], c => { c.hitDiceUsed = { 6: 4 }; });
    const next = applyTableRests(c, [mark]);
    expect(next.hitDiceUsed).toEqual({ 6: 2 });
    expect(next.vitals).toMatchObject({ elapsed: 8 * 3600, lastLongRest: 8 * 3600 });
    // Hits and slots come from the table and not from here.
    expect([next.hp, next.slotsUsed]).toEqual([c.hp, c.slotsUsed]);
    expect(applyTableRests(next, [mark])).toBe(next);
    expect(numbers(applyTableRests(next, [{ ...mark, undone: true }]))).toEqual(numbers(c));
  });

  it("spends the dice the table has thrown, even if the saved hero lies at zero", () => {
    const c = hero([klass("wizard", 5)], c => { c.hp.current = 0; });
    const next = applyTableRests(c, [{ id: "rest-1", kind: "short", dice: [{ die: 6, face: 4 }, { die: 6, face: 1 }] }]);
    expect(next.hitDiceUsed).toEqual({ 6: 2 });
    expect(next.hp).toEqual(c.hp);
  });

  it("returns half of the dice of different sizes", () => {
    const c = hero([klass("fighter", 3), klass("barbarian", 2)], c => { c.hitDiceUsed = { 10: 1, 12: 2 }; });
    const { hitDiceUsed } = applyTableRests(c, [mark]);
    expect(hitDiceUsed[10] + hitDiceUsed[12]).toBe(1);
  });

  it("takes several rests in order and never a cancelled one", () => {
    const c = hero([klass("wizard", 6)], c => { c.hitDiceUsed = { 6: 6 }; });
    const marks: TableRestMark[] = [mark, { ...mark, id: "rest-2", undone: true }, { id: "rest-3", kind: "short", dice: [{ die: 6, face: 2 }] }];
    const first = applyTableRests(c, marks.slice(0, 1)), next = applyTableRests(first, marks);
    expect(first.hitDiceUsed).toEqual({ 6: 3 });
    expect([next.hitDiceUsed, next.vitals?.elapsed, next.tableRest?.id]).toEqual([{ 6: 4 }, 9 * 3600, "rest-3"]);
    expect(applyTableRests(c, marks)).toEqual(next);
  });

  it("comes back through several rests, whether one by one or all at once, and takes them again", () => {
    const c = hero([klass("cleric", 6)], c => { c.hitDiceUsed = { 8: 6 }; c.exhaustion = 2; c.spells = [{ id: "bane", classId: "cleric", prepared: true }]; });
    const own = JSON.stringify({ hitDiceUsed: { 8: 3 }, exhaustion: 1, spells: [{ id: "command", classId: "cleric", prepared: true }], vitals: { elapsed: 28800, lastLongRest: 28800 } });
    const short = (id: string): TableRestMark => ({ id, kind: "short", dice: [{ die: 8, face: 2 }] });
    const marks = [{ ...mark, own }, short("rest-2"), short("rest-3")], back = (n: number) => marks.map((m, i) => i < marks.length - n ? m : { ...m, undone: true as const });
    const states = [c, ...marks.map((_, i) => applyTableRests(c, marks.slice(0, i + 1)))], last = states[3];
    expect([last.hitDiceUsed, last.exhaustion, last.spells[0].id]).toEqual([{ 8: 5 }, 1, "command"]);
    let step = last;
    for (const n of [1, 2, 3]) {
      step = applyTableRests(step, back(n));
      expect(numbers(step), "" + n).toEqual(numbers(states[3 - n]));
      expect(numbers(applyTableRests(last, back(n))), "" + n).toEqual(numbers(states[3 - n]));
      expect(applyTableRests(step, back(n))).toBe(step);
      expect(normalizeCharacter(JSON.parse(JSON.stringify(step))).tableRest).toEqual(step.tableRest);
    }
    for (const n of [2, 1, 0]) expect(numbers(step = applyTableRests(step, back(n))), "" + n).toEqual(numbers(states[3 - n]));
    // A new rest after one taken back has only the rests that have really been before it.
    const next = applyTableRests(applyTableRests(last, back(1)), [...back(1), short("rest-4")]);
    expect(numbers(applyTableRests(next, [marks[0], ...[...marks.slice(1), short("rest-4")].map(m => ({ ...m, undone: true as const }))]))).toEqual(numbers(states[1]));
    // Another phone gets the same mark with the hero.
    expect(campaignHero({ characterId: last.id, character: campaignCharacter(last) }, seated(heroProfile(last, undefined, true))).tableRest?.earlier?.map(rest => rest.id)).toEqual(["rest-1", "rest-2"]);
  });

  it("counts by itself when the answer has come back damaged", () => {
    const c = hero([klass("wizard", 5)], c => { c.hitDiceUsed = { 6: 4 }; });
    for (const own of ["", "[]", "{", JSON.stringify({ vitals: { elapsed: -5 } }), JSON.stringify({ hitDiceUsed: { 6: "много" } })]) {
      expect(applyTableRests(c, [{ ...mark, own }]).hitDiceUsed, own).toEqual({ 6: 2 });
    }
    expect(Object.getPrototypeOf(applyTableRests(c, [{ ...mark, own: '{"used":{"__proto__":{"ki":1}}}' }]).used)).toBe(Object.prototype);
  });
});

describe("choices", () => {
  it("knows when there is nothing to choose", () => {
    const asks = (c: Character, kind: Rest) => hasRestChoice(c, derive(c), kind);
    const whole = (c: Character) => { c.hp.current = derive(c).hpMax.value; return c; };
    const fighter = whole(hero([klass("fighter", 5)]));
    expect([asks(fighter, "short"), asks(fighter, "long")]).toEqual([false, false]);
    expect(asks(hero([klass("fighter", 5)]), "short")).toBe(true);
    expect(asks(hero([klass("fighter", 5)], c => { c.hitDiceUsed = { 10: 5 }; }), "short")).toBe(false);
    expect(asks(hero([klass("fighter", 5)], c => { c.hp.current = 0; }), "short")).toBe(false);
    expect(asks(whole(wizard()), "short")).toBe(true);
    expect(asks(whole(hero([klass("wizard", 5)], c => { c.slotsUsed[0] = 1; c.used["arcane-recovery"] = 1; })), "short")).toBe(false);
    expect(asks(whole(hero([klass("wizard", 1)], c => { c.slotsUsed[0] = 0; })), "short")).toBe(false);
    const ring = (attuned: boolean) => whole(hero([klass("fighter", 5)], c => { c.inventory = [thing("ring", null, { magicId: "ring-of-protection", attuned })]; }));
    expect([asks(ring(false), "short"), asks(ring(true), "short")]).toEqual([true, false]);
    expect(asks(wizard(), "long")).toBe(true);
    expect(asks(hero([klass("fighter", 3), klass("barbarian", 2)], c => { c.hitDiceUsed = { 10: 1, 12: 1 }; }), "long")).toBe(true);
    expect(asks(hero([klass("fighter", 5)], c => { c.hitDiceUsed = { 10: 3 }; }), "long")).toBe(false);
  });

  it("keeps the 24 hours to the clock of the table", () => {
    const c = hero([klass("fighter", 5)], c => { c.vitals = { elapsed: 100, lastLongRest: 90 }; });
    expect(projectTableRest(c, tableRestPlan(c, derive(c), "long"), []).problem).toBeNull();
    c.hp.current = 0;
    expect(projectTableRest(c, tableRestPlan(c, derive(c), "long"), []).problem).toMatch(/1 хит/);
  });

  it("is a new day at the table", () => {
    const c = hero([klass("wizard", 5)], c => { c.used["arcane-recovery"] = 1; });
    expect(projectTableRest(c, tableRestPlan(c, derive(c), "long"), []).next.used["arcane-recovery"]).toBeUndefined();
  });

  it("throws an omen and elixirs once", () => {
    const c = hero([klass("druid", 6, "stars")]), sheet = derive(c), d = rollTableRest(sheet, tableRestPlan(c, sheet, "long"));
    expect(d.omen).toBeGreaterThanOrEqual(1);
    expect(rollTableRest(sheet, d).omen).toBe(d.omen);
    expect(projectTableRest(c, d, []).next.profiles?.divine?.omen).toBe(d.omen);
    const three = rollTableRest(sheet, { ...d, equipment: { bottles: 3 } }), two = rollTableRest(sheet, { ...three, equipment: { bottles: 2 } });
    expect(three.elixirs).toHaveLength(3);
    expect(rollTableRest(sheet, { ...two, equipment: { bottles: 3 } }).elixirs).toEqual(three.elixirs);
    expect(rollTableRest(sheet, tableRestPlan(c, sheet, "short"))).not.toHaveProperty("omen");
  });

  it("gives up only what is no longer there", () => {
    const c = wizard(), d: TableRestPlan = { ...tableRestPlan(c, derive(c), "short"), slots: [1, 1, 0, 0, 0] };
    expect(fitTableRest(c, derive(c), d)).toBe(d);
    c.slotsUsed[1] = 0;
    expect(fitTableRest(c, derive(c), d).slots).toEqual([1, 0, 0, 0, 0]);
  });

  it("reads the die of a bard", () => {
    expect([1, 2, 9].map(level => restSong(derive(hero([klass("bard", level)]))))).toEqual([undefined, 6, 8]);
  });
});

