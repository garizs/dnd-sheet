import { expect, it } from "vitest";
import { blankCharacter } from "./character";
import { derive } from "./derive";
import { bookEntries, getPreparation, groupKnown, togglePreparation } from "./spellPreparation";

it("keeps a full wizard book apart from its 16/13 minute preparation draft", () => {
  const c = blankCharacter();
  c.classes = [{ classId: "wizard", subclassId: null, level: 5, hpRolls: [] }];
  c.base.int = 18;
  c.raceId = "elf";
  c.spells = ["fire-bolt", "shield", "magic-missile", "mage-armor", "burning-hands",
    "web", "scorching-ray", "misty-step", "fireball", "fly", "alarm"].map(id => ({ classId: "wizard", id, prepared: id !== "alarm" }));
  const sheet = derive(c);
  const listed = bookEntries(c, sheet);
  expect(getPreparation(c, sheet, c.spells)).toMatchObject({ count: 9, limit: 9, minutes: 16 });
  expect(togglePreparation(c, sheet.casting[0], listed.find(l => l.spell.id === "alarm")!)).toBeNull();
  const draft = togglePreparation(c, sheet.casting[0], listed.find(l => l.spell.id === "fireball")!)!;
  expect(getPreparation(c, sheet, draft)).toMatchObject({ count: 8, limit: 9, minutes: 13 });
  expect(c.spells.find(s => s.id === "fireball")!.prepared).toBe(true);
  const book = bookEntries({ ...c, spells: draft }, sheet);
  expect(book).toHaveLength(listed.length);
  expect(groupKnown(book, true).filter(g => g[0].spell.level === 3).map(g => g[0].spell.id)).toEqual(["fly"]);
});

it("offers a blank cleric a class list without writing it into the save", () => {
  const c = blankCharacter();
  c.classes = [{ classId: "cleric", subclassId: "life-domain", level: 1, hpRolls: [] }];
  const sheet = derive(c);
  const book = bookEntries(c, sheet);
  expect(book.some(l => l.spell.id === "healing-word")).toBe(true);
  expect(book.some(l => l.spell.level > 1)).toBe(false);
  const draft = togglePreparation(c, sheet.casting[0], book.find(l => l.spell.id === "healing-word")!)!;
  expect(draft).toHaveLength(1);
  expect(c.spells).toEqual([]);
});
