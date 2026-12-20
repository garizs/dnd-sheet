import { describe, expect, it } from "vitest";
import { catalog } from "../data/catalog";
import { fileForArt } from "../data/art";
import lock from "../data/bg3-lock.json";
import { blankCharacter, type Character } from "./character";
import { derive, optionalKey, type Sheet } from "./derive";
import { availableAt, optionalFeature } from "./featureOptions";
import { advance, applyLevel, optionProblem } from "./levelUp";

// Independent catalog contract: owner, id, class level, printed page, parent,
// automatic improvement of, prerequisite. New options must be reviewed here.
type Spec = [string, string, number, number, string?, string?, string?];
const superior = "fighter-fighting-style-superior-technique";
const awareness = "ranger-primal-awareness";
const deft = "deft-explorer";
const styles = "fighter-fighting-style";
const maneuvers = "battle-master-maneuvers";
const invocations = "eldritch-invocations";
const boon = "pact-boon";
const metamagic = "metamagic-1";
const talisman = "pact-of-the-talisman";
const tome = "pact-of-the-tome";
const chain = "pact-of-the-chain";
const rows: Spec[] = [
  ["barbarian", "primal-knowledge", 3, 25],
  ["barbarian", "primal-knowledge-improvement", 10, 25, undefined, "primal-knowledge"],
  ["barbarian", "instinctive-pounce", 7, 25],
  ["bard", "bard-magical-inspiration", 2, 29],
  ["bard", "bard-bardic-versatility", 4, 29],
  ["cleric", "cleric-harness-divine-power", 2, 32],
  ["cleric", "cleric-cantrip-versatility", 4, 32],
  ["cleric", "blessed-strikes", 8, 32],
  ["druid", "wild-companion", 2, 37],
  ["druid", "druid-cantrip-versatility", 4, 37],
  ["fighter", "fighter-martial-versatility", 4, 43],
  ["monk", "dedicated-weapon", 2, 49],
  ["monk", "ki-fueled-attack", 3, 49],
  ["monk", "quickened-healing", 4, 49],
  ["monk", "focused-aim", 5, 49],
  ["paladin", "paladin-harness-divine-power", 3, 54],
  ["paladin", "paladin-martial-versatility", 4, 54],
  ["ranger", deft, 1, 57],
  ["ranger", "deft-explorer-roving", 6, 57, undefined, deft],
  ["ranger", "deft-explorer-tireless", 10, 57, undefined, deft],
  ["ranger", "favored-foe", 1, 57],
  ["ranger", "ranger-spellcasting-focus", 2, 58],
  ["ranger", awareness, 3, 58],
  ["ranger", "ranger-martial-versatility", 4, 58],
  ["ranger", "natures-veil", 10, 58],
  ["rogue", "steady-aim", 3, 63],
  ["sorcerer", "sorcerer-sorcerous-versatility", 4, 67],
  ["sorcerer", "magical-guidance", 5, 67],
  ["warlock", "warlock-eldritch-versatility", 4, 71],
  ["wizard", "wizard-cantrip-formulas", 3, 77],
  ["fighter", "fighter-fighting-style-blind-fighting", 1, 42, styles],
  ["fighter", "fighter-fighting-style-interception", 1, 42, styles],
  ["fighter", superior, 1, 42, styles],
  ["fighter", "fighter-fighting-style-thrown-weapon-fighting", 1, 43, styles],
  ["fighter", "fighter-fighting-style-unarmed-fighting", 1, 43, styles],
  ["paladin", "fighting-style-blessed-warrior", 2, 53, "paladin-fighting-style"],
  ["paladin", "fighting-style-blind-fighting", 2, 54, "paladin-fighting-style"],
  ["paladin", "fighting-style-interception", 2, 53, "paladin-fighting-style"],
  ["ranger", "ranger-fighting-style-blind-fighting", 2, 58, "ranger-fighting-style"],
  ["ranger", "ranger-fighting-style-druidic-warrior", 2, 58, "ranger-fighting-style"],
  ["ranger", "ranger-fighting-style-thrown-weapon-fighting", 2, 58, "ranger-fighting-style"],
  ["fighter", "maneuver-grappling-strike", 3, 43, maneuvers],
  ["fighter", "maneuver-quick-toss", 3, 43, maneuvers],
  ["fighter", "maneuver-ready", 3, 43, maneuvers],
  ["fighter", "maneuver-ambush", 3, 43, maneuvers],
  ["fighter", "maneuver-commanding-presence", 3, 43, maneuvers],
  ["fighter", "maneuver-bait-and-switch", 3, 43, maneuvers],
  ["fighter", "maneuver-tactical-assessment", 3, 43, maneuvers],
  ["sorcerer", "metamagic-seeking-spell", 3, 67, metamagic],
  ["sorcerer", "metamagic-transmuted-spell", 3, 67, metamagic],
  ["warlock", "eldritch-invocation-undying-servitude", 5, 71, invocations],
  ["warlock", "eldritch-invocation-gift-of-the-protectors", 9, 72, invocations, undefined, tome],
  ["warlock", "eldritch-invocation-investment-of-the-chain-master", 2, 72, invocations, undefined, chain],
  ["warlock", "eldritch-invocation-protection-of-the-talisman", 7, 72, invocations, undefined, talisman],
  ["warlock", "eldritch-invocation-far-scribe", 5, 72, invocations, undefined, tome],
  ["warlock", "eldritch-invocation-eldritch-mind", 2, 72, invocations],
  ["warlock", "eldritch-invocation-rebuke-of-the-talisman", 2, 72, invocations, undefined, talisman],
  ["warlock", "eldritch-invocation-bond-of-the-talisman", 12, 72, invocations, undefined, talisman],
  ["warlock", talisman, 3, 71, boon],
];
const subclass: Record<string, [number, string]> = {
  barbarian: [3, "berserker"], bard: [3, "lore"], cleric: [1, "life"], druid: [2, "moon"],
  fighter: [3, "champion"], monk: [3, "open-hand"], paladin: [3, "devotion"], ranger: [3, "hunter"],
  rogue: [3, "thief"], sorcerer: [1, "draconic"], warlock: [1, "fiend"], wizard: [2, "evocation"],
};
const replacements: Record<string, RegExp> = {
  [deft]: /^natural-explorer-/, "favored-foe": /^favored-enemy-/,
  [awareness]: /^primeval-awareness$/, "natures-veil": /^hide-in-plain-sight$/,
  "blessed-strikes": /(?:divine-strike(?:-improved)?|potent-spellcasting)$/,
};
const expectedSpells = ["speak-with-animals", "beast-sense", "speak-with-plants", "locate-creature", "commune-with-nature"];
function make(id: string, level: number, path = subclass[id][1]) {
  const c = blankCharacter();
  c.base = { str: 13, dex: 13, con: 13, int: 11, wis: 13, cha: 13 };
  c.classes = [{ classId: id, level, subclassId: level >= subclass[id][0] ? path : null, hpRolls: [] }];
  return c;
}
const ids = (sheet: Sheet) => sheet.features.map(x => x.feature.id);
const present = (sheet: Sheet, key: string) => ids(sheet).includes(key);
const options = (key: string) => {
  const f = catalog.features[key];
  return f.invocations ?? (f.choice?.kind === "feature" ? f.choice.options ?? [] : []);
};
const spells = (s: Sheet) => s.racialSpells.filter(r => r.classId === "owner:" + awareness).map(r => r.spellId);

describe("progression · TCE", () => {
  it("all 59 options are classified, including automatic grants", () => {
    const configured = Object.values(catalog.features).filter(f => f.optional);
    expect(rows).toHaveLength(59);
    expect(configured.map(f => f.id).sort()).toEqual(rows.map(row => row[1]).sort());
    expect(configured.filter(f => optionalFeature(f))).toHaveLength(27);
    expect(rows.filter(row => row[5])).toHaveLength(3);
    expect(rows.filter(row => row[4])).toHaveLength(29);
  });
  for (const [id, key, level, page, parent, automatic, pact] of rows) {
    it(id + "/" + key + " · 1 → 20", ({task}) => {
      const f = catalog.features[key];
      const art = fileForArt("feature:" + key);
      const gate = Math.max(level, pact ? 3 : 1);
      const branch = parent === maneuvers ? "battle-master" : subclass[id][1];
      const owner = parent ?? optionalKey(id);
      const observed: { level: number; on: boolean; off: boolean; replaced: string[]; spells?: string[] }[] = [];
      const routes: { owner: string; level: number; subclass: string | null }[] = [];
      const record = { id: key, classId: id, branch, level, gate, name: f.name, source: f.source, src: f.src,
        art, parent, automatic, pact, owner, routes, observed };
      Object.assign(task.meta, { tce: record });
      expect(f).toMatchObject({ id: key, class: id, level, source: "tce", src: "tce:" + page, optional: true });
      expect(f.parent ?? undefined).toBe(parent);
      expect(Boolean(optionalFeature(f))).toBe(!parent && !automatic);
      expect(f.name.trim()).not.toBe("");
      expect(f.desc.join("").trim()).not.toBe("");
      expect(art && Object.hasOwn(lock, art)).toBe(true);
      if (parent) {
        expect(options(parent)).toContain(key);
        // A nested feature cannot be bought as a free class switch.
        const wrong = make(id, 20, branch);
        wrong.choices[optionalKey(id)] = [key];
        expect(present(derive(wrong), key)).toBe(false);
      }
      const setup = (c: Character, n: number, on: boolean) => {
        if (pact && n >= 3) c.choices[boon] = [pact];
        if (on && n >= (automatic ? (automatic === deft ? 1 : 3) : gate)) c.choices[owner] = [automatic ?? key];
        else delete c.choices[owner];
      };
      if (pact) {
        const noPact = make(id, gate, branch);
        noPact.choices[invocations] = [key];
        expect(optionProblem(catalog.features[invocations], noPact, gate)).toContain("Требуется");
        noPact.choices[boon] = ["pact-of-the-blade"];
        expect(optionProblem(catalog.features[invocations], noPact, gate)).toContain("Требуется");
      }
      if (level > 1) {
        const early = make(id, level - 1, branch);
        early.choices[owner] = [automatic ?? key];
        if (pact && level > 3) early.choices[boon] = [pact];
        expect(present(derive(early), key)).toBe(false);
      }
      const c = make(id, 1, branch);
      for (let n = 1; n <= 20; n++) {
        const draft = n === 1 ? c : advance(c, id);
        if (n === subclass[id][0]) draft.classes[0].subclassId = branch;
        setup(draft, n, true);
        if (parent && n >= gate) expect(optionProblem(catalog.features[parent], draft, n)).toBeUndefined();
        if (n > 1) expect(applyLevel(c, draft, derive(c), derive(draft))).toBe(true);
        const active = derive(c);
        const reloaded: Character = JSON.parse(JSON.stringify(c));
        expect(ids(derive(reloaded))).toEqual(ids(active));
        setup(reloaded, n, false);
        const disabled = derive(reloaded);
        const on = present(active, key), off = present(disabled, key);
        const replacement = replacements[automatic ?? key];
        const replaced = replacement ? ids(disabled).filter(k => replacement.test(k)) : [];
        observed.push({ level: n, on, off, replaced, ...(key === awareness ? {spells: spells(active)} : {}) });
        expect(on).toBe(n >= gate);
        expect(off).toBe(false);
        if (on) expect(active.features.filter(x => x.feature.id === key).map(x => x.classId)).toEqual([id]);
        if (replacement && on) {
          expect(replaced.length).toBeGreaterThan(0);
          expect(ids(active).filter(k => replacement.test(k))).toEqual([]);
        }
        if (key === awareness) {
          expect(spells(active)).toEqual(expectedSpells.slice(0, [3,5,9,13,17].filter(t => n >= t).length));
          expect(spells(disabled)).toEqual([]);
        }
      }
      const alternatives: [string, number][] = parent === styles ? [["additional-fighting-style", 10]]
        : parent === maneuvers ? [[superior, 1]]
        : parent === metamagic ? [["metamagic-2", 10], ["metamagic-3", 17]] : [];
      if (parent) {
        expect(Object.values(catalog.features).filter(x => options(x.id).includes(key)).map(x => x.id).sort())
          .toEqual([parent, ...alternatives.map(x => x[0])].sort());
      }
      for (const [other, at] of alternatives) {
        const hero = make(id, at);
        if (other === superior) hero.choices[styles] = [superior];
        hero.choices[other] = [key];
        expect(availableAt(catalog.features[other], f)).toBe(other === superior ? 1 : level);
        expect(optionProblem(catalog.features[other], hero, at)).toBeUndefined();
        expect(present(derive(hero), key)).toBe(true);
        delete hero.choices[other];
        expect(present(derive(hero), key)).toBe(false);
        routes.push({owner:other,level:at,subclass:hero.classes[0].subclassId});
      }
    });
  }
});
