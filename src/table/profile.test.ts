import { describe, expect, it } from "vitest";
import { catalog } from "../data/catalog";
import { blankCharacter, type InvItem } from "../rules/character";
import { derive } from "../rules/derive";
import { formatDice } from "../rules/dice";
import { computeSpell } from "../rules/spellcalc";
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

  it("sends base and alternate speeds with exactly one exhaustion penalty (PHB 2014 pp. 190–191, 291)", () => {
    const c = blankCharacter();
    c.exhaustion = 2;
    c.conditions = ["grappled", "poisoned", "private-custom-condition"];
    const sheet = derive(c);
    sheet.otherSpeeds = { swim: 25, fly: 60 };
    const profile = heroProfile(c, sheet);
    expect(profile.speed).toBe(Math.floor(sheet.walkBeforeExhaustion / 2));
    expect(profile.travel).toEqual({ walk: sheet.walkBeforeExhaustion, speeds: { swim: 25, fly: 60 },
      conditions: { exhaustion: 2, grappled: true } });
    expect(JSON.stringify(profile)).not.toContain("private-custom-condition");
    c.exhaustion = 5;
    expect(heroProfile(c).speed).toBe(0);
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
      { ...item("blade", "longsword"), notes: privateText, custom: { name: privateText, desc: privateText } },
      item("private-inventory-entry", "rope-hempen-50-feet"),
    ];
    const sheet = derive(c);
    const before = structuredClone(c);
    const profile = heroProfile(c, sheet);
    expect(profile).toMatchObject({ version: 1, characterId: c.id, name: "Веста", hp: { current: 0 } });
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
    expect(profile.attacks.map((a) => a.id)).toEqual(["blade", "knife", "unarmed"]);
    expect(profile.attacks[0]).toMatchObject({ toHit: sheet.attacks[0].toHit.value, damage: formatDice(sheet.attacks[0].damage) });
    // PHB 2014 pp. 146–149, 195. Melee reach and thrown ranges have different uses.
    expect(profile.attacks[0]).toMatchObject({ reach: 5, damageType: "slashing", magical: true });
    expect(profile.attacks[1]).toMatchObject({
      reach: 5, range: { normal: 20, long: 60 }, damageType: "piercing", magical: false,
    });
    expect(profile.attacks[2]).toMatchObject({ reach: 5, damageType: "bludgeoning", magical: false });
    expect(profile.attacks[1].offHand).toBe(true);
    expect(profile.resources.find((r) => r.id === "second-wind")).toMatchObject({ used: 1, reset: "short" });
    expect(profile.abilities.find((a) => a.id === "second-wind#0")).toMatchObject({ key: "second-wind", grants: 0, economy: "bonus", cost: { res: "second-wind", n: 1 } });
    expect(profile.abilities.some((a) => a.addsAction)).toBe(true);
    c.classes[0].level = 1;
    c.inventory[2].attuned = false;
    c.exhaustion = 4;
    const revised = heroProfile(c);
    expect(revised.hp.current).toBe(derive(c).hpMax.value);
    expect(revised.speed).toBeLessThan(profile.speed);
    expect(revised.ac).toBeLessThan(profile.ac);
    expect(revised.attacksPerAction).toBeLessThan(profile.attacksPerAction);
    expect(revised.abilities.some((a) => a.addsAction)).toBe(false);
    expect(c.hp.current).toBe(23);
  });

  it("separates ability ids from the shared turn key and exports granted attacks", () => {
    const c = blankCharacter();
    c.classes[0].level = 17;
    expect(heroProfile(c).abilities.find((a) => a.addsAction)).toMatchObject({ key: "action-surge-2-uses", perTurn: 1 });
    c.classes = [{ classId: "monk", subclassId: null, level: 5, hpRolls: [] }];
    expect(heroProfile(c).abilities.find((a) => a.key === "flurry-of-blows")).toMatchObject({ id: "flurry-of-blows#0", grants: 2 });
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
    const math = (id: string) => computeSpell(catalog.spells[id], c, sheet, { classId: "wizard" });
    expect(spells.find((s) => s.id === "fire-bolt")?.attack).toBe(math("fire-bolt").attack!.value);
    expect(spells.find((s) => s.id === "fire-bolt")?.mod).toBe(sheet.mods.int);
    expect(spells.find((s) => s.id === "fireball")?.save).toEqual({ ability: "dex", dc: math("fireball").save!.dc.value });
    c.inventory.push(item("armor", "plate-armor"));
    expect(heroProfile(c).spells).toEqual([]);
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
    expect(heroProfile(c).spells).toEqual([]);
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
    expect(profile.attacks.find((a) => a.id === "unarmed")?.damage).toBe("1");
    expect(heroProfile(live, active)).toStrictEqual(profile);
    expect(heroProfile(live)).toStrictEqual(profile);
    expect(formatDice(active.attacks.find((a) => a.uid === "unarmed")!.damage)).toBe("3");
    expect(derive(live).rageDamage).toBe(2);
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
    expect(heroProfile(c).abilities.find((a) => a.id === "divine-smite#0")?.cost).toEqual({ slot: 1 });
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
    expect(() => heroProfile({ ...c, inventory: [item("unarmed", "dagger")] })).toThrow(RangeError);
  });
});
