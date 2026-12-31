import { divineState } from "../rules/profiles/divineState";
import { condition, concentrate, endEffects, impose, setExhaustion } from "@garizs/dnd-core/active";
import { field, oldMark } from "../test/round";
import type { ActiveEffect, Condition } from "@garizs/dnd-core/mechanic";
import { unpackEffects } from "@garizs/dnd-core/travel";
import { describe, expect, it } from "vitest";
import { blankCharacter, type Character } from "../rules/character";
import { derive } from "../rules/derive";
import { getSpellEffect, markFeatureConcentration, markSpellEffect } from "../rules/vitals";
import { backupJson, parseCharacterImport } from "../state/saves";
import { heroProfile } from "./profile";
import { projectResources, type ConfirmedResources } from "./resources";

function snapshot(c: Character): ConfirmedResources {
  const { characterId, hp, slots, pact, resources, concentration } = heroProfile(c);
  return {
    characterId, pact, resources, concentration, self: "my-seat", turn: "my-seat",
    token: {
      kind: "hero", id: "my-seat", health: hp,
      slots: { levels: slots.max.flatMap((max, i) => max ? [{ level: i + 1, max, current: max - slots.used[i] }] : []) },
      actions: { action: null, bonus: false, reaction: false, prone: false },
    },
  };
}

// TCE RU, с. 73. Убранный сосуд — состояние по умолчанию, оно не заводит пустого профиля.
it("Сосуд гения при переносе не меняет другие силы", () => {
  const c = blankCharacter();
  c.classes = [{ classId: "warlock", subclassId: "genie", level: 3, hpRolls: [] }];
  c.hp.current = 12;
  const state = snapshot(c);
  const show = (hero: Character, vessel: "stored" | "held" | "lost") => projectResources(hero, { ...state, turn: null, vessel });
  expect(show(c, "stored").profiles).toEqual(c.profiles);
  const held = show(c, "held");
  expect(held.profiles?.powers?.vessel).toBe("held");
  const lost = show(held, "lost");
  expect(lost.profiles?.powers?.vessel).toBe("lost");
  lost.profiles!.powers!.bookLost = true;
  expect(show(lost, "stored").profiles!.powers).toEqual({ bookLost: true });
  expect(lost.profiles!.powers!.vessel).toBe("lost");
});

it("К-9. Знамения одного значения по отдельности переносятся к столу и домой", () => {
  const c = blankCharacter();
  c.classes = [{ classId: "wizard", subclassId: "divination", level: 5, hpRolls: [] }];
  c.hp.current = 12;
  const portents = [{ face: 12, spent: false }, { face: 12, spent: false }];
  c.resourceEffects = { portents };
  const view = snapshot(c), row = view.resources.find(r => r.id === "divination-portent")!;
  expect(row).toMatchObject({ portents });
  const changed = [{ face: 12, spent: false }, { face: 12, spent: true }];
  Object.assign(row, { used: 1, portents: changed });
  const local = projectResources(c, view);
  expect(local.resourceEffects?.portents).toEqual(changed);
  expect(local.used["divination-portent"]).toBe(1);
  expect(c.resourceEffects.portents).toEqual(portents);
});

function caster() {
  const c = blankCharacter();
  c.classes = [
    { classId: "wizard", subclassId: "evocation", level: 5, hpRolls: [] },
    { classId: "warlock", subclassId: "fiend", level: 3, hpRolls: [] },
  ];
  c.spells = [{ id: "darkness", classId: "warlock", prepared: true }];
  c.hp.current = 15;
  c.slotsUsed[0] = 1;
  c.used = { "arcane-recovery": 1, "legacy-counter": 7 };
  c.notes = "Заметка на телефоне";
  c.conditions = ["poisoned"];
  c.turn = { action: "Атака", attacks: 2, extraActions: 1, pool: { left: 1, label: "Было" }, once: { old: 1 } };
  return c;
}

describe("projectResources", () => {
  it("merges only the six movement flags and keeps unrelated conditions, HP and speed stable", () => {
    const local = caster();
    local.conditions = ["poisoned", "stunned", "frightened", "local-only"];
    local.exhaustion = 2;
    const state = snapshot(local);
    const before = derive(local);
    expect(projectResources(local, state).conditions).toEqual(local.conditions);

    state.token.actions!.prone = true;
    const conditions = {
      grappled: true, restrained: true, paralyzed: true, stunned: true, unconscious: true, petrified: true,
      prone: false, frightened: false, poisoned: false, exhaustion: 5, dragging: "small", unknown: true,
    };
    state.token.movement = { conditions };
    const original = structuredClone({ local, state });
    const projected = projectResources(local, state);
    expect(projected.conditions).toEqual([...local.conditions, "grappled", "restrained", "paralyzed", "unconscious", "petrified", "prone"]);
    expect(projected.exhaustion).toBe(local.exhaustion);
    expect(projected.hp).toEqual(local.hp);
    expect(derive(projected).speed.value).toEqual(before.speed.value);
    expect(derive(projected).speed.value).toBe(0);
    expect(derive(projected).speed.parts).toEqual(expect.arrayContaining(before.speed.parts));
    expect(derive(projected).hpMax).toEqual(before.hpMax);
    expect(projectResources(projected, state)).toStrictEqual(projected);
    expect({ local, state }).toEqual(original);

    state.token.movement = { conditions: { grappled: false, stunned: true } };
    const reduced = projectResources(projected, state);
    expect(reduced.conditions).toEqual([...local.conditions, "prone"]);
    delete state.token.movement;
    expect(projectResources(reduced, state).conditions).toEqual(reduced.conditions);
    state.token.movement = {};
    const cleared = projectResources(reduced, state);
    expect(cleared.conditions).toEqual(["poisoned", "frightened", "local-only", "prone"]);
    expect(parseCharacterImport(backupJson({ [cleared.id]: cleared }, [])).characters[0].conditions).toEqual(cleared.conditions);
    expect(projected.conditions).toContain("unconscious");
  });

  it("keeps concentration and rage until their own fields confirm the change", () => {
    const local = caster();
    local.concentration = "darkness";
    local.concentrationSlot = 3;
    const state = snapshot(local);
    state.token.movement = { conditions: { paralyzed: true, petrified: true, stunned: true, unconscious: true } };
    const focused = projectResources(local, state);
    expect(focused.concentration).toBe("darkness");
    expect(focused.concentrationSlot).toBe(3);
    state.concentration = null;
    const ended = projectResources(focused, state);
    expect(ended.concentration).toBeNull();
    expect(ended).not.toHaveProperty("concentrationSlot");

    const barbarian = blankCharacter();
    barbarian.classes = [{ classId: "barbarian", level: 5, subclassId: null, hpRolls: [] }];
    barbarian.hp.current = 12;
    barbarian.toggles.rage = true;
    const next = snapshot(barbarian);
    next.token.movement = { conditions: { unconscious: true } };
    const raging = projectResources(barbarian, next);
    expect(raging.toggles.rage).toBe(true);
    next.raging = false;
    expect(projectResources(raging, next).toggles.rage).toBe(false);
  });

  it("takes inspiration from the current token independently of Bardic Inspiration (PHB 2014 pp. 53, 125)", () => {
    const local = blankCharacter();
    local.classes = [{ classId: "bard", level: 1, subclassId: null, hpRolls: [] }];
    local.used["bardic-inspiration"] = 1;
    const state = snapshot(local);
    state.token.inspiration = true;
    const inspired = projectResources(local, state);
    expect(inspired.inspiration).toBe(true);
    expect(local.inspiration).toBe(false);
    expect(inspired.used["bardic-inspiration"]).toBe(1);
    state.token.inspiration = false;
    expect(projectResources(inspired, state).inspiration).toBe(false);
    delete state.token.inspiration;
    const spent = projectResources(inspired, state);
    expect(spent.inspiration).toBe(false);
    expect(spent.used["bardic-inspiration"]).toBe(1);
    expect(inspired.inspiration).toBe(true);
  });

  it("projects confirmed counters into a detached portable save, indexed by slot level", () => {
    const local = caster();
    const state = snapshot(local);
    Object.assign(state.token.health!, { current: 9, temp: 4 });
    state.token.slots!.levels[0].current = 0;
    state.token.slots!.levels[2].current--;
    state.token.slots!.levels.reverse();
    state.pact!.used = 1;
    state.resources.find((r) => r.id === "arcane-recovery")!.used = 0;
    state.concentration = { id: "darkness", slot: 3 };
    state.token.actions = { action: "dash", bonus: true, reaction: false, prone: true };
    Object.assign(state.token, { movement: { speed: 30, spent: 20 } });
    const before = structuredClone({ local, state });
    const projected = projectResources(local, state);
    expect(projected.hp).toEqual({ current: 9, temp: 4, maxOverride: null });
    expect(projected.slotsUsed).toEqual([derive(local).slots[0], 0, 1, 0, 0, 0, 0, 0, 0]);
    expect(projected.pactUsed).toBe(1);
    expect(projected.used).toMatchObject({ "arcane-recovery": 0, "legacy-counter": 7 });
    expect(projected.conditions).toEqual(["poisoned", "prone"]);
    expect(projected.concentration).toBe("darkness");
    expect(projected.concentrationSlot).toBe(3);
    expect(projected.turn).toBeUndefined();
    expect(projected.personal).toBeUndefined();
    expect(projectResources(projected, state)).toEqual(projected);

    const backup = backupJson({ [projected.id]: projected }, []);
    expect(backup).not.toContain("my-seat");
    expect(backup).not.toContain("movement");
    expect(parseCharacterImport(backup)).toEqual({ characters: [projected], quarantined: [] });
    expect(parseCharacterImport(JSON.stringify(projected)).characters).toEqual([projected]);
    projected.classes[0].level++;
    projected.hp.current++;
    expect({ local, state }).toEqual(before);
  });

  it("follows reactions on another turn and clears stale local actions, prone and concentration", () => {
    const local = caster();
    local.conditions.push("prone");
    local.concentration = "darkness";
    local.concentrationSlot = 3;
    const state = snapshot(local);
    state.turn = "someone-else";
    state.concentration = null;
    state.token.actions!.action = "disengage";
    const other = projectResources(local, state);
    expect(other.turn).toBeUndefined();
    state.token.actions!.reaction = true;
    expect(projectResources(local, state).turn).toBeUndefined();
    state.turn = state.self;
    delete state.token.actions;
    const fresh = projectResources(other, state);
    expect(fresh.turn).toBeUndefined();
    expect(fresh.conditions).toEqual(["poisoned"]);
    expect(fresh.concentration).toBeNull();
    expect(fresh).not.toHaveProperty("concentrationSlot");
    state.turn = null;
    expect(projectResources(local, state)).not.toHaveProperty("turn");
  });

  it("retains natural HP growth and applies a GM maximum exactly once even under exhaustion", () => {
    const local = blankCharacter();
    local.exhaustion = 4;
    local.deathSaves = { ok: 1, fail: 2 };
    const state = snapshot(local);
    const natural = state.token.health!.max;
    state.token.health!.max = natural + 3;
    state.token.health!.current = 1;
    const healed = projectResources(local, state);
    expect(derive(healed).hpMax.value).toBe(natural + 3);
    expect(healed.deathSaves).toEqual({ ok: 0, fail: 0 });
    state.token.health!.max = natural;
    const restored = projectResources(healed, state);
    expect(restored.hp.maxOverride).toBeNull();
    restored.classes[0].level++;
    expect(derive(restored).hpMax.value).toBeGreaterThan(natural);
  });

  it("distinguishes a hidden enemy from the end of combat, preserving the player's reaction", () => {
    const local = caster();
    const state = snapshot(local);
    state.turn = null;
    state.inCombat = true;
    const other = projectResources(local, state);
    expect(other.turn).toBeUndefined();
    expect(other.vitals?.deathRolled).toBeUndefined();
    state.inCombat = false;
    expect(projectResources(local, state)).not.toHaveProperty("turn");
  });

  it("Серверная цена атаки не копируется в чужую партию", () => {
    const c = blankCharacter();
    c.classes[0].level = 5;
    c.hp.current = 20;
    const f = field(c);
    const hit = () => f.act({ type:"attack", actor:"self", weapon:"unarmed-strike", targets:["other"] });
    expect(hit().hero.turn.attacks).toBe(1);
    expect(hit().hero.turn.attacks).toBe(0);
    expect(() => hit()).toThrow();
    f.use("action-surge-1-use");
    expect(hit().hero.turn.attacks).toBe(1);
    expect(() => f.use("action-surge-1-use")).toThrow();
    const state = snapshot(c);
    state.resources.find(x=>x.id==="action-surge")!.used=1;
    const copy = projectResources(c,state);
    expect(copy.used["action-surge"]).toBe(1);
    expect(copy.turn).toBeUndefined();
    expect(copy.personal).toBeUndefined();
  });

  it("projects rage and zero-HP death saves, without aliasing or carrying them through healing", () => {
    const local = blankCharacter();
    local.classes = [{ classId: "barbarian", level: 5, subclassId: null, hpRolls: [] }];
    local.hp.current = 12;
    const state = snapshot(local);
    state.raging = true;
    const raging = projectResources(local, state);
    expect(raging.toggles.rage).toBe(true);
    state.raging = false;
    state.token.health!.current = 0;
    state.deathSaves = { ok: 1, fail: 2 };
    const down = projectResources(raging, state);
    expect(down.toggles.rage).toBe(false);
    expect(down.deathSaves).toEqual({ ok: 1, fail: 2 });
    state.deathSaves.fail = 4;
    expect(down.deathSaves.fail).toBe(2);
    expect(() => projectResources(raging, state)).toThrow();
    state.token.health!.current = 1;
    expect(projectResources(down, state).deathSaves).toEqual({ ok: 0, fail: 0 });
  });

  // PHB RU, с. 197. Кнопка спасброска ждёт своего хода и гаснет после броска.
  it("offers one death save, only at the start of the hero's own turn", () => {
    const local = blankCharacter();
    const state = snapshot(local);
    state.token.health!.current = 0;
    state.deathSaves = { ok: 1, fail: 0 };
    const rolled = (changes: Partial<ConfirmedResources>, deathWait?: boolean) =>
      !!projectResources(local, { ...state, ...changes, token: { ...state.token, deathWait } }).vitals?.deathRolled;
    expect([rolled({}), rolled({}, true), rolled({ turn: "goblin" }), rolled({ turn: null, inCombat: true })])
      .toEqual([false, true, true, true]);
    // Out of combat the table keeps no turns. A mark from a personal fight does not follow the hero here.
    local.vitals = { deathRolled: true };
    expect([rolled({ turn: null }), rolled({})]).toEqual([false, false]);
    state.token.health!.current = 1;
    expect(rolled({ turn: "goblin" }, true)).toBe(false);
  });

  it("refuses a stale profile when a local level change would create unconfirmed slots", () => {
    const local = caster();
    const state = snapshot(local);
    local.classes[0].level++;
    expect(() => projectResources(local, state)).toThrow(/разошлись/);
  });

  it.each<[string, (s: ConfirmedResources) => void]>([
    ["another character", (s) => { s.characterId = "other"; }],
    ["another seat", (s) => { s.self = "other"; }],
    ["monster", (s) => { s.token.kind = "mob"; }],
    ["invalid inspiration", (s) => { Object.assign(s.token, { inspiration: "false" }); }],
    ["null movement", (s) => { Object.assign(s.token, { movement: null }); }],
    ["movement array", (s) => { Object.assign(s.token, { movement: [] }); }],
    ["null conditions", (s) => { Object.assign(s.token, { movement: { conditions: null } }); }],
    ["condition array", (s) => { Object.assign(s.token, { movement: { conditions: ["stunned"] } }); }],
    ["inherited condition", (s) => { s.token.movement = { conditions: Object.create({ grappled: true }) }; }],
    ["string flag", (s) => { Object.assign(s.token, { movement: { conditions: { stunned: "false" } } }); }],
    ["numeric flag", (s) => { Object.assign(s.token, { movement: { conditions: { grappled: 1 } } }); }],
    ["missing health", (s) => { delete s.token.health; }],
    ["negative temp HP", (s) => { s.token.health!.temp = -1; }],
    ["HP above the maximum", (s) => { s.token.health!.current = s.token.health!.max + 1; }],
    ["missing slots", (s) => { delete s.token.slots; }],
    ["missing level", (s) => { s.token.slots!.levels.pop(); }],
    ["duplicate level", (s) => { s.token.slots!.levels.push(s.token.slots!.levels[0]); }],
    ["fractional spell use", (s) => { s.token.slots!.levels[0].current = 0.5; }],
    ["missing pact", (s) => { s.pact = null; }],
    ["overspent pact", (s) => { s.pact!.used = s.pact!.max + 1; }],
    ["missing counter", (s) => { s.resources.pop(); }],
    ["duplicate counter", (s) => { s.resources.push(s.resources[0]); }],
    ["invalid counter", (s) => { s.resources[0].id = "__proto__"; }],
    ["invalid concentration", (s) => { s.concentration = { id: "darkness", slot: 0 }; }],
  ])("rejects %s without mutating the local save", (_, invalidate) => {
    const local = caster();
    const state = snapshot(local);
    const before = structuredClone(local);
    invalidate(state);
    expect(() => projectResources(local, state)).toThrow();
    expect(local).toEqual(before);
  });
});

// PHB RU, с. 288, 262, 222, 203. The table owns what acts on the hero, the sheet repeats it in its own form.
describe("projectResources with the effects of the table", () => {
  const self = "my-seat", now = { round: 107, turn: "", n: 9 };
  const spell = (id: string, more: Partial<ActiveEffect> = {}): ActiveEffect =>
    ({ ...oldMark(id), uid: "table:" + id, on: self, rule: id, since: now, ...more });
  const mark = (id: Condition, more: Partial<ActiveEffect> = {}): ActiveEffect =>
    ({ ...condition(id), uid: "mark:" + id + ":" + self, on: self, power: 0, since: now, ...more });
  function cleric(change: (c: Character) => void = () => {}) {
    const c = blankCharacter();
    c.name = "Лия";
    c.classes = [{ classId: "cleric", level: 5, subclassId: null, hpRolls: [] }];
    c.hp.current = 20;
    c.used = { "channel-divinity": 0 };
    change(c);
    return c;
  }
  const holding = (id: string, slot: number) => (c: Character) => { c.concentration = id; c.concentrationSlot = slot; markSpellEffect(c, id, slot); };
  /** The hero sat down on the 107th round. */
  function seated(c: Character): ConfirmedResources & { clock: number } {
    const state = snapshot(c), { effects = [] } = heroProfile(c);
    return { ...state, turn: null, clock: now.round, focus: null, token: { ...state.token, effects: unpackEffects(effects, c.id, self, now) } };
  }
  const table = (state: ConfirmedResources & { clock: number }, effects: ActiveEffect[], more: Partial<ConfirmedResources> = {}) =>
    ({ ...state, ...more, token: { ...state.token, effects } });

  // PHB RU, с. 257. Стол передаёт предел с прибавкой, лист применяет её лишь однажды.
  it.each([null, 40])("Подмога при переносе в обе стороны с заданным максимумом %s", override => {
    const local = cleric(c => { c.hp.maxOverride = override; });
    const max = derive(local).hpMax.value;
    local.hp.current = max;
    const before = seated(local), active = table(before, [spell("aid", { from: "other" })]);
    active.token.health = { current: max + 5, max: max + 5, temp: 2 };
    const first = projectResources(local, active);
    const again = projectResources(first, active);
    for (const c of [first, again]) {
      expect(c.hp.maxOverride).toBe(override);
      expect(derive(c).hpMax.value).toBe(max + 5);
      expect(heroProfile(c).hp).toEqual({ current: max + 5, max: max + 5, temp: 2 });
    }
    const after = projectResources(again, before);
    expect([after.hp.maxOverride, derive(after).hpMax.value, after.hp.current]).toEqual([override, max, max]);
  });

  it("takes a shield of faith off the armor class when the table has ended it", () => {
    const local = cleric(holding("shield-of-faith", 1)), state = seated(local);
    expect(projectResources(local, state)).toEqual({ ...local, vitals: local.vitals });
    const current = projectResources(local, table(state, [], { concentration: null }));
    expect(derive(current).ac.value).toBe(derive(local).ac.value - 2);
    expect(current.vitals!.effects).toEqual([]);
    expect(current.concentration).toBeNull();
  });

  it("keeps a curse of an enemy with the name of its source, and nothing of an unknown one", () => {
    const local = cleric(), state = seated(local);
    const effects = [spell("bane", { from: "witch", concentration: "hold:witch" }), spell("haste", { from: "stranger" })];
    const current = projectResources(local, table(state, effects, { names: { witch: "Ведьма" } }));
    expect(current.vitals!.active).toMatchObject([{ key: "bane", from: "Ведьма", on: local.id }, { key: "haste" }]);
    expect(current.vitals!.active![0]).not.toHaveProperty("concentration");
    expect(current.vitals!.active![1]).not.toHaveProperty("from");
    expect(JSON.stringify(current.vitals)).not.toMatch(/stranger|my-seat"/);
    expect(derive(current).ac.value).toBe(derive(local).ac.value + 2);
    // What the phone already knows by name does not lose it when the table is silent.
    expect(projectResources(current, table(state, effects)).vitals!.active![0]!.from).toBe("Ведьма");
  });

  it("Дубинка: плитка посоха бьёт костью и характеристикой наложения ещё до первого удара", () => {
    const local = cleric(c => { c.base.wis = 18; c.inventory = [{ uid: "rod", baseId: "quarterstaff", qty: 1, equipped: true, magicId:null, custom:null, attuned:false }] as Character["inventory"]; }), state = seated(local);
    const tile = (c: Character) => derive(c).attacks.find(r=>r.uid==="rod")!;
    const bare = tile(local), club = spell("shillelagh", { from: self, chosen:{arms:"rod"}, mods: [{ weapon: { die: 8, mod: 4, magical: true, only: ["club", "quarterstaff"], arms: "weapon" } }] });
    expect(bare.damage.dice).toEqual([{n:1,d:6}]);
    expect(tile(projectResources(local, table(state, [club])))).toMatchObject({magical:true, damage:{dice:[{n:1,d:8}],flat:4}});
  });

  it("Смена обличья и Молниевая стрела — тип удара и замена при броске. PHB RU, с. 240, 277", () => {
    const local = cleric(c => { c.inventory = [{ uid: "knife", baseId: "dagger", qty: 1, equipped: true, magicId:null, custom:null, attuned:false }] as Character["inventory"]; });
    const withEffect = (id: string) => {
      const c = projectResources(local, table(seated(local), [spell(id, { from: self, chosen:{"alter-self":"slashing"} })]));
      return c;
    };
    const claws = derive(withEffect("alter-self")).attacks.find(a=>a.unarmed)!;
    expect(claws).toMatchObject({ damageType:"slashing", magical:true, critFrom:20, damage:{dice:[{n:1,d:6}]} });
    const charged = withEffect("lightning-arrow");
    expect(derive(charged).attacks.find(a=>a.uid==="knife")?.damageType).toBe("piercing");
    const f = field(charged,3);
    const hit = f.use("strike",{ weapon:"knife", part:1, targets:["other"] },q =>
      q.kind==="roll" && q.purpose==="attack" ? 16 : undefined);
    expect(hit.rolls.find(q=>q.sides===8)).toMatchObject({count:4});
    expect(hit.notices.some(n=>n.kind==="damage" && n.damageType==="lightning")).toBe(true);
  });

  it("counts the seconds by the clock of the table", () => {
    const local = cleric(holding("bless", 1)), state = seated(local);
    const later = projectResources(local, { ...state, clock: now.round + 4 });
    expect(getSpellEffect(later, "bless")!.remaining).toBe(36);
    // Without the clock the rounds are counted from now.
    const { clock: _clock, ...plain } = state;
    const packed = { ...plain, token: { ...state.token, effects: state.token.effects!.map(e => ({ ...e, since: { ...e.since, round: -4 } })) } };
    expect(getSpellEffect(projectResources(local, packed), "bless")!.remaining).toBe(36);
  });

  it("keeps what the hero holds on others until the concentration ends, and what needs none for good", () => {
    const local = cleric(c => { c.concentration = "bless"; c.concentrationSlot = 1; markSpellEffect(c, "bless", 1, "other"); markSpellEffect(c, "mage-armor", 1, "other"); });
    const state = seated(local);
    const ids = (c: Character) => c.vitals!.effects!.map(e => [e.id, e.remaining]);
    expect(ids(projectResources(local, { ...state, clock: now.round + 2 }))).toEqual([["bless", 48], ["mage-armor", 28800]]);
    expect(ids(projectResources(local, table(state, [], { concentration: null })))).toEqual([["mage-armor", 28800]]);
  });

  it("Защита от прорицания сохраняется после возврата листа и новой посадки, PHB RU, с. 243", () => {
    const local = cleric(), state = seated(local), rule = "nondetection";
    const effect = oldMark(rule,28800);
    const row = { ...effect, uid: "table:" + rule, on: self, from: self, rule, power: 3, since: now };
    const current = projectResources(local, table(state, [row]));
    expect(current.vitals?.effects).toMatchObject([{ id:rule, slot:3, remaining:28800, target:"self" }]);
    expect(seated(current).token.effects).toMatchObject([{ rule, key: effect.key, mods: effect.mods }]);
  });

  it("writes a spell the hero has cast on himself here among his own, so that it ends with his concentration", () => {
    const local = cleric(), state = seated(local);
    const { effects } = concentrate([], { uid: "hold", on: self, name: "Щит веры", art: "", until: [{ minutes: 10 }], power: 2, rule: "shield-of-faith" }, { now });
    const current = projectResources(local, table(state, [...effects, spell("shield-of-faith", { from: self, concentration: "hold", until:[{minutes:10}], power: 2 })],
      { concentration: { id: "shield-of-faith", slot: 2 } }));
    expect(current.vitals).toEqual({ effects: [{ id: "shield-of-faith", target: "self", slot: 2, remaining: 600, concentration: true, cast: 9 }] });
    expect(derive(current).ac.value).toBe(derive(local).ac.value + 2);
    expect(heroProfile(current).effects!.map(e => e.key)).toEqual(["shield-of-faith", "concentration"]);
    // Again from the saved copy: the same single record.
    expect(projectResources(current, table(state, [...effects, spell("shield-of-faith", { from: self, concentration: "hold", until:[{minutes:10}], power: 2 })],
      { concentration: { id: "shield-of-faith", slot: 2 } })).vitals).toEqual(current.vitals);
  });

  it("follows concentration on a feature, also one another device has started", () => {
    const local = cleric(c => markFeatureConcentration(c, "favored-foe", "Предпочтительный противник", 60, "Огр"));
    const focus = "feature:favored-foe", state = seated(local);
    expect(projectResources(local, { ...state, focus }).vitals).toEqual(local.vitals);
    expect(projectResources(local, table(state, []))).toMatchObject({ concentration: null, vitals: { effects: [] } });
    const fresh = cleric(), started = projectResources({ ...fresh, id: local.id }, { ...state, focus });
    expect(started).toMatchObject({ concentration: focus, vitals: { effects: [{ id: focus, featureName: "Предпочтительный противник", remaining: 60 }] } });
  });

  it("takes all fourteen conditions and exhaustion, and tells a mark from the work of a spell", () => {
    const local = cleric(c => { c.conditions = ["poisoned", "local-only", "deafened"]; }), state = seated(local);
    delete state.exhaustion;
    let { effects } = impose([], [mark("poisoned"), mark("blinded"), spell("hold-person", { from: "witch" }), mark("frightened", { uid: "2", from: "witch" })], { now });
    effects = setExhaustion(effects, self, 2, { now }).effects;
    const current = projectResources(local, table(state, effects, { names: { witch: "Ведьма" } }));
    expect(current.conditions).toEqual(["poisoned", "local-only", "blinded", "paralyzed", "frightened"]);
    expect(current.exhaustion).toBe(2);
    expect(current.vitals!.manual).toEqual(["blinded"]);
    expect(current.vitals!.active!.map(e => [e.key, e.from])).toEqual([["hold-person", "Ведьма"], ["frightened", "Ведьма"]]);
    // Sent on, every cause is there once.
    expect(heroProfile(current).effects!.map(e => e.key).sort()).toEqual(["blinded", "exhaustion", "frightened", "hold-person", "poisoned"]);
    const freed = projectResources(current, table(state, endEffects(effects, "table:hold-person", { now }).effects));
    expect(freed.conditions).toEqual(["poisoned", "local-only", "blinded", "frightened"]);
  });

  it.each<[string, (s: ConfirmedResources) => void]>([
    ["an effect on somebody else", s => { s.token.effects = [mark("poisoned", { on: "goblin" })]; }],
    ["an unknown condition", s => { s.token.effects = [{ ...mark("poisoned"), conditions: ["xyz" as Condition] }]; }],
    ["two effects with one number", s => { s.token.effects = [mark("poisoned"), mark("poisoned")]; }],
    ["a broken clock", s => { s.clock = -1; }],
  ])("refuses %s", (_, spoil) => {
    const local = cleric(), state = seated(local);
    spoil(state);
    expect(() => projectResources(local, state)).toThrow(/неверные данные/);
  });
});

it("Ф-6. Телефон хранит свои хиты под обликом, получает новую форму и восстанавливает прежнее тело", () => {
  const c = blankCharacter();
  c.classes = [{ classId: "druid", level: 5, subclassId: "moon", hpRolls: [] }];
  c.hp.current = 18;
  const state = snapshot(c), original = state.token.health!;
  const fromSheet = heroProfile({ ...c, vitals: { form: { id: "brown-bear", name: "Бурый медведь", current: 20, max: 34, ac: 11, remaining: 3600 } } });
  state.token.effects = unpackEffects(fromSheet.effects!, c.id, state.self, { turn: state.self, round: 0, n: 1 });
  state.token.health = { current: 20, max: 34, temp: 0, original };
  const on = projectResources(c, state);
  expect([on.hp.current, on.vitals?.form?.current, on.vitals?.form?.max]).toEqual([18, 20, 34]);
  state.token.effects = [];
  state.token.health = { ...original, current: 16 };
  const off = projectResources(on, state);
  expect([off.hp.current, off.vitals?.form]).toEqual([16, undefined]);
});

it("Космическое знамение сохраняется при передаче и возвращается вместе с ресурсом, TCE RU с. 39", () => {
  const c = blankCharacter();
  c.classes = [{ classId: "druid", subclassId: "stars", level: 6, hpRolls: [] }];
  c.hp.current = 14;
  divineState(c).omen = 5;
  const view = snapshot(c), row = view.resources.find(r => r.id === "stars-cosmic-omen")!;
  expect(row).toMatchObject({ omen: 5 });
  expect(view.resources.filter(r => r.omen)).toEqual([row]);
  Object.assign(row, { used: 1, omen: 2 });
  const local = projectResources(c, view);
  expect(local.profiles?.divine?.omen).toBe(2);
  expect(local.used[row.id]).toBe(1);
  expect(c.profiles?.divine?.omen).toBe(5);
});
