import { describe, expect, it } from "vitest";
import { catalog } from "../data/catalog";
import { listedSpells, spellListKey } from "../ui/tabs/MagicTab";
import { blankCharacter, type Character } from "./character";
import { derive } from "./derive";
import { computeSpell } from "./spellcalc";
import { bonusSpellBlocked, canRitualCast, castSpell, spellCastingBlocked, spellSlotSources, type SpellAccess } from "./spellcasting";
import { addAction, type Turn } from "./turn";

function wizard(): Character {
  const c = blankCharacter();
  c.classes = [{ classId: "wizard", subclassId: null, level: 5, hpRolls: [] }];
  return c;
}
const access = (id: string, extra: Partial<SpellAccess> = {}): SpellAccess => ({ spell: catalog.spells[id], classId: "wizard", prepared: true, always: false, prepares: true, ...extra });

describe("2014 spellcasting restrictions", () => {
  it("pays for a granted spell from live uses, leaving unlimited powers untouched", () => {
    const c = wizard();
    const sheet = derive(c);
    const resource = { id: "gift", name: "Gift", used: 0, max: 1, reset: "long" as const, unlimited: false };
    sheet.resources.push(resource);
    const spell = access("magic-missile", { resourceId: resource.id });
    c.used.gift = 1;
    expect(castSpell(c, sheet, spell)).toMatch(/закончились/);
    expect(c.turn).toBeUndefined();
    resource.unlimited = true;
    expect(castSpell(c, sheet, spell)).toBeNull();
    expect(c.used.gift).toBe(1);
    expect(c.slotsUsed).toEqual(Array(9).fill(0));
  });

  it("blocks unprepared spells without consuming slots or actions", () => {
    const c = wizard();
    const before = structuredClone(c);
    expect(castSpell(c, derive(c), access("magic-missile", { prepared: false }), "spellcasting:1")).toMatch(/подготовьте/);
    expect(c).toEqual(before);
  });

  it("cantrips and always-prepared spells do not need preparation", () => {
    const c = wizard();
    expect(spellCastingBlocked(c, derive(c), access("fire-bolt", { prepared: false }))).toBeNull();
    expect(spellCastingBlocked(c, derive(c), access("magic-missile", { prepared: false, always: true }))).toBeNull();
  });

  it("wizard rituals can be unprepared, cleric rituals must be prepared, sorcerers have no ritual feature", () => {
    expect(canRitualCast(access("detect-magic", { prepared: false }))).toBe(true);
    expect(canRitualCast(access("detect-magic", { classId: "cleric", prepared: false }))).toBe(false);
    expect(canRitualCast(access("detect-magic", { classId: "cleric" }))).toBe(true);
    expect(canRitualCast(access("detect-magic", { classId: "sorcerer" }))).toBe(false);
  });

  it("completed rituals consume no spell slot and cannot be upcast", () => {
    const c = wizard();
    expect(castSpell(c, derive(c), access("detect-magic", { prepared: false }), "spellcasting:3", true)).toBeNull();
    expect(c.slotsUsed).toEqual(Array(9).fill(0));
    expect(c.concentration).toBe("detect-magic");
  });

  it("ritual-only grants cannot be cast with a slot", () => {
    const c = wizard();
    const l = access("detect-magic", { classId: "owner:ritual", ritualOnly: true });
    expect(castSpell(c, derive(c), l, "spellcasting:1")).toMatch(/только ритуалом/);
    expect(castSpell(c, derive(c), l, undefined, true)).toBeNull();
  });

  it("bonus-action spell blocks leveled actions and own-turn reactions, allows action cantrips", () => {
    const t: Turn = { spells: [{ economy: "bonus", level: 1 }] };
    expect(bonusSpellBlocked(t, "action", 1)).toBeTruthy();
    expect(bonusSpellBlocked(t, "reaction", 1)).toBeTruthy();
    expect(bonusSpellBlocked(t, "action", 0)).toBeNull();
  });

  it("checks the reverse order, including reactions and bonus-action cantrips", () => {
    expect(bonusSpellBlocked({ spells: [{ economy: "action", level: 1 }] }, "bonus", 0)).toBeTruthy();
    expect(bonusSpellBlocked({ spells: [{ economy: "reaction", level: 1 }] }, "bonus", 1)).toBeTruthy();
    expect(bonusSpellBlocked({ spells: [{ economy: "action", level: 0 }] }, "bonus", 1)).toBeNull();
    expect(bonusSpellBlocked({ spells: [{ economy: "bonus", level: 0 }] }, "action", 1)).toBeTruthy();
  });

  it("Action Surge permits two leveled action spells", () => {
    const c = wizard();
    const sheet = derive(c);
    expect(castSpell(c, sheet, access("magic-missile"), "spellcasting:1")).toBeNull();
    addAction(c.turn!);
    expect(castSpell(c, sheet, access("magic-missile"), "spellcasting:1")).toBeNull();
    expect(c.slotsUsed[0]).toBe(2);
  });

  it("reactions outside the caster's turn are unaffected by a previous bonus spell", () => {
    const c = wizard();
    c.turn = { outsideTurn: true, spells: [{ economy: "bonus", level: 1 }] };
    expect(castSpell(c, derive(c), access("shield"), "spellcasting:1")).toBeNull();
    expect(c.turn.reaction).toBe(catalog.spells.shield.name);
    expect(c.turn.spells).toHaveLength(1);
  });

  it("rage and unproficient armor or shield block every casting mode", () => {
    const c = wizard();
    c.toggles.rage = true;
    expect(spellCastingBlocked(c, derive(c), access("fire-bolt"))).toMatch(/ярости/);
    c.toggles.rage = false;
    for (const baseId of ["chain-mail", "shield"]) {
      c.inventory = [{ uid: baseId, baseId, magicId: null, custom: null, qty: 1, equipped: true, attuned: false }];
      expect(spellCastingBlocked(c, derive(c), access("detect-magic"), true)).toMatch(/Нет владения/);
    }
  });
});

describe("slot sources and spell ownership", () => {
  function multiclass() {
    const c = wizard();
    c.classes.push({ classId: "warlock", subclassId: null, level: 2, hpRolls: [] });
    return c;
  }

  it("offers pact slots for wizard spells, including at the same level as ordinary slots", () => {
    const c = multiclass();
    const sources = spellSlotSources(catalog.spells["magic-missile"], c, derive(c));
    expect(sources.filter((s) => s.level === 1).map((s) => s.id)).toEqual(["spellcasting:1", "pact"]);
    expect(castSpell(c, derive(c), access("magic-missile"), "pact")).toBeNull();
    expect(c.pactUsed).toBe(1);
    expect(c.slotsUsed[0]).toBe(0);
  });

  it("offers ordinary slots for warlock spells and never spends an exhausted source", () => {
    const c = multiclass();
    const sheet = derive(c);
    expect(castSpell(c, sheet, access("hellish-rebuke", { classId: "warlock", prepares: false }), "spellcasting:2")).toBeNull();
    expect(c.slotsUsed[1]).toBe(1);
    c.turn = {};
    c.pactUsed = sheet.pact!.count;
    const before = structuredClone(c);
    expect(castSpell(c, sheet, access("magic-missile"), "pact")).toMatch(/Нет доступной/);
    expect(c).toEqual(before);
  });

  it("spell math includes pact upcasting for non-warlock class spells", () => {
    const c = wizard();
    c.classes = [{ classId: "wizard", subclassId: null, level: 1, hpRolls: [] }, { classId: "warlock", subclassId: null, level: 5, hpRolls: [] }];
    expect(computeSpell(catalog.spells["magic-missile"], c, derive(c), { classId: "wizard" }).slotOptions).toEqual([1, 3]);
  });

  it("hides spells from a removed class or a level the class can no longer learn", () => {
    const c = wizard();
    c.classes[0].level = 1;
    c.spells = [{ id: "darkness", classId: "wizard", prepared: true }, { id: "hex", classId: "warlock", prepared: true }];
    expect(listedSpells(c, derive(c))).toHaveLength(0);
    expect(c.spells).toHaveLength(2);
  });

  it("retains the same spell from both classes and from a racial grant", () => {
    const c = multiclass();
    c.raceId = "tiefling";
    c.classes[1].level = 3; // Darkness is a 2nd-level spell for both classes.
    c.spells = [{ id: "darkness", classId: "wizard", prepared: false }, { id: "darkness", classId: "warlock", prepared: true }];
    const spells = listedSpells(c, derive(c)).filter((l) => l.spell.id === "darkness");
    expect(spells).toHaveLength(3);
    expect(new Set(spells.map(spellListKey)).size).toBe(3);
    expect(spells.find((l) => l.classId === "wizard")?.prepared).toBe(false);
  });
});
