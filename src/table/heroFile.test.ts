import { describe, expect, it } from "vitest";
import { transferId } from "@garizs/dnd-vtt-client/protocol";
import { blankCharacter, type Character } from "../rules/character";
import { fileJson } from "../state/fileJson";
import { fullHero } from "../state/fullHero.fixture";
import { type HeroFieldRule, heroFields } from "../state/heroFields";
import { readHeroFile, writeHeroFile } from "./heroFile";
import { textsOf } from "./heroTexts";
import { portable } from "./portable";

const pass = (c: Character) => readHeroFile(writeHeroFile(c)).hero;
const goes = (way: HeroFieldRule["goes"]) => Object.entries<HeroFieldRule>(heroFields).flatMap(([name, rule]) => rule.goes === way ? [name as keyof Character] : []);

describe("the file carries the hero whole", () => {
  it("brings every field that goes and leaves every one that stays", () => {
    const c = fullHero(), now = Date.now(), text = writeHeroFile(c), { hero, file, saved } = readHeroFile(text);
    expect(text).not.toMatch(/[^\x00-\x7f]/);
    expect(transferId.safeParse(file).success).toBe(true);
    expect(saved).toBeGreaterThanOrEqual(now);
    expect(Object.keys(JSON.parse(text))).toEqual(["kind", "version", "file", "saved", "nights", "character"]);
    expect(readHeroFile(text).nights).toEqual(["rest-1"]);
    for (const name of goes("file")) {
      // The books bring what else the hero uses.
      if (name === "supplement") expect(hero[name]).toMatchObject({ growth: 1, spells: { "test-beam": { name: "Сияющий луч" } } });
      else expect(hero[name], name).toEqual(c[name]);
    }
    for (const name of goes("place")) expect(hero, name).not.toHaveProperty(name);
    expect(textsOf(hero)).toEqual(textsOf(c));
    // Out of a file once more, and nothing has worn off.
    expect(pass(hero)).toEqual(hero);
  });

  it("drops what belongs to the place even if a file brings it, and what no sheet knows", () => {
    const c = fullHero(), file = JSON.parse(writeHeroFile(c));
    Object.assign(file.character, { turn: c.turn, tableRest: c.tableRest, transferId: c.transferId, secret: "x" });
    file.later = { any: 1 };
    const { hero } = readHeroFile(JSON.stringify(file));
    expect(hero).toEqual(pass(c));
  });

  it("writes nothing a sheet does not know, at any depth", () => {
    const c = fullHero(), odd = "unrelated";
    Object.assign(c, { token: odd, history: [odd], story: { ...c.story, access: odd }, base: { ...c.base, reserved: odd }, hp: { ...c.hp, seat: odd },
      classes: c.classes.map(row => ({ ...row, device: odd })), profiles: { ...c.profiles, arbitrary: odd } });
    const before = structuredClone(c), text = writeHeroFile(c);
    expect(c).toEqual(before);
    expect(text).not.toContain(odd);
  });

  it("holds a long diary and refuses in plain words what does not fit or is not a hero", () => {
    const c = { ...blankCharacter(), name: "Мира" };
    // The books of the next levels take their part of the same 2 MiB.
    expect(pass({ ...c, notes: "я".repeat(800_000) }).notes).toHaveLength(800_000);
    expect(() => writeHeroFile({ ...c, notes: "я".repeat(1_100_000) })).toThrow(/больше 2 МиБ/);
    const text = writeHeroFile(c), file = JSON.parse(text);
    expect(() => readHeroFile(text.slice(5))).toThrow("Не удалось прочитать");
    expect(() => readHeroFile(JSON.stringify(c))).toThrow("не файл героя");
    expect(() => readHeroFile(JSON.stringify({ ...file, version: 2 }))).toThrow("более новой версией");
    for (const wrong of [{ file: "a:b:c:d" }, { file: undefined }, { saved: -1 }, { saved: "вчера" }, { character: null }, { character: { ...file.character, spells: [{}] } }]) {
      expect(() => readHeroFile(JSON.stringify({ ...file, ...wrong })), JSON.stringify(wrong)).toThrow("повреждён");
    }
  });
});

it("names the books that have not come with the hero, in plain words", () => {
  const c = { ...blankCharacter(), name: "Мира", raceId: "human", classes: [{ classId: "wizard", subclassId: "evocation", level: 5, hpRolls: [] }] };
  const file = JSON.parse(writeHeroFile(c)), said = (what: string) => `В файле нет книг для ${what} героя. Сохраните файл заново в личном листе.`;
  const open = (more: object) => () => readHeroFile(JSON.stringify({ ...file, character: { ...file.character, ...more } }));
  expect(open({})).not.toThrow();
  expect(open({ classes: [{ ...c.classes[0], subclassId: "of-another-book" }] })).toThrow(said("подкласса"));
  expect(open({ classes: [{ ...c.classes[0], classId: "of-another-book" }] })).toThrow(said("класса"));
  expect(open({ raceId: "of-another-book", spells: [{ id: "of-another-book", classId: "wizard", prepared: true }] })).toThrow(said("расы и заклинаний"));
  // Both are known here, but one is not of the other: no book would help.
  expect(open({ classes: [{ ...c.classes[0], subclassId: "life" }] })).toThrow(/^Некорректные данные/);
});

it("reads the files of earlier builds, and the table takes their numbers", () => {
  const c = { ...blankCharacter(), name: "Мира", notes: "Дневник" }, { character, profile } = portable(c), id = "x".repeat(128);
  const old = (kind: string, more: object) => readHeroFile(fileJson({ kind, version: 1, ...more }));
  const game = old("dnd-game", { transferId: id, exportedAt: 77, character, profile, profileVersion: 2 });
  expect(game).toMatchObject({ file: id, saved: 77, hero: { id: c.id, notes: "Дневник" } });
  expect(game.hero).not.toHaveProperty("transferId");
  const made = old("dnd-created", { exportedAt: 78, character, profile });
  expect(made).toMatchObject({ file: "created-78", saved: 78, hero: { id: c.id } });
  for (const { file } of [game, made]) expect(transferId.safeParse(file).success, file).toBe(true);
  expect(() => old("dnd-result", { characterId: c.id })).toThrow("самого героя нет");
});
