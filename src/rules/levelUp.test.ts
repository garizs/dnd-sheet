import { describe, expect, it } from "vitest";
import { catalog } from "../data/catalog";
import { listedSpells } from "../ui/tabs/MagicTab";
import { blankCharacter } from "./character";
import { derive } from "./derive";
import { featureCount, grantedChoices, optionRestriction, pickedGrants, subclassSpells } from "./featureOptions";
import { abilityImprovements, advance, applyLevel, cannotAddClass, hasAsi, levelFeatures, optionProblem } from "./levelUp";
import { castSpell } from "./spellcasting";
import { spellSelectionStatus } from "./spellselection";

function hero(classId: string, level: number, subclassId: string | null = null) {
  const c = blankCharacter();
  c.classes = [{ classId, level, subclassId, hpRolls: [] }];
  return c;
}

describe("one-level drafts and acceptance", () => {
  for (const cls of catalog.classList) it(`${cls.name} · every subclass from 1 to 20 with damage and spent resources`, () => {
    for (const id of cls.subclasses) {
      const sub = catalog.subclasses[id];
      const c = hero(cls.id, 1, sub.levels[0].level === 1 ? id : null);
      let before = derive(c);
      c.hp.current = before.hpMax.value - 2;
      c.hp.temp = 5;
      c.used = { "an-expended-use": 1 };
      for (let level = 2; level <= 20; level++) {
        const draft = advance(c, cls.id);
        if (level === sub.levels[0].level) draft.classes[0].subclassId = id;
        const next = derive(draft);
        const label = id + " " + level;
        expect(c.classes[0].level, label).toBe(level - 1);
        expect(next.level, label).toBe(level);
        const offered = new Set(levelFeatures(before, next, draft, cls.id).map((f) => f.id));
        for (const { feature: f } of next.features) {
          const isNew = !before.features.some((p) => p.feature.id === f.id);
          if (featureCount(f, level) > featureCount(f, level - 1) ||
            (isNew && (f.choice || f.invocations || grantedChoices(f).length || f.effects?.some((e) => e.k.endsWith("Choice"))))) {
            expect(offered.has(f.id), label + " " + f.id).toBe(true);
          }
        }
        if (hasAsi(cls.id, level)) expect(abilityImprovements(draft).at(-1)?.key).toBe(cls.id + ":" + level);
        applyLevel(c, draft, before, next);
        expect(c.hp.current, label).toBe(next.hpMax.value - 2);
        expect(c.hp.temp).toBe(5);
        expect(c.used["an-expended-use"]).toBe(1);
        before = next;
      }
      expect(() => advance(c, cls.id)).toThrow(/20/);
    }
  });

  it("checks both the current and new class, supports either fighter prerequisite and class-specific ASIs", () => {
    const c = hero("fighter", 3, "champion");
    c.base.wis = 12;
    expect(cannotAddClass(c, derive(c), "cleric")).toMatch(/Воин/);
    c.base.dex = 12;
    expect(cannotAddClass(c, derive(c), "cleric")).toBe("");
    expect(() => advance(c, "wizard")).toThrow(/ИНТ/);
    const multi = advance(c, "cleric");
    expect(derive(multi).level).toBe(4);
    expect(abilityImprovements(multi)).toEqual([]);
    expect(abilityImprovements(advance(multi, "fighter")).map((a) => a.key)).toEqual(["fighter:4"]);
    expect(abilityImprovements(hero("fighter", 20)).map((a) => a.key.split(":")[1])).toEqual(["4", "6", "8", "12", "14", "16", "19"]);
    expect(hasAsi("rogue", 10)).toBe(true);
    expect(hasAsi("cleric", 10)).toBe(false);
  });

  it("never revives a character, and switching to rolled HP does not resurrect old rolls", () => {
    const c = hero("fighter", 2);
    c.classes[0].hpRolls = [null, 10];
    c.hp.current = 0;
    const draft = advance(c, "fighter");
    draft.hpMethod = "rolled";
    draft.classes[0].hpRolls[2] = 4;
    expect(draft.classes[0].hpRolls).toEqual([null, null, 4]);
    applyLevel(c, draft, derive(c), derive(draft));
    expect(c.hp.current).toBe(0);
    expect(derive(c).hpMax.value).toBe(20);
  });

  it("Knowledge domain doubles the two selected skills and grants both languages", () => {
    const c = hero("cleric", 5, "knowledge");
    c.choices["knowledge-blessings-of-knowledge#0"] = ["dwarvish", "elvish"];
    c.choices["knowledge-blessings-of-knowledge#1"] = ["history", "arcana"];
    const sheet = derive(c);
    expect(sheet.skills.history).toMatchObject({ prof: "expert", calc: { value: 6 } });
    expect(sheet.skills.arcana.prof).toBe("expert");
    expect(sheet.skills.nature.prof).toBe("none");
    expect(sheet.effectLanguages).toEqual(expect.arrayContaining(["dwarvish", "elvish"]));
  });

  it("each of the 13 cleric domains grants exactly two additional spells on levels 1, 3, 5, 7 and 9", () => {
    for (const sub of catalog.classes.cleric.subclasses) for (let level = 1; level <= 10; level++) {
      const c = hero("cleric", level, sub);
      const spells = listedSpells(c, derive(c)).filter((s) => s.classId === "cleric" && s.always && s.spell.level > 0);
      expect(spells, sub + " " + level).toHaveLength(Math.ceil(level / 2) * 2);
      expect(spells.every((s) => s.spell.level <= Math.ceil(level / 2))).toBe(true);
    }
  });

  it("limits Land spells to one of eight terrains, retains an old bonus cantrip without spending a class choice", () => {
    const old = hero("druid", 2, "land");
    old.spells = ["guidance", "druidcraft", "produce-flame"].map((id) => ({ classId: "druid", id, prepared: true }));
    const c = advance(old, "druid");
    expect(old.spells.length).toBe(3);
    expect(c.choices["bonus-cantrip"]).toEqual(["produce-flame"]);
    expect(spellSelectionStatus(c, derive(c).casting[0], old).ready).toBe(true);
    expect(listedSpells(c, derive(c))).toHaveLength(3);
    const lands = catalog.features["circle-of-the-land"].choice!.options!;
    expect(lands.length).toBe(8);
    for (const terrain of lands) {
      c.choices["circle-of-the-land"] = [terrain!];
      for (const level of [3, 5, 7, 9]) {
        c.classes[0].level = level;
        const list = subclassSpells(c, c.classes[0]);
        expect(list, terrain!).toHaveLength(level - 1);
        expect(list.every((s) => s.feature === terrain && !!catalog.spells[s.spell])).toBe(true);
      }
    }
  });

  it("differentiates Lore secrets, regular bard secrets and class spells, respecting acquisition level", () => {
    const c = hero("bard", 10, "lore");
    const f = catalog.features["additional-magical-secrets"];
    const extra = grantedChoices(f)[0];
    c.choices[f.id] = ["fireball", "disintegrate"];
    expect(pickedGrants(c, extra)).toEqual(["fireball"]);
    c.choices[f.id] = ["fireball", "counterspell"];
    c.choices["magical-secrets-1"] = ["eldritch-blast", "wall-of-force"];
    const sheet = derive(c);
    expect(sheet.casting[0].known).toBe(12);
    expect(listedSpells(c, sheet)).toHaveLength(4);
    expect(spellSelectionStatus(c, sheet.casting[0]).known?.count).toBe(0);
  });

  it("checks pact, cantrip, minimum level, duplicate styles and replacement limits", () => {
    const c = hero("warlock", 3, "fiend");
    const f = catalog.features["eldritch-invocations"];
    const check = (id: string) => optionRestriction(c, f, catalog.features["eldritch-invocation-" + id], 3);
    expect(check("agonizing-blast")).toMatch(/заряд/);
    expect(check("book-of-ancient-secrets")).toMatch(/догов/i);
    expect(check("lifedrinker")).toMatch(/12/);
    c.choices["pact-boon"] = ["pact-of-the-tome"];
    c.choices["pact-of-the-tome"] = ["eldritch-blast", "guidance", "light"];
    expect(check("agonizing-blast")).toBeUndefined();
    expect(check("book-of-ancient-secrets")).toBeUndefined();
    const before = structuredClone(c);
    before.choices[f.id] = ["eldritch-invocation-beast-speech", "eldritch-invocation-armor-of-shadows"];
    c.choices[f.id] = ["eldritch-invocation-agonizing-blast", "eldritch-invocation-book-of-ancient-secrets"];
    expect(optionProblem(f, c, 3, before)).toMatch(/заменить/);
    const fighter = hero("fighter", 2);
    fighter.choices["fighter-fighting-style"] = ["fighter-fighting-style-defense"];
    expect(optionRestriction(fighter, catalog.features["paladin-fighting-style"], catalog.features["fighting-style-defense"], 2)).toMatch(/Уже/);
  });

  it("gives a warlock one arcanum use, without giving free patron spells or spending pact slots", () => {
    const c = hero("warlock", 11, "fiend");
    c.choices["mystic-arcanum-6th-level"] = ["true-seeing"];
    const sheet = derive(c);
    const spells = listedSpells(c, sheet);
    expect(spells).toHaveLength(1);
    const spell = spells[0];
    expect(spell.spell.id).toBe("true-seeing");
    expect(sheet.resources.filter((r) => r.id === spell.resourceId)).toHaveLength(1);
    expect(castSpell(c, sheet, spell)).toBeNull();
    expect(c.used[spell.resourceId!]).toBe(1);
    expect(c.pactUsed).toBe(0);
    expect(c.slotsUsed.every((n) => n === 0)).toBe(true);
    delete c.turn;
    expect(castSpell(c, sheet, spell)).toMatch(/отдыха/);
  });
});

describe("book and pact choices", () => {
  it("requires the correct level and an existing spellbook entry for mastery and signature spells", () => {
    const c = hero("wizard", 20, "evocation");
    c.spells = ["magic-missile", "web", "fireball", "fly"].map((id) => ({ id, classId: "wizard", prepared: id !== "web" }));
    c.choices["spell-mastery#1"] = ["shield"];
    c.choices["spell-mastery#2"] = ["magic-missile"];
    const mastery = grantedChoices(catalog.features["spell-mastery"]);
    expect(mastery.map((g) => pickedGrants(c, g))).toEqual([[], []]);
    c.choices["spell-mastery#1"] = ["magic-missile"];
    c.choices["spell-mastery#2"] = ["web"];
    c.choices["signature-spell"] = ["fireball", "fly"];
    const sheet = derive(c);
    const spells = listedSpells(c, sheet);
    const get = (id: string) => spells.find((s) => s.spell.id === id)!;
    expect(spells.length).toBe(4);
    expect(spellSelectionStatus(c, sheet.casting[0])).toMatchObject({ book: { count: 4 }, prepared: { count: 1 } });
    expect(castSpell(c, sheet, get("web"), "mastery")).toMatch(/подготовьте/);
    expect(castSpell(c, sheet, get("magic-missile"), "mastery")).toBeNull();
    delete c.turn;
    expect(castSpell(c, sheet, get("magic-missile"), "mastery")).toBeNull();
    delete c.turn;
    expect(get("fireball").always).toBe(true);
    expect(castSpell(c, sheet, get("fireball"), "signature-spell:fireball")).toBeNull();
    delete c.turn;
    expect(castSpell(c, sheet, get("fireball"), "signature-spell:fireball")).toBeTruthy();
    expect(castSpell(c, sheet, get("fly"), "signature-spell:fly")).toBeNull();
    expect(c.slotsUsed.every((n) => n === 0)).toBe(true);
    expect(derive(c).resources.filter((r) => r.id.startsWith("signature-spell:") && r.reset === "short" && r.used === 1)).toHaveLength(2);
    delete c.turn;
    expect(castSpell(c, sheet, get("fireball"), "spellcasting:5")).toBeNull();
    expect(c.slotsUsed[4]).toBe(1);
  });

  it("Pact of the Chain grants Find Familiar without counting it as a known class spell", () => {
    const c = hero("warlock", 3, "fiend");
    c.choices["pact-boon"] = ["pact-of-the-chain"];
    const sheet = derive(c);
    const familiar = listedSpells(c, sheet).find((s) => s.spell.id === "find-familiar")!;
    expect(familiar.always).toBe(true);
    expect(castSpell(c, sheet, familiar, undefined, true)).toBeNull();
    expect(c.pactUsed).toBe(0);
  });

  it("Book of Ancient Secrets only grants level 1 rituals, with no normal casting from the book", () => {
    const c = hero("warlock", 3, "fiend");
    const key = "eldritch-invocation-book-of-ancient-secrets";
    c.choices["pact-boon"] = ["pact-of-the-tome"];
    c.choices["eldritch-invocations"] = [key];
    c.choices[key] = ["fireball", "shield", "identify", "alarm"];
    const sheet = derive(c);
    const spells = listedSpells(c, sheet);
    expect(spells.map((s) => s.spell.id).sort()).toEqual(["alarm", "identify"]);
    expect(castSpell(c, sheet, spells[0], "pact")).toMatch(/ритуал/);
    expect(castSpell(c, sheet, spells[0], undefined, true)).toBeNull();
    expect(c.pactUsed).toBe(0);
  });
});

describe("proficiencies and optional features", () => {
  it("gives a starting bard three instruments and a multiclass bard one, with no extra starting tools for monk or artificer", () => {
    const bard = hero("bard", 1);
    const count = (c: typeof bard) => derive(c).owners.find((o) => o.id === "bard-starting-tools")?.effects[0];
    expect(count(bard)).toMatchObject({ k: "toolChoice", n: 3 });
    const c = hero("fighter", 2);
    c.base.dex = c.base.cha = c.base.wis = c.base.int = 14;
    expect(count(advance(c, "bard"))).toMatchObject({ k: "toolChoice", n: 1 });
    for (const id of ["monk", "artificer"]) {
      expect(derive(hero(id, 1)).owners.some((o) => o.id === id + "-starting-tools")).toBe(true);
      expect(derive(advance(c, id)).owners.some((o) => o.id === id + "-starting-tools")).toBe(false);
    }
  });

  it("blocks optional picks that bypass their parent feature quota and removes superseded benefits", () => {
    const c = hero("ranger", 10, "hunter");
    c.choices["optional:ranger"] = ["favored-foe", "deft-explorer", "natures-veil", "ranger-primal-awareness", "ranger-fighting-style-druidic-warrior"];
    const visible = derive(c).features.map(({ feature }) => feature.id);
    expect(visible).toEqual(expect.arrayContaining(["deft-explorer", "deft-explorer-roving", "deft-explorer-tireless", "favored-foe"]));
    expect(visible.filter((id) => /^(natural-explorer-|favored-enemy-|hide-in-plain-sight|primeval-awareness|ranger-fighting-style-druidic-warrior)/.test(id))).toEqual([]);
    const cleric = hero("cleric", 8, "knowledge");
    cleric.choices["optional:cleric"] = ["blessed-strikes"];
    expect(derive(cleric).features.some(({ feature }) => feature.id === "knowledge-potent-spellcasting")).toBe(false);
  });

  it("uses class level for optional bonus spells even on a high-level multiclass hero", () => {
    const c = hero("ranger", 3, "hunter");
    c.choices["optional:ranger"] = ["ranger-primal-awareness"];
    c.classes.push({ classId: "fighter", level: 14, subclassId: "champion", hpRolls: [] });
    const spells = derive(c).racialSpells.filter((s) => s.classId === "owner:ranger-primal-awareness");
    expect(spells.map((s) => s.spellId)).toEqual(["speak-with-animals"]);
  });
});
