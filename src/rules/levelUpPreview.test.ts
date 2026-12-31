import { describe, expect, it } from "vitest";
import { blankCharacter } from "./character";
import { derive } from "./derive";
import { advance, applyLevel, refreshGrowth } from "./levelUp";
import { changedGrowthInputs, growthMagic, growthNumbers, growthResources } from "./levelUpPreview";

const career = (classId: string, level: number, subclassId: string | null = null) =>
  ({ classId, level, subclassId, hpRolls: [] });

describe("Сейчас → После", () => {
  it("MX-18 · drafts of the same bard / warlock do not bleed into one another", () => {
    const c = blankCharacter();
    c.classes = [career("bard", 4, "lore"), career("warlock", 1, "fiend")];
    c.base.cha = 17;
    c.used["bardic-inspiration"] = 2;
    const before = derive(c);
    const bard = derive(advance(c, "bard"));
    const pact = derive(advance(c, "warlock"));
    expect(growthResources(before, bard)).toContainEqual(expect.objectContaining({
      resource: "bardic-inspiration", from: "к6", to: "к8", detail: "Осталось 2/4 · Короткий отдых",
    }));
    expect(growthResources(before, pact).some(x => x.resource === "bardic-inspiration")).toBe(false);
    expect(growthMagic(c, before, bard)).toContainEqual(expect.objectContaining({ label: "Ячейки III", to: "2" }));
    expect(growthMagic(c, before, pact)).toEqual([expect.objectContaining({ label: "Договор", from: "I × 1", to: "I × 2" })]);
    expect(derive(c).level).toBe(5);
  });

  it("MX-16 · light armor is already covered by all armor", () => {
    const c = blankCharacter();
    c.classes = [career("fighter", 4, "eldritch-knight")];
    c.base.cha = 15;
    c.base.str = 15;
    const before = derive(c);
    const next = derive(advance(c, "warlock"));
    expect(next.profs.has("light-armor")).toBe(true);
    expect(growthNumbers(c, before, next).some(r => r.to.includes("Лёгкие доспехи"))).toBe(false);
    expect(growthMagic(c, before, next)).toEqual([expect.objectContaining({ label: "Договор", to: "I × 1" })]);
  });

  it("fighter-07 · raising Strength updates the active sword and maneuver DC without modifying the hero", () => {
    const c = blankCharacter();
    c.classes = [career("fighter", 5, "battle-master")];
    c.base.str = 17;
    c.inventory = [{ uid: "armed", baseId: "longsword", magicId: null, custom: null, equipped: true, attuned: false, qty: 1 }];
    const before = derive(c);
    const draft = advance(c, "fighter");
    draft.asi["fighter:6"] = { kind: "asi", abilities: { str: 2 } };
    const preview = growthNumbers(draft, before, derive(draft));
    const sword = before.attacks.find(a => a.uid === "armed")!;
    expect(preview).toEqual(expect.arrayContaining([
      expect.objectContaining({ label: sword.name + " · к атаке", from: "+7", to: "+8" }),
      expect.objectContaining({ label: sword.name + " · урон", from: "1к8 + 4", to: "1к8 + 5" }),
      expect.objectContaining({ label: "Сл приёмов", from: "15", to: "16" }),
    ]));
    expect(preview.filter(row => row.label === "Атак за действие")).toEqual([]);
    expect(derive(c).attacks.find(a => a.uid === "armed")?.toHit.value).toBe(7);
  });

  it("growth-04 · a new constitution modifier applies to all hit dice, never reviving the hero", () => {
    const c = blankCharacter();
    c.classes = [career("fighter", 3, "champion")];
    c.base.con = 14;
    c.hp.current = 0;
    const next = advance(c, "fighter");
    next.asi["fighter:4"] = { kind: "asi", abilities: { con: 1, dex: 1 } };
    const preview = growthNumbers(c, derive(c), derive(next));
    expect(preview[0]).toMatchObject({ label: "Хиты", from: "0/28", to: "0/40" });
    expect(preview).toContainEqual(expect.objectContaining({ label: "Телосложение", from: "15 (+2)", to: "16 (+3)" }));
  });

  it("growth-19 · an intervening spent slot retains the level answers, a different level resets them", () => {
    const original = blankCharacter();
    original.classes = [career("warlock", 2, "fiend")];
    const draft = advance(original, "warlock");
    draft.choices["pact-boon"] = ["pact-of-the-blade"];
    draft.spells.push({ id: "misty-step", classId: "warlock", prepared: true });
    const live = structuredClone(original);
    live.pactUsed = 1;
    live.notes = "Договор";
    live.choices["background-tools#0"] = ["flute"];
    const { fresh, reset } = refreshGrowth(original, draft, live, "warlock");
    expect(reset).toBe(false);
    expect(fresh.pactUsed).toBe(1);
    expect(fresh.notes).toBe("Договор");
    expect(fresh.spells).toEqual(draft.spells);
    expect(fresh.choices).toEqual({ ...draft.choices, ...live.choices });
    live.classes[0].level = 3;
    const changed = refreshGrowth(original, draft, live, "warlock");
    expect(changed.reset).toBe(true);
    expect(changed.fresh.choices).toEqual(live.choices);
    expect(changed.fresh.spells).toEqual(live.spells);
  });

  it("at the table a fight does not stop the choice, another build does", () => {
    const original = blankCharacter(), live = structuredClone(original);
    Object.assign(live, { exhaustion: 1, pactUsed: 1, used: { rage: 1 }, toggles: { rage: true }, slotsUsed: [1, 0, 0, 0, 0, 0, 0, 0, 0],
      inventory: [{ uid: "1", baseId: "club", magicId: null, custom: null, equipped: true, attuned: false, qty: 1 }], resourceEffects: { createdSlots: [1] } });
    Object.assign(live.hp, { current: 1, temp: 5 });
    expect(changedGrowthInputs(original, live, true)).toEqual([]);
    expect(changedGrowthInputs(original, live)).toEqual(["Расчёт хитов", "Магия", "Снаряжение и запасы"]);
    live.hp.maxOverride = 40;
    live.spells = [{ id: "shield", classId: "wizard", prepared: true }];
    expect(changedGrowthInputs(original, live, true)).toEqual(["Расчёт хитов", "Магия"]);
  });

  it("growth-19 · new pact circle keeps the amount spent, stale commits and repeat commits fail", () => {
    const c = blankCharacter();
    c.classes = [career("warlock", 2, "fiend")];
    c.pactUsed = 1;
    const base = structuredClone(c);
    const before = derive(c);
    const draft = advance(c, "warlock");
    const next = derive(draft);
    expect(growthMagic(c, before, next)).toEqual([expect.objectContaining({
      label: "Договор", from: "I × 2", to: "II × 2", detail: "Доступно 1/2 · Короткий отдых",
    })]);
    c.classes[0].level = 4;
    expect(changedGrowthInputs(base, c)).toEqual(["Классы и уровни"]);
    expect(applyLevel(c, draft, before, next)).toBe(false);
    expect(c.classes[0].level).toBe(4);
    c.classes[0].level = 2;
    c.notes = "Личная запись";
    expect(changedGrowthInputs(base, c)).toEqual([]);
    expect(applyLevel(c, draft, before, next)).toBe(true);
    expect(applyLevel(c, draft, before, next)).toBe(false);
    expect(c.classes[0].level).toBe(3);
    expect(c.pactUsed).toBe(1);
    expect(c.notes).toBe("Личная запись");
  });
});
