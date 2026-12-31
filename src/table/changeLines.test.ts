import { expect, it } from "vitest";
import { cloneHero, type Character } from "../rules/character";
import { equipGear } from "../ui/tabs/ItemVisual.tsx";
import { gearItem } from "../rules/itemGear";
import { fullHero } from "../state/fullHero.fixture";
import { changeLines } from "./changeLines";
import { textsOf } from "./heroTexts";

const told = (edit: (c: Character) => void, first: (c: Character) => void = () => {}) => {
  const before: Character = fullHero();
  first(before);
  const after = cloneHero(before);
  edit(after);
  return changeLines(before, after);
};
const thing = (uid: string, baseId: string | null, magicId: string | null = null, qty = 1) => ({ ...gearItem(baseId, magicId, qty), uid });

it("names what the table does not see by itself", () => {
  expect(told(() => {})).toEqual([]);
  // Thunderwave is not prepared, so the profile of the table does not have it. PHB 2014 p. 114.
  expect(told(c => { c.spells.push({ id: "thunderwave", classId: "wizard", prepared: false }); })).toEqual(["книга заклинаний: + Волна грома"]);
  expect(told(c => { c.spells = c.spells.filter(s => s.id !== "test-beam"); })).toEqual(["книга заклинаний: − Сияющий луч"]);
  // Prepared: the table has it in its own comparison.
  expect(told(c => { c.spells.push({ id: "thunderwave", classId: "wizard", prepared: true }); })).toEqual([]);
  expect(told(c => { c.money.gp = 43; c.money.sp = 0; }, c => { c.money.gp = 93; })).toEqual(["золото 93 → 43, серебро 2 → 0"]);
  expect(told(c => { c.name = "Мира Светлая"; })).toEqual(["имя: Мира → Мира Светлая"]);
  expect(told(c => { c.asi["wizard:4"] = { kind: "asi", abilities: { int: 2 } }; })).toEqual(["ИНТ 16 → 18", "черты: − Борец"]);
});

it("names the things, how many and where they are", () => {
  const pack = (c: Character) => { c.inventory.push(thing("cloak", null, "cloak-of-protection"), thing("arrows", "arrow", null, 20)); };
  expect(told(c => { c.inventory.push(thing("rope", "rope-hempen-50-feet"), thing("torch", "torch", null, 5)); })).toEqual(["+ Верёвка пеньковая (50 футов), + Факел ×5"]);
  expect(told(c => { equipGear(c, "cloak", true); }, pack)).toEqual(["надето: Плащ защиты"]);
  expect(told(c => { equipGear(c, "sword", false); })).toContain("убрано: Язык пламени (Длинный меч)");
  expect(told(c => { c.inventory = c.inventory.filter(i => i.uid !== "cloak"); c.inventory.at(-1)!.qty = 15; }, pack)).toEqual(["− Плащ защиты", "Стрела 20 → 15"]);
  // A stack is split: nothing has come and nothing has gone.
  expect(told(c => { c.inventory.at(-1)!.qty = 15; c.inventory.push(thing("more", "arrow", null, 5)); }, pack)).toEqual([]);
});

it("keeps the words of the owner to himself", () => {
  const secret = "Подарок барона", before = fullHero(), after = cloneHero(before);
  after.inventory[0].stats = { ...after.inventory[0].stats, name: secret, effect: secret };
  after.inventory[0].notes = secret;
  after.inventory.push({ ...thing("letter", null), custom: { name: secret, desc: secret } });
  Object.assign(after, { notes: secret, player: secret, story: { history: secret }, appearance: { eyes: secret }, spellSets: [], companions: {} });
  after.resourceHistory = [{ at: 11, label: secret, changes: [{ id: "ally", name: secret, from: 1, to: 0 }] }, ...before.resourceHistory];
  const lines = changeLines(before, after);
  expect(lines).toEqual(["+ своя вещь", "изменено: Язык пламени (Длинный меч)", "запасы: Кость союзника 1 → 0", "наборы заклинаний изменены", "спутники изменены"]);
  for (const word of [...Object.values(textsOf(before)), secret, "Вдова", "Против босса", "Серый"]) expect(lines.join()).not.toContain(word);
});

it("fits the table however much has changed", () => {
  const lines = told(c => {
    Object.assign(c, { name: "Я".repeat(32), raceId: "elf", subraceId: "high-elf", backgroundId: null, languages: [], extraProfs: [], expertise: [], skills: ["stealth"], choices: {}, spellSets: [], companions: {}, portrait: null });
    c.classes = [{ classId: "cleric", subclassId: "life", level: 5, hpRolls: [] }];
    c.asi = {};
    c.money = { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 };
    c.hp.temp = 0;
    c.spells = [];
    c.inventory = Array.from({ length: 40 }, (_, i) => ({ ...thing("i" + i, null), custom: { name: "Вещь " + i } }));
  });
  expect(lines).toHaveLength(12);
  for (const line of lines) expect(line).toMatch(/^[^\p{Cc}\p{Zl}\p{Zp}]{1,160}$/u);
  expect(lines).toContain("+ своя вещь ×40, − Язык пламени (Длинный меч), − своя вещь ×2");
  expect(lines).toContain("имя: Мира → " + "Я".repeat(32));
});
