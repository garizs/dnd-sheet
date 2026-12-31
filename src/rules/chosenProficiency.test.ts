// Выбор навыка или инструмента даёт ровно выбранное: у каждой черты, расы, предыстории и умения класса. Без выбора лишнего нет.
import { describe, expect, it } from "vitest";
import { catalog } from "../data/catalog";
import { blankCharacter, type Character } from "./character";
import { derive, type Sheet } from "./derive";
import { choiceKey } from "./effects";

const base = { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };
const make = (p: Partial<Character>): Character => ({ ...blankCharacter(), base: { ...base }, classes: [{ classId: "fighter", subclassId: null, level: 5, hpRolls: [] }], ...p });
const feat = (id: string) => make({ asi: { "fighter:4": { kind: "feat", featId: id } } });

const heroes: [string, Character][] = [
  ...Object.keys(catalog.feats).map((id): [string, Character] => ["черта " + id, feat(id)]),
  ...Object.keys(catalog.races).map((id): [string, Character] => ["раса " + id, make({ raceId: id })]),
  ...Object.entries(catalog.subraces ?? {}).map(([id, sub]): [string, Character] => ["разновидность " + id, make({ raceId: sub.race, subraceId: id })]),
  ...Object.keys(catalog.backgrounds).map((id): [string, Character] => ["предыстория " + id, make({ backgroundId: id })]),
  ...catalog.classList.flatMap(cls => [null, ...cls.subclasses].map((sub): [string, Character] =>
    [`класс ${cls.id}/${sub ?? "-"}`, make({ classes: [{ classId: cls.id, subclassId: sub, level: 9, hpRolls: [] }] })])),
];

/** Навыки, где к характеристике прибавлен полный бонус мастерства. Меньшие прибавки («Мастер на все руки») не владение. */
const trained = (s: Sheet) => Object.entries(s.skills).filter(([, { calc, ability }]) => calc.value - s.mods[ability] >= s.prof.value).map(([id]) => id).sort();
const listed = (s: Sheet) => Object.keys(s.skills).filter(id => s.profs.has("skill-" + id) || s.expertise.includes(id)).sort();

describe("владение на выбор", () => {
  it("без выбора герой владеет только тем, что дано само", () => {
    const wrong = heroes.flatMap(([name, c]) => { const s = derive(c), got = trained(s).join(), want = listed(s).join(); return got === want ? [] : [`${name}: ${got} вместо ${want || "ничего"}`]; });
    expect(wrong).toEqual([]);
  });

  it("с выбором прибавляется ровно выбранный навык или инструмент", () => {
    const wrong: string[] = [];
    let met = 0;
    for (const [name, c] of heroes) {
      const bare = derive(c);
      for (const o of bare.owners) o.effects.forEach((e, i) => {
        if (e.k !== "skillChoice" && e.k !== "toolChoice") return;
        const skills = e.k === "skillChoice", before = skills ? listed(bare) : [...bare.profs];
        const pick = (e.from ?? (skills ? Object.keys(bare.skills) : ["drum"])).filter(id => !before.includes(id)).slice(0, e.n);
        if (!pick.length) return;
        met++;
        const s = derive({ ...c, choices: { ...c.choices, [choiceKey(o.id, i)]: pick } });
        const got = (skills ? trained(s) : [...s.profs]).filter(id => !before.includes(id)).sort().join();
        if (got !== [...pick].sort().join() || trained(s).join() !== listed(s).join()) wrong.push(`${name} (${o.id}#${i}): ${got} вместо ${pick}`);
      });
    }
    expect(wrong).toEqual([]);
    expect(met).toBeGreaterThan(40);
  });
});
