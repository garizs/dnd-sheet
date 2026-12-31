import { describe, expect, it } from "vitest";
import { catalog } from "../data/catalog";
import { listedSpells } from "../ui/tabs/MagicTab";
import { commitHero } from "../ui/useCommit";
import { blankCharacter, type Character } from "./character";
import { derive } from "./derive";
import { featureCount, grantedChoices, optionRestriction, pickedGrants, subclassSpells } from "./featureOptions";
import { abilityImprovements, advance, applyLevel, cannotAddClass, grownOver, hasAsi, levelFeatures, optionProblem, raiseLevel } from "./levelUp";
import { canRitualCast, readySpell } from "./spellcasting";
import { field } from "../test/round";
import { offers, enter } from "../test/play";
import { spellSelectionStatus } from "./spellselection";

function hero(classId: string, level: number, subclassId: string | null = null) {
  const c = blankCharacter();
  c.classes = [{ classId, level, subclassId, hpRolls: [] }];
  return c;
}

describe("one-level drafts and acceptance", () => {
  for (const cls of catalog.classList) it(`${cls.name} · повышение до 12 и чтение старших уровней с уроном и тратами`, () => {
    for (const id of cls.subclasses) {
      const sub = catalog.subclasses[id];
      const c = hero(cls.id, 1, sub.levels[0].level === 1 ? id : null);
      let before = derive(c);
      c.hp.current = before.hpMax.value - 2;
      c.hp.temp = 5;
      c.used = { "an-expended-use": 1 };
      for (let level = 2; level <= 20; level++) {
        const snapshot = structuredClone(c);
        if (level > 12) expect(() => advance(c, cls.id)).toThrow(/12/);
        const draft = level > 12 ? structuredClone(c) : advance(c, cls.id);
        if (level > 12) draft.classes[0].level = level;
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
        if (level <= 12) {
          expect(applyLevel(c, draft, before, next)).toBe(true);
          expect(c.hp.current, label).toBe(next.hpMax.value - 2);
        } else {
          expect(applyLevel(c, draft, before, next)).toBe(false);
          expect(c).toEqual(snapshot);
          const saved = structuredClone(draft);
          Object.assign(c, JSON.parse(JSON.stringify(saved)));
          expect(derive(c).level).toBe(level);
          expect(c).toEqual(saved);
          expect(c.hp.current).toBe(snapshot.hp.current);
        }
        expect(c.hp.temp).toBe(5);
        expect(c.used["an-expended-use"]).toBe(1);
        before = next;
      }
      expect(() => advance(c, cls.id)).toThrow(/12/);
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

  // PHB 2014 p. 15: the average of a d10 is 6. The owner: the die of a new level is never thrown.
  it("never revives a character, gives the average and keeps the rolls of an older hero", () => {
    const c = hero("fighter", 2);
    c.hpMethod = "rolled";
    c.classes[0].hpRolls = [null, 4];
    c.hp.current = 0;
    const before = derive(c).hpMax.value, draft = advance(c, "fighter");
    expect(draft.classes[0].hpRolls).toEqual([null, 4, null]);
    applyLevel(c, draft, derive(c), derive(draft));
    expect(c.hp.current).toBe(0);
    expect(derive(c).hpMax.value).toBe(before + 6);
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
    const home = field(c);
    const key = "mystic-arcanum-6th-level";
    const stock = home.world.state.actors.self!;
    stock.items.push({id:"ointment",name:"Мазь",count:1,kind:"item",gold:25,materials:["true-seeing"]});
    home.use(key,{targets:["self"]});
    expect(home.world.state.actors.self!.items.find(i=>i.id==="ointment")?.count ?? 0).toBe(0);
    expect(home.world.state.actors.self!.pact?.left).toBe(sheet.pact!.count);
    expect(Object.values(home.world.state.actors.self!.slots).every(n=>n===0)).toBe(true);
    home.act({type:"next",actor:"self"});
    home.act({type:"next",actor:"other"});
    expect(home.menu().some(k=>k.art===key&&!k.reason)).toBe(false);
  });
});

describe("a level sent to the table", () => {
  const unfit = "Повышение недоступно. Откройте актуальный лист.";
  function proposal() {
    const c = hero("rogue", 5, "thief");
    c.base.con = 14;
    c.hp.current = 30;
    const draft = advance(c, "rogue"), before = derive(c), sheet = derive(draft);
    draft.choices["rogue-expertise-2"] = ["stealth", "perception"];
    return { c, draft, raise: (x: Character) => raiseLevel(x, c, draft, before, sheet) };
  }
  /** Runs the change on every version in turn. The table keeps the last. */
  const table = (versions: Character[], answer?: string) => async (mutate: (x: Character) => void) => { versions.forEach(mutate); return answer; };

  it("a refusal is told as it is, and the draft stays whole", async () => {
    const { c, draft, raise } = proposal(), kept = structuredClone(draft), x = structuredClone(c);
    expect(await commitHero(table([x], "Новый уровень за столом даёт мастер"), raise, unfit)).toBe("Новый уровень за столом даёт мастер");
    x.classes[0].level = 1;
    x.choices["rogue-expertise-2"].push("arcana");
    expect(draft).toEqual(kept);
    expect(await commitHero(async () => { throw new Error("offline"); }, raise, unfit)).toBe("Не удалось сохранить, повторите");
    expect(await commitHero(async () => undefined, raise, unfit)).toBe(unfit);
  });

  it("the second run counts the hits of the second version, and gives one level", async () => {
    const { c, draft, raise } = proposal(), first = structuredClone(c), hit = structuredClone(c);
    Object.assign(hit, { hp: { ...c.hp, current: 25, temp: 4 }, used: { "sneak-attack": 1 }, exhaustion: 1 });
    expect(await commitHero(table([first, hit]), raise, unfit)).toBeUndefined();
    expect(hit.classes[0].level).toBe(6);
    // PHB 2014 p. 15: к8 rogue, average 5, Constitution +2.
    expect(hit.hp).toEqual({ current: 32, temp: 4, maxOverride: null });
    expect(hit).toMatchObject({ used: { "sneak-attack": 1 }, exhaustion: 1, choices: draft.choices });
    // The answer was lost, the level was not.
    expect(await commitHero(table([hit]), raise, unfit)).toBeUndefined();
    expect(hit.classes[0].level).toBe(6);
  });

  it("another build on the way: nothing is given, nothing is overwritten", async () => {
    const { c, raise } = proposal(), x = structuredClone(c);
    x.skills = ["arcana"];
    const was = structuredClone(x);
    expect(await commitHero(table([structuredClone(c), x]), raise, unfit)).toBe(unfit);
    expect(x).toEqual(was);
  });

  it("halved hits stay halved, zero stays zero", () => {
    // PHB 2014 p. 291, exhaustion 4: the maximum is halved.
    const { c, raise } = proposal(), tired = { ...structuredClone(c), exhaustion: 4, hp: { ...c.hp, current: 10 } }, down = structuredClone(c);
    const max = derive(tired).hpMax.value;
    raise(tired);
    expect(tired.hp.current - 10).toBe(derive(tired).hpMax.value - max);
    expect(tired.hp.current).toBeLessThan(15);
    down.hp.current = 0;
    raise(down);
    expect(down.hp.current).toBe(0);
  });

  it("the comparison shows the hero as he is now", () => {
    const { c, draft } = proposal(), shown = grownOver({ ...c, hp: { ...c.hp, current: 7 }, inspiration: true }, draft);
    expect(shown).toMatchObject({ hp: { current: 7 }, inspiration: true, classes: draft.classes, choices: draft.choices });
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
    expect(get("web").prepared).toBe(false);
    expect(get("magic-missile").prepared).toBe(true);
    expect(get("fireball").always).toBe(true);
    expect(get("fly").always).toBe(true);
    expect(sheet.resources.filter(r=>r.id.startsWith("signature-spell:") && r.reset==="short")).toHaveLength(2);
    expect(offers(c)).toEqual([]);
    expect(enter(c)).toBe(false);
    expect(c.slotsUsed.every((n) => n === 0)).toBe(true);
  });

  it("Pact of the Chain grants Find Familiar without counting it as a known class spell", () => {
    const c = hero("warlock", 3, "fiend");
    c.choices["pact-boon"] = ["pact-of-the-chain"];
    const sheet = derive(c);
    const familiar = listedSpells(c, sheet).find((s) => s.spell.id === "find-familiar")!;
    expect(familiar.always).toBe(true);
    expect(canRitualCast(familiar)).toBe(true);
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
    expect(readySpell(spells[0])).toBe(false);
    expect(canRitualCast(spells[0])).toBe(true);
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
