import { answer, decide, ownFight } from "../table/personalFight";
import { receivedChoices } from "@garizs/dnd-core/engine/heroRead";
import { readHeroFile, writeHeroFile } from "../table/heroFile";
import { ownCards, useOwnCard } from "./ownCards";
import { expect, it } from "vitest";
import { heroActor, canJoin } from "@garizs/dnd-core/engine/hero";
import { arena } from "@garizs/dnd-core/engine/arena";
import { library } from "@garizs/dnd-core/engine/library";
import { statSpeed, value } from "@garizs/dnd-core/engine/value";
import { abilities, skills, stats, type Stat } from "@garizs/dnd-core/skills/kit/index";
import { catalog } from "../data/catalog";
import { heroProfile } from "../table/profile";
import { blankCharacter } from "./character";
import { derive } from "./derive";
import { gearItem } from "./itemGear";
import { advance } from "./levelUp";
import { spikedArmor } from "./profiles/barbarian";

const book = library();

it("Лист и поле читают одни числа у 108 подклассов на 12 уровне", () => {
  const subs = Object.values(catalog.subclasses);
  expect(subs).toHaveLength(108);
  for (const path of subs) {
    const c = blankCharacter();
    c.classes = [{ classId: path.class, level: 12, subclassId: path.id, hpRolls: [] }];
    c.base = { str: 15, dex: 13, con: 15, int: 15, wis: 13, cha: 15 };
    c.skills = ["perception", "athletics"];
    c.hp.current = 10;
    const s = derive(c);
    const a = heroActor(book, "a", heroProfile(c, s, true), { character: c });
    expect(a.build?.classes?.[path.class], path.id).toBe(12);
    const world = arena(book, [a]);
    const check = (stat: Stat, n: number) => expect(value(world, stat, a.id).value,
      path.id + " " + stat.id + " " + (stat.of?.id ?? "")).toBe(n);
    check(stats.ac, s.ac.value);
    check(stats.initiative, s.initiative.value);
    check(stats.maxHp, s.hpMax.value);
    check(statSpeed("walk"), s.speed.value);
    for (const id of Object.keys(abilities) as (keyof typeof abilities)[]) check(stats.save(abilities[id]), s.saves[id].calc.value);
    for (const skill of Object.values(skills)) check(stats.check(skill), s.skills[skill.id].calc.value);
  }
}, 60_000);

it("SCAG 121. Удар шипами открывает только надетый шипованный доспех", () => {
  const c = blankCharacter();
  c.classes = [{ classId: "barbarian", level: 3, subclassId: "battlerager", hpRolls: [] }];
  c.inventory = [{ ...gearItem("scale-mail", null), equipped: true }, gearItem("spiked-armor", null)];
  expect(spikedArmor(c, derive(c))).toBe(false);
  c.inventory[0].equipped = false;
  c.inventory[1].equipped = true;
  const sheet = derive(c);
  expect(spikedArmor(c, sheet)).toBe(true);
  expect(sheet.ac.value).toBe(14);
  expect(catalog.equipment["spiked-armor"].weight).toBe(45);
  c.inventory[1].equipped = false;
  expect(spikedArmor(c, derive(c))).toBe(false);
});

it("Старый уровень сохраняется дома, за столом предел 12 суммарно", () => {
  const c = blankCharacter();
  c.classes[0].level = 11;
  c.hp.current = 5;
  const last = advance(c, "fighter");
  expect(canJoin(heroProfile(last))).toBe(true);
  expect(() => advance(last, "fighter")).toThrow(/12/);
  for (const level of [13, 20]) {
    c.classes[0].level = level;
    const copy = structuredClone(c);
    expect(derive(c).level).toBe(level);
    expect(canJoin(heroProfile(c))).toBe(false);
    expect(() => advance(c, "fighter")).toThrow(/12/);
    expect(c).toEqual(copy);
  }
});

it("PHB 115, 231. Домашний лист сверяет свежую цену и сохраняет одно списание без боя", () => {
  const c = blankCharacter();
  c.classes = [{ classId: "wizard", level: 3, subclassId: "evocation", hpRolls: [] }];
  c.hp.current = 15;
  c.spells = [{ classId: "wizard", id: "detect-magic", prepared: true }];
  const card = ownCards(c, derive(c)).find(k => k.art === "detect-magic" && k.level === 1)!;
  expect(card.source).toBe("wizard");
  expect(useOwnCard(c, card)).toBeUndefined();
  expect(c.concentration).toBe("detect-magic");
  expect(c.concentrationSlot).toBe(1);
  expect(c.slotsUsed[0]).toBe(1);
  const rest = ownCards(c, derive(c)).find(k => k.art === "arcane-recovery")!;
  expect(useOwnCard(c, rest)).toBeUndefined();
  expect(c.used["arcane-recovery"]).toBe(1);
  expect(c.concentration).toBe("detect-magic");
  const copy = structuredClone(c);
  expect(useOwnCard(c, rest)).toBeTruthy();
  expect(c).toEqual(copy);
});

it("Из домашнего файла и из файла мастера возвращаются остатки по каждой кости", () => {
  const c = blankCharacter();
  c.name = "Мира";
  c.classes = [{ classId: "fighter", level: 5, subclassId: "champion", hpRolls: [] }];
  c.hp.current = 11;
  c.hitDiceUsed = { 10: 1 };
  const file = JSON.parse(writeHeroFile(c));
  const p = heroProfile(c, derive(c), true);
  const live = {
    characterId: c.id, name: c.name, inventory: p.inventory, money: p.money, xp: p.xp,
    hp: { ...p.hp, current: 8 }, inspiration: false, exhaustion: 0,
    slotsUsed: p.slots.used, pactUsed: 0, conditions: [], concentration: null,
    resources: p.resources.map(r => ({ id: r.id, used: r.id === "second-wind" ? 1 : r.used })),
  };
  const old = readHeroFile(JSON.stringify({ ...file, from: "gm", live })).hero;
  expect(old.hitDiceUsed).toEqual({ 10: 1 });
  const brought = readHeroFile(JSON.stringify({ ...file, from: "gm", live: { ...live, hitDiceUsed: { 10: 3 } } })).hero;
  expect(brought.hitDiceUsed).toEqual({ 10: 3 });
  expect(brought.hp.current).toBe(8);
  expect(brought.used["second-wind"]).toBe(1);
  expect(readHeroFile(writeHeroFile(brought)).hero.hitDiceUsed).toEqual({ 10: 3 });
});

it("PHB 189, 288. Чужой Щит веры переживает начало и конец личного боя до истечения срока", () => {
  const c = blankCharacter();
  c.classes = [{ classId: "fighter", level: 3, subclassId: "champion", hpRolls: [] }];
  c.hp.current = 11;
  const s = derive(c);
  const choice = receivedChoices(s).find(e => e.art === "spell:shield-of-faith")!;
  const actor = "self";
  expect(decide(c, { type: "manual", actor, change: choice.op })).toBeUndefined();
  expect(derive(c).ac.value).toBe(s.ac.value + 2);
  expect(ownFight(c, derive(c)).playing).toBe(false);
  expect(c.concentration).toBeNull();
  expect(decide(c, { type: "start", actor })).toBeUndefined();
  expect(c.personal?.pending?.command.type).toBe("start");
  expect(answer(c, "initiative", { by: "hand", faces: [16] })).toBeUndefined();
  expect(c.personal?.state?.actors.self?.initiative).toBe(16 + s.initiative.value);
  expect(c.fight).toBe(true);
  expect(derive(c).ac.value).toBe(s.ac.value + 2);
  expect(decide(c, { type: "stop", actor })).toBeUndefined();
  expect(c.fight).toBeUndefined();
  const travelling = readHeroFile(writeHeroFile(c)).hero;
  expect(travelling.personal).toBeUndefined();
  expect(travelling.concentration).toBeNull();
  expect(heroProfile(c).ac).toBe(s.ac.value);
  expect(heroProfile(travelling).ac).toBe(s.ac.value);
  expect(derive(travelling).ac.value).toBe(s.ac.value + 2);
  expect(decide(travelling, { type: "manual", actor, change: { op: "time", minutes: 10 } })).toBeUndefined();
  expect(derive(travelling).ac.value).toBe(s.ac.value);
  expect(derive(c).ac.value).toBe(s.ac.value + 2);
  expect(decide(c, { type: "manual", actor, change: { op: "time", minutes: 10 } })).toBeUndefined();
  expect(derive(c).ac.value).toBe(s.ac.value);
});
