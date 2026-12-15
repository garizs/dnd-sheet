import { describe, expect, it } from "vitest";
import { blankCharacter } from "./character";
import { derive } from "./derive";
import { catalog } from "../data/catalog";
import { classGrantedSpellIds, selectableSpell, spellSelectionBlocked, spellSelectionStatus, subclassSpellAccess } from "./spellselection";

function character(classId: string, level = 1, subclassId: string | null = null) {
  const c = blankCharacter();
  c.classes = [{ classId, level, subclassId, hpRolls: [] }];
  c.base.wis = c.base.int = c.base.cha = 16;
  return c;
}
const caster = (c: ReturnType<typeof character>) => derive(c).casting[0];
const choose = (c: ReturnType<typeof character>, id: string, prepared = true) => c.spells.push({ id, classId: c.classes[0].classId, prepared });

describe("PHB 2014 spell selection", () => {
  it("counts cantrips separately from optional daily preparation and domain spells", () => {
    const c = character("cleric", 1, "life");
    ["guidance", "light", "sacred-flame"].forEach((id) => choose(c, id));
    const k = caster(c);
    expect(spellSelectionStatus(c, k)).toMatchObject({ cantrips: { count: 3, limit: 3 }, prepared: { count: 0, limit: 4 }, ready: true });
    expect(spellSelectionBlocked(c, k, catalog.spells["cure-wounds"])).toMatch(/Всегда/);
    expect(subclassSpellAccess(c, "cleric").always.has("bless")).toBe(true);
    choose(c, "cure-wounds");
    expect(spellSelectionStatus(c, k).prepared?.count).toBe(0);
  });

  it("prevents over-preparation and permits undoing preparation at the limit", () => {
    const c = character("cleric");
    ["bless", "command", "cure-wounds", "detect-magic"].forEach((id) => choose(c, id));
    const k = caster(c);
    expect(spellSelectionBlocked(c, k, catalog.spells["healing-word"])).toMatch(/лимит подготовки/);
    expect(spellSelectionBlocked(c, k, catalog.spells.bless)).toBeNull();
  });

  it("expanded patron spells must be learned and consume a known-spell choice", () => {
    const c = character("warlock", 1, "fiend");
    const k = caster(c);
    expect(subclassSpellAccess(c, "warlock").always.size).toBe(0);
    expect(selectableSpell(catalog.spells["burning-hands"], c, k)).toBe(true);
    choose(c, "burning-hands");
    choose(c, "hex");
    expect(spellSelectionStatus(c, k).known).toEqual({ count: 2, limit: 2 });
    expect(spellSelectionBlocked(c, k, catalog.spells.command)).toMatch(/лимит известных/);
  });

  it("wizard creation requires six book spells without requiring all of them prepared", () => {
    const c = character("wizard");
    ["detect-magic", "magic-missile", "shield", "alarm", "sleep", "identify"].forEach((id) => choose(c, id, false));
    ["fire-bolt", "light", "mage-hand"].forEach((id) => choose(c, id));
    expect(spellSelectionStatus(c, caster(c))).toMatchObject({ book: { count: 6, limit: 6 }, prepared: { count: 0 }, ready: true });
    expect(spellSelectionBlocked(c, caster(c), catalog.spells["charm-person"])).toMatch(/бесплатные/);
    c.created = true;
    expect(spellSelectionBlocked(c, caster(c), catalog.spells["charm-person"])).toBeNull();
  });

  it("wizard level-up preserves copied spells and allows two new spells per class level", () => {
    const before = character("wizard", 3);
    before.created = true;
    ["detect-magic", "magic-missile", "shield", "alarm", "sleep", "identify", "darkness"].forEach((id) => choose(before, id, false));
    const c = structuredClone(before);
    c.classes[0].level++;
    expect(spellSelectionStatus(c, caster(c), before).book).toEqual({ count: 7, limit: 9 });
    expect(spellSelectionBlocked(c, caster(c), catalog.spells.alarm, before)).toMatch(/уже было в книге/);
    expect(spellSelectionBlocked(c, caster(c), catalog.spells["scorching-ray"], before)).toBeNull();
  });

  it("level-up allows only one known-spell replacement and preserves cantrips", () => {
    const before = character("sorcerer", 2);
    ["magic-missile", "shield", "sleep", "fire-bolt"].forEach((id) => choose(before, id));
    const c = structuredClone(before);
    c.classes[0].level++;
    c.spells = c.spells.filter((s) => s.id === "fire-bolt");
    expect(spellSelectionStatus(c, caster(c), before).issues.some((i) => i.includes("заменить не более 1"))).toBe(true);
    expect(spellSelectionBlocked(c, caster(c), catalog.spells["fire-bolt"], before)).toMatch(/не заменяются/);
  });

  it("uses the individual class spell level in a multiclass character", () => {
    const c = character("wizard", 1);
    c.classes.push({ classId: "cleric", level: 5, subclassId: null, hpRolls: [] });
    expect(selectableSpell(catalog.spells.fireball, c, caster(c))).toBe(false);
  });

  it("excludes feature-granted selections from ordinary spell choices", () => {
    const c = character("cleric", 1, "nature");
    c.choices["nature-acolyte-of-nature"] = ["druidcraft"];
    expect(classGrantedSpellIds(c, "cleric").has("druidcraft")).toBe(true);
    expect(spellSelectionBlocked(c, caster(c), catalog.spells.druidcraft)).toMatch(/предоставлено умением/);
    choose(c, "druidcraft");
    expect(spellSelectionStatus(c, caster(c)).cantrips.count).toBe(0);
  });
});

describe("cantrip exchanges", () => {
  it("allows one exchange with cleric versatility on an ASI level and none on other levels", () => {
    const old = character("cleric", 3, "knowledge");
    for (const id of ["guidance", "light", "sacred-flame"]) choose(old, id);
    const c = structuredClone(old);
    c.classes[0].level++;
    expect(spellSelectionBlocked(c, caster(c), catalog.spells.light, old)).toMatch(/не заменяются/);
    c.choices["optional:cleric"] = ["cleric-cantrip-versatility"];
    expect(spellSelectionBlocked(c, caster(c), catalog.spells.light, old)).toBeNull();
    c.spells = c.spells.filter((s) => s.id !== "light");
    expect(spellSelectionBlocked(c, caster(c), catalog.spells.guidance, old)).toMatch(/один заговор/);
    choose(c, "thaumaturgy");
    choose(c, "mending");
    expect(spellSelectionStatus(c, caster(c), old).ready).toBe(true);
    const next = structuredClone(c);
    next.classes[0].level++;
    expect(spellSelectionBlocked(next, caster(next), catalog.spells.guidance, c)).toMatch(/не заменяются/);
  });

  it("allows an artificer to change one cantrip on any class level", () => {
    const before = character("artificer", 1);
    choose(before, "mending");
    choose(before, "guidance");
    const c = structuredClone(before);
    c.classes[0].level++;
    expect(spellSelectionBlocked(c, caster(c), catalog.spells.mending, before)).toBeNull();
    c.spells.shift();
    choose(c, "fire-bolt");
    expect(spellSelectionStatus(c, caster(c), before).ready).toBe(true);
  });
});
