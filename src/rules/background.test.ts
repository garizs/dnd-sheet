import { describe, expect, it } from "vitest";
import { catalog } from "../data/catalog";
import { normalizeCharacter } from "../state/saves";
import { backgroundOf, copyBackground, customOf } from "./background";
import { blankCharacter } from "./character";
import { derive } from "./derive";
import { choiceKey } from "./effects";
import { fillChoices } from "./quickBuild";

describe("custom backgrounds", () => {
  it("keeps skill, language, tool and equipment from separate choices across JSON round trips", () => {
    const c = blankCharacter();
    c.customBackground = {
      name: "Картограф", feature: "Проводники", description: "Рисует карты", skills: ["arcana", "nature"],
      tools: ["cartographers-tools"], languages: ["elvish"], equipmentId: "soldier",
    };
    const restored = normalizeCharacter(JSON.parse(JSON.stringify(c)));
    const sheet = derive(restored);
    expect(sheet.skills.arcana.prof).toBe("prof");
    expect(sheet.skills.nature.prof).toBe("prof");
    expect(sheet.skills.athletics.prof).toBe("none");
    expect(sheet.profs.has("cartographers-tools")).toBe(true);
    expect(sheet.profNames.languages).toContain("Эльфийский");
    expect(backgroundOf(restored)?.gold).toBe(catalog.backgrounds.soldier.gold);
    expect(backgroundOf(restored)?.equipment).toEqual(catalog.backgrounds.soldier.equipment);
    restored.backgroundId = "soldier";
    expect(derive(restored).skills.arcana.prof).toBe("none");
    expect(derive(restored).profNames.languages).not.toContain("Эльфийский");
    expect(customOf(restored)).toBeNull();
    restored.backgroundId = null;
    expect(customOf(restored)).toEqual(c.customBackground);
  });

  it("copies chosen proficiencies into a standalone background without altering the template", () => {
    const c = blankCharacter();
    c.backgroundId = "sage";
    c.choices[choiceKey("sage", 0)] = ["elvish", "dwarvish"];
    const original = structuredClone(catalog.backgrounds.sage);
    const copy = copyBackground(c, catalog.backgrounds.sage);
    expect(copy.languages).toEqual(["elvish", "dwarvish"]);
    copy.skills.pop();
    copy.name = "Летописец";
    copy.languages.pop();
    expect(c.choices[choiceKey("sage", 0)]).toHaveLength(2);
    expect(catalog.backgrounds.sage).toEqual(original);
  });

  it("keeps every playable book template editable and importable", () => {
    for (const bg of Object.values(catalog.backgrounds)) {
      const c = blankCharacter();
      c.backgroundId = bg.id;
      fillChoices(c, derive(c));
      c.customBackground = copyBackground(c, bg);
      c.backgroundId = null;
      expect(() => normalizeCharacter(c), bg.id).not.toThrow();
      expect(backgroundOf(c)?.name).toBe(bg.name);
      expect(backgroundOf(c)?.gold).toBe(bg.gold);
    }
  });
});
