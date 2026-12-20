import { describe, expect, it } from "vitest";
import { blankCharacter, type Character } from "./character";
import { derive } from "./derive";
import { listedSpells, spellListKey } from "./listedSpells";
import { castLocalSpell, releaseReadiedSpell, type SpellDraft } from "./spellAction";
import { isPendingSpell } from "./pendingSpell";
import { actualSpell, areaShape, castOutcome, spellPayments } from "./spellPlan";
import { catalog } from "../data/catalog";
import { getSpellEffect, endSpellEffect } from "./vitals";
import { computeSpell } from "./spellcalc";
import { formatDice } from "./dice";

function mage() {
  const c = blankCharacter();
  c.classes = [{ classId: "wizard", level: 5, subclassId: null, hpRolls: [] }];
  c.base.int = 18;
  c.hp.current = 21;
  c.concentration = "web";
  c.concentrationSlot = 2;
  c.slotsUsed[2] = 1;
  c.spells = ["web", "fly", "fireball", "fire-bolt", "magic-missile", "shield", "misty-step", "alarm", "mage-armor"]
    .map(id => ({ id, classId: "wizard", prepared: id !== "alarm" }));
  return c;
}
function draft(c: Character, id: string, changes?: Partial<SpellDraft>): SpellDraft {
  const l = listedSpells(c, derive(c)).find(l => l.spell.id === id)!;
  return { spellId: id, access: spellListKey(l), classId: l.classId, target: "other", slot: l.spell.level,
    source: l.spell.level ? "spellcasting:" + l.spell.level : "", ...changes };
}

describe("the same spell transaction for the book and combat", () => {
  it("spends once, keeps unrelated concentration and rechecks the exact slot at commit", () => {
    const c = mage();
    const fire = draft(c, "fireball");
    expect(castLocalSpell(c, fire)).toBeNull();
    expect(c).toMatchObject({ concentration: "web", turn: { action: "Огненный шар" } });
    expect(c.slotsUsed[2]).toBe(2);
    const after = structuredClone(c);
    expect(castLocalSpell(c, fire)).toBeTruthy();
    expect(c).toEqual(after);
    c.turn = {};
    const missile = draft(c, "magic-missile", { source: "spellcasting:2", slot: 2 });
    c.slotsUsed[1] = 3;
    expect(castLocalSpell(c, missile)).toBeTruthy();
    expect(c.slotsUsed).toEqual([0, 3, 2, 0, 0, 0, 0, 0, 0]);
    expect(c.turn).toEqual({});
  });

  it("stops a stale level II missile with a level III slot still available", () => {
    const c = mage();
    c.slotsUsed[1] = 2;
    const request = draft(c, "magic-missile", { source: "spellcasting:2", slot: 2 });
    c.slotsUsed[1] = 3;
    const before = structuredClone(c);
    expect(castLocalSpell(c, request)).toContain("Нет доступной ячейки выбранного источника");
    expect(c).toEqual(before);
    expect(castLocalSpell(c, { ...request, source:"spellcasting:3", slot:3 })).toBeNull();
    expect(c.slotsUsed.slice(0, 3)).toEqual([0, 3, 2]);
  });

  it.each(["other", "self"] as const)("places fly on %s only after payment", target => {
    const c = mage();
    expect(castLocalSpell(c, draft(c, "fly", { target }))).toBeNull();
    expect(getSpellEffect(c, "web")).toBeUndefined();
    expect(getSpellEffect(c, "fly")).toMatchObject({ remaining: 600, slot: 3, target });
    endSpellEffect(c, "fly");
    expect(c.concentration).toBeNull();
  });

  it("allows a cantrip after Misty Step but blocks two levelled spells in both orders", () => {
    const c = mage();
    expect(castLocalSpell(c, draft(c, "misty-step"))).toBeNull();
    expect(castLocalSpell(c, draft(c, "fireball"))).toMatch(/заговор/);
    expect(castLocalSpell(c, draft(c, "fire-bolt"))).toBeNull();
    expect(c.slotsUsed.slice(0, 3)).toEqual([0, 1, 1]);
    const x = mage();
    expect(castLocalSpell(x, draft(x, "fireball"))).toBeNull();
    expect(castLocalSpell(x, draft(x, "misty-step"))).toMatch(/заклинание/);
    expect(x.slotsUsed[1]).toBe(0);
  });

  it("ready consumes the slot up front and the reaction only on release", () => {
    const c = mage();
    c.slotsUsed[0] = 3;
    expect(castLocalSpell(c, draft(c, "magic-missile", { ready: "Появился враг" }))).toBeNull();
    expect(c.slotsUsed[0]).toBe(4);
    expect(c.concentration).toBe("magic-missile");
    expect(isPendingSpell(c.pendingSpell)).toBe(true);
    const pending = c.pendingSpell!;
    const x = structuredClone(c);
    endSpellEffect(x, "magic-missile");
    expect(releaseReadiedSpell(x, pending)).toBeTruthy();
    expect(x.slotsUsed[0]).toBe(4);
    expect(releaseReadiedSpell(c, pending)).toBeNull();
    expect(c.turn?.reaction).toBe("Волшебная стрела");
    expect(releaseReadiedSpell(c, pending)).toBeTruthy();
    expect(c.concentration).toBeNull();
  });

  it("the ritual of an unprepared alarm replaces Web at start, pays nothing, takes eleven minutes", () => {
    const c = mage();
    const d = draft(c, "alarm", { ritual: true, source: "" });
    expect(castLocalSpell(c, d)).toBeNull();
    expect(c.pendingSpell?.stage).toBe("casting");
    const x = structuredClone(c);
    endSpellEffect(x, "alarm");
    expect(castLocalSpell(x, d, true)).toBeTruthy();
    expect(getSpellEffect(x, "alarm")).toBeUndefined();
    expect(castLocalSpell(c, d, true)).toBeNull();
    expect(c.concentration).toBeNull();
    expect(c.slotsUsed[0]).toBe(0);
    expect(c.vitals?.elapsed).toBe(660);
    expect(getSpellEffect(c, "alarm")).toMatchObject({ remaining: 28800 });
  });

  it("pays either Bard slots or Pact slots, while preserving the Bard's casting stat", () => {
    const c = mage();
    c.classes = ["bard", "warlock"].map((classId, i) => ({ classId, level: i ? 3 : 5, subclassId: null, hpRolls: [] }));
    c.base.cha = 17;
    c.spells = [{ id: "healing-word", classId: "bard", prepared: false }];
    const sheet = derive(c);
    const l = listedSpells(c, sheet).find(l => l.spell.id === "healing-word")!;
    expect(spellPayments(c, sheet, l).filter(p => p.level === 2).map(p => p.id)).toEqual(["spellcasting:2", "pact"]);
    const d = draft(c, "healing-word", { source: "pact", slot: 2 });
    const result = computeSpell(l.spell, c, sheet, d);
    expect(formatDice(result.effects[0].expr)).toBe("2к4 + 4");
    expect(castLocalSpell(c, d)).toBeNull();
    expect(c.slotsUsed[1]).toBe(0);
    expect(c.pactUsed).toBe(1);
    expect(c.turn?.bonus).toBe("Лечащее слово");
  });

  it("a valid repeat spends only the new bonus action and does not count as a new bonus spell", () => {
    const c = mage();
    c.classes[0].classId = "cleric";
    c.spells = [{ id: "spiritual-weapon", classId: "cleric", prepared: true }];
    const d = draft(c, "spiritual-weapon");
    expect(castLocalSpell(c, d)).toBeNull();
    c.turn = {};
    expect(castLocalSpell(c, { ...d, repeat: true })).toBeNull();
    expect(c.slotsUsed[1]).toBe(1);
    expect(c.turn).toEqual({ bonus: "Божественное оружие" });
    c.turn = {};
    endSpellEffect(c, "spiritual-weapon");
    expect(castLocalSpell(c, { ...d, repeat: true })).toBeTruthy();
  });
});

it("the target's distance is distinct from shape and duration", () => {
  expect(areaShape(catalog.spells["fog-cloud"], 2)?.dimensions).toEqual(["Радиус 40 фт"]);
  expect(areaShape(catalog.spells.entangle, 1)?.type).toBe("square");
  expect(areaShape(catalog.spells["wall-of-fire"], 4, true)?.dimensions[0]).toMatch(/Диаметр/);
  expect(actualSpell(catalog.spells["bestow-curse"], 4)).toMatchObject({ conc: true, dur: "до 10 минут" });
  expect(actualSpell(catalog.spells["bestow-curse"], 5)).toMatchObject({ conc: false, dur: "8 часов" });
});

it("selects a casting step for every data record and never treats delayed damage as instant", () => {
  const c = mage();
  const sheet = derive(c);
  for (const s of catalog.spellList) {
    const r = computeSpell(s, c, sheet, { classId: "wizard", slot: s.level });
    const outcome = castOutcome(r);
    if (s.aoe) expect(areaShape(s, r.slot), s.id).toBeTruthy();
    if (["web", "hunters-mark", "hex", "spirit-guardians", "spike-growth", "weird"].includes(s.id)) expect(outcome, s.id).toBe("effect");
    if (["fireball", "sleep", "magic-missile"].includes(s.id)) expect(outcome, s.id).toBe("roll");
    if (["fire-bolt", "spiritual-weapon", "ice-knife"].includes(s.id)) expect(outcome, s.id).toBe("attack");
  }
});
