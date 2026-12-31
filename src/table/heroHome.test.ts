import { afterEach, describe, expect, it, vi } from "vitest";
import { catalog } from "../data/catalog";
import { derive } from "../rules/derive";
import { heroEffects } from "../rules/heroEffects";
import { blankCharacter, type Character } from "../rules/character";
import { fileJson } from "../state/fileJson";
import { fullHero } from "../state/fullHero.fixture";
import { type HeroFieldRule, heroFields } from "../state/heroFields";
import { backupJson } from "../state/saves";
// Loaded before the window is replaced: some parts of the sheet look at the page once.
import "./profile";

async function device(initial: Character[] = [], transfers?: Record<string, unknown>) {
  let value = JSON.stringify({ state: { chars: Object.fromEntries(initial.map(c => [c.id, c])), transfers, currentId: initial[0]?.id } });
  // A full storage still takes what already lies in it.
  let room = Infinity;
  vi.stubGlobal("window", { localStorage: {
    getItem: () => value,
    setItem: (_key: string, text: string) => { if (text !== value && text.length > room) throw new Error(); value = text; },
  } });
  vi.resetModules();
  const { useStore } = await import("../state/store");
  const home = await import("./heroHome"), { writeHeroFile } = await import("./heroFile");
  const state = useStore.getState, chars = () => Object.values(state().chars);
  return { ...home, writeHeroFile, state, chars, hero: () => state().chars[state().currentId!],
    open: (text: string) => home.openFile(text).characters[0],
    edit: (change: (c: Character) => void) => state().update(state().currentId!, change),
    saved: () => JSON.parse(value).state as { chars: Record<string, Character>; transfers: Record<string, unknown> },
    size: () => value.length, limit: (n: number) => { room = n; },
    /** Another window writes. */
    elsewhere: () => { value = value.replace("Мира", "Мирра"); } };
}
afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); vi.useRealTimers(); });

const mira = (change: (c: Character) => void = () => {}): Character => {
  const c: Character = { ...blankCharacter(), id: "hero-1", name: "Мира", created: true, notes: "Дневник" };
  change(c);
  return c;
};
const full = () => fullHero() as Character;
const goes = (way: HeroFieldRule["goes"]) => Object.entries<HeroFieldRule>(heroFields).flatMap(([name, rule]) => rule.goes === way ? [name as keyof Character] : []);
/** Field by field: everything that travels is the one of the file, and nothing of the place has come along. */
function same(hero: Character, source: Character) {
  for (const name of goes("file")) {
    if (name === "id") continue;
    // At home only the books this program does not know are left.
    if (name === "supplement") expect(Object.keys(hero.supplement?.spells ?? {})).toEqual(["test-beam"]);
    else expect(hero[name], name).toEqual(source[name]);
  }
  for (const name of goes("place")) expect(hero, name).not.toHaveProperty(name);
}

describe("a file at home", () => {
  it("brings a hero who is not here yet, with everything he has", async () => {
    const text = (await device([full()])).writeHeroFile(full()), home = await device();
    home.addHero(home.open(text));
    expect(home.hero().id).toBe("hero-1");
    same(home.hero(), full());
    same(home.saved().chars["hero-1"], full());
    expect(home.earlierHeroes("hero-1")).toEqual([]);
  });

  it("takes the place of the hero with the same number, field by field, and leaves nothing of the one from before", async () => {
    const text = (await device([full()])).writeHeroFile(full());
    // Nothing of him is the same: also what the file does not have must go.
    const other = mira(c => Object.assign(c, { companions: { cat: { name: "Кот", hp: 1, max: 1, ac: 10 } }, customBackground: null, ready: { trigger: "Шум", response: "Уход" },
      tableRest: { id: "rest-9", before: "{}" }, spellSets: [{ id: "own", classId: "wizard", name: "Своё", spells: [] }] }));
    for (const before of [other, { ...other, transferId: "earlier-file" }]) {
      const home = await device([before]);
      expect(home.replaceHero(home.open(text))).toBe(true);
      expect(home.chars()).toHaveLength(1);
      same(home.hero(), full());
      same(home.saved().chars["hero-1"], full());
    }
  });

  it("goes there and back any number of times, and the edits of each side come over whole", async () => {
    const a = await device([full()]);
    let text = a.writeHeroFile(a.hero());
    for (let i = 1; i <= 3; i++) {
      const here = await device([mira()]);
      here.replaceHero(here.open(text));
      here.edit(c => { c.hp.current = i; c.money.gp += 10; c.notes += "\nДень " + i; c.inventory[0].notes = "Зарубок: " + i; });
      const edited = here.hero();
      text = here.writeHeroFile(edited);
      const back = await device([full()]);
      back.replaceHero(back.open(text));
      same(back.hero(), edited);
      expect(back.hero()).toMatchObject({ hp: { current: i }, money: { gp: 40 + 10 * i }, inventory: [{ notes: "Зарубок: " + i }, {}] });
    }
  });

  it("does not care which of the two is older", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: 5000 });
    const home = await device([mira(c => { c.hp.current = 3; })]), text = home.writeHeroFile(home.hero());
    expect(home.openFile(text).saved).toBe(5000);
    vi.setSystemTime(9000);
    home.edit(c => { c.hp.current = 8; });
    home.replaceHero(home.open(text));
    expect(home.hero()).toMatchObject({ hp: { current: 3 }, updatedAt: 5000 });
  });

  it("stands beside the hero as a copy, and from then on they are two", async () => {
    const home = await device([full()]), file = home.open(home.writeHeroFile(full()));
    home.addHero(file);
    const copy = home.hero(), first = home.state().chars["hero-1"];
    expect(home.chars()).toHaveLength(2);
    expect(copy.id).not.toBe("hero-1");
    expect(copy.name).toBe("Мира (копия)");
    same({ ...copy, name: "Мира", vitals: { ...copy.vitals!, active: full().vitals!.active } }, full());
    // What acts on him acts on the copy too, and is counted there.
    expect(copy.vitals!.active).toMatchObject([{ key: "bane", on: copy.id, from: "Ведьма", since: { turn: copy.id } }]);
    expect(heroEffects(copy).map(e => e.key)).toEqual(heroEffects(first).map(e => e.key));
    expect(derive(copy).ac.value).toBe(derive(first).ac.value);
    home.edit(c => { c.hp.current = 1; c.inventory[0].qty = 9; c.spellSets![0].name = "Другое"; });
    expect(home.state().chars["hero-1"]).toEqual(full());
    // Each goes on with files of his own.
    const text = home.writeHeroFile(home.hero()), one = home.writeHeroFile(first);
    home.edit(c => { c.hp.current = 7; });
    home.replaceHero(home.open(text));
    expect([home.hero().id, home.hero().hp.current, home.state().chars["hero-1"].hp.current]).toEqual([copy.id, 1, 21]);
    home.replaceHero(home.open(one));
    expect([home.hero().id, home.state().chars[copy.id].hp.current]).toEqual(["hero-1", 1]);
    expect(home.chars()).toHaveLength(2);
  });

  it.skipIf(!catalog.subclasses["war-magic"])("carries a subclass, a feat and spells of other books, and home does not keep a second set of them", async () => {
    const hero = mira(c => Object.assign(c, { raceId: "tabaxi", classes: [{ classId: "wizard", subclassId: "war-magic", level: 5, hpRolls: [] }],
      asi: { "wizard:4": { kind: "feat", featId: "lucky" } }, spells: [{ id: "chromatic-orb", classId: "wizard", prepared: true }] }));
    const home = await device([hero]), text = home.writeHeroFile(hero);
    expect(JSON.parse(text).character.supplement).toMatchObject({ growth: 1, subclasses: { "war-magic": {} }, feats: { lucky: {} }, spells: { "chromatic-orb": {} } });
    home.replaceHero(home.open(text));
    expect(home.hero()).toEqual({ ...hero, xp: 0 });
  });

  it("writes a hero whose name is too long for a table", async () => {
    const name = "Мирабелла Эсмеральда фон Штернберг-Лихтенштейн", home = await device([mira(c => { c.name = name; })]);
    const file = home.open(home.writeHeroFile(home.hero()));
    home.replaceHero(file);
    expect(home.hero().name).toBe(name);
    // The copy gives up the end of the name, not the mark: both stand in one list.
    home.addHero(file);
    expect(home.hero().name).toBe("Мирабелла Эсмеральда фон (копия)");
    expect(home.hero().name).toHaveLength(32);
  });
  it("gives every copy a name of its own, the copy of a copy too", async () => {
    for (const [name, ...copies] of [["Мира", "Мира (копия)", "Мира (копия 2)", "Мира (копия 3)"],
      ["Мирабелла Эсмеральда фон Штернберг", "Мирабелла Эсмеральда фон (копия)", "Мирабелла Эсмеральда ф (копия 2)", "Мирабелла Эсмеральда ф (копия 3)"]]) {
      const home = await device([mira(c => { c.name = name; })]), file = home.open(home.writeHeroFile(home.hero()));
      const copy = home.state().duplicate("hero-1");
      home.state().duplicate(copy);
      home.addHero(file);
      expect(home.chars().map(c => c.name)).toEqual([name, ...copies]);
    }
  });
});

describe("files of earlier builds", () => {
  const game = async (c: Character) => {
    const { portable } = await import("./portable");
    return { character: portable(c).character, profile: {}, profileVersion: 2, exportedAt: 77 };
  };
  it("open the same way as a new one", async () => {
    const home = await device([mira()]), character = await game(mira(c => { c.hp.current = 4; }));
    for (const text of [fileJson({ kind: "dnd-game", version: 1, transferId: "file-0001", ...character }), fileJson({ kind: "dnd-created", version: 1, ...character }),
      // A file of the build in between says also where it is from and what it has been compared with.
      fileJson({ kind: "dnd-hero", version: 1, file: "file-0001", from: "table", saved: 77, trail: ["file-0001"], campaign: { root: "c/h", name: "Склеп" }, texts: ["notes"], character: character.character })]) {
      expect(home.openFile(text)).toMatchObject({ saved: 77, characters: [{ id: "hero-1", hp: { current: 4 }, notes: "Дневник" }], quarantined: [] });
      home.replaceHero(home.open(text));
      expect(home.hero().hp.current).toBe(4);
    }
  });
  it("a personal file finds its hero by the number", async () => {
    const home = await device(), text = JSON.stringify({ ...mira(c => { c.hp.current = 6; }), transferId: "earlier-file" });
    home.addHero(home.open(text));
    expect(home.hero()).toEqual({ ...JSON.parse(text), transferId: undefined });
    expect(home.hero()).not.toHaveProperty("transferId");
    home.edit(c => { c.hp.current = 1; });
    home.replaceHero(home.open(text));
    expect([home.chars().length, home.hero().hp.current, home.openFile(text).saved]).toEqual([1, 6, JSON.parse(text).updatedAt]);
  });
  it("a backup copy adds everybody, and only those who are here already become copies", async () => {
    const other = { ...mira(), id: "hero-2", name: "Орин" }, text = backupJson({ a: mira(), b: other }, []), home = await device([mira(c => { c.hp.current = 2; })]);
    expect(home.openFile(text)).toMatchObject({ characters: [{ id: "hero-1" }, { id: "hero-2" }] });
    expect(home.state().importFile(text)).toEqual({ imported: 2, isolated: 0 });
    expect(home.chars().map(c => c.name)).toEqual(["Мира", "Мира (копия)", "Орин"]);
    expect(home.state().chars).toMatchObject({ "hero-1": { hp: { current: 2 } }, "hero-2": other });
    // The second time everybody is here already, and nobody gets the name of another.
    home.state().importFile(text);
    expect(home.chars().map(c => c.name)).toEqual(["Мира", "Мира (копия)", "Орин", "Мира (копия 2)", "Орин (копия)"]);
  });
  it("a backup copy says when it was written, not when its hero was changed", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: 9000 });
    const text = backupJson({ a: mira(c => { c.updatedAt = 1000; }) }, []), home = await device();
    expect(home.openFile(text).saved).toBe(9000);
    expect(home.openFile(text)).not.toHaveProperty("undated");
    // Without a date of its own there is only the one of the hero, and the file does not pass it off as its own.
    for (const exportedAt of [undefined, "вчера"]) expect(home.openFile(JSON.stringify({ ...JSON.parse(text), exportedAt }))).toMatchObject({ saved: 1000, undated: true });
    expect(home.openFile(JSON.stringify(mira(c => { c.updatedAt = 1000; })))).toMatchObject({ saved: 1000, undated: true });
  });
  it("the numbers of a finished session are no hero", async () => {
    const home = await device([mira()]);
    expect(() => home.openFile('{"kind":"dnd-result","version":1}')).toThrow("прежний файл итогов");
  });
  it("the record of an earlier build brings its earlier heroes", async () => {
    const home = await device([mira()], { "hero-1": { origin: "files", v: 2, files: [{ id: "x" }], kept: [{ at: 5, why: "Перед приёмом файла", files: [], hero: JSON.stringify(mira(c => { c.hp.current = 9; })) }, { at: "no" }, null] } });
    expect(home.earlierHeroes("hero-1")).toMatchObject([{ at: 5, hero: { hp: { current: 9 } } }]);
    for (const record of [undefined, null, "x", { origin: "home", transferId: "file-0001" }]) expect((await device([mira()], { "hero-1": record })).earlierHeroes("hero-1")).toEqual([]);
  });
});

it("refuses a broken and a strange file in plain words and changes nothing", async () => {
  const home = await device([mira()]), text = home.writeHeroFile(home.hero()), before = home.saved();
  const long = JSON.stringify({ ...JSON.parse(text), more: "x".repeat(2 * 1024 * 1024) });
  for (const [wrong, reason] of [["", /Не удалось прочитать файл/], [text.slice(5), /Не удалось прочитать файл/], ["[]", /не файл героя и не резервная копия/], ['{"a":1}', /не файл героя и не резервная копия/],
    ["7", /не файл героя и не резервная копия/], ['{"v":1,"classes":[null]}', /^Файл героя повреждён\.$/], ['{"v":1}', /^Файл героя повреждён\.$/],
    ['{"classes":[]}', /^Файл героя повреждён\.$/], ['{"format":"dnd-sheet-backup","version":2}', /Резервная копия повреждена или записана более новой/],
    [JSON.stringify({ ...mira(), hp: { current: "много" } }), /^Файл героя повреждён\.$/],
    [JSON.stringify({ ...mira(), classes: [{ classId: "jester", level: 5 }] }), /^В каталоге этого листа нет класса этого героя\.$/],
    [JSON.stringify({ ...mira(), classes: [{ classId: "fighter", subclassId: "jester", level: 5 }] }), /^В каталоге этого листа нет подкласса этого героя\.$/],
    ['{"kind":"dnd-campaign"}', /не файл героя/], [long, /больше 2 МиБ/], [text.replace('"version":1', '"version":2'), /более новой версией/],
    [text.replace('"dnd-hero","version":1', '"dnd-hero","version":0'), /повреждён/], [text.replace('"fighter"', '"jester"'), /^В файле нет книг для класса героя\. Сохраните файл заново в личном листе\.$/]] as const) {
    expect(() => home.openFile(wrong), wrong.slice(0, 40)).toThrow(reason);
    expect(() => home.openFile(wrong), wrong.slice(0, 40)).not.toThrow(/Некорректное поле/);
  }
  expect(home.saved()).toEqual(before);
});

describe("the hero from before", () => {
  const health = (home: Awaited<ReturnType<typeof device>>) => home.earlierHeroes("hero-1").map(row => row.hero.hp.current);
  it("is kept, three of them, and comes back in place of the one of today", async () => {
    const home = await device([mira(c => { c.hp.current = 1; c.notes = "Первый"; })]), text = (n: number) => home.writeHeroFile(mira(c => { c.hp.current = n; }));
    for (const n of [2, 3, 4, 5]) home.replaceHero(home.open(text(n)));
    expect(health(home)).toEqual([4, 3, 2]);
    const [, , oldest] = home.earlierHeroes("hero-1");
    expect(home.returnEarlier("hero-1", oldest.at)).toBe(true);
    expect([home.hero().hp.current, ...health(home)]).toEqual([2, 5, 4, 3]);
    expect(() => home.returnEarlier("hero-1", oldest.at)).toThrow("больше нет");
    home.state().remove("hero-1");
    expect(home.earlierHeroes("hero-1")).toEqual([]);
  });
  it("comes back whole", async () => {
    const home = await device([full()]);
    home.replaceHero(mira());
    home.returnEarlier("hero-1", home.earlierHeroes("hero-1")[0].at);
    expect(home.hero()).toEqual({ ...full(), updatedAt: expect.any(Number), turn: expect.anything() });
  });
  it("gives way when the storage is full, the oldest first", async () => {
    const heavy = (n: number) => mira(c => { c.hp.current = n; c.notes = "я".repeat(2000); });
    const home = await device([heavy(1)]);
    home.replaceHero(heavy(2));
    home.replaceHero(heavy(3));
    expect(health(home)).toEqual([2, 1]);
    home.limit(home.size() + 50);
    expect(home.replaceHero(heavy(4))).toBe(true);
    expect([home.hero().hp.current, ...health(home)]).toEqual([4, 3, 2]);
  });
  it("is never lost without a word: with no room for him nothing changes until the player says so himself", async () => {
    const heavy = (n: number) => mira(c => { c.hp.current = n; c.notes = "я".repeat(2000); });
    const home = await device([heavy(1)]), before = home.saved();
    home.limit(home.size() + 1500);
    expect(() => home.replaceHero(heavy(2))).toThrow("нет места для прежнего героя. В листе ничего не изменилось. Сначала сохраните его в файл.");
    expect([home.saved(), home.hero().hp.current, health(home), home.state().storageError]).toEqual([before, 1, [], null]);
    expect(home.replaceHero(heavy(2), true)).toBe(false);
    expect([home.saved().chars["hero-1"].hp.current, health(home)]).toEqual([2, []]);
    // Room has appeared: the one before is kept, even if he was already given up.
    home.limit(Infinity);
    expect(home.replaceHero(heavy(3), true)).toBe(true);
    expect(health(home)).toEqual([2]);
  });
  it("and neither is the one of today, when an earlier one comes back", async () => {
    const small = mira(c => { c.hp.current = 1; }), home = await device([small]);
    home.replaceHero(mira(c => { c.hp.current = 2; }));
    home.replaceHero(mira(c => { c.hp.current = 3; c.notes = "я".repeat(5000); }));
    const before = home.saved(), [second] = home.earlierHeroes("hero-1");
    home.limit(home.size() - 3000);
    expect(() => home.returnEarlier("hero-1", second.at)).toThrow("нет места для нынешнего героя");
    expect([home.saved(), home.hero().hp.current, health(home)]).toEqual([before, 3, [2, 1]]);
    // The one given up is alone in that: those before him still have room.
    expect(home.returnEarlier("hero-1", second.at, true)).toBe(false);
    expect([home.hero().hp.current, ...health(home)]).toEqual([2, 1]);
  });
  it("stays where he is when the new one does not fit or another window has written", async () => {
    const home = await device([mira(c => { c.hp.current = 1; })]), before = home.saved(), hero = home.hero();
    home.limit(10);
    for (const act of [home.replaceHero, home.addHero]) expect(() => act(mira(c => { c.hp.current = 2; }))).toThrow("В листе ничего не изменилось");
    expect([home.hero(), home.chars().length, home.state().storageError]).toEqual([hero, 1, null]);
    expect(home.saved()).toEqual(before);
    home.limit(Infinity);
    home.elsewhere();
    expect(() => home.replaceHero(mira(c => { c.hp.current = 2; }))).toThrow("другом окне");
    expect(home.hero()).toBe(hero);
  });
});
