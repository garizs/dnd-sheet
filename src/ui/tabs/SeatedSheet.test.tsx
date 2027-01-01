import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { create } from "zustand";
import { answer, installPage, send, walk } from "../../../tools/snapshot/dom";
import { CharacterMenu } from "../../App";
import { blankCharacter, type Character } from "../../rules/character";
import { derive } from "../../rules/derive";
import { installTableSession, seatHero, useStore } from "../../state/store";
import { TableProvider, type TableBridge } from "../../table/bridge";
import { sharedPossessions } from "../../table/possessions";
import { ItemCatalog } from "./ItemCatalog";
import { ItemEditor } from "./ItemEditor";
import { ItemInfo } from "./ItemInfo";
import { ItemsTab } from "./ItemsTab";
import { LoreTab } from "./LoreTab";
import { MainTab } from "./MainTab";

const hero = (): Character => ({ ...blankCharacter(), id: "hero-1", name: "Лев", created: true, classes: [{ classId: "wizard", subclassId: null, level: 5, hpRolls: [] }],
  inventory: [{ uid: "rope", baseId: null, magicId: null, custom: { name: "Медальон", desc: "", weight: 0 }, qty: 1, equipped: false, attuned: false }] });
const now = () => useStore.getState().chars["hero-1"];

installPage();
const page = document.body as unknown as Parameters<typeof walk>[0];
let close = () => {}, leave = () => {};
const buttons = () => walk(page).filter(e => e.nodeName === "BUTTON");
const button = (word: string) => buttons().filter(e => e.textContent.replace(/^[^\p{L}+]+/u, "").startsWith(word)).at(-1)!;
const field = (name: string) => walk(page).find(e => [e.getAttribute("aria-label"), e.getAttribute("placeholder")].includes(name))!;
/** The hero of the table. problem: what it answers to the next edits. */
async function open(View: (props: { c: Character }) => React.ReactNode, problem?: () => string | undefined) {
  const [{ act }, { createRoot }] = await Promise.all([import("react"), import("react-dom/client")]);
  const commit = vi.fn(async (mutate: (c: Character) => void) => {
    const next = structuredClone(now()), why = problem?.();
    mutate(next);
    if (!why) act(() => seatHero(next));
    return why;
  });
  seatHero(hero());
  leave = installTableSession({ id: "hero-1", commit });
  const bridge = { seated: true, commit, status: "connected", texts: { state: "saved", past: async () => [] } } as TableBridge;
  const Page = () => <TableProvider value={bridge}><View c={useStore(s => s.chars["hero-1"])}/></TableProvider>;
  const box = document.createElement("div");
  document.body.appendChild(box);
  const root = createRoot(box);
  act(() => root.render(<Page/>));
  close = () => act(() => root.unmount());
  return { commit, press: (word: string) => act(async () => { send("click", button(word)); }),
    type: (name: string, text: string) => act(async () => { answer(field(name), text); }) };
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  useStore.setState({ chars: {}, currentId: "hero-1", seated: null, refusal: null, notice: null });
});
afterEach(() => { close(); leave(); vi.useRealTimers(); vi.unstubAllGlobals(); });

it("nothing sends the player to the sheet at home, and the menu keeps only what suits a table", async () => {
  await open(({ c }) => <>
    <CharacterMenu c={c} open combat={false} onTable={() => {}} onLevel={() => {}} onClose={() => {}} onEdit={() => {}}/>
    <MainTab c={c} sheet={derive(c)} onEdit={() => {}} onFeatures={() => {}} onMagic={() => {}}/>
    <LoreTab c={c}/>
    <ItemInfo c={c} uid="rope" onClose={() => {}}/>
  </>);
  const words = page.textContent;
  for (const word of [/личн\S+ лист/i, /отключени/i, /снова возьмите/i, /Удалить персонажа/, /Создать копию/, /Резервная копия/, /Повысить уровень/]) expect(words).not.toMatch(word);
  for (const word of ["Редактировать", "Изменить предмет", "Стол", "Редактор"]) expect(button(word), word).toBeTruthy();
  expect(words).toContain("Новый уровень за столом даёт мастер");
});

it("the words about the hero go at once, the name and the picture by the button, and a refusal keeps them in the window", async () => {
  let why: string | undefined = "Стол не ответил";
  const { commit, press, type } = await open(({ c }) => <LoreTab c={c}/>, () => why);
  await press("Изменить");
  await type("Возраст", "30");
  expect([now().appearance?.age, commit.mock.calls.length]).toEqual(["30", 0]);
  await type("Имя", "Лев Старший");
  expect([now().name, commit.mock.calls.length]).toEqual(["Лев", 0]);
  await press("Сохранить имя и портрет");
  expect([now().name, commit.mock.calls.length, (field("Имя") as unknown as { value: string }).value, page.textContent.includes(why)]).toEqual(["Лев", 1, "Лев Старший", true]);
  why = undefined;
  await press("Сохранить имя и портрет");
  expect([now().name, commit.mock.calls.length, walk(page).some(e => e.nodeName === "DIALOG")]).toEqual(["Лев Старший", 2, false]);
});

it("a name too long for the table does not go there, and the reason stands by the field", async () => {
  const { commit, press, type } = await open(({ c }) => <LoreTab c={c}/>);
  await press("Изменить");
  await type("Имя", "Л".repeat(40));
  expect(button("Сохранить имя и портрет").hasAttribute("disabled")).toBe(true);
  await press("Сохранить имя и портрет");
  expect(commit).not.toHaveBeenCalled();
});

it("the coins the GM gives while a sum is being typed are not lost, and nothing is asked", async () => {
  const { type } = await open(({ c }) => <ItemsTab c={c} sheet={derive(c)}/>);
  const { act } = await import("react"), gp = () => (field("зм") as unknown as { value: string }).value;
  await act(async () => { seatHero({ ...now(), money: { ...now().money, gp: 10 } }); });
  await type("зм", "7");
  await act(async () => { seatHero({ ...now(), money: { ...now().money, gp: 60 } }); });
  expect(gp()).toBe("7");
  await act(async () => { send("focusout", field("зм")); });
  expect([now().money.gp, gp()]).toEqual([57, "57"]);
});

/** The purse at a table that takes one edit at a time and answers 100 ms later. problems: its answers in order, undefined: accepted. */
async function openPurse(...problems: (string | undefined)[]) {
  const tab = create(() => ({ items: true }));
  const { type } = await open(({ c }) => tab(s => s.items) && <ItemsTab c={c} sheet={derive(c)}/>);
  const { act } = await import("react");
  const hears = (change: (c: Character) => void) => act(async () => { const next = structuredClone(now()); change(next); seatHero(next); });
  await hears(c => { c.money.gp = 10; });
  leave();
  vi.useFakeTimers({ toFake: ["setTimeout"] });
  let queue: Promise<unknown> = Promise.resolve();
  const commit = vi.fn((mutate: (c: Character) => void) => {
    const done = queue.then(async () => {
      await new Promise(resolve => { setTimeout(resolve, 100); });
      const why = problems.shift(), next = structuredClone(now());
      mutate(next);
      if (!why) seatHero(next);
      return why;
    });
    queue = done;
    return done;
  });
  leave = installTableSession({ id: "hero-1", commit });
  const finish = () => act(async () => { send("focusout", field("зм")); });
  return { commit, hears, finish, turn: (items: boolean) => act(async () => { tab.setState({ items }); }),
    gp: () => (field("зм") as unknown as { value: string }).value,
    begin: (text: string) => type("зм", text),
    sum: async (text: string) => { await type("зм", text); await finish(); },
    answers: (times = 1) => act(async () => { await vi.advanceTimersByTimeAsync(100 * times); }) };
}

it("a sum corrected before the table has answered is counted from the typed one, and what the GM gives is added", async () => {
  const { sum, gp, answers, hears } = await openPurse();
  await sum("7");
  const typed = gp();
  await sum("5");
  await answers(5);
  expect([typed, now().money.gp, gp()]).toEqual(["7", 5, "5"]);
  await sum("4");
  await hears(c => { c.money.gp += 50; });
  await sum("6");
  expect(gp()).toBe("6");
  await answers(5);
  expect([now().money.gp, gp()]).toEqual([56, "56"]);
});

it("a refused sum gives way to the one of the table, and a later one does not count on it", async () => {
  const { sum, begin, finish, gp, answers } = await openPurse("Нет", "Нет", undefined, "Нет", undefined);
  await sum("7");
  expect(gp()).toBe("7");
  await answers();
  expect([now().money.gp, gp()]).toEqual([10, "10"]);
  // Sent before the refusal.
  await sum("7");
  await sum("5");
  await answers(5);
  expect([now().money.gp, gp()]).toEqual([5, "5"]);
  // Still being typed when the refusal comes.
  await sum("9");
  await begin("3");
  await answers();
  expect([now().money.gp, gp()]).toEqual([5, "3"]);
  await finish();
  await answers(5);
  expect([now().money.gp, gp()]).toEqual([3, "3"]);
});

it("the typed sum waits for the answer while another tab is open, and leaving the table does not take it home", async () => {
  const { commit, sum, gp, turn, answers } = await openPurse(undefined, "Герой ушёл");
  await sum("7");
  await turn(false);
  await turn(true);
  expect(gp()).toBe("7");
  await sum("5");
  await answers();
  expect([now().money.gp, gp()]).toEqual([7, "5"]);
  await sum("4");
  useStore.setState({ seated: null });
  await answers(5);
  expect([commit.mock.calls.length, now().money.gp]).toEqual([2, 7]);
});

it("a window that stays after its change can send the next one", async () => {
  const { commit, press, type } = await open(({ c }) => <LoreTab c={c}/>);
  for (const [open, name] of [["+ Своя", "Травник"], ["Изменить свою", "Знахарь"]]) {
    await press(open);
    await type("Например, Картограф", name);
    await press("Сохранить");
    expect(now().customBackground?.name).toBe(name);
  }
  expect(commit).toHaveBeenCalledTimes(2);
});

it("a thing of one's own goes to the table although the phone's storage is full, and at home it stays in the form", async () => {
  const { commit, type } = await open(({ c }) => <ItemEditor c={c} onClose={() => {}}/>);
  const { act } = await import("react");
  const submit = () => act(async () => { send("submit", walk(page).find(e => e.nodeName === "FORM")!); });
  await type("Медальон бабушки", "Свисток");
  // Set after the hero is seated: a write that succeeds would clear the mark.
  useStore.setState({ storageError: "Хранилище заполнено" });
  await submit();
  expect([commit.mock.calls.length, page.textContent.includes("на устройстве")]).toEqual([1, false]);
  expect(now().inventory.map(i => i.custom?.name)).toEqual(["Медальон", "Свисток"]);
  await act(async () => { useStore.setState({ seated: null }); });
  await act(async () => { useStore.setState({ storageError: "Хранилище заполнено" }); });
  await submit();
  expect([commit.mock.calls.length, now().inventory.length, page.textContent.includes("на устройстве")]).toEqual([1, 2, true]);
});

it("a thing looked for in the wrong half of the catalogue is found by a touch", async () => {
  const { press, type } = await open(({ c }) => <ItemCatalog c={c} onClose={() => {}} onSaved={() => {}}/>);
  await type("Поиск в каталоге", "Зелье лечения");
  expect(page.textContent).toContain("Ничего не найдено");
  await press("Магические · ");
  expect(field("Сразу добавить «Зелье лечения»")).toBeTruthy();
  await type("Поиск в каталоге", "Абак");
  await press("Снаряжение · ");
  expect(field("Сразу добавить «Абак»")).toBeTruthy();
  await type("Поиск в каталоге", "Такого нигде нет");
  expect(page.textContent).not.toMatch(/(Магические|Снаряжение) · /);
});

it("a magic thing of the catalogue is one the table takes, and a refused one is not called added", async () => {
  let why: string | undefined;
  const { press } = await open(({ c }) => <ItemCatalog c={c} onClose={() => {}} onSaved={() => {}}/>, () => why);
  await press("Магические");
  const { act } = await import("react");
  const add = () => act(async () => { send("click", field("Сразу добавить «Зелье лечения»")); });
  await add();
  expect(page.textContent).toContain("Добавлено · Зелье лечения");
  expect(sharedPossessions(now()).inventory.map(i => i.magicId)).toEqual([null, "potion-of-healing-common"]);
  why = "Нет связи";
  await press("Снаряжение");
  await act(async () => { send("click", field("Сразу добавить «Абак»")); });
  expect(page.textContent).not.toContain("Добавлено");
});
