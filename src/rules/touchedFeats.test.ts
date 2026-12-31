import { expect, it } from "vitest";
import { normalizeCharacter } from "../state/saves";
import { catalog } from "../data/catalog";
import { blankCharacter, type Character } from "./character";
import { derive } from "./derive";
import { field } from "../test/round";
import { heroAfter } from "@garizs/dnd-core/engine/hero";
import { heroProfile } from "../table/profile";
import { fitsSpellChoice } from "./effects";
import { listedSpells } from "./listedSpells";
import { selectableSpell, spellSelectionStatus } from "./spellselection";

const hero = (classId: string, level: number, subclassId: string | null, more: Partial<Character> = {}): Character =>
  ({ ...blankCharacter(), classes: [{ classId, level, subclassId, hpRolls: [] }], ...more, hp: { current: 30, temp: 0, maxOverride: null } });
const touched = (featId: string, ability: string, spell?: string, classId = "bard") => hero(classId, 4, null, {
  base: { str: 10, dex: 10, con: 10, int: 10, wis: 12, cha: 16 }, raceId: "human", asi: { [classId + ":4"]: { kind: "feat", featId } },
  choices: { [`feat:${featId}#0`]: [ability], ...(spell && { [`feat:${featId}#2`]: [spell] }) },
});

// TCE p. 79. Human: +1 to everything, so CHA is 17, and 18 with the feat.
it("«Затронутый феями» gives a second spell, and both follow the raised ability", () => {
  const c = touched("fey-touched", "cha", "hex"), sheet = derive(c), caster = sheet.casting.find(k => k.classId === "owner:feat:fey-touched")!;
  expect([caster.ability, caster.dc.value, caster.attack.value]).toEqual(["cha", 14, 6]);
  const mine = (at: Character) => listedSpells(at, derive(at)).filter(l => l.classId === caster.classId);
  // Each once without a slot and with a slot of the hero as well.
  expect(mine(c).map(l => [l.spell.id, l.resourceId])).toEqual([["hex", "feat:fey-touched:hex"], ["hex", undefined],
    ["misty-step", "feat:fey-touched:misty-step"], ["misty-step", undefined]]);
  const game = field(c,5);
  const carry = () => heroAfter(heroProfile(c),game.world.state.actors.self!,game.world.state.active);
  game.use("fey-touched",{part:0,point:{x:2,y:1}});
  expect(carry().resources.find(r => r.id===mine(c)[2].resourceId)?.used).toBe(1);
  expect(carry().resources.find(r => r.id===mine(c)[0].resourceId)?.used).toBe(0);
  expect(carry().slots.used.every(n => n === 0)).toBe(true);
  game.act({type:"next",actor:"self"});
  game.act({type:"next",actor:"other"});
  expect(game.menu().some(k => k.art==="fey-touched" && k.command.part===0 && !k.reason)).toBe(false);
  game.use("fey-touched",{part:1,point:{x:3,y:0},slot:2});
  expect(carry().slots.used[1]).toBe(1);
});

it("says that the second spell is not named yet, and takes only the schools of the feat", () => {
  const missing = (c: Character) => derive(c).warnings.filter(w => w.text.startsWith("Затронутый")).map(w => w.text);
  expect(missing(touched("shadow-touched", "wis"))).toEqual(["Затронутый тенью: осталось выбрать 1."]);
  expect(missing(touched("shadow-touched", "wis", "false-life"))).toEqual([]);
  const wrong = touched("shadow-touched", "wis", "hex");
  expect(derive(wrong).racialSpells.some(s => s.spellId === "hex")).toBe(false);
  const effect = catalog.feats["fey-touched"].effects![2] as Parameters<typeof fitsSpellChoice>[0];
  const open = catalog.spellList.filter(s => fitsSpellChoice(effect, s));
  expect(open.every(s => s.level === 1 && ["divination", "enchantment"].includes(s.school))).toBe(true);
  expect(open.map(s => s.id)).toEqual(expect.arrayContaining(["bless", "command", "hex", "hunters-mark", "detect-magic", "sleep"]));
});

it("a hero without slots has the free uses alone", () => {
  const c = touched("fey-touched", "int", "bless", "fighter");
  expect(derive(c).racialSpells.map(s => [s.spellId, !!s.resourceId])).toEqual([["misty-step", true], ["bless", true]]);
});

/* The lists of the classes have been corrected by the book. Whoever took a spell before keeps it. */
it("a hero of the former lists opens and gains a level", () => {
  const before = normalizeCharacter({ ...hero("druid", 5, "land", { created: true, spells: [
    { id: "create-food-and-water", classId: "druid", prepared: true }, { id: "druidcraft", classId: "druid", prepared: false },
    { id: "mending", classId: "druid", prepared: false }, { id: "guidance", classId: "druid", prepared: false }] }) });
  const next = structuredClone(before);
  next.classes[0].level = 6;
  const caster = derive(next).casting.find(k => k.classId === "druid")!;
  expect(selectableSpell(catalog.spells["create-food-and-water"], next, caster)).toBe(false);
  expect(spellSelectionStatus(next, caster, before).issues).toEqual([]);
  expect(listedSpells(next, derive(next)).find(l => l.spell.id === "create-food-and-water")).toMatchObject({ prepared: true });
  // Not theirs before this level: the book says no.
  next.spells.push({ id: "arcane-eye", classId: "druid", prepared: true });
  expect(spellSelectionStatus(next, caster, before).issues.join()).toContain("Магический глаз: вне списка");
});

it("the bard learns «Огонь фей»", () => {
  const c = hero("bard", 1, null), caster = derive(c).casting[0];
  expect(selectableSpell(catalog.spells["faerie-fire"], c, caster)).toBe(true);
});

// TCE p. 73
it("the kind of the genie opens its spells, and a kind chosen in the old place is not lost", () => {
  const c = hero("warlock", 5, "genie"), open = (at: Character) => ["fireball", "sleet-storm", "create-food-and-water"]
    .filter(id => selectableSpell(catalog.spells[id], at, derive(at).casting[0]));
  expect(open(c)).toEqual(["create-food-and-water"]);
  expect(derive(c).warnings.map(w => w.text)).toContain("Нужно выбрать: Расширенный список заклинаний (1).");
  const old = normalizeCharacter({ ...c, profiles: { powers: { genie: "efreeti", vessel: "held" } } });
  expect(old.choices["genie-expanded-spell-list"]).toEqual(["genie-efreeti"]);
  expect(open(old)).toEqual(["fireball", "create-food-and-water"]);
});
