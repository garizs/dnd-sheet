import { describe, it, expect } from "vitest";
import { catalog } from "../data/catalog";
import { resourceOwner } from "./resourceOwner";
import { blankCharacter, type Character } from "./character";
import { derive } from "./derive";
import { parseCharacterImport } from "../state/saves";
import { adjustResource, primaryResource, recordResourceChanges, spendResources } from "./resources";

const career = (classId: string, level: number, subclassId: string | null = null) =>
  ({ classId, level, subclassId, hpRolls: [] });
function hero(...classes: Character["classes"]): Character {
  const c = blankCharacter();
  c.name = "Тея";
  c.classes = classes;
  c.base.cha = 17;
  c.hp.current = 20;
  return c;
}
const resource = (c: Character, id: string) => derive(c).resources.find(r => r.id === id)!;

describe("Запас, цена и журнал", () => {
  it("связывает каждый полученный запас с владельцем во всех классах, расах и чертах", () => {
    const missing = new Set<string>();
    const check = (c: Character) => {
      const sheet = derive(c);
      for (const r of sheet.resources) if (!resourceOwner(c,sheet,r)?.trim()) missing.add(r.id);
    };
    for (const cls of Object.values(catalog.classes)) {
      for (const sub of [null,...cls.subclasses]) for (let level=1; level<=20; level++) {
        const c = hero(career(cls.id,level,sub));
        c.base.int=c.base.wis=c.base.cha=18;
        check(c);
      }
    }
    for (const race of Object.values(catalog.races)) for (const sub of [null,...race.subraces]) {
      const c = hero(career("fighter",5,"champion"));
      c.raceId=race.id;
      c.subraceId=sub;
      check(c);
    }
    for (const feat of Object.values(catalog.feats)) {
      const c = hero(career("fighter",5,"champion"));
      c.asi["fighter:4"]={kind:"feat",featId:feat.id};
      check(c);
    }
    expect([...missing]).toEqual([]);
  }, 30_000);
  it("фиксирует образ дыхания при расходе и сохраняет прежний рисунок после смены предка", () => {
    const before = hero(career("fighter", 3));
    before.raceId = "dragonborn";
    before.choices["draconic-ancestry"] = ["draconic-ancestry-red"];
    const after = structuredClone(before);
    after.used["breath-weapon"] = 1;
    recordResourceChanges(before, after);
    after.choices["draconic-ancestry"] = ["draconic-ancestry-black"];
    const [reopened] = parseCharacterImport(JSON.stringify(after)).characters;
    expect(derive(reopened).breath?.type).toBe("acid");
    expect(reopened.resourceHistory?.[0].changes).toEqual([
      expect.objectContaining({id:"breath-weapon", art:"resource:breath-weapon/fire/cone", from:1, to:0}),
    ]);
  });

  it("импортирует прежние записи без рисунка и ключи вариантов, отклоняет объект вместо ключа", () => {
    const c = hero(career("rogue", 5, "soulknife"));
    const old = {id:"whispers",name:"Психический шёпот",from:1,to:0};
    c.resourceHistory = [{label:"Применение", at:0, changes:[
      old, {...old,from:0,to:1,art:"feature:soulknife-psionic-power#2"},
    ]}];
    expect(parseCharacterImport(JSON.stringify(c)).characters[0].resourceHistory).toEqual(c.resourceHistory);
    const malformed = {...c,resourceHistory:[{label:"Применение",at:0,changes:[{...old,art:{key:"item:wand"}}]}]};
    expect(() => parseCharacterImport(JSON.stringify(malformed))).toThrow(/resourceHistory/);
  });
  it("RES-08 · монах 1–20, stale расход и ручная поправка", () => {
    for (let n = 1; n <= 20; n++) {
      const c = hero(career("monk", n, "open-hand"));
      expect(primaryResource(derive(c))).toBe(n === 1 ? undefined : "ki");
      if (n === 1) continue;
      const sheet = derive(c);
      expect(resource(c, "ki").max).toBe(n);
      expect(spendResources(c, sheet, { ki: n })).toBe(true);
      expect(adjustResource(c, sheet, "ki", -1)).toBe(false);
      expect(spendResources(c, derive(c), { ki: 1 })).toBe(false);
      expect(adjustResource(c, derive(c), "ki", -1)).toBe(true);
      expect(c.used.ki).toBe(n - 1);
    }
  });

  it("MX-11 · защита первого класса, второе умение нельзя получить", () => {
    const c = hero(career("barbarian", 3), career("monk", 2));
    c.base.con = 13;
    c.base.wis = 17;
    expect(derive(c).ac.value).toBe(12);
    c.classes.reverse();
    expect(derive(c).ac.value).toBe(14);
  });

  it("RES-11 · даже одинаковые ведомости разных героев не взаимозаменяемы", () => {
    const a = hero(career("monk", 5));
    const b = hero(career("monk", 5));
    expect(spendResources(b, derive(a), { ki: 1 })).toBe(false);
    for (const n of [-1, 0.2, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])
      expect(spendResources(b, derive(b), { ki: n })).toBe(false);
    expect(b.used).toEqual({});
  });

  it("RES-07/10 · друид и варвар 20, безлимитный расход без долга", () => {
    for (const [classId, id] of [["barbarian", "rage"], ["druid", "wild-shape"]]) {
      const c = hero(career(classId, 20));
      expect(resource(c, id).unlimited).toBe(true);
      expect(spendResources(c, derive(c), { [id]: 2 })).toBe(true);
      expect(c.used).toEqual({});
      expect(adjustResource(c, derive(c), id, 1)).toBe(false);
    }
    const c = hero(career("druid", 10, "moon"));
    c.used["wild-shape"] = 1;
    expect(spendResources(c, derive(c), { "wild-shape": 2 })).toBe(false);
  });
});
