import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { answer, installPage, send, walk } from "../../../tools/snapshot/dom";
import { blankCharacter, type Character } from "../../rules/character";
import { derive } from "../../rules/derive";
import { matchesSet, preparedNow, type SpellSet } from "../../rules/spellSets";
import { useStore } from "../../state/store";
import { tableRestPlan } from "../../rules/rest";
import { RestDialog } from "../Rest";
import { keepRestDraft, TableRest } from "../TableRest";
import { MagicTab, SpellBrowser } from "./MagicTab";

const cleric = (id: string) => ({ classId: "cleric", id, prepared: true });
const set = (id: string, name: string, spells: string[], classId = "cleric"): SpellSet => ({ id, classId, name, spells });
function hero(): Character {
  const c = blankCharacter();
  Object.assign(c, { id: "norin", name: "Норин", created: true, classes: [{ classId: "cleric", subclassId: "life", level: 5, hpRolls: [] }] });
  c.base = { ...c.base, wis: 13 }; // Человек добавляет единицу: мест 2 + 5.
  c.hp.current = 30;
  c.spells = ["sacred-flame", "light", "guidance", "thaumaturgy", "bane", "aid"].map(cleric);
  return c;
}
const now = () => useStore.getState().chars.norin;
const ready = (c = now(), classId = "cleric") => preparedNow(c, derive(c).casting.find(k => k.classId === classId)!);

// The page stays for the whole file: React keeps some of its work for later.
installPage();
type Element = ReturnType<typeof walk>[number];
const page = document.body as unknown as Parameters<typeof walk>[0];
let close = () => {};
async function open(view: (c: Character) => React.ReactNode, c: Character) {
  useStore.setState({ chars: { [c.id]: c }, currentId: c.id });
  const [{ act }, { createRoot }] = await Promise.all([import("react"), import("react-dom/client")]);
  const box = document.createElement("div");
  document.body.appendChild(box);
  const root = createRoot(box);
  const Page = () => view(useStore(s => s.chars[c.id]));
  act(() => root.render(<Page/>));
  close = () => act(() => root.unmount());
  // An icon is a glyph here, the words of a button begin after it.
  const name = (e: Element) => e.getAttribute("aria-label") ?? (e.textContent ?? "").replace(/^[^А-Яа-яЁё]+/, "");
  const buttons = (word: string) => walk(page).filter(e => e.nodeName === "BUTTON" && name(e).startsWith(word));
  return {
    buttons, text: () => page.textContent ?? "",
    press: (word: string) => {
      const button = buttons(word).at(-1);
      if (!button || button.getAttribute("disabled") !== null) throw Error("Нажать нельзя: " + word);
      act(() => send("click", button));
    },
    type: (field: string, value: string) => act(() => answer(walk(page).find(e => e.nodeName === "INPUT" && name(e) === field)!, value)),
  };
}
beforeEach(() => { vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true); });
afterEach(() => { close(); close = () => {}; vi.unstubAllGlobals(); });

describe("sets on the magic tab", () => {
  const tab = (c: Character) => <MagicTab c={c} sheet={derive(c)}/>;

  it("keeps today's preparation as a set with one tap, then renames, copies and deletes it", async () => {
    const { press, type, buttons, text } = await open(tab, hero()), spells = now().spells;
    press("Сохранить подготовку как набор");
    expect(now().spellSets).toEqual([{ id: expect.any(String), classId: "cleric", name: "Новый набор", spells: ["bane", "aid"] }]);
    type("Название набора", "Лечение");
    type("Для чего", "Поднимать своих");
    press("Сохранить · 2 из 7");
    expect(now().spellSets).toMatchObject([{ name: "Лечение", goal: "Поднимать своих" }]);
    press("Открыть набор. Лечение");
    press("Копия");
    expect(now().spellSets!.map(s => s.name)).toEqual(["Лечение", "Лечение 2"]);
    press("Открыть набор. Лечение 2");
    press("Удалить");
    expect(now().spellSets).toHaveLength(2);
    press("Точно удалить");
    expect(now().spellSets).toHaveLength(1);
    expect(buttons("Открыть набор.")).toHaveLength(1);
    expect(text()).toContain("Поднимать своих");
    expect(now().spells).toEqual(spells);
  });

  it("changes the list without the preparation, and keeps in it what is not available now", async () => {
    const c = hero();
    c.spellSets = [set("boss", "Против босса", ["bane", "flame-strike", "нет-в-книгах", "bless"])];
    const { press, text } = await open(tab, c);
    press("Открыть набор.");
    expect(text()).toContain("Небесный огонь");
    expect(text()).toContain("нет-в-книгах");
    press("Убрать из набора. нет-в-книгах");
    press("Выбрать: Духовные стражи");
    press("Сохранить · 2 из 7");
    expect(now().spellSets![0].spells).toEqual(["bane", "spirit-guardians", "flame-strike", "bless"]);
    expect(ready()).toEqual(["bane", "aid"]);
  });
});

describe("sets during a long rest", () => {
  const rest = (c: Character) => <RestDialog c={c} sheet={derive(c)} kind="long" prepare onClose={() => {}}/>;
  const many = ["bane", "command", "aid", "guiding-bolt", "inflict-wounds", "hold-person", "healing-word", "sanctuary"];

  it("puts a set in, names what is left out, and lets the player change it by hand", async () => {
    const c = hero();
    c.spellSets = [set("all", "Всё сразу", [...many, "bless", "fireball"]), set("talk", "Разговоры", ["command", "zone-of-truth"])];
    const { press, text } = await open(rest, c);
    press("Подготовить набор. Всё сразу");
    expect(text()).toContain("Подготовлено 7/7");
    expect(text()).toContain("Не хватило мест: Убежище.");
    expect(text()).toContain("Сейчас недоступно: Огненный шар.");
    press("Подготовить набор. Разговоры");
    expect(text()).not.toContain("Не хватило мест");
    press("Подготовка · Духовные стражи");
    press("Завершить отдых и подготовить");
    expect(ready().sort()).toEqual(["command", "spirit-guardians", "zone-of-truth"]);
    expect(now().spellSets).toEqual(c.spellSets);
  });

  it("goes on with the rest after a set has been changed in the middle of it", async () => {
    const c = hero();
    c.spellSets = [set("talk", "Разговоры", ["command", "zone-of-truth"])];
    const { press, text } = await open(rest, c);
    press("Подготовить набор.");
    press("Сохранить выбранное как набор");
    press("Сохранить · 2 из 7");
    expect(now().spellSets).toHaveLength(2);
    expect(text()).not.toContain("Изменились условия отдыха");
    press("Завершить отдых и подготовить");
    expect(ready()).toEqual(["command", "zone-of-truth"]);
  });

  it("keeps the sets of two classes apart, and a wizard takes only from the book", async () => {
    const c = hero();
    c.classes.push({ classId: "wizard", subclassId: null, level: 1, hpRolls: [] });
    c.spells.push({ classId: "wizard", id: "shield", prepared: true }, { classId: "wizard", id: "sleep", prepared: false });
    c.spellSets = [set("a", "Жрец", ["command"]), set("b", "Волшебник", ["sleep", "magic-missile"], "wizard")];
    const { press, buttons, text } = await open(rest, c);
    expect(buttons("Подготовить набор.")).toHaveLength(1);
    press("Подготовить набор. Жрец");
    press("Волшебник");
    press("Подготовить набор. Волшебник");
    expect(text()).toContain("Сейчас недоступно: Волшебная стрела.");
    press("Завершить отдых и подготовить");
    expect([ready(), ready(now(), "wizard")]).toEqual([["command"], ["sleep"]]);
  });

  it("offers the same sets at the table", async () => {
    const c = hero(), onResult = vi.fn<Parameters<typeof TableRest>[0]["onResult"]>();
    c.spellSets = [set("talk", "Разговоры", ["command", "zone-of-truth"])];
    keepRestDraft({ rest: "r", plan: { ...tableRestPlan(c, derive(c), "long"), prepare: c.spells }, done: false });
    const { press } = await open(c => <TableRest c={c} sheet={derive(c)} kind="long" rest="r" dice={[]} done={false} stale={false} disabled={false} onDie={() => {}} onResult={onResult}/>, c);
    press("Подготовить набор.");
    press("Готово");
    const { hero: after } = onResult.mock.lastCall![0];
    expect(matchesSet(after, derive(after).casting[0], c.spellSets[0])).toBe(true);
    // Until the rest is over for everybody the sheet has yesterday's spells.
    expect(ready()).toEqual(["bane", "aid"]);
  });
});

describe("spells of a new level", () => {
  const bard = (level: number, spells: string[]) => Object.assign(blankCharacter(), { id: "norin", name: "Норин", created: true,
    classes: [{ classId: "bard", subclassId: null, level, hpRolls: [] }], spells: spells.map(id => ({ classId: "bard", id, prepared: true })) }) as Character;
  const old = ["mage-hand", "light", "shield", "healing-word", "sleep", "bane", "heroism", "identify"];
  const step = (before: Character) => (c: Character) => <SpellBrowser c={c} before={before} caster={derive(c).casting[0]} onClose={() => {}} onDone={() => {}}/>;

  it("says why «К итогам» is off when every place is taken", async () => {
    const before = bard(3, old), { text, buttons } = await open(step(before), bard(4, [...old, "message", "silent-image"]));
    expect(buttons("К итогам")[0].getAttribute("disabled")).not.toBeNull();
    expect(text()).toContain("Щит: вне списка или уровня класса.");
  });
  it("leaves it to the counters while there is something to take", async () => {
    const before = bard(3, old), { text } = await open(step(before), bard(4, old));
    expect(text()).not.toContain("вне списка");
  });
});
