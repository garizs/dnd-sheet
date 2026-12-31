import { expect, it } from "vitest";
import { blankCharacter, type Character } from "../rules/character";
import { derive } from "../rules/derive";
import { fillChoices } from "../rules/quickBuild";
import { sheetBook } from "../rules/sheetBook";
import { catalog } from "../data/catalog";
import { heroProfile } from "./profile";
import { view } from "../test/play";

function hero(classId: string, subclassId: string | null, level: number, more: Partial<Character> = {}) {
  const c: Character = { ...blankCharacter(), ...more, classes: [{ classId, level, subclassId, hpRolls: [] }] };
  Object.assign(c.base, { str: 16, dex: 16, con: 14, int: 16, wis: 16, cha: 16 });
  c.hp.current = 30;
  c.profiles = { warrior:{ terrain:"sea" } };
  // A choice opens the next one.
  for (let i = 0; i < 3; i++) fillChoices(c, derive(c));
  return c;
}
// Каждое переданное умение открывается из канонической записи, в том числе
// реакции без кнопки. Источник у героя совпадает с источником карточки.
function lost(c: Character) {
  const {world, self, available} = view(c), book = sheetBook();
  if (!available) throw new Error(c.id);
  const owned = new Set(book.ownedBy(world.state.actors[self]!));
  const sent = heroProfile(c, derive(c), true);
  const missing = sent.abilities.flatMap(a => {
    const id = "skill:"+a.key, s=book.of("skill",id);
    return !s || !owned.has(id) || !s.name.trim() || "variants" in s || !s.parts.length && s.use==="fight" ? [id] : [];
  });
  for (const k of owned) {
    const rule = book.action(k);
    if (!rule || "variants" in rule) continue;
    if (rule.kind==="spell") {
      if (rule.level>6 || !rule.name.trim()) missing.push(k);
      continue;
    }
    if (rule.kind!=="skill" || "everyone" in rule.from || "item" in rule.from) continue;
    if (!sent.abilities.some(a=>a.key===rule.id)) missing.push(k);
  }
  return missing;
}

it.each([5, 11, 12])("у всех подклассов %i уровня каждое умение прежней панели на экране боя или в листе", level => {
  const missing = catalog.classList.flatMap(({ id, subclasses }) => [null, ...subclasses].flatMap(sub =>
    lost(hero(id, sub, level)).map(card => [sub ?? id, card].join(" · "))));
  expect(missing).toEqual([]);
}, 90_000);

it("у всех рас тоже", () => {
  const missing = Object.values(catalog.races).flatMap(({ id }) => lost(hero("fighter", null, 11, { raceId: id })).map(card => id + " · " + card));
  expect(missing).toEqual([]);
}, 90_000);

it("У героя 20-го уровня остаётся лист, недоступна игра", () => {
  for (const {id,subclasses} of catalog.classList) for (const sub of [null,...subclasses]) {
    const c = hero(id,sub,20);
    expect(derive(c).level).toBe(20);
    expect(view(c).available).toBe(false);
  }
}, 90_000);

it("Каждое боевое умение имеет подписанную часть. Ссылки на чтение и код уникальны", () => {
  const book=sheetBook(), seen=new Set<string>();
  for (const def of book.entries) {
    if ("variants" in def) continue;
    const id=def.kind+":"+def.id;
    expect(seen.has(id),id).toBe(false);
    seen.add(id);
    expect(book.action(id),id).toBe(def);
    expect(def.name.trim(),id).not.toBe("");
    if (def.use==="fight") {
      expect(def.parts.length,id).toBeGreaterThan(0);
      for (const p of def.parts) expect(p.name.trim(),id).not.toBe("");
    }
  }
  expect(seen.size).toBeGreaterThan(1000);
});
