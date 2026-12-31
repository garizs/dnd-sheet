import { describe, expect, it } from "vitest";
import { catalog } from "../data/catalog";
import { listedSpells, spellListKey } from "../ui/tabs/MagicTab";
import { blankCharacter, type Character } from "./character";
import { derive } from "./derive";
import { canRitualCast, type SpellAccess } from "./spellcasting";

function wizard(): Character {
  const c = blankCharacter();
  c.classes = [{ classId: "wizard", subclassId: null, level: 5, hpRolls: [] }];
  return c;
}
const access = (id: string, extra: Partial<SpellAccess> = {}): SpellAccess => ({ spell: catalog.spells[id], classId: "wizard", prepared: true, always: false, prepares: true, ...extra });

describe("2014 spellcasting restrictions", () => {

  it("wizard rituals can be unprepared, cleric rituals must be prepared, sorcerers have no ritual feature", () => {
    expect(canRitualCast(access("detect-magic", { prepared: false }))).toBe(true);
    expect(canRitualCast(access("detect-magic", { classId: "cleric", prepared: false }))).toBe(false);
    expect(canRitualCast(access("detect-magic", { classId: "cleric" }))).toBe(true);
    expect(canRitualCast(access("detect-magic", { classId: "sorcerer" }))).toBe(false);
  });
});

describe("slot sources and spell ownership", () => {
  function multiclass() {
    const c = wizard();
    c.classes.push({ classId: "warlock", subclassId: null, level: 2, hpRolls: [] });
    return c;
  }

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
