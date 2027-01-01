import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installPage, send, walk } from "../../tools/snapshot/dom";
import { blankCharacter, type Character } from "../rules/character";
import { backupJson } from "../state/saves";
import { useStore } from "../state/store";
import { TableProvider, type TableBridge, type TableFile } from "../table/bridge";
import { readHeroFile, writeHeroFile } from "../table/heroFile";
import { earlierHeroes } from "../table/heroHome";
import { EarlierHeroes, fileTime, LoadHero, SaveHero } from "./PortableHero";

const hero = (): Character => ({ ...blankCharacter(), id: "hero-1", createdAt: 1000, updatedAt: 1000, name: "Мира", created: true,
  classes: [{ classId: "cleric", subclassId: "life", level: 5, hpRolls: [] }], hp: { ...blankCharacter().hp, current: 20 } });
const now = () => useStore.getState().chars["hero-1"];
const file = (change: (c: Character) => void = () => {}, saved = Date.UTC(2026, 11, 24, 12)) => {
  const c = hero();
  change(c);
  return JSON.stringify({ ...JSON.parse(writeHeroFile(c)), saved });
};

// The page stays for the whole file: React keeps some of its work for later.
installPage();
const page = document.body as unknown as Parameters<typeof walk>[0];
let close = () => {};
async function open(view: React.ReactNode) {
  const [{ act }, { createRoot }] = await Promise.all([import("react"), import("react-dom/client")]);
  const box = document.createElement("div");
  document.body.appendChild(box);
  const root = createRoot(box);
  act(() => root.render(view));
  close = () => act(() => root.unmount());
  return {
    text: () => page.textContent ?? "",
    choose: async (text: string) => {
      const input = walk(page).find(e => e.getAttribute("data-testid") === "hero-file")!, bytes = new TextEncoder().encode(text);
      Object.assign(input, { files: [{ size: bytes.length, arrayBuffer: async () => bytes.buffer }] });
      await act(async () => {
        send("change", input);
        await new Promise(done => { setTimeout(done, 0); });
      });
    },
    press: (word: string) => act(() => send("click", walk(page).filter(e => e.nodeName === "BUTTON" && e.textContent === word).at(-1)!)),
  };
}
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  useStore.setState({ chars: { "hero-1": hero() }, transfers: {}, currentId: "hero-1", seated: null, notice: null, storageError: null });
});
afterEach(() => {
  close();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const told = () => useStore.getState().notice?.text;
const names = () => Object.values(useStore.getState().chars).map(c => [c.name, c.hp.current]);
const Menu = () => {
  const c = useStore(s => s.chars["hero-1"]);
  return <><SaveHero c={c}/><LoadHero done={() => {}}/><EarlierHeroes c={c} done={() => {}}/></>;
};

describe("a file is opened", () => {
  it("and the hero who is not here yet appears without a question", async () => {
    useStore.setState({ chars: {}, currentId: null });
    const view = await open(<LoadHero/>);
    await view.choose(file(c => { c.notes = "Дневник"; }));
    expect(view.text()).not.toContain("Такой герой уже есть");
    expect([now().notes, useStore.getState().currentId, told()]).toEqual(["Дневник", "hero-1", "Герой добавлен."]);
  });
  it("and the one who is here is asked about: his name, his level, the date of the file, and nothing else", async () => {
    const view = await open(<Menu/>), at = Date.UTC(new Date().getFullYear(), 0, 24, 12); // Год этого года в дате не пишут.
    await view.choose(file(c => { c.hp.current = 9; }, at));
    expect(view.text()).toContain("Такой герой уже есть");
    expect(view.text()).toContain(`Мира · 5 ур.Файл от ${fileTime(at)}.Герой в листе изменён ${fileTime(1000)}.`);
    expect(view.text()).not.toMatch(/слия|верси[ия] различ|\b20\b|Хиты/i);
    view.press("Отмена");
    expect([view.text().includes("Такой герой"), names()]).toEqual([false, [["Мира", 20]]]);
    await view.choose(file(c => { c.hp.current = 9; }));
    view.press("Заменить");
    expect([names(), told()]).toEqual([[["Мира", 9]], "Герой взят из файла. Прежний — в «Прежних версиях»."]);
    expect(view.text()).toContain("Прежние версии · 1");
    view.press("Вернуть");
    expect([names(), told()]).toEqual([[["Мира", 20]], "Прежний герой возвращён. Нынешний — в «Прежних версиях»."]);
    await view.choose(file(c => { c.hp.current = 4; }));
    view.press("Добавить копией");
    expect([names(), told()]).toEqual([[["Мира", 20], ["Мира (копия)", 4]], "Копия героя добавлена."]);
  });
  it("in any of the earlier kinds, and a backup copy says whom it brings", async () => {
    const view = await open(<LoadHero/>);
    await view.choose(JSON.stringify({ ...hero(), updatedAt: 2000 }));
    expect(view.text()).toContain("Такой герой уже есть");
    expect(view.text()).toContain(`Мира · 5 ур.Герой в файле изменён ${fileTime(2000)}.Герой в листе изменён ${fileTime(1000)}.`);
    view.press("Отмена");
    const copy = backupJson({ a: hero() }, []);
    await view.choose(copy);
    expect(view.text()).toContain(`Мира · 5 ур.Файл от ${fileTime(Date.parse(JSON.parse(copy).exportedAt))}.Герой в листе изменён ${fileTime(1000)}.`);
    view.press("Отмена");
    await view.choose(backupJson({ a: hero(), b: { ...hero(), id: "hero-2", name: "Орин" } }, []));
    expect(view.text()).toContain("Резервная копия");
    expect(view.text()).toContain("Мира5 ур.Орин5 ур.");
    view.press("Добавить героев");
    expect([names().length, told()]).toEqual([3, "Добавлено героев: 2."]);
    await view.choose('{"kind":"dnd-result","version":1}');
    expect(view.text()).toContain("Файл не открыт. Это прежний файл итогов");
    await view.choose("мусор");
    expect(view.text()).toContain("Файл не открыт. Не удалось прочитать файл");
    expect(names()).toHaveLength(3);
  });
  it("at the page of a table only by its own button", async () => {
    const bridge = { GameImport: () => null } satisfies TableBridge;
    const view = await open(<TableProvider value={bridge}><LoadHero/></TableProvider>);
    await view.choose(file());
    expect(view.text()).toContain("Нажмите «Выбрать файл героя» вверху");
    await view.choose(JSON.stringify({ ...hero(), id: "hero-3", name: "Орин" }));
    expect(view.text()).not.toContain("Файл не открыт");
    expect(names()).toEqual([["Мира", 20], ["Орин", 20]]);
  });
});

describe("a file at the table", () => {
  const take = vi.fn<TableFile["take"]>();
  /** The hero of the table on the screen, and the window of the file over him. */
  const seated = (more: Partial<TableFile> = {}) => {
    const { GameImport, ...bridge } = { GameImport: () => null } satisfies TableBridge;
    return <TableProvider value={{ ...bridge, GameImport, seated: true, file: { names: ["Мира", "Лев"], take, ...more } }}><LoadHero/></TableProvider>;
  };
  const off = (word: string) => walk(page).filter(e => e.nodeName === "BUTTON" && e.textContent === word).at(-1)?.hasAttribute("disabled");
  /** Until the answer of the table. */
  const press = async (word: string) => (await import("react")).act(async () => {
    send("click", walk(page).filter(e => e.nodeName === "BUTTON" && e.textContent === word).at(-1)!);
    await new Promise(done => { setTimeout(done, 0); });
  });
  beforeEach(() => {
    take.mockReset().mockResolvedValue(undefined);
    useStore.setState({ seated: { id: "hero-1" } });
  });

  it("asks the same two buttons, and what the table answers is said beside them", async () => {
    const view = await open(seated());
    await view.choose(file(c => { c.hp.current = 7; }));
    expect(view.text()).toContain("Такой герой уже есть");
    expect(view.text()).toContain(`Файл от ${fileTime(Date.UTC(2026, 11, 24, 12))}`);
    take.mockResolvedValueOnce({ why: "Стол не ответил." });
    await press("Заменить");
    expect(view.text()).toContain("Стол не ответил.");
    await press("Заменить");
    expect(take.mock.lastCall!.slice(0, 3)).toMatchObject(["replace", { id: "hero-1", hp: { current: 7 } }, Date.UTC(2026, 11, 24, 12)]);
    expect([view.text().includes("Такой герой уже есть"), told()]).toEqual([false, "Герой взят из файла. Мастер видит это в журнале."]);
    // Nothing of the file stays on the phone.
    expect(names()).toEqual([["Мира", 20]]);
  });
  it("warns that a file of the GM wipes the records of the player", async () => {
    const view = await open(seated());
    await view.choose(file());
    expect(view.text()).not.toContain("Ваши записи за столом сотрутся");
    view.press("Отмена");
    await view.choose(JSON.stringify({ ...JSON.parse(file()), from: "gm" }));
    expect(view.text()).toContain("Файл сохранил мастер");
    expect(view.text()).toContain("Ваши записи за столом сотрутся");
  });
  it("closes both in a fight and says why", async () => {
    const view = await open(seated({ blocked: "После боя" }));
    await view.choose(file());
    expect([view.text().includes("После боя"), off("Заменить"), off("Добавить копией")]).toEqual([true, true, true]);
  });
  it("closes both when the books are missing", async () => {
    const view = await open(seated());
    await view.choose(file().replaceAll('"subclassId":"life"', '"subclassId":"nowhere"'));
    expect([view.text().includes("В файле нет книг для подкласса героя"), view.text().includes("Мира · 5 ур."), off("Заменить"), off("Добавить копией")]).toEqual([true, true, true, true]);
  });
  it("closes both for a file that never brings books: a backup copy and the personal file of an earlier build", async () => {
    const view = await open(seated()), nowhere = { id: "nowhere", classId: "cleric", prepared: true };
    const lacking: [Partial<Character>, string][] = [
      [{ spells: [nowhere] }, "заклинаний"],
      [{ asi: { "cleric:4": { kind: "feat", featId: "nowhere" } } }, "черт"],
      [{ inventory: [{ uid: "thing", baseId: "nowhere", magicId: null, custom: null, qty: 1, equipped: false, attuned: false }] }, "снаряжения"],
      [{ classes: [{ classId: "cleric", subclassId: "nowhere", level: 5, hpRolls: [] }] }, "подкласса"],
    ];
    for (const [change, whose] of lacking) {
      const c = { ...hero(), ...change };
      for (const [text, dated] of [[backupJson({ "hero-1": c }, []), "Файл от"], [JSON.stringify(c), `Герой в файле изменён ${fileTime(1000)}`]]) {
        await view.choose(text);
        for (const words of [`В файле нет книг для ${whose} героя. Сохраните файл заново в личном листе.`, "Мира · 5 ур.", dated, "выберите «Сохранить в файл»"]) expect(view.text()).toContain(words);
        expect([off("Заменить"), off("Добавить копией")]).toEqual([true, true]);
        view.press("Отмена");
        expect(view.text()).not.toContain("нет книг");
      }
    }
    expect(take).not.toHaveBeenCalled();
    // Everything is in the SRD: the file opens as any other.
    await view.choose(backupJson({ "hero-1": hero() }, []));
    expect([off("Заменить"), off("Добавить копией")]).toEqual([false, false]);
  });
  it("a copy is one and the same when it is asked for again, and a lost answer needs no second press", async () => {
    const view = await open(seated());
    await view.choose(file());
    take.mockResolvedValue({ why: "Стол не ответил." });
    await press("Добавить копией");
    await press("Добавить копией");
    const [[, first], [, second]] = take.mock.calls;
    expect([first.id === "hero-1", first.id === second.id, first.name]).toEqual([false, true, "Мира (копия)"]);
    // The table has let him in after all, and the phone has gone over to him.
    (await import("react")).act(() => useStore.setState({ chars: { [second.id]: second }, seated: { id: second.id } }));
    expect([view.text().includes("Такой герой уже есть"), view.text().includes("Играть за него")]).toEqual([false, false]);
  });
  it("another hero comes to the campaign as he is, and one who is there already only as a copy", async () => {
    const view = await open(seated()), other = file(c => Object.assign(c, { id: "hero-2", name: "Лев" }));
    await view.choose(other);
    take.mockResolvedValueOnce({ why: "", taken: true });
    await press("Играть за него");
    expect(take.mock.lastCall![1]).toMatchObject({ id: "hero-2", name: "Лев" });
    expect(view.text()).toContain("Он уже есть в этой кампании");
    await press("Добавить копией");
    expect(take.mock.lastCall![1].name).toBe("Лев (копия)");
    expect(take.mock.lastCall![1].id).not.toBe("hero-2");
  });
});

describe("a file the table cannot open", () => {
  const atTable = <TableProvider value={{ GameImport: () => null } satisfies TableBridge}><LoadHero/></TableProvider>;
  const way = "Дома откройте меню героя и выберите «Сохранить в файл», а здесь нажмите «Выбрать файл героя» вверху.";
  const unknown = { ...hero(), name: "Лев", classes: [{ classId: "warlock", subclassId: "patron-of-another-book", level: 5, hpRolls: [] }] };
  const clean = (text: string) => { for (const word of ["Некорректное поле", "classes[", "subclassId", "hp.current", "Лист может не показать"]) expect(text).not.toContain(word); };

  it("says that the book is missing and names the way that works, without fields of the file", async () => {
    const view = await open(atTable);
    await view.choose(JSON.stringify(unknown));
    expect(view.text()).toContain("У стола нет книги с подклассом этого героя, поэтому из этого файла он здесь не откроется. " + way);
    clean(view.text());
    await view.choose(JSON.stringify({ ...unknown, classes: [{ classId: "class-of-another-book", level: 5 }] }));
    expect(view.text()).toContain("У стола нет книги с классом этого героя");
    // A subclass the table knows, of another class: no book is missing here.
    for (const broken of [{ ...hero(), hp: { current: "много" } }, { ...hero(), classes: [{ classId: "warlock", subclassId: "life", level: 5 }] }]) {
      await view.choose(JSON.stringify(broken));
      expect(view.text()).toContain("Файл героя повреждён, открыть его не получилось. " + way);
      clean(view.text());
    }
  });
  it("says the same about one hero of a backup and still offers the others", async () => {
    const view = await open(atTable);
    await view.choose(JSON.stringify({ format: "dnd-sheet-backup", version: 1, characters: [hero(), unknown] }));
    expect(view.text()).toContain("Лев · У стола нет книги с подклассом этого героя");
    expect(view.text()).toContain(way);
    expect(view.text()).toContain("Добавить героев");
    clean(view.text());
  });
  it("says it at home in the words of the personal sheet, for a file and for a line of a backup", async () => {
    const view = await open(<LoadHero/>);
    await view.choose(JSON.stringify(unknown));
    expect(view.text()).toContain("Файл не открыт. В каталоге этого листа нет подкласса этого героя.");
    expect(view.text()).toContain("Подклассы — 1");
    expect(view.text()).not.toContain("У стола");
    await view.choose('{"v":1,"classes":[null]}');
    expect(view.text()).toContain("Файл не открыт. Файл героя повреждён.");
    await view.choose(JSON.stringify({ format: "dnd-sheet-backup", version: 1, characters: [hero(), unknown] }));
    expect(view.text()).toContain("Лев · В каталоге этого листа нет подкласса этого героя.");
    expect(view.text()).not.toContain("Некорректное поле");
  });
  const lacking = (id: string, name: string) =>
    ({ ...hero(), id, name, inventory: [{ uid: "thing", baseId: "thing-of-another-book", magicId: null, custom: null, qty: 1, equipped: false, attuned: false }] });
  it("advises at home what can be done at home", async () => {
    const one = "Откройте этого героя в том личном листе, где он сохранён, и выберите «Сохранить в файл»", home = await open(<LoadHero/>);
    for (const text of [JSON.stringify(lacking("hero-7", "Лев")), JSON.stringify(unknown)]) {
      await home.choose(text);
      expect(home.text()).toContain("нет части записей");
      expect(home.text()).toContain(one);
      expect(home.text()).not.toContain("полном личном листе");
    }
    await home.choose(JSON.stringify({ format: "dnd-sheet-backup", version: 1, characters: [lacking("hero-7", "Лев"), lacking("hero-8", "Орин")] }));
    expect(home.text()).toContain("Откройте каждого из этих героев в том личном листе");
  });
  it("sends a player from the table to the personal sheet", async () => {
    const table = await open(atTable);
    await table.choose(JSON.stringify(lacking("hero-7", "Лев")));
    expect(table.text()).toContain("Откройте исходный файл в полном личном листе");
    expect(table.text()).not.toContain("Проверить обновления");
  });
  it("calls a file of another program so, at home and at the table", async () => {
    for (const place of [<LoadHero/>, atTable]) {
      const view = await open(place);
      for (const strange of ['{"a":1}', "[]"]) {
        await view.choose(strange);
        expect(view.text()).toContain("Файл не открыт. Это не файл героя и не резервная копия листа.");
        expect(view.text()).not.toContain("повреждён");
      }
    }
  });
});

describe("when the storage has room for the hero, but not for an earlier one beside him", () => {
  const fill = (marked = '"why"') => {
    const write = window.localStorage.setItem;
    // What already lies there still fits, as in a browser.
    vi.spyOn(window.localStorage, "setItem").mockImplementation((key, text) => {
      if (text.includes(marked) && text !== window.localStorage.getItem(key)) throw new Error("full");
      write(key, text);
    });
  };
  const said = () => [now().hp.current, earlierHeroes("hero-1").length, told()];
  const files = () => {
    const saved: string[] = [];
    vi.stubGlobal("navigator", { canShare: () => true, share: async ({ files }: { files: File[] }) => { saved.push(await files[0].text()); } });
    return saved;
  };
  const settle = () => vi.waitFor(() => expect(saved).toHaveLength(1));
  let saved: string[] = [];
  it("replaces nobody, offers a file first, and goes on without him only by a press of its own", async () => {
    saved = files();
    const view = await open(<Menu/>);
    await view.choose(file(c => { c.hp.current = 9; }));
    fill();
    view.press("Заменить");
    expect(said()).toEqual([20, 0, undefined]);
    expect(view.text()).toContain("Такой герой уже есть");
    expect(view.text()).toContain("На устройстве нет места для прежнего героя. В листе ничего не изменилось. Сначала сохраните его в файл.");
    view.press("Сохранить в файл");
    await settle();
    // The one of the sheet, not the one of the file.
    expect(readHeroFile(saved[0]).hero.hp.current).toBe(20);
    expect(said()).toEqual([20, 0, undefined]);
    view.press("Заменить без прежней версии");
    expect(said()).toEqual([9, 0, "Герой взят из файла. Прежний на устройстве не сохранён."]);
    expect(view.text()).not.toContain("Прежние версии");
  });
  it("keeps the hero of today in the same way when an earlier one is to come back", async () => {
    saved = files();
    const view = await open(<Menu/>);
    await view.choose(file(c => { c.hp.current = 9; }));
    view.press("Заменить");
    const before = "Герой взят из файла. Прежний — в «Прежних версиях».";
    expect(said()).toEqual([9, 1, before]);
    fill();
    view.press("Вернуть");
    expect(said()).toEqual([9, 1, before]);
    expect(view.text()).toContain("На устройстве нет места для нынешнего героя. В листе ничего не изменилось. Сначала сохраните его в файл.");
    view.press("Отмена");
    expect(view.text()).not.toContain("нет места");
    view.press("Вернуть");
    view.press("Сохранить в файл");
    await settle();
    expect(readHeroFile(saved[0]).hero.hp.current).toBe(9);
    view.press("Вернуть без нынешней версии");
    expect(said()).toEqual([20, 0, "Прежний герой возвращён. Нынешний на устройстве не сохранён."]);
    expect(view.text()).not.toContain("Прежние версии");
  });
  it("leaves the hero as he was when there is no room at all, and says so in the same window", async () => {
    const view = await open(<Menu/>);
    await view.choose(file(c => { c.hp.current = 9; }));
    fill("hero-1");
    for (const word of ["Заменить", "Добавить копией"]) view.press(word);
    expect(names()).toEqual([["Мира", 20]]);
    expect(view.text()).toContain("На устройстве не хватило места. В листе ничего не изменилось.");
    expect(view.text()).toContain("Такой герой уже есть");
  });
});
