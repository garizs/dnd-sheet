import { describe, expect, it } from "vitest";
import { field, oldMark } from "../test/round";
import { offers, view } from "../test/play";
import { checkSources } from "@garizs/dnd-core/engine/heroRead";
import { catalog } from "../data/catalog";
import { blankCharacter, type InvItem } from "../rules/character";
import { derive } from "../rules/derive";
import { formatDice } from "../rules/dice";
import { planRest, restProblem, tableRestPlan } from "../rules/rest";

import { heroProfile as profileSchema, sameBuild, uncaptioned } from "@garizs/dnd-vtt-client/protocol";
import { carried } from "./portable";
import { heroProfile } from "./profile";
import { projectResources } from "./resources";

const item = (uid: string, baseId: string | null, magicId: string | null = null): InvItem =>
  ({ uid, baseId, magicId, custom: null, qty: 1, equipped: true, attuned: true });

describe("heroProfile v1", () => {
  it("copies the catalogue size and resolved perception and vision without exporting traits", () => {
    const c = blankCharacter();
    c.raceId = "elf";
    expect(heroProfile(c).darkvision).toBe(60); // PHB 2014 p. 23, ordinary elven darkvision
    c.subraceId = "drow";
    c.hp.current = 10;
    c.skills = ["perception"];
    c.base.wis = 16;
    const sheet = derive(c);
    const vision = sheet.senses.find(s => s.name === "Тёмное зрение")!;
    expect(vision).toBeDefined();
    const profile = heroProfile(c);
    expect(profile).toMatchObject({ size: "medium", passivePerception: sheet.passive.perception.value, darkvision: vision.range });
    expect(profile).not.toHaveProperty("senses");
    expect(profile).not.toHaveProperty("raceId");
    c.raceId = "halfling";
    c.subraceId = null;
    const small = derive(c);
    small.senses = [{ name: "Слепое зрение", range: 15 }];
    small.passive.perception.value = 19;
    expect(heroProfile(c, small)).toMatchObject({ size: "small", passivePerception: 19 });
    expect(heroProfile(c, small)).not.toHaveProperty("darkvision");
    c.raceId = "unknown-race";
    expect(heroProfile(c, small)).not.toHaveProperty("size");
  });

  it("sends the selected hero's inspiration only when marked", () => {
    const c = blankCharacter();
    expect(heroProfile(c)).not.toHaveProperty("inspiration");
    c.inspiration = true;
    const profile = heroProfile(c);
    c.inspiration = false;
    expect(profile.inspiration).toBe(true);
    expect(heroProfile(c)).not.toHaveProperty("inspiration");
    Object.assign(c, { inspiration: "false" });
    expect(() => heroProfile(c)).toThrow(RangeError);
  });

  // PHB RU, с. 197. Своего бонуса у спасброска от смерти нет, но защита от всех спасбросков действует и на него.
  it("sends what helps every saving throw for the death save, and nothing for a hero without it", () => {
    const c = blankCharacter();
    expect(heroProfile(c)).not.toHaveProperty("deathSave");
    c.classes = [{ classId: "monk", subclassId: null, level: 14, hpRolls: [] }];
    c.inventory = [item("ring", null, "ring-of-protection")];
    const profile = heroProfile(c), bare = { ...profile, deathSave: undefined };
    expect(view(c).available).toBe(false);
    expect(profileSchema.parse(profile).deathSave).toBe(1);
    c.classes[0].level = 12;
    expect(heroProfile(c).deathSave).toBe(1);
    // Лист прежней сборки остаётся тем же героем.
    expect(sameBuild(profile, bare)).toBe(true);
  });

  // PHB RU p. 49. Стол бросает инициативу за героя и должен знать о «Диком инстинкте».
  it("sends the advantages of features and things, and a sheet without them is the same hero", () => {
    const c = blankCharacter();
    c.classes = [{ classId: "barbarian", subclassId: null, level: 6, hpRolls: [] }];
    expect(heroProfile(c)).not.toHaveProperty("ownMods");
    c.classes[0].level = 7;
    const profile = heroProfile(c);
    const initiative = () => checkSources({ sheet: derive(c), kind: "check", ability: "dex", initiative: true });
    expect(initiative().adv).toEqual(["Дикий инстинкт"]);
    expect(profileSchema.parse(profile).abilities.map(a => a.key)).toContain("feral-instinct");
    expect(sameBuild(profile, { ...profile, ownMods: undefined })).toBe(true);
    // The player may call his rod anything, and it still comes to the table.
    c.inventory = [{ ...item("rod", null, "rod-of-alertness"), attuned: true, stats: { name: "Жезл\nдеда " + "я".repeat(200) } }];
    expect(initiative().adv).toHaveLength(2);
    expect(JSON.stringify(profileSchema.parse(heroProfile(c)))).not.toContain("я".repeat(200));
  });

  it("sends base and alternate speeds with exactly one exhaustion penalty (PHB 2014 pp. 190–191, 291)", () => {
    const c = blankCharacter();
    c.raceId = "aarakocra"; // walks 25, flies 50
    c.exhaustion = 2;
    c.conditions = ["grappled", "poisoned", "private-custom-condition"];
    const sheet = derive(c);
    expect(sheet.speed.value).toBe(0);
    const profile = heroProfile(c, sheet);
    expect(profile.speed).toBe(Math.floor(25 / 2));
    expect(profile.travel).toEqual({ walk: 25, speeds: { fly: 50 }, conditions: { exhaustion: 2, grappled: true } });
    expect(JSON.stringify(profile)).not.toContain("private-custom-condition");
    c.exhaustion = 5;
    expect(heroProfile(c)).toMatchObject({ speed: 0, travel: { walk: 25, speeds: { fly: 50 } } });
  });

  it.each(["grappled", "restrained", "paralyzed", "stunned", "unconscious", "petrified"])("keeps the hero's own speeds while the table holds them: %s", condition => {
    const c = blankCharacter();
    c.raceId = "aarakocra"; // walks and flies
    const free = heroProfile(c);
    expect(free.speed).toBeGreaterThan(0);
    expect(free.travel?.speeds?.fly).toBeGreaterThan(0);
    c.conditions = [condition];
    expect(derive(c).speed.value).toBe(0);
    expect(heroProfile(c)).toEqual({ ...free, travel: { ...free.travel, conditions: { [condition]: true } }, effects: [expect.objectContaining({ key: condition })] });
  });

  it("gives the table what it needs to count another base of the AC (PHB 2014 pp. 14, 144)", () => {
    const c = blankCharacter();
    Object.assign(c.base, { dex: 13, con: 15 }); // Humans add one to each.
    expect(heroProfile(c)).toMatchObject({ mods: { dex: 2 }, ac: 12 });
    c.inventory = [item("shield", "shield"), item("ring", null, "ring-of-protection")];
    expect(heroProfile(c)).toMatchObject({ ac: 15 });
    // A barbarian adds Constitution to the base. Another base replaces it, the shield stays.
    c.classes = [{ classId: "barbarian", subclassId: null, level: 1, hpRolls: [] }];
    expect(heroProfile(c)).toMatchObject({ ac: 18 });
    c.inventory.push(item("armor", "leather-armor"));
    expect(heroProfile(c)).not.toHaveProperty("bare");
  });

  it("says what a zealot's rage would hold before the rage begins (XGE RU p. 16)", () => {
    const c = blankCharacter();
    c.classes = [{ classId: "barbarian", subclassId: "zealot", level: 13, hpRolls: [] }];
    expect(heroProfile(c)).not.toHaveProperty("deathless");
    c.classes[0].level = 14;
    expect(view(c).available).toBe(false);
    expect(offers(c)).toEqual([]);
    c.toggles.rage = true;
    expect(view(c).available).toBe(false);
    expect(offers(c)).toEqual([]);
  });

  it("sends a condition once, from the spell that gives it, unless it is marked as well", () => {
    const c = blankCharacter(), cast = oldMark("invisibility",3600);
    c.vitals = { elapsed: 60, active: [{ ...cast, uid: "1", on: c.id, from: "Мира", rule: "invisibility", power: 2, since: { round: 4, turn: "", n: 1 } }] };
    c.conditions = ["invisible"];
    expect(heroProfile(c).effects).toMatchObject([{ key: "invisibility", from: "Мира", since: { round: -6 } }]);
    c.vitals.manual = ["invisible"];
    expect(heroProfile(c).effects!.map(e => e.key)).toEqual(["invisible", "invisibility"]);
    const [one] = c.vitals.active!;
    c.vitals.active = Array.from({ length: 101 }, (_, i) => ({ ...one, uid: "n" + i }));
    expect(() => heroProfile(c)).toThrow(RangeError);
  });

  it("serializes only the selected combat fields and never aliases the save or derived sheet", () => {
    const privateText = "Это личные данные";
    const c = blankCharacter();
    c.name = "  Веста  ";
    c.player = c.notes = c.portrait = privateText;
    c.story = { history: privateText };
    c.log = [{ at: 1, label: privateText, text: privateText, total: 2 }];
    c.turn = { action: privateText, reaction: privateText };
    c.used[privateText] = 2;
    c.inventory = [
      { ...item("blade", "longsword"), notes: privateText, custom: { name: "Фамильный клинок", desc: privateText } },
      item("private-inventory-entry", "rope-hempen-50-feet"),
    ];
    const sheet = derive(c);
    const before = structuredClone(c);
    const profile = heroProfile(c, sheet);
    expect(profile).toMatchObject({ version: 1, characterId: c.id, name: "Веста", hp: { current: 0 } });
    // The whole table sees who strikes with what. Of a weapon in the hand only the name goes there.
    expect(profile.attacks.map(a => a.name)).toEqual(["Фамильный клинок", "Безоружный удар"]);
    const serialized = JSON.stringify(profile);
    expect(serialized).not.toContain(privateText);
    expect(serialized).not.toContain("private-inventory-entry");
    expect(JSON.parse(serialized)).toStrictEqual(profile);
    expect(heroProfile(c)).toStrictEqual(profile);
    profile.hp.current++;
    profile.slots.used[0]++;
    profile.slots.max[0]++;
    profile.resources[0].used++;
    expect(sheet.slots[0]).toBe(0);
    expect(sheet.resources[0].used).toBe(0);
    expect(c).toEqual(before);
  });

  it("follows level, equipment, checks, attacks, available actions and resource costs from the sheet", () => {
    const c = blankCharacter();
    c.classes[0].level = 5;
    c.base.str = 16;
    c.skills = ["athletics"];
    c.hp = { current: 23, maxOverride: 25, temp: 6 };
    c.used["second-wind"] = 1;
    c.inventory = [
      item("blade", "longsword", "weapon-1"),
      { ...item("knife", "dagger"), offHand: true },
      item("ring", null, "ring-of-protection"),
      { ...item("bow", "longbow"), equipped: false },
    ];
    const sheet = derive(c);
    const profile = heroProfile(c, sheet);
    expect(profile).toMatchObject({
      level: sheet.level, attacksPerAction: sheet.attacksPerAction,
      hp: { current: 23, max: 25, temp: 6 }, ac: sheet.ac.value, speed: sheet.speed.value,
      checks: { str: sheet.checkBonus.str.value }, saves: { con: sheet.saves.con.calc.value },
      skills: { athletics: sheet.skills.athletics.calc.value }, initiative: sheet.initiative.value,
    });
    expect(profile.attacks.map((a) => a.id)).toEqual(["blade", "knife", "unarmed-strike"]);
    expect(profile.attacks[0]).toMatchObject({ toHit: sheet.attacks[0].toHit.value, damage: formatDice(sheet.attacks[0].damage) });
    // PHB 2014 pp. 146–149, 195. Melee reach and thrown ranges have different uses.
    expect(profile.attacks[0]).toMatchObject({ reach: 5, damageType: "slashing", magical: true });
    expect(profile.attacks[1]).toMatchObject({
      reach: 5, range: { normal: 20, long: 60 }, damageType: "piercing", magical: false,
    });
    expect(profile.attacks[2]).toMatchObject({ reach: 5, damageType: "bludgeoning", magical: false });
    expect(profile.attacks[1].offHand).toBe(true);
    expect(profile.resources.find((r) => r.id === "second-wind")).toMatchObject({ used: 1, reset: "short" });
    expect(profile.abilities.find(a => a.id === "second-wind#0")).toMatchObject({ key:"second-wind", economy:"bonus" });
    expect(field(c).menu().find(k => k.art === "second-wind")?.reason).toBeTruthy();
    expect(field({ ...c, used:{} }).menu().find(k => k.art === "second-wind")?.costs).toEqual(expect.arrayContaining([
      expect.objectContaining({kind:"bonus", count:1}), expect.objectContaining({kind:"pool", count:1}),
    ]));
    expect(profile.abilities.some((a) => a.key === "action-surge-1-use")).toBe(true);
    c.classes[0].level = 1;
    c.inventory[2].attuned = false;
    c.exhaustion = 4;
    const revised = heroProfile(c);
    expect(revised.hp.current).toBe(derive(c).hpMax.value);
    expect(revised.speed).toBeLessThan(profile.speed);
    expect(revised.ac).toBeLessThan(profile.ac);
    expect(revised.attacksPerAction).toBeLessThan(profile.attacksPerAction);
    expect(revised.abilities.some((a) => a.key === "action-surge-1-use")).toBe(false);
    expect(c.hp.current).toBe(23);
  });

  it("PHB RU, с. 103–104. Волна получает сложность чародея, даже если в книге нет выпавшего заклинания", () => {
    const c = blankCharacter();
    c.classes = [{ classId: "wizard", subclassId: null, level: 1, hpRolls: [] },
      { classId: "sorcerer", subclassId: "wild-magic", level: 5, hpRolls: [] }];
    c.base.int = 14;
    c.base.cha = 18;
    c.hp.current = 1;
    const sheet = derive(c);
    const profile = profileSchema.parse(heroProfile(c, sheet));
    const wave = profile.abilities.find(a => a.id === "wild-magic-wild-magic-surge#0");
    expect(profile.spells.some(s => s.id === "fireball")).toBe(false);
    expect(wave?.key).toBe("wild-magic-wild-magic-surge");
    expect(sheet.casting.find(s => s.classId === "sorcerer")?.dc.value).toBe(15);
    c.spells = [{id:"magic-missile",classId:"sorcerer",prepared:true}];
    const result = field(c).use("magic-missile", { targets:["other","other","other"], slot:1 },
      q => q.kind === "roll" && q.sides === 100 ? 7 : q.kind === "roll" && q.sides === 20 && q.purpose === "other" ? 1 : undefined);
    expect(result.rolls.filter(q => q.purpose === "save").map(q => q.dc)).toContain(15);
  });

  it("PHB, с. 115. Волшебник 1 и жрец 9 дома и за столом возвращает только одну ячейку I", () => {
    const c = blankCharacter();
    c.classes = [{ classId: "wizard", subclassId: null, level: 1, hpRolls: [] },
      { classId: "cleric", subclassId: "life", level: 9, hpRolls: [] }];
    c.slotsUsed.splice(0, 2, 1, 1);
    c.hp.current = 1;
    const sheet = derive(c);
    for (const plan of [planRest, tableRestPlan]) {
      const d = plan(c, sheet, "short");
      expect(d.source).toBe("arcane-recovery");
      expect(restProblem(c, sheet, { ...d, slots: [1] })).toBeNull();
      expect(restProblem(c, sheet, { ...d, slots: [0, 1] })).toContain("недоступен");
    }
    const profile = profileSchema.parse(heroProfile(c, sheet));
    const row = profile.resources.find(r => r.id === "arcane-recovery")!;
    expect(row.recovery).toBe(1);
    const previous = carried(c).profile.resources.find(r => r.id === row.id);
    expect(previous).toBeDefined();
    expect(previous).not.toHaveProperty("recovery");
    expect(profileSchema.safeParse({ ...profile, resources: [{ ...row, recovery: 6 }] }).success).toBe(false);
  });

  it("names attacks, abilities and spells for the GM who acts for the player, outside the build", () => {
    const c = blankCharacter();
    c.raceId = "dragonborn";
    c.choices["trait:breath-weapon"] = c.choices["breath-weapon"] = ["red"];
    c.base.int = 16;
    c.classes = [{ classId: "wizard", subclassId: null, level: 5, hpRolls: [] }];
    c.spells = ["fire-bolt", "fireball", "lightning-bolt", "shield"].map(id => ({ id, classId: "wizard", prepared: true }));
    c.inventory = [item("blade", "longsword"), item("gift", "dagger")];
    const profile = heroProfile(c, undefined, true);
    expect(profile.attacks).toMatchObject([{ id: "blade", name: "Длинный меч", art: "item:longsword" }, { id: "gift", name: "Кинжал", art: "item:dagger" }, { id: "unarmed-strike" }]);
    expect(profile.attacks.every(a => a.name)).toBe(true);
    const menu = field(c).menu();
    expect(menu.find(k => k.art === "dash")?.name).toBe("Рывок");
    expect(menu.find(k => k.art === "fireball")).toMatchObject({ name:catalog.spells.fireball!.name, aim:{ range:150, shape:{ s:"sphere", size:20 } } });
    expect(menu.find(k => k.art === "lightning-bolt")?.aim).toMatchObject({fromSelf:true, shape:{ s:"line", size:100, width:5 }});
    expect(profile.spells.find(s => s.id === "shield")?.economy).toBe("reaction");
    expect(profileSchema.safeParse(profile).success).toBe(true);
    expect(sameBuild(profile, uncaptioned(profile))).toBe(true);
    expect(uncaptioned(profile).attacks[0]).not.toHaveProperty("name");
  });

  it("sends the GM the very line the player reads in the aim, for every circle the hero can pay", () => {
    const c = blankCharacter();
    c.base.wis = 16;
    c.classes = [{ classId: "cleric", subclassId: "life", level: 5, hpRolls: [] }];
    c.spells = ["sacred-flame", "healing-word", "aid", "bless"].map(id => ({ id, classId: "cleric", prepared: true }));
    c.hp.current = 1;
    const profile = heroProfile(c);
    const wis = derive(c).mods.wis;
    for (const slot of [1,2,3]) {
      const cast = field(c).use("healing-word",{ targets:["self"], slot });
      expect(cast.rolls).toMatchObject([{count:slot,sides:4}]);
      expect(cast.hero.hp).toBe(1 + slot*2 + wis + 2 + slot);
      expect(cast.hero.slots[slot]).toBe(profile.slots.max[slot-1] - 1);
      if (slot >= 2) {
        const aided = field(c).use("aid",{ targets:["self"], slot });
        expect(aided.hero.hp).toBe(1 + (slot-1)*5);
      }
    }
    const flame = field(c).use("sacred-flame");
    expect(flame.rolls.find(q => q.purpose === "damage")).toMatchObject({count:2, sides:8});
    expect(flame.notices.find(n => n.kind === "damage")?.damageType).toBe("radiant");
    expect(field(c).use("bless",{targets:["self"],slot:1}).rolls).toHaveLength(0);
    expect(sameBuild(profile, uncaptioned(profile))).toBe(true);
    expect(profileSchema.safeParse(profile).success).toBe(true);
    c.classes = [{ classId: "wizard", subclassId: null, level: 5, hpRolls: [] }];
    c.spells = ["sleep", "fireball"].map(id => ({ id, classId: "wizard", prepared: true }));
    for (const slot of [1,2,3]) {
      const sleep = field(c,7).use("sleep",{slot});
      expect(sleep.rolls.every(q => q.sides === 8)).toBe(true);
      expect(sleep.rolls.reduce((n,q)=>n + q.count,0)).toBe(3 + 2*slot);
    }
    const fire = field(c,7).use("fireball",{slot:3}, q => q.kind === "roll" && q.purpose === "save" ? 20 : undefined);
    expect(fire.rolls.find(q => q.purpose === "damage")).toMatchObject({count:8,sides:6});
    expect(fire.target.hp).toBe(88);
  });

  it("fits a wizard with the whole catalogue of spells into the limit of the table", () => {
    const c = blankCharacter();
    c.classes = [{ classId: "wizard", subclassId: null, level: 20, hpRolls: [] }];
    c.spells = Object.values(catalog.spells).filter(s => s.classes.includes("wizard")).map(({ id }) => ({ id, classId: "wizard", prepared: true }));
    const profile = heroProfile(c, undefined, true), bytes = new TextEncoder().encode(JSON.stringify(profile)).length;
    expect(profile.spells.length).toBeGreaterThan(200);
    expect(bytes).toBeLessThan(192 * 1024);
    expect(profileSchema.safeParse(profile).success).toBe(true);
  });
  it("separates ability ids from the shared turn key and exports granted attacks", () => {
    const c = blankCharacter();
    c.classes[0].level = 17;
    expect(offers(c)).toEqual([]);
    c.classes[0].level = 5;
    const fighter = field(c);
    fighter.use("action-surge-1-use");
    expect(fighter.world.state.actors.self.turn.action).toBe(2);
    expect(fighter.menu().some(k => k.art === "action-surge-1-use" && !k.reason)).toBe(false);
    c.classes = [{ classId:"monk", subclassId:"open-hand", level:5, hpRolls:[] }];
    const monk = field(c);
    const defense = monk.use("patient-defense");
    expect(monk.world.state.active.some(e => e.ref === "effect:dodge" && e.bearer === "self")).toBe(true);
    expect(defense.hero.turn.bonus).toBe(0);
    expect(defense.hero.stock["pool:ki"].used).toBe(1);
    for (const art of ["grapple","shove"]) expect(monk.menu().find(k=>k.art===art)?.costs).toContainEqual(
      expect.objectContaining({kind:"attack",count:1}));
    const wind = field(c).use("step-of-the-wind");
    expect(wind.hero.stock["pool:ki"].used).toBe(1);
    expect(wind.questions.find(q=>q.kind==="choose")).toMatchObject({options:expect.arrayContaining([
      expect.objectContaining({name:"Отход"}),expect.objectContaining({name:"Рывок"})])});
    expect(profileSchema.safeParse(heroProfile(c)).success).toBe(true);
  });

  it("PHB 74, 79, 85, 167. Предложения зависят от удара", () => {
    const strike = (classId:string, subclassId:string, weapon:string, crit = false) => {
      const c = blankCharacter();
      c.classes = [{ classId,subclassId,level:5,hpRolls:[] }];
      c.inventory = [item("blade","longsword")];
      c.choices["battle-master-maneuvers"] = ["maneuver-trip-attack"];
      c.choices.maneuvers = ["maneuver-trip-attack"];
      c.asi = { "fighter:4":{kind:"feat",featId:"great-weapon-master"} };
      const f = field(c);
      const result = f.act({type:"attack", actor:"self", weapon, targets:["other"]},
        q => q.kind==="roll" && q.purpose==="attack" ? crit ? 20 : 16 : undefined);
      return { prompts:result.questions.map(q=>q.source), menu:f.menu().filter(k=>!k.reason).map(k=>k.part ?? k.name) };
    };
    expect(strike("paladin","devotion","blade").prompts).toContain("skill:divine-smite");
    expect(strike("paladin","devotion","unarmed-strike").prompts).not.toContain("skill:divine-smite");
    expect(strike("fighter","battle-master","blade").prompts).toContain("skill:maneuver-trip-attack");
    const monk = strike("monk","open-hand","unarmed-strike");
    expect(monk.prompts).toContain("skill:stunning-strike");
    expect(monk.prompts).not.toContain("skill:open-hand-technique");
    expect(strike("fighter","champion","blade",true).menu).toContain("Ударить ещё раз");
    expect(strike("fighter","champion","blade",false).menu).not.toContain("Ударить ещё раз");
  });

  it("includes only bounded death counters at zero HP", () => {
    const c = blankCharacter();
    c.deathSaves = Object.assign({ ok: 0, fail: 0, stable: true }, { notes: "private" });
    const profile = heroProfile(c);
    expect(profile.deathSaves).toStrictEqual({ ok: 0, fail: 0, stable: true });
    c.deathSaves.fail = 4;
    expect(profile.deathSaves!.fail).toBe(0);
    expect(() => heroProfile(c)).toThrow(RangeError);
    c.hp.current = 1;
    expect(heroProfile(c)).not.toHaveProperty("deathSaves");
  });

  it("keeps separate sources, pact expenditure, ritual access and spell math regardless of the local turn", () => {
    const c = blankCharacter();
    c.raceId = "tiefling";
    c.base.int = 16;
    c.classes = [
      { classId: "wizard", subclassId: "evocation", level: 5, hpRolls: [] },
      { classId: "warlock", subclassId: null, level: 3, hpRolls: [] },
    ];
    c.spells = [
      ...["fireball", "darkness", "shield"].map((id) => ({ id, classId: "wizard", prepared: true })),
      ...["fire-bolt", "detect-magic", "magic-missile"].map((id) => ({ id, classId: "wizard", prepared: false })),
      { id: "darkness", classId: "warlock", prepared: false },
    ];
    c.turn = { action: "Атака", reaction: "Щит", outsideTurn: true };
    c.slotsUsed = [1, 1];
    c.pactUsed = 1;
    c.used["infernal-hellish-rebuke"] = 1;
    c.concentration = "darkness";
    c.concentrationSlot = 3;
    const sheet = derive(c);
    const { spells, slots, pact, resources, concentration } = heroProfile(c, sheet);
    expect(slots).toEqual({ max: sheet.slots, used: [1, 1, 0, 0, 0, 0, 0, 0, 0] });
    expect(pact).toEqual({ level: sheet.pact!.level, max: sheet.pact!.count, used: 1 });
    expect(concentration).toEqual({ id: "darkness", slot: 3 });
    expect(spells.filter((s) => s.id === "darkness").map((s) => s.classId).sort()).toEqual(["race", "warlock", "wizard"]);
    expect(spells.find((s) => s.id === "hellish-rebuke")).toMatchObject({ resourceId: "infernal-hellish-rebuke", fixedSlot: 2 });
    expect(resources.find((r) => r.id === "infernal-hellish-rebuke")?.used).toBe(1);
    expect(spells.find((s) => s.id === "shield")?.economy).toBe("reaction");
    expect(spells.find((s) => s.id === "detect-magic")).toMatchObject({ ritual: true, ritualOnly: true });
    expect(spells.some((s) => s.id === "magic-missile")).toBe(false);
    const math = sheet.casting.find(row => row.classId === "wizard")!;
    expect(spells.find((s) => s.id === "fire-bolt")?.attack).toBe(math.attack.value);
    expect(spells.find((s) => s.id === "fire-bolt")?.mod).toBe(sheet.mods.int);
    expect(spells.find((s) => s.id === "fireball")?.save).toEqual({ ability: "dex", dc: math.dc.value });
    c.inventory.push(item("armor", "plate-armor"));
    expect(field(c).menu().some(k => k.category === "spell" && !k.reason)).toBe(false);
    expect(heroProfile(c).spells.some(s => s.id === "shield")).toBe(true);
  });

  it("бонус атаки уходит и с заклинанием, которое бьёт потом: дух призыва и изгнание касанием (TCE RU, с. 109; PHB RU, с. 262)", () => {
    const c = blankCharacter();
    c.base.int = 16;
    c.classes = [{ classId: "wizard", subclassId: null, level: 9, hpRolls: [] }];
    c.spells = ["summon-beast", "summon-aberration", "fire-bolt", "shield"].map((id) => ({ id, classId: "wizard", prepared: true }));
    const { spells } = heroProfile(c), attack = (id: string) => spells.find((s) => s.id === id)?.attack, usual = attack("fire-bolt");
    expect(usual).toBeGreaterThan(0);
    expect([attack("summon-beast"), attack("summon-aberration"), attack("shield")]).toEqual([usual, usual, usual]);
  });

  it("retains legal spells after Rage without changing the offline character (PHB 2014 pp. 48, 114, 144)", () => {
    const c = blankCharacter();
    c.classes = [
      { classId: "wizard", subclassId: null, level: 3, hpRolls: [] },
      { classId: "barbarian", subclassId: null, level: 1, hpRolls: [] },
    ];
    c.spells = ["shield", "fire-bolt", "detect-magic", "magic-missile"]
      .map((id) => ({ id, classId: "wizard", prepared: id === "shield" }));
    c.used.rage = 1;
    c.toggles.rage = true;
    c.turn = { reaction: "Щит" };
    const before = structuredClone(c);
    const profile = heroProfile(c);
    expect(profile.spells.map((s) => s.id).sort()).toEqual(["detect-magic", "fire-bolt", "shield"]);
    expect(profile.spells.find((s) => s.id === "detect-magic")).toMatchObject({ ritual: true, ritualOnly: true });
    expect(profile.resources.find((r) => r.id === "rage")?.used).toBe(1);
    expect(c).toStrictEqual(before);
    c.inventory.push(item("armor", "plate-armor"));
    expect(field(c).menu().some(k => k.category === "spell" && !k.reason)).toBe(false);
    expect(heroProfile(c).spells.some(s => s.id === "shield")).toBe(true);
  });

  it("keeps the Rage bonus on the live attack only (PHB 2014 pp. 47–48, 195)", () => {
    const c = blankCharacter();
    c.classes = [{ classId: "barbarian", subclassId: null, level: 1, hpRolls: [] }];
    c.hp.current = 10;
    c.used.rage = 1;
    const profile = heroProfile(c);
    const live = projectResources(c, {
      ...profile, self: "hero", turn: "hero", raging: true,
      token: { kind: "hero", id: "hero", health: profile.hp, slots: { levels: [] } },
    });
    const active = derive(live);
    expect(profile.attacks.find((a) => a.id === "unarmed-strike")?.damage).toBe("1");
    expect(heroProfile(live, active)).toStrictEqual(profile);
    expect(heroProfile(live)).toStrictEqual(profile);
    const game = field(c);
    game.use("rage");
    const result = game.act({type:"attack",actor:"self",targets:["other"],weapon:"unarmed-strike"});
    expect(result.target.hp).toBe(97);
    expect(formatDice(derive(c).attacks.find(a => a.uid === "unarmed-strike")!.damage)).toBe("1");
    expect(c.toggles.rage).toBeUndefined();
  });

  it("distinguishes wizard mastery from a limited signature spell and handles legacy concentration", () => {
    const c = blankCharacter();
    c.classes = [{ classId: "wizard", subclassId: "evocation", level: 20, hpRolls: [] }];
    c.spells = ["magic-missile", "fly"].map((id) => ({ id, classId: "wizard", prepared: id !== "fly" }));
    c.choices["spell-mastery#1"] = ["magic-missile"];
    c.choices["signature-spell"] = ["fly"];
    c.used["signature-spell:fly"] = 1;
    c.concentration = "fly";
    const profile = heroProfile(c);
    expect(profile.concentration?.slot).toBe(catalog.spells.fly.level);
    expect(profile.spells.find((s) => s.id === "magic-missile")?.feature).toBe("mastery");
    expect(profile.spells.find((s) => s.id === "fly")?.feature).toBe("signature");
    expect(profile.resources.find((r) => r.id === "signature-spell:fly")?.used).toBe(1);
  });

  it("preserves slot costs and distinguishes unlimited uses from exhausted counters", () => {
    const c = blankCharacter();
    c.classes = [{ classId: "paladin", subclassId: null, level: 3, hpRolls: [] }];
    c.inventory = [item("blade","longsword")];
    const strike = field(c).act({type:"attack",actor:"self",weapon:"blade",targets:["other"]});
    const choice = strike.questions.find(q => q.kind === "reaction" && q.source === "skill:divine-smite");
    expect(choice).toMatchObject({options: [expect.objectContaining({costs: expect.arrayContaining([expect.objectContaining({kind:"slot",level:1})])})]});
    c.classes = [{ classId: "barbarian", subclassId: null, level: 20, hpRolls: [] }];
    c.used.rage = 2;
    expect(heroProfile(c).resources.find((r) => r.id === "rage")).toMatchObject({ used: 2, unlimited: true });
  });

  it("never silently truncates oversized data, invents a fresh counter or accepts ambiguous keys", () => {
    const c = blankCharacter();
    expect(() => heroProfile({ ...c, name: "я".repeat(33) })).toThrow(RangeError);
    expect(() => heroProfile({ ...c, name: "Веста\u2028Рин" })).toThrow(RangeError);
    expect(() => heroProfile({ ...c, id: "x:__proto__" })).toThrow(RangeError);
    expect(() => heroProfile({ ...c, slotsUsed: [1] })).toThrow(RangeError);
    expect(() => heroProfile({ ...c, used: { "second-wind": -1 } })).toThrow(RangeError);
    expect(() => heroProfile({ ...c, hp: { ...c.hp, temp: NaN } })).toThrow(RangeError);
    expect(() => heroProfile({ ...c, hp: { ...c.hp, maxOverride: 10000 } })).toThrow(RangeError);
    expect(() => heroProfile({ ...c, inventory: [item("unarmed-strike", "dagger")] })).toThrow(RangeError);
  });
});
