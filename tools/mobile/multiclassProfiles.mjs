// Skill owners, ASIs, spells and equipment are deliberately present in the
// character before opening the sheet. Spend and advancement happen in the UI.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const data = name => JSON.parse(readFileSync(new URL("../../src/data/gen/" + name + ".json", import.meta.url), "utf8"));
const byId = rows => new Map(rows.map(row => [row.id, row]));
const classes = byId(data("classes")), magic = byId(data("spells")), equipment = byId(data("equipment"));
const skills = {
  barbarian: ["athletics", "perception"], bard: ["performance", "persuasion", "deception"],
  cleric: ["medicine", "history"], fighter: ["athletics", "perception"], monk: ["acrobatics", "athletics"],
  paladin: ["athletics", "persuasion"], ranger: ["stealth", "survival", "perception"],
  sorcerer: ["arcana", "deception"], warlock: ["intimidation", "investigation"],
  wizard: ["arcana", "history"], artificer: ["arcana", "investigation"],
};
const choices = {
  bard: { "bard-starting-tools#0": ["flute", "lute", "drum"], "bard-expertise-1": ["performance", "persuasion"],
    "bonus-proficiencies#0": ["acrobatics", "nature", "medicine"] },
  monk: { "monk-starting-tools#0": ["flute"] },
  fighter: { "fighter-fighting-style": ["fighter-fighting-style-defense"] },
  paladin: { "paladin-fighting-style": ["fighting-style-dueling"] },
  ranger: {
    "ranger-fighting-style": ["ranger-fighting-style-archery"], "hunters-prey": ["hunters-prey-colossus-slayer"],
    "favored-enemy-1-type": ["Нежить"], "natural-explorer-1-terrain-type": ["Лес"],
  },
  sorcerer: { "dragon-ancestor": ["dragon-ancestor-gold---fire-damage"], "metamagic-1": ["metamagic-distant-spell", "metamagic-subtle-spell"] },
  artificer: { "artificer-starting-tools#0": ["smiths-tools"], "artificer-infuse-item": [
    "infusion-enhanced-defense", "infusion-enhanced-weapon", "infusion-returning-weapon", "infusion-mind-sharpener",
  ] },
};
const book = ["fire-bolt", "light", "ray-of-frost", "sleep", "magic-missile", "mage-armor", "shield",
  "detect-magic", "alarm", "find-familiar", "identify"];
function spellsFor(classId, level, subclassId) {
  switch (classId) {
    case "bard": return [
      "vicious-mockery", "mage-hand", ...(level >= 4 ? ["light"] : []),
      "healing-word", "sleep", "longstrider", "invisibility", "hold-person", "unseen-servant",
      ...(level >= 4 ? ["shatter"] : []), ...(level >= 5 ? ["hypnotic-pattern"] : []),
    ];
    case "warlock": return [
      "eldritch-blast", "minor-illusion", "hex", "hellish-rebuke",
      ...(level >= 3 ? ["mirror-image", "misty-step"] : []),
      ...(level >= 5 ? ["friends", "dispel-magic", "counterspell"] : []),
    ];
    case "wizard": return level >= 3 ? [...book, "web", "misty-step"] : book;
    case "cleric": return ["guidance", "sacred-flame", "light", ...(level >= 4 ? ["thaumaturgy"] : []),
      "guiding-bolt", "healing-word", "detect-magic", "sanctuary"];
    case "paladin": return level >= 3 ? ["bless", "cure-wounds", "divine-favor"] : ["bless", "cure-wounds"];
    case "druid": return ["guidance", "produce-flame", "druidcraft", "entangle", "cure-wounds", "moonbeam", "call-lightning"];
    case "sorcerer": return ["fire-bolt", "ray-of-frost", "light", "mage-hand", "shield", "magic-missile", "misty-step", "invisibility"];
    case "ranger": return ["hunters-mark", "goodberry", "cure-wounds", "pass-without-trace"];
    case "artificer": return ["guidance", "mending", "detect-magic", "faerie-fire", "absorb-elements"];
    default:
      if (subclassId === "eldritch-knight") return ["fire-bolt", "light", "shield", "burning-hands", "magic-missile", "find-familiar"];
      if (subclassId === "arcane-trickster") return ["mage-hand", "minor-illusion", "true-strike", "sleep", "silent-image", "charm-person", "disguise-self"];
      return [];
  }
}
export function hero(number, name, scores, careers, items = []) {
  const base = Object.fromEntries(["str", "dex", "con", "int", "wis", "cha"].map((a, i) => [a, scores[i]]));
  const c = {
    id: "mx-" + number, name, created: true, raceId: "human", backgroundId: "acolyte", base,
    classes: [], asi: {}, spells: [], skills: [...skills[careers[0][0]]], expertise: [], choices: {},
    languages: ["dwarvish", "elvish", "giant"], money: { cp: 0, sp: 0, ep: 0, gp: 40, pp: 0 },
    hp: { current: 0, temp: 0, maxOverride: null },
    inventory: items.map((id, i) => {
      const baseId = id.replace(/^\+/, "");
      assert.ok(equipment.has(baseId), baseId);
      return { baseId, uid: baseId + i, qty: baseId === "arrow" ? 20 : 1, magicId: null, custom: null, equipped: !id.startsWith("+"), attuned: false };
    }),
  };
  for (const [classId, level, subclassId = null, ability] of careers) {
    const cls = classes.get(classId);
    const first = !c.classes.length;
    assert.ok(cls && (!subclassId || cls.subclasses.includes(subclassId)));
    c.classes.push({ classId, level, subclassId, hpRolls: [] });
    const die = cls.hitDie;
    c.hp.current += (first ? die : die / 2 + 1) + (level - 1) * (die / 2 + 1) +
      level * (Math.floor((base.con + 1 - 10) / 2) + Number(subclassId === "draconic"));
    if (level >= 4) {
      assert.ok(ability, classId + " ASI");
      c.asi[classId + ":4"] = { kind: "asi", abilities: { [ability]: 2 } };
    }
    if (!first && cls.multiSkill) c.skills.push(classId === "rogue" ? "stealth" : "performance");
    Object.assign(c.choices, structuredClone(choices[classId] ?? {}));
    if (classId === "bard") {
      if (!first) {
        c.choices["bard-starting-tools#0"] = ["flute"];
        c.choices["bard-expertise-1"] = ["performance", "intimidation"];
      }
      c.expertise.push(...c.choices["bard-expertise-1"]);
    }
    if (classId === "monk" && !first) delete c.choices["monk-starting-tools#0"];
    if (classId === "rogue") {
      c.choices["rogue-expertise-1"] = ["stealth", "athletics"];
      c.expertise.push("stealth", "athletics");
    }
    if (classId === "warlock" && level >= 2) {
      c.choices["eldritch-invocations"] = ["eldritch-invocation-agonizing-blast", "eldritch-invocation-beast-speech"];
      if (level >= 3) c.choices["pact-boon"] = ["pact-of-the-blade"];
      if (level >= 5) c.choices["eldritch-invocations"].push("eldritch-invocation-mire-the-mind");
    }
    for (const id of spellsFor(classId, level, subclassId)) {
      const spell = magic.get(id);
      const list = ["fighter", "rogue"].includes(classId) ? "wizard" : classId;
      assert.ok(spell?.classes.includes(list), classId + " → " + id);
      const prepared = classId !== "wizard" || spell.level === 0 ||
        ["sleep", "mage-armor", "shield", "magic-missile", "web", "misty-step"].includes(id);
      c.spells.push({ classId, id, prepared });
    }
  }
  return c;
}

const bard = ["bard", 5, "lore", "cha"], warlock = ["warlock", 3, "fiend"], wizard = ["wizard", 2, "evocation"];
const sorcerer = ["sorcerer", 3, "draconic"], knight = ["fighter", 4, "eldritch-knight", "dex"];
const thea = id => ({
  ...hero(id, "Тея", [9, 13, 13, 9, 11, 15], [bard, warlock], ["rapier", "leather-armor"]),
  used: { "bardic-inspiration": 3 },
});

export const profiles = {
  "MX-01": thea(1),
  "MX-02": hero(2, "Мари", [8, 13, 13, 15, 13, 9], [["wizard", 3, "evocation"], ["cleric", 2, "life"]]),
  "MX-03": hero(3, "Света", [13, 8, 13, 9, 13, 15], [["cleric", 6, "life", "str"], ["paladin", 4, "devotion", "cha"]], ["chain-mail", "longsword"]),
  "MX-04": hero(4, "Дан", [15, 13, 13, 8, 12, 9], [["fighter", 5, "champion", "str"], ["barbarian", 5, "berserker", "dex"]], ["handaxe", "longbow", "+arrow"]),
  "MX-05": hero(5, "Мэй", [11, 15, 13, 10, 13, 10], [["monk", 5, "open-hand", "dex"], ["rogue", 3, "thief"]], ["dagger"]),
  "MX-06": hero(6, "Тай", [13, 13, 13, 8, 15, 9], [["barbarian", 3, "berserker"], ["druid", 5, "moon", "wis"]]),
  "MX-06b": hero("6b", "Тай", [13, 13, 13, 8, 15, 9], [["barbarian", 3, "berserker"], ["druid", 5, "moon", "wis"]]),
  "MX-07": hero(7, "Эрвин", [13, 10, 13, 9, 12, 15], [["paladin", 2], sorcerer], ["longsword"]),
  "MX-08": hero(8, "Ива", [10, 15, 13, 9, 13, 11], [["ranger", 5, "hunter", "dex"], ["fighter", 3, "champion"]], ["longbow", "+arrow"]),
  "MX-09": hero(9, "Искра", [8, 13, 13, 15, 13, 9], [["artificer", 3, "alchemist"], wizard]),
  "MX-10": hero(10, "Кир", [8, 13, 13, 13, 9, 15], [["bard", 3, "lore"], wizard]),
  "MX-11": hero(11, "Нил", [13, 13, 15, 8, 13, 9], [["monk", 1], ["barbarian", 1]], ["+shield"]),
  "MX-11b": hero("11b", "Нил", [13, 13, 15, 8, 13, 9], [["barbarian", 1], ["monk", 1]], ["+shield"]),
  "MX-12": hero(12, "Марс", [9, 15, 13, 13, 13, 8], [knight, ["rogue", 4, "arcane-trickster", "int"]]),
  "MX-13": hero(13, "Соль", [8, 13, 13, 13, 9, 17], [sorcerer, wizard]),
  "MX-14": { ...hero(14, "Рей", [9, 13, 13, 9, 11, 15], [["warlock", 5, "fiend", "int"], bard]), pactUsed: 2 },
  "MX-15": hero(15, "Лин", [9, 15, 13, 15, 10, 8], [["fighter", 5, "psi-warrior", "dex"], ["rogue", 3, "soulknife"]], ["rapier"]),
  "MX-16": hero(16, "Том", [10, 13, 13, 15, 9, 12], [knight]),
  "MX-17": thea(17),
  "MX-18": hero(18, "Тея", [9, 13, 13, 9, 11, 15], [["bard", 4, "lore", "cha"], ["warlock", 1, "fiend"]], ["rapier", "leather-armor"]),
};
