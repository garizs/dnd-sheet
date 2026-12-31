import { describe, expect, it } from "vitest";
import { blankCharacter } from "../rules/character";
import { fullHero } from "../state/fullHero.fixture";
import { joinText, joinTexts, textsOf, withTexts } from "./heroTexts";

const when = new Date(2026, 11, 24, 21, 43).getTime();

describe("the texts of a hero", () => {
  it("have a key only when something is written", () => {
    expect(textsOf(blankCharacter())).toEqual({});
    expect(textsOf(fullHero())).toMatchObject({ notes: "Дневник Миры", player: "Аня", alignment: "neutral-good", "story.history": "Дорога на запад", "appearance.eyes": "Серые", "item:sword": "Меч отца" });
    expect(Object.keys(textsOf(fullHero()))).toHaveLength(3 + 6 + 6 + 1);
  });

  it("are put back, wiped and left alone", () => {
    const c = fullHero(), empty = withTexts(c, Object.fromEntries(Object.keys(textsOf(c)).map(key => [key, ""])));
    expect(textsOf(empty)).toEqual({});
    expect(empty).toMatchObject({ notes: "", player: "", alignment: null, story: {}, appearance: {} });
    expect(empty.inventory[0]).not.toHaveProperty("notes");
    expect(withTexts(empty, textsOf(c))).toEqual(c);
    expect(withTexts(c, { ...textsOf(c), "item:lost": "Нет такой вещи", "story.later": "Поле другой версии" })).toBe(c);
    const next = withTexts(c, { notes: "Новый", "item:rune": "Находка" });
    expect(textsOf(next)).toEqual({ ...textsOf(c), notes: "Новый", "item:rune": "Находка" });
    expect(c).toEqual(fullHero());
  });
});

it("joins two versions without losing either", () => {
  expect(joinTexts("Гоблины", "Гоблины и огр", "Дома", when)).toBe("Гоблины и огр");
  expect(joinTexts("Гоблины и огр", "Гоблины", "Дома", when)).toBe("Гоблины и огр");
  expect(joinTexts("Купила верёвку", "Убили огра", "Дома", when)).toBe("Убили огра\n\n— Дома, 24 декабря —\nКупила верёвку");
  expect(joinTexts("Купила верёвку", "Убили огра", "С телефона", when)).toContain("— С телефона, 24 декабря —");
  expect(joinTexts("185", "180", "Дома", when, true)).toBe("180 / 185");
  expect(joinTexts("185 / 180", "180 / 185", "Дома", when, true)).toBe("180 / 185");
  expect(joinText("appearance.height", "185", "180", "Дома", when)).toBe("180 / 185");
  // A pick from a list, not a text to glue.
  expect(joinText("alignment", "chaotic-good", "neutral-good", "Дома", when)).toBe("neutral-good");
  expect(joinText("alignment", "chaotic-good", "", "Дома", when)).toBe("chaotic-good");
});
