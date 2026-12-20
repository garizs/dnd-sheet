import { describe, expect, it } from "vitest";
import { catalog } from "../../data/catalog";
import { blankCharacter, type Character } from "../character";
import { derive } from "../derive";
import { listedSpells, spellListKey } from "../listedSpells";
import { isPendingSpell } from "../pendingSpell";
import { castLocalSpell, emptyBodyProjection, metaAvailable, type SpellDraft } from "../spellAction";
import { spellPayments } from "../spellPlan";
import { validArcanaState } from "./arcana";
import { arcana, bastionDice, onCasterRest, spendBastion, stone } from "./caster";
import { effectiveComponents } from "./arcaneSpells";
import { balance, grantBastion, restoreBalance, wildSurgeRule } from "./sorcerer";
import { useWizardFeature, gaze } from "./wizard";

function hero(classId: string, subclassId: string | null, level: number) {
  const c = blankCharacter();
  c.hp.current = 6;
  c.classes = [{ classId, level, subclassId, hpRolls: [] }];
  c.base.int = c.base.cha = 17;
  c.spells = ["fireball", "web", "fly", "magic-missile"].map(id => ({ classId, id, prepared: true }));
  return c;
}

function spell(c: Character, spellId: string, patch: Partial<SpellDraft> = {}): SpellDraft {
  const l = listedSpells(c, derive(c)).find(entry => entry.spell.id === spellId)!;
  return { spellId, access: spellListKey(l), classId: l.classId, target: "other", slot: l.spell.level,
    source: "spellcasting:" + l.spell.level, ...patch };
}

describe("effects and decisions survive reopening", () => {
  it("keeps consumed materials, while ordinary coins are waived only for Psionic Sorcery", () => {
    const c = hero("sorcerer","aberrant-mind",9);
    const d = spell(c,"detect-thoughts",{ special:"psionic" });
    const detect = catalog.spells["detect-thoughts"];
    expect(effectiveComponents(detect,d)).toMatchObject({comp:[], mat:null});
    expect(effectiveComponents(detect,{...d, special:undefined})).toMatchObject({comp:["В","С","М"], mat:detect.mat});
    for (const id of ["divination","legend-lore"]) {
      const sp = catalog.spells[id];
      const components = effectiveComponents(sp, {...d, spellId:id, slot:sp.level});
      expect(components.comp).toEqual(["М"]);
      expect(components.mat).toContain(id === "divination" ? "25 зм" : "250 зм");
      expect(components.mat).not.toContain("слоновой кости");
    }
  });

  it("matches all fifty wild magic table entries to both faces, including 00", () => {
    const c = hero("sorcerer","wild-magic",1);
    const rules = Array.from({length:100}, (_,i) => wildSurgeRule(c,i+1));
    expect(rules.every(Boolean)).toBe(true);
    expect(new Set(rules).size).toBe(50);
    for(let i=0;i<100;i+=2) expect(rules[i]).toBe(rules[i+1]);
    expect(rules[6]).toContain("огненный шар");
    expect(rules[99]).toContain("единицы чародейства");
    expect(wildSurgeRule(c,0)).toBeUndefined();
    expect(wildSurgeRule(c,101)).toBeUndefined();
  });

  it("validates only bounded state and preserves roll modifiers without callbacks", () => {
    expect(validArcanaState({bastion:{target:"self",dice:3}, stone:"con", wildSurge:{face:100,effect:"Свет"}})).toBe(true);
    for (const invalid of [null, [], { stone: "flight" }, { gazeUsed: [""] }, { overloads: -1 },
      { bastion: {target:"self",dice:6} }, { wildSurge: {face:101,effect:"Свет"} }])
      expect(validArcanaState(invalid)).toBe(false);
    const p = { ...spell(hero("wizard", "evocation", 5), "fireball"), stage:"attack", outcomes:[], number:1, metamagicUsed:["seeking"],
      last:{ id:"r", label:"Луч", dice:"к20", total:23, parts:[], at:1, face:16, applied:["Ищущее заклинание"],
        groups:[{label:"Урон",type:"fire",count:2,flat:0,total:8}] }};
    expect(isPendingSpell(JSON.parse(JSON.stringify(p)))).toBe(true);
    expect(isPendingSpell({ ...p, last:{...p.last, groups:[{count:-1}]} })).toBe(false);
    expect(isPendingSpell({ ...p, metamagicUsed:[{}] })).toBe(false);
  });

  it("charges the entire combined price or none, including an optional elemental resistance", () => {
    const c = hero("sorcerer","draconic",6);
    c.choices = { "dragon-ancestor":["dragon-ancestor-red---fire-damage"], "metamagic-1":["metamagic-quickened-spell"] };
    c.used["sorcery-points"] = 4;
    const d = spell(c,"fireball",{ meta:"quickened", resist:true });
    const before = structuredClone(c);
    expect(castLocalSpell(c,d)).toBeTruthy();
    expect(c).toEqual(before);
    c.used["sorcery-points"] = 3;
    expect(castLocalSpell(c,d)).toBeNull();
    expect(c.used["sorcery-points"]).toBe(6);
    expect(c.slotsUsed[2]).toBe(1);
    expect(c.turn?.bonus).toBe("Огненный шар");
    expect(derive(c).resists).toContain("fire");
  });

  it("a higher level can change the number of eligible targets before payment", () => {
    const c = hero("sorcerer","draconic",7);
    c.choices = {"metamagic-1":["metamagic-twinned-spell"]};
    expect(metaAvailable(catalog.spells.fly,3,"twinned")).toBe(true);
    expect(metaAvailable(catalog.spells.fly,4,"twinned")).toBe(false);
    const before = structuredClone(c);
    expect(castLocalSpell(c,spell(c,"fly",{meta:"twinned",targets:["Ива"," ива "]}))).toBeTruthy();
    expect(c).toEqual(before);
    expect(castLocalSpell(c,spell(c,"fly",{meta:"twinned",slot:4,source:"spellcasting:4",targets:["Ива","Лев"]}))).toBeTruthy();
    expect(c).toEqual(before);
  });

  it("an Adept point cannot pay for a Bastion, but its class reserve can be spent in parts", () => {
    const c = hero("sorcerer","clockwork-soul",6);
    c.asi = { "sorcerer:4": {kind:"feat",featId:"metamagic-adept"} };
    c.used["sorcery-points"] = 3;
    expect(grantBastion(c,derive(c),"self",4)).toBe(false);
    expect(grantBastion(c,derive(c),"self",3)).toBe(true);
    expect(c.used["metamagic-adept-points"] ?? 0).toBe(0);
    expect(spendBastion(c,4)).toBe(false);
    expect(spendBastion(c,2)).toBe(true);
    onCasterRest(c,derive(c),"short");
    expect(bastionDice(c)).toBe(1);
    onCasterRest(c,derive(c),"long");
    expect(bastionDice(c)).toBe(0);
  });

  it("uses a reaction for Restore Balance even when the feature catalog lists none", () => {
    const c = hero("sorcerer","clockwork-soul",1);
    expect(restoreBalance(c,derive(c))).toBe(true);
    expect(restoreBalance(c,derive(c))).toBe(false);
    expect(c.turn?.reaction).toBe("Восстановление баланса");
    expect(c.used[balance]).toBe(1);
  });

  it("a successful saving throw against Hypnotic Gaze prevents the same target until long rest", () => {
    const c = hero("wizard","enchantment",2);
    expect(useWizardFeature(c,derive(c),gaze,{target:"Лев",success:true})).toBeNull();
    expect(c.profiles?.arcana?.gaze).toBeUndefined();
    c.turn = {};
    onCasterRest(c,derive(c),"short");
    expect(useWizardFeature(c,derive(c),gaze,{target:"лев"})).toContain("недоступна");
    onCasterRest(c,derive(c),"long");
    expect(useWizardFeature(c,derive(c),gaze,{target:"лев"})).toBeNull();
    expect(c.profiles?.arcana?.gaze).toBe("лев");
  });

  it("a transmuter's stone survives rests and grants proficiency only while held", () => {
    const c = hero("wizard","transmutation",6);
    const baseline = derive(c).saves.con.calc.value;
    expect(useWizardFeature(c,derive(c),stone,{stone:"con"})).toBeNull();
    expect(c.vitals?.elapsed).toBe(28800);
    onCasterRest(c,derive(c),"long");
    expect(derive(c).saves.con.calc.value).toBe(baseline + 3);
    arcana(c).stoneHeld = false;
    expect(derive(c).saves.con.calc.value).toBe(baseline);
  });

  it("removing preparation hides mastery while the original book entry remains", () => {
    const c = hero("wizard","divination",18);
    c.choices = { "spell-mastery#1":["magic-missile"], "spell-mastery#2":["web"] };
    const options = () => {
      const s = derive(c);
      const entry = listedSpells(c,s).find(l => l.spell.id === "magic-missile")!;
      return spellPayments(c,s,entry).map(p => p.kind);
    };
    expect(options()).toContain("mastery");
    c.spells.find(s => s.id === "magic-missile")!.prepared = false;
    expect(options()).not.toContain("mastery");
    expect(castLocalSpell(c,spell(c,"magic-missile",{source:"mastery"}))).toBeTruthy();
  });

  it("Empty Body waives material components, requires self, and pays on completion", () => {
    const c = hero("monk","open-hand",18);
    const f = emptyBodyProjection;
    const d: SpellDraft = { spellId:f.id, classId:"monk", access:"monk:astral-projection:ki", target:"self", slot:9, source:"" };
    expect(castLocalSpell(c,{...d,target:"other"},false,f)).toBeTruthy();
    expect(castLocalSpell(c,d,false,f)).toBeNull();
    expect(c.used.ki ?? 0).toBe(0);
    expect(castLocalSpell(c,d,true)).toBeNull();
    expect(c.vitals?.elapsed).toBe(3600);
    expect(c.used.ki).toBe(8);
    expect(castLocalSpell(c,d,true)).toBeTruthy();
    expect(c.used.ki).toBe(8);
  });
});
