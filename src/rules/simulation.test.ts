import { describe, expect, it } from "vitest";
import { blankCharacter } from "./character";
import { derive } from "./derive";
import { takeDamage, resolveDeathSave, stabilize, isStable, finishRestEffects, setCondition } from "./combat";
import { attackStep, addAction, newTurn, turnMut } from "./turn";
import { normalizeCharacter } from "../state/saves";
import { castSpell } from "./spellcasting";
import { catalog } from "../data/catalog";

// Reproducible sessions use an independent arithmetic model, not the implementation's helpers.
function random(seed: number) {
  let value = seed >>> 0;
  return (max: number) => { value = (Math.imul(value, 1664525) + 1013904223) >>> 0; return Math.floor((value / 0x100000000) * max); };
}

describe("simulation: persistent 2014 combat sessions", () => {
  it("losing consciousness ends a barbarian's rage before healing brings them back", () => {
    const c = blankCharacter();
    c.classes = [{ classId: "barbarian", subclassId: null, level: 5, hpRolls: [] }];
    c.hp.current = 5;
    c.toggles.rage = true;
    c.concentration = "bless";
    takeDamage(c, 5, derive(c).hpMax.value);
    expect(c.hp.current).toBe(0);
    expect(c.concentration).toBeNull();
    expect(c.toggles.rage).toBe(false);
  });

  for (const classId of ["barbarian", "bard", "cleric", "druid", "fighter", "monk", "paladin", "ranger", "rogue", "sorcerer", "warlock", "wizard", "artificer"]) {
    it(`${classId}: 6000 random damage/healing/temp/death/turn/save events preserve arithmetic and state`, () => {
      const rng = random([...classId].reduce((seed, ch) => Math.imul(seed, 31) + ch.charCodeAt(0), 9173));
      const events = new Set<number>();
      let deathRolls = 0;
      let c = blankCharacter();
      c.classes = [{ classId, subclassId: null, level: 7, hpRolls: [] }];
      c.base.con = 14;
      const max = derive(c).hpMax.value;
      c.hp.current = max;
      let hp = max;
      let temp = 0;
      for (let i = 0; i < 6000; i++) {
        const amount = rng(max + 1);
        const event = rng(6);
        events.add(event);
        switch (event) {
          case 0: {
            const absorbed = Math.min(temp, amount);
            temp -= absorbed;
            hp = Math.max(0, hp - amount + absorbed);
            takeDamage(c, amount, max);
            break;
          }
          case 1:
            hp = Math.min(max, hp + amount);
            c.hp.current = Math.min(max, c.hp.current + amount);
            if (c.hp.current > 0) c.deathSaves = { ok: 0, fail: 0 };
            break;
          case 2:
            temp = Math.max(temp, amount);
            c.hp.temp = Math.max(c.hp.temp, amount);
            break;
          case 3:
            newTurn(c);
            for (let n = 0; n < 3; n++) attackStep(turnMut(c), 2, "weapon");
            addAction(turnMut(c));
            for (let n = 0; n < 3; n++) attackStep(turnMut(c), 2, "weapon");
            expect(c.turn!.attacks).toBe(2);
            expect(c.turn!.extraActions).toBe(0);
            break;
          case 4:
            c = normalizeCharacter(JSON.parse(JSON.stringify(c)));
            break;
          case 5:
            if (hp === 0) {
              const wasAllowed = c.deathSaves.fail < 3 && !isStable(c);
              if (wasAllowed) deathRolls++;
              const roll = rng(20) + 1;
              resolveDeathSave(c, roll);
              if (wasAllowed && roll === 20) hp = 1;
              if (rng(3) === 0) stabilize(c);
            }
            break;
        }
        expect(c.hp.current, `event ${i}`).toBe(hp);
        expect(c.hp.temp, `event ${i}`).toBe(temp);
        expect(c.deathSaves.fail).toBeLessThanOrEqual(3);
        expect(c.deathSaves.fail).toBeGreaterThanOrEqual(0);
        expect(Number.isFinite(derive(c).hpMax.value)).toBe(true);
      }
      expect(events.size).toBe(6);
      expect(deathRolls).toBeGreaterThan(0);
    });
  }
});


describe("simulation: concentration throughout a session", () => {
  it.each(["incapacitated", "paralyzed", "petrified", "stunned", "unconscious"])("%s ends concentration, while removing it does not restore the spell", (condition) => {
    const c = blankCharacter();
    c.concentration = "bless";
    setCondition(c, condition, true);
    expect(c.concentration).toBeNull();
    setCondition(c, condition, false);
    expect(c.concentration).toBeNull();
  });

  it.each(["hex", "hunters-mark"])("%s tracks its actual slot and survives a short rest only when extended", (id) => {
    for (const slot of [1, 3, 5]) {
      const c = blankCharacter();
      c.classes = [{ classId: "warlock", subclassId: null, level: slot === 1 ? 1 : slot === 3 ? 5 : 9, hpRolls: [] }];
      const sheet = derive(c);
      const spell = catalog.spells[id];
      expect(castSpell(c, sheet, { spell, classId: "warlock", prepared: true, always: false }, "pact")).toBeNull();
      expect(c.concentrationSlot).toBe(slot);
      const reloaded = normalizeCharacter(JSON.parse(JSON.stringify(c)));
      finishRestEffects(reloaded, spell.dur, 60);
      expect(reloaded.concentration).toBe(slot === 1 ? null : id);
      if (slot > 1) {
        finishRestEffects(reloaded, spell.dur, 8 * 60);
        expect(reloaded.concentration).toBe(slot === 3 ? null : id);
      }
    }
  });

  it("an eight-hour concentration outlasts a short rest, but ends after a long rest", () => {
    const c = blankCharacter();
    c.concentration = "suggestion";
    finishRestEffects(c, catalog.spells.suggestion.dur, 60);
    expect(c.concentration).toBe("suggestion");
    finishRestEffects(c, catalog.spells.suggestion.dur, 8 * 60);
    expect(c.concentration).toBeNull();
  });

  it("older concentration saves remain readable; invalid saved slot values are rejected", () => {
    const c = blankCharacter();
    c.concentration = "hex";
    expect(normalizeCharacter(JSON.parse(JSON.stringify(c))).concentrationSlot).toBeUndefined();
    for (const concentrationSlot of [-1, 1.5, 10, "3"]) {
      expect(() => normalizeCharacter({ ...c, concentrationSlot })).toThrow(/concentrationSlot/);
    }
  });
});

describe("simulation: death saves include applicable bonuses", () => {
  it("a protection item and Diamond Soul apply without any ability modifier", () => {
    const c = blankCharacter();
    c.classes = [{ classId: "monk", subclassId: null, level: 14, hpRolls: [] }];
    c.base.con = 20;
    c.inventory = [{ uid: "ring", baseId: null, magicId: "ring-of-protection", custom: null, qty: 1, equipped: true, attuned: true }];
    expect(derive(c).deathSave.value).toBe(6); // proficiency 5, ring 1; no CON modifier
    resolveDeathSave(c, 4, 4 + derive(c).deathSave.value);
    expect(c.deathSaves).toMatchObject({ ok: 1, fail: 0 });
  });

  it("natural 1 and 20 retain their special rules regardless of modified total", () => {
    const c = blankCharacter();
    resolveDeathSave(c, 1, 21);
    expect(c.deathSaves).toMatchObject({ ok: 0, fail: 2 });
    resolveDeathSave(c, 20, 1);
    expect(c.hp.current).toBe(1);
    expect(c.deathSaves).toEqual({ ok: 0, fail: 0 });
  });

  it("a paladin cannot benefit from their own protection aura while unconscious", () => {
    const c = blankCharacter();
    c.classes = [{ classId: "paladin", subclassId: null, level: 6, hpRolls: [] }];
    c.base.cha = 18;
    expect(derive(c).deathSave.value).toBe(0);
  });
});
