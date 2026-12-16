import { describe, expect, it } from "vitest";
import { blankCharacter, type Character } from "../rules/character";
import { derive } from "../rules/derive";
import { bonusSpellBlocked } from "../rules/spellcasting";
import { economyBlocked } from "../rules/turn";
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
    expect(derive(projected).speed).toEqual(before.speed);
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
    state.turnSpells = [{ economy: "bonus", level: 1 }];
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
    expect(projected.turn).toEqual({
      action: "Рывок", bonus: "Бонусное", reaction: null, outsideTurn: false, spells: state.turnSpells,
    });
    expect(bonusSpellBlocked(projected.turn!, "action", 1)).toBeTruthy();
    expect(projectResources(projected, state)).toEqual(projected);

    const backup = backupJson({ [projected.id]: projected }, []);
    expect(backup).not.toContain("my-seat");
    expect(backup).not.toContain("movement");
    expect(parseCharacterImport(backup)).toEqual({ characters: [projected], quarantined: [] });
    expect(parseCharacterImport(JSON.stringify(projected)).characters).toEqual([projected]);
    projected.classes[0].level++;
    projected.turn!.spells![0].level++;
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
    expect(other.turn).toMatchObject({ outsideTurn: true, action: "Отход" });
    expect(economyBlocked(other.turn!, "bonus")).toBeTruthy();
    expect(economyBlocked(other.turn!, "reaction")).toBeNull();
    state.token.actions!.reaction = true;
    expect(economyBlocked(projectResources(local, state).turn!, "reaction")).toBeTruthy();
    state.turn = state.self;
    delete state.token.actions;
    const fresh = projectResources(other, state);
    expect(fresh.turn).toEqual({ action: null, bonus: null, reaction: null, outsideTurn: false, spells: [] });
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
    expect(other.turn?.outsideTurn).toBe(true);
    expect(economyBlocked(other.turn!, "action")).toBeTruthy();
    expect(economyBlocked(other.turn!, "reaction")).toBeNull();
    state.inCombat = false;
    expect(projectResources(local, state)).not.toHaveProperty("turn");
  });

  it("uses local card labels for bonus attacks and keeps the wire id out of the projected save", () => {
    const local = blankCharacter();
    local.classes = [{ classId: "monk", level: 5, subclassId: null, hpRolls: [] }];
    const state = snapshot(local);
    state.token.actions!.action = "used";
    state.turnActs = { attacking: true, attacks: 2, extraActions: 1, pool: { abilityId: "flurry-of-blows#0", left: 2, kind: "unarmed" } };
    const projected = projectResources(local, state);
    expect(projected.turn).toMatchObject({ action: "Атака", attacks: 2, extraActions: 1 });
    expect(projected.turn?.pool).toEqual({ label: "Шквал ударов", left: 2, kind: "unarmed" });
    projected.turn!.pool!.left--;
    expect(state.turnActs.pool!.left).toBe(2);
    state.turnActs.pool!.left = 3;
    expect(() => projectResources(local, state)).toThrow();
  });

  it("projects Action Surge uses and rejects duplicates above its once-per-turn limit", () => {
    const local = blankCharacter();
    local.classes[0].level = 17;
    const state = snapshot(local);
    const once = { "action-surge-2-uses": 1 };
    state.turnActs = { once, extraActions: 1 };
    const projected = projectResources(local, state);
    expect(projected.turn?.once).toEqual(once);
    once["action-surge-2-uses"] = 2;
    expect(projected.turn?.once?.["action-surge-2-uses"]).toBe(1);
    expect(() => projectResources(local, state)).toThrow();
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

  it("refuses a stale profile when a local level change would create unconfirmed slots", () => {
    const local = caster();
    const state = snapshot(local);
    local.classes[0].level++;
    expect(() => projectResources(local, state)).toThrow(/Лимиты/);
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
    ["invalid turn", (s) => { s.turnSpells = [{ economy: "action", level: NaN }]; }],
    ["excessive attacks", (s) => { s.turnActs = { attacks: 100 }; }],
    ["fractional actions", (s) => { s.turnActs = { extraActions: 0.5 }; }],
    ["unknown attack pool", (s) => { s.turnActs = { pool: { abilityId: "unknown", left: 1 } }; }],
    ["unknown turn key", (s) => { s.turnActs = { once: { constructor: 1 } }; }],
  ])("rejects %s without mutating the local save", (_, invalidate) => {
    const local = caster();
    const state = snapshot(local);
    const before = structuredClone(local);
    invalidate(state);
    expect(() => projectResources(local, state)).toThrow();
    expect(local).toEqual(before);
  });
});
