import { OverWindows, useModal } from "@garizs/dnd-ui/Sheet";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { answer, installPage, isDialog, send, walk } from "../../tools/snapshot/dom";
import App from "../App";
import { blankCharacter, type Character } from "../rules/character";
import { derive } from "../rules/derive";
import { seatHero, useStore } from "../state/store";
import { TableProvider, type TableBridge } from "../table/bridge";
import { enter, offers, play, use } from "../test/play";
import { ownCards, useOwnCard } from "../rules/ownCards";
import { dice } from "../rules/dice";
import { LevelUp } from "./LevelUp";
import { rollDamage } from "./roll";
import { SeatFileCard } from "./PortableHero";

const lev: Character = { ...blankCharacter(), id: "hero-1", name: "Лев", created: true, classes: [{ classId: "wizard", subclassId: null, level: 5, hpRolls: [] }],
  inventory: [{ uid: "rope", baseId: null, magicId: null, custom: { name: "Медальон", desc: "", weight: 0 }, qty: 1, equipped: false, attuned: false }] };

installPage();
Object.assign(window, { scrollTo: vi.fn(), scrollY: 0 });
const page = document.body as unknown as Parameters<typeof walk>[0];
let close = () => {};
/** The texts of the windows on the screen, the lowest first. */
const windows = () => walk(page).filter(e => isDialog(e) && (e as unknown as HTMLDialogElement).open).map(e => e.textContent);
const hidden = (e: ReturnType<typeof walk>[0]): boolean => !!e.closest("[hidden]") || isDialog(e) && !(e as unknown as HTMLDialogElement).open || !!e.parentElement && hidden(e.parentElement);
const seen = () => walk(page).filter(e => !hidden(e));
const button = (word: string) => seen().filter(e => e.nodeName === "BUTTON" && [e.getAttribute("aria-label"), e.textContent].some(text => text?.includes(word))).at(-1)!;
const field = (name: string) => walk(page).filter(e => e.getAttribute("placeholder")?.startsWith(name)).at(-1) as unknown as HTMLTextAreaElement;

/** A window that is not of the sheet's stack and opens itself. */
function Own() {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => { const el = ref.current!; el.showModal(); return () => el.close(); }, []);
  return <dialog ref={ref}>Бросок</dialog>;
}

/** A sheet of the table. frame: what the table says of the fight, and whether a stranger's window is beside the sheet. */
async function sit(hero = lev, first: Partial<TableBridge> = {}) {
  const [{ act }, { createRoot }] = await Promise.all([import("react"), import("react-dom/client")]);
  const Battle = ({ open }: { open?(page: "sheet" | "items"): void }) => <main><button onClick={() => open?.("sheet")}>К герою</button><button onClick={() => open?.("items")}>Сумка</button></main>;
  const at = { seated: true, status: "connected", Battle, commit: async () => undefined, texts: { state: "saved", past: async () => [] } } as unknown as TableBridge;
  const box = document.createElement("div");
  document.body.appendChild(box);
  const root = createRoot(box);
  const frame = (more: Partial<TableBridge> = {}, { roll = false, beside }: { roll?: boolean; beside?: ReactNode } = {}) =>
    act(async () => root.render(<><TableProvider value={{ ...at, ...more }}><App/>{beside}</TableProvider>{roll && <Own/>}</>));
  seatHero(hero);
  await frame(first);
  close = () => act(() => root.unmount());
  return { frame, press: (word: string) => act(async () => send("click", button(word))), type: (name: string, text: string) => act(async () => answer(field(name) as never, text)) };
}
const map = () => seen().some(e => e.nodeName === "MAIN");
const fight = { called: true, fighting: true };

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  useStore.setState({ chars: {}, currentId: "hero-1", seated: null, refusal: null, notice: null });
});
afterEach(() => { close(); vi.unstubAllGlobals(); });

/* The owner, В-45: in a fight the player has the screen of the fight, always. */
it("the call to a fight takes the screen from an open thing, and afterwards it is there with what has been written", async () => {
  const { frame, press, type } = await sit();
  await press("Вещи");
  await press("Медальон");
  await type("Где нашли", "Отдать сестре");
  const before = windows();
  expect(before.length).toBeGreaterThan(0);
  await frame({ called: true });
  expect([windows(), map()]).toEqual([[], true]);
  await frame(fight);
  await frame({ called: true });
  expect([windows(), map()]).toEqual([[], true]);
  await frame();
  expect([windows(), field("Где нашли").value, map()]).toEqual([before, "Отдать сестре", false]);
});

it("a stranger's window that is open when the fight ends does not keep the former page away for good", async () => {
  const { frame, press } = await sit();
  await press("Вещи");
  await press("Медальон");
  const thing = windows();
  await frame(fight);
  await press("К герою");
  await frame(fight, { roll: true });
  await frame({}, { roll: true });
  expect(windows()).toEqual(["Бросок"]);
  await frame();
  expect(windows()).toEqual(thing);
});

it("a phone opened in a fight with a question of the table already on the screen has one map, not two", async () => {
  const asked = document.createElement("dialog");
  document.body.appendChild(asked);
  asked.showModal();
  await sit(lev, fight);
  expect([map(), walk(page).filter(e => e.nodeName === "MAIN").length]).toEqual([true, 1]);
  asked.remove();
});

it("новый сбор, пока висит слово «Победа», забирает экран из листа", async () => {
  const { frame, press } = await sit();
  await frame(fight);
  await press("К герою");
  await press("Вещи");
  await frame({ called: true }); // слово об исходе
  expect(map()).toBe(false);
  await frame({ called: true, gathering: true }); // мастер позвал снова
  expect(map()).toBe(true);
});

it("новый сбор под словом убирает открытую карточку вещи, и после боя она на месте", async () => {
  const { frame, press } = await sit();
  await frame(fight);
  await press("К герою");
  await frame({ called: true });
  await press("Вещи");
  await press("Медальон");
  const thing = windows();
  expect([thing.length, map()]).toEqual([1, false]);
  await frame({ called: true, gathering: true });
  expect([windows(), map()]).toEqual([[], true]);
  await frame();
  expect(windows()).toEqual(thing);
});

it("новый сбор под словом возвращает на карту и того, кто ушёл в лист прямо на вкладке боя", async () => {
  const { frame, press } = await sit();
  await frame(fight);
  await frame({ called: true });
  await press("К герою");
  expect(map()).toBe(false);
  await frame({ called: true, gathering: true });
  expect(map()).toBe(true);
});

it("сбор, о котором телефон узнал сразу после ходов прежнего боя, тоже забирает экран", async () => {
  const { frame, press } = await sit();
  await frame(fight);
  await press("К герою");
  await press("Вещи");
  await frame({ called: true, gathering: true });
  expect(map()).toBe(true);
});

it("the first turn takes the screen again from a player who has gone back to the sheet", async () => {
  const { frame, press } = await sit();
  await frame({ called: true });
  await press("К герою");
  await press("Вещи");
  await press("Медальон");
  const thing = windows();
  expect([thing.length, map()]).toEqual([1, false]);
  await frame(fight);
  expect([windows(), map()]).toEqual([[], true]);
  await frame({ called: true });
  await frame();
  expect(windows()).toEqual(thing);
});

it("in the fight the sheet opens anew, and what is open in it when the fight ends is not taken away", async () => {
  const { frame, press } = await sit();
  await press("Вещи");
  await press("Медальон");
  const thing = windows();
  await frame(fight);
  await press("К герою");
  // The tab he has been on, not the first one.
  expect(button("Медальон")).toBeDefined();
  await press("Меню");
  const menu = windows();
  expect([menu.length, menu[0]]).toEqual([1, expect.stringContaining("Редактировать")]);
  await frame();
  expect(windows()).toEqual(menu);
  await press("Закрыть");
  expect(windows()).toEqual(thing);
});

it("the editor waits with its draft and its window, and the menu brings it back in the fight itself", async () => {
  const { frame, press } = await sit();
  const editor = () => seen().some(e => e.getAttribute("class")?.includes("hero-editor"));
  await press("Меню");
  await press("Редактировать");
  expect(editor()).toBe(true);
  await frame(fight);
  expect([editor(), map()]).toEqual([false, true]);
  await press("К герою");
  await press("Меню");
  await press("Редактировать");
  expect([editor(), windows()]).toEqual([true, []]);
  await frame();
  expect(editor()).toBe(true);
});

it("nothing open: the player stays on the map after the fight, as before", async () => {
  const { frame } = await sit();
  await frame(fight);
  await frame();
  expect([map(), walk(page).filter(e => e.getAttribute("class") === "hero-page").length]).toEqual([true, 1]);
});

/* The GM has removed the hero or closed the place. The words of the table stand above the sheet, so nothing may lie over them. */
it.each([["between fights", {}], ["in a fight", fight]])("a place closed %s takes the map and the battle panel away", async (_, now) => {
  const { frame, press } = await sit(), told = { Invitation: () => <p>Мастер закрыл это место</p> };
  const board = () => walk(page).some(e => /combat-(battle|board)/.test(e.getAttribute("class") ?? ""));
  await frame({ ...told, ...now });
  if (!map()) await press("Бой");
  expect([map(), board()]).toEqual([true, true]);
  await frame({ ...told, Battle: undefined, ended: true });
  expect([map(), board(), page.textContent.includes("Мастер закрыл это место")]).toEqual([false, false, true]);
  // The tab of the fight has no empty field either.
  await press("Бой");
  expect([board(), page.textContent.includes("Поле")]).toEqual([false, false]);
});

/* В-45: whatever the player presses in a fight, the way leads to the one screen of the fight or to the sheet. */
it("no road of the sheet leads to the former screen of the fight", async () => {
  const fighter: Character = { ...lev, classes: [{ classId: "fighter", subclassId: null, level: 5, hpRolls: [] }] };
  const { frame, press } = await sit(fighter);
  /** Everything the former panel consisted of. */
  const former = () => seen().filter(e => e.getAttribute("data-panel") !== null || e.getAttribute("data-testid")?.startsWith("hud-") || /combat-(dock|panel|attacks|abilities|spells)|battle-hud/.test(`${e.getAttribute("class")} ${e.id}`)).length;
  const at = () => [map(), former()];
  const everyStage = [{ called: true }, fight, { ...fight, status: "attention" }, { ...fight, status: "paused" }] as Partial<TableBridge>[];
  for (const stage of everyStage) {
    await frame();
    await frame(stage);
    expect(at()).toEqual([true, 0]);
    // Портрет героя на карте.
    await press("К герою");
    expect(at()).toEqual([false, 0]);
    // Вкладка «Бой».
    await press("Бой");
    expect(at()).toEqual([true, 0]);
    // Карточка умения.
    await press("К герою");
    await press("Умения");
    await press("Второе дыхание");
    await press("К бою");
    expect([...at(), windows()]).toEqual([true, 0, []]);
    // Каждая вкладка листа.
    await press("К герою");
    for (const tab of ["Лист", "Вещи", "Умения", "Лор", "Заметки"]) {
      await press(tab);
      expect(at()).toEqual([false, 0]);
    }
    await press("Бой");
    expect(at()).toEqual([true, 0]);
  }
  // Карты нет: стол закрыл место или связь ещё не дала вид.
  await frame({ ...fight, Battle: undefined });
  expect(at()).toEqual([false, 0]);
  await frame(fight);
  // Перезагрузка и второй телефон открывают героя заново посреди боя.
  close();
  const again = await sit(fighter, fight);
  expect(at()).toEqual([true, 0]);
  // Между боями «Хиты и отметки» открываются в листе, без карты.
  await again.frame();
  await again.press("К герою");
  expect(at()).toEqual([false, 0]);
});

/* В-45, В-46: the card of the sheet leads to the one map of the table and waits there for the player. */
const aim = (no: number, state: "on" | "back" | "done"): Partial<TableBridge> => ({ aiming: { no, state } });
it.each([["в бою", fight], ["между боями", {}]])("прицел из карточки %s открывает карту, крестик возвращает в ту же карточку", async (_, now) => {
  const { frame, press, type } = await sit();
  await frame(now);
  if (map()) await press("К герою");
  await press("Вещи");
  await press("Медальон");
  await type("Где нашли", "Отдать сестре");
  const card = windows();
  await frame({ ...now, ...aim(1, "on") });
  expect([windows(), map(), walk(page).filter(e => e.nodeName === "MAIN").length]).toEqual([[], true, 1]);
  await frame({ ...now, ...aim(1, "back") });
  expect([windows(), field("Где нашли").value, map()]).toEqual([card, "Отдать сестре", false]);
  // The same card aims again.
  await frame({ ...now, ...aim(2, "on") });
  expect([windows(), map()]).toEqual([[], true]);
  await frame({ ...now, ...aim(2, "back") });
  expect(windows()).toEqual(card);
});

it("что сделано на карте, назад в карточку не ведёт: игрок остаётся на карте", async () => {
  const { frame, press } = await sit();
  await frame(fight);
  await press("К герою");
  await press("Вещи");
  await press("Медальон");
  await frame({ ...fight, ...aim(1, "on") });
  await frame({ ...fight, ...aim(1, "done") });
  expect([windows(), map()]).toEqual([[], true]);
  await press("К герою");
  expect([windows(), map()]).toEqual([[], false]);
  await frame(aim(1, "done"));
  expect(windows()).toEqual([]);
});

it("бой, начавшийся посреди прицела, оставляет карту, а карточка ждёт его конца", async () => {
  const { frame, press } = await sit();
  await press("Вещи");
  await press("Медальон");
  const card = windows();
  await frame(aim(1, "on"));
  await frame({ ...fight, ...aim(1, "on") });
  await frame({ ...fight, ...aim(1, "done") });
  expect([windows(), map()]).toEqual([[], true]);
  await frame({ called: true, ...aim(1, "done") });
  await frame(aim(1, "done"));
  expect(windows()).toEqual(card);
});

it("путь из прицела в лист ведёт в ту же карточку, а не в лист заново", async () => {
  const { frame, press } = await sit(), back = vi.fn();
  await press("Вещи");
  await press("Медальон");
  await frame({ aiming: { no: 1, state: "on", back } });
  await press("К герою");
  expect([back.mock.calls.length, map()]).toEqual([1, true]);
});

/* PHB 85. Кара после попадания доступна только по событию. */
it.each([["в бою", fight], ["между боями", {}]] as const)("кара и наложение рук %s ведут на карту", async (_, now) => {
  const paladin = { ...lev, classes: [{ classId: "paladin", subclassId: null, level: 5, hpRolls: [] }], hp: { ...lev.hp, current: 20 } };
  const { frame, press } = await sit(paladin);
  const road = now === fight ? "К бою" : "К карте";
  const send = vi.fn();
  await frame({ ...now, outside: { cards: [], use: send } });
  if (map()) await press("К герою");
  await press("Умения");
  await press("Наложение рук");
  expect(button(road)).toBeTruthy();
  await press("Закрыть");
  await press("Божественная кара");
  expect(seen().filter(e => e.getAttribute("data-testid") === "tile-use")).toHaveLength(0);
  await press(road);
  expect([windows(), map(), send.mock.calls]).toEqual([[], true, []]);
  expect(enter(paladin)).toBe(true);
  const list = offers(paladin);
  expect(list.some(x => x.art === "lay-on-hands")).toBe(true);
  expect(list.some(x => x.art === "divine-smite")).toBe(false);
});

it("PHB 79. Спокойствие разума недоступно без испуга или очарования", () => {
  const c = { ...lev, classes: [{ classId: "monk", subclassId: null, level: 7, hpRolls: [] }], hp: { ...lev.hp, current: 20 } };
  expect(enter(c)).toBe(true);
  const available = () => offers(c).find(e => e.art === "stillness-of-mind" && !e.reason);
  expect(available()).toBeUndefined();
  expect(play(c, { type: "manual", actor: "self", change: { op: "apply", ref: "effect:frightened" } }).done).toBe(true);
  expect(c.conditions).toContain("frightened");
  expect(use(c, available()!).done).toBe(true);
  expect(c.conditions).not.toContain("frightened");
  expect(available()).toBeUndefined();
});

/* В-45: a question of the table that holds the fight is seen at once, whatever is open, and the answer leads back. */
const level = <LevelUp c={lev} before={derive(lev)} commit={async () => undefined} onClose={() => {}} />;
const fileCard = <SeatFileCard hero={{ ...lev, name: "Из файла" }} seat={{ names: [], take: async () => undefined }} onClose={() => {}} onDone={() => {}} />;
type Sat = Awaited<ReturnType<typeof sit>>;
const doors: [string, (sat: Sat) => Promise<void>, { beside?: ReactNode; roll?: boolean }?][] = [
  ["карточка заклинания", async ({ press }) => { await press("Магия"); await press("Огненный снаряд"); }],
  ["вещь с заметкой", async ({ press, type }) => { await press("Вещи"); await press("Медальон"); await type("Где нашли", "Отдать сестре"); }],
  ["редактор", async ({ press }) => { await press("Меню"); await press("Редактировать"); }],
  ["повышение уровня", async () => {}, { beside: level }],
  ["окно файла", async () => {}, { beside: fileCard }],
  ["окно броска", async ({ press }) => { await press("Умения"); }, { roll: true }],
  ["страница листа без окон", async ({ press }) => { await press("Лор"); }],
];
const wizard: Character = { ...lev, spells: [{ id: "fire-bolt", classId: "wizard", prepared: true }] };
/** What the player sees: the windows, else the page. */
const face = () => [windows(), seen().filter(e => ["BUTTON", "H1", "H2", "TEXTAREA"].includes(e.nodeName)).map(e => e.textContent)];
it.each(doors.flatMap(([what, open, more]) => [["в бою", fight], ["между боями", {}]].map(([when, now]) => [what, when, now, open, more] as const)))("вопрос стола поверх всего: %s, %s", async (what, _, now, open, more = {}) => {
  const sat = await sit(wizard, now as Partial<TableBridge>), { frame, press } = sat, at = now as Partial<TableBridge>;
  if (map()) await press("К герою");
  await open(sat);
  await frame(at, more);
  const before = face(), note = field("Где нашли")?.value;
  expect(before[0].length).toBe(/редактор|страница/.test(what) ? 0 : 1);
  await frame({ ...at, asked: 1 }, more);
  expect([windows(), map(), walk(page).filter(e => e.nodeName === "MAIN").length]).toEqual([[], true, 1]);
  // The next question in a row, and a lost connection between them: still one way there.
  await frame({ ...at, asked: 2 }, more);
  await frame({ ...at, status: "offline", asked: 2 }, more);
  expect([windows(), map()]).toEqual([[], true]);
  await frame(at, more);
  expect([face(), map(), walk(page).filter(e => e.getAttribute("class") === "hero-page").length]).toEqual([before, false, 1]);
  expect(field("Где нашли")?.value).toBe(note);
});

it("игрок ушёл от вопроса обратно в ту же карточку: его не дёргают, пока он не тронул метку", async () => {
  const { frame, press } = await sit();
  await frame(fight);
  await press("К герою");
  await press("Вещи");
  await press("Медальон");
  const card = windows(), leftMap = vi.fn();
  await frame({ ...fight, asked: 1, leftMap });
  expect(leftMap).not.toHaveBeenCalled();
  await press("К герою");
  expect([windows(), map()]).toEqual([card, false]);
  // Стол узнаёт, что игрок ушёл сам.
  expect(leftMap).toHaveBeenCalledOnce();
  await frame({ ...fight, asked: 1 });
  expect([windows(), map()]).toEqual([card, false]);
  // The sign.
  await frame({ ...fight, asked: 2 });
  expect([windows(), map()]).toEqual([[], true]);
  await frame(fight);
  expect([windows(), map()]).toEqual([card, false]);
});

/* Г12: the player who has chosen his things himself stays there, when the question is over too. */
it("после ответа ушёл с карты в «Вещи»: его не выдёргивают, и на следующий вопрос он возвращается в них же", async () => {
  const { frame, press } = await sit();
  await frame(fight);
  await press("К герою");
  await press("Лор");
  await frame({ ...fight, asked: 1 });
  await press("Сумка");
  expect(button("Медальон")).toBeTruthy();
  await frame(fight);
  expect(button("Медальон")).toBeTruthy();
  await frame({ ...fight, asked: 2 });
  expect(map()).toBe(true);
  await frame(fight);
  expect([!!button("Медальон"), map()]).toEqual([true, false]);
});

it("«Вещи» с карты не теряют открытую карточку: вещи открываются после неё", async () => {
  const { frame, press } = await sit(wizard);
  await frame(fight);
  await press("К герою");
  await press("Магия");
  await press("Огненный снаряд");
  const card = windows();
  await frame({ ...fight, asked: 1 });
  await press("Сумка");
  expect(windows()).toEqual(card);
  await press("Закрыть");
  expect([windows(), !!button("Медальон"), map()]).toEqual([[], true, false]);
  await frame(fight);
  expect([windows(), !!button("Медальон")]).toEqual([[], true]);
});

it("«Вещи» с карты оставляют черновик редактора, за ним открыты вещи", async () => {
  const { frame, press } = await sit();
  await frame(fight);
  await press("К герою");
  await press("Меню");
  await press("Редактировать");
  const editor = face();
  await frame({ ...fight, asked: 1 });
  await press("Сумка");
  await frame(fight);
  expect(face()).toEqual(editor);
  await press("Отмена");
  expect([!!button("Медальон"), map()]).toEqual([true, false]);
});

it("вопрос не мешает тому, кто уже на карте, и не прячет своё окно костей", async () => {
  const { frame } = await sit();
  await frame(fight);
  const dice = document.createElement("dialog");
  dice.setAttribute("class", "play-screen ui-dice-screen");
  document.body.appendChild(dice);
  dice.showModal();
  await frame({ ...fight, asked: 1 });
  expect([dice.open, map()]).toEqual([true, true]);
  dice.remove();
  await frame(fight);
  expect([map(), walk(page).filter(e => e.getAttribute("class") === "hero-page").length]).toEqual([true, 1]);
});

it("окно поверх карты уступает вопросу и возвращается на карту", async () => {
  const { frame } = await sit();
  await frame(fight);
  await frame({});
  await frame({}, { beside: level });
  const over = windows();
  expect([over.length, map()]).toEqual([1, true]);
  await frame({ asked: 1 }, { beside: level });
  expect([windows(), map()]).toEqual([[], true]);
  await frame({}, { beside: level });
  expect([windows(), map()]).toEqual([over, true]);
});

it("страницу обновили с вопросом: сразу карта, а после ответа окон нет", async () => {
  await sit(lev, { asked: 1 });
  expect([windows(), map()]).toEqual([[], true]);
});

it("бой начался или кончился, пока ждал вопрос: карточка возвращается после слова об исходе", async () => {
  const { frame, press } = await sit();
  await press("Вещи");
  await press("Медальон");
  const card = windows();
  await frame({ asked: 1 });
  await frame({ ...fight, asked: 1 });
  await frame(fight);
  expect([windows(), map()]).toEqual([[], true]);
  await frame({ called: true });
  expect([windows(), map()]).toEqual([[], true]);
  await frame();
  expect(windows()).toEqual(card);
});

/* PHB 2014 p. 92, Primeval Awareness: a minute per the level of the slot, so the player says which one goes. */
const ranger = (more: Partial<Character> = {}): Character => ({ ...lev,
  classes: [{ classId: "ranger", subclassId: null, level: 10, hpRolls: [] }],
  choices: { "optional:ranger": ["deft-explorer"] }, hp: { ...lev.hp, current: 20 }, ...more });

it("PHB 92. Между боями выбирают круг по живой цене, отсутствие связи закрывает запись", async () => {
  const c = ranger({ choices: {}, slotsUsed: [1,0,0,0,0,0,0,0,0] });
  const useCard = vi.fn(), commit = vi.fn(async () => undefined);
  const cards = ownCards(c, derive(c)).filter(k => k.art === "primeval-awareness");
  const outside = { cards, use: useCard };
  expect(cards.map(k => k.costs.find(p => p.kind === "slot")?.level)).toEqual([1,2,3]);
  const { frame, press } = await sit(c, { outside, commit });
  await press("К герою");
  await press("Умения");
  await press("ервозданная осведомлённость");
  await frame({ outside, commit, stopped: "Нет связи" });
  expect(button("Ячейка 3").hasAttribute("disabled")).toBe(true);
  expect(windows().at(-1)).toContain("Нет связи");
  await frame({ outside, commit, stopped: "" });
  expect(button("Ячейка 3").hasAttribute("disabled")).toBe(true);
  await frame({ outside, commit });
  await press("Ячейка 3");
  await press("Ячейка 3");
  expect(useCard.mock.calls).toEqual([[cards[2].id, expect.any(Function)]]);
  expect(commit).not.toHaveBeenCalled();
  expect(c.slotsUsed.slice(0, 3)).toEqual([1,0,0]);
  expect(useOwnCard(c, cards[2])).toBeUndefined();
  expect(c.slotsUsed.slice(0, 3)).toEqual([1,0,1]);
});

it.each([
  ["Магическое восстановление", "wizard", "evocation", 5],
  ["Естественное восстановление", "druid", "land", 5],
  ["Благословение кузницы", "cleric", "forge", 1],
] as const)("«%s» применяют на отдыхе", async (label, classId, subclassId, level) => {
  const send = vi.fn();
  const { frame, press } = await sit({ ...lev, classes: [{ classId, level, subclassId, hpRolls: [] }] },
    { outside: { cards: [], use: send }, Rest: () => null });
  await press("К герою");
  await press("Умения");
  await press(label);
  expect(button("К отдыху")).toBeTruthy();
  await frame({ ...fight, outside: { cards: [], use: send } });
  expect(button("К отдыху")).toBeUndefined();
  expect(send).not.toHaveBeenCalled();
});

it.each([["druid", "wildfire", "wildfire-blazing-revival"], ["druid", "dreams", "dreams-walker-in-dreams"]])(
  "Герой 14-го уровня %s/%s открывается без выдачи старших действий", (classId, subclassId, key) => {
    const c = { ...lev, classes: [{ classId, subclassId, level: 14, hpRolls: [] }] };
    expect(derive(c).features.map(e => e.feature.id)).toContain(key);
    expect(offers(c)).toEqual([]);
    expect(offers(c, true)).toEqual([]);
  });

it("PHB 101. Чародей превращает ячейку в единицы. Полный запас запрещает обратный обмен", () => {
  const c = { ...lev, classes: [{ classId: "sorcerer", subclassId: null, level: 5, hpRolls: [] }],
    hp: { ...lev.hp, current: 20 }, used: { "sorcery-points": 2 } };
  const exchange = (hero: Character) => offers(hero).filter(x => x.art === "flexible-casting-converting-spell-slot" && !x.reason);
  expect(enter(c)).toBe(true);
  const full = { ...c, used: { "sorcery-points": 0 } };
  expect(exchange(full)).toHaveLength(0);
  const row = exchange(c).find(x => x.costs.some(k => k.kind === "slot" && k.level === 2))!;
  expect(use(c,row).done).toBe(true);
  expect(c.used["sorcery-points"]).toBe(0);
  expect(c.slotsUsed[1]).toBe(1);
});

it.each([[0, 8, 8, 16], [1, 8, 8, 16], [8, 4, 8, 16], [8, 8, 8, 16], [0, 1, 1, 8]])(
  "TCE 56, PHB 198. Неутомимый, было %i, бросок с бонусом %i, стало %i", (held,total,temp,wis) => {
    const c = ranger({ used: {}, base: { ...lev.base, wis }, hp: { ...lev.hp, current: 20, temp: held } });
    expect(enter(c)).toBe(true);
    const card = offers(c).find(x => x.art === "deft-explorer-tireless")!;
    const cost = card.costs.find(k => k.kind === "pool")!;
    expect(cost,JSON.stringify(card)).toMatchObject({count:1});
    const before = structuredClone(c);
    const out = use(c, card, {}, q => {
      if ("options" in q && q.options.some(x => x.id === "take")) return held < total ? "take" : "keep";
      if(q.kind !== "roll") return;
      expect(c).toEqual(before);
      expect(q.sides).toBe(8);
      const n = wis === 8 ? 1 : total - 3;
      return q.plan ? { by: "hand", faces: [n] } : [n];
    });
    expect(out.done, JSON.stringify(out)).toBe(true);
    expect(c.hp.temp,JSON.stringify(out)).toBe(temp);
    expect(derive(c).resources.some(r => r.id.includes("deft-explorer-tireless") && r.used === 1), JSON.stringify({ used: c.used, stock: c.personal?.state?.actors.self?.stock })).toBe(true);
  });

it("SCAG 140. Отринув смерть доступно после успешного спасброска", () => {
  const c = { ...lev, classes: [{ classId: "warlock", level: 6, subclassId: "undying", hpRolls: [] }],
    hp: { ...lev.hp, current: 0 } };
  expect(offers(c).some(q => q.art === "undying-defy-death" && !q.reason)).toBe(false);
  const out = play(c, { type: "manual", actor: "self", change: { op: "deathSave" } }, q => {
    if ("options" in q) return q.options[0].id;
    if (q.kind !== "roll" || q.sides !== 20) return;
    return q.plan ? { by: "hand", faces: [12] } : [12];
  });
  expect(out.done, JSON.stringify(out)).toBe(true);
  expect(out.questions.some(q => "options" in q)).toBe(true);
  expect(c.hp.current).toBeGreaterThan(0);
});

/** The own dice under the curtain: closed, they leave the sign of the question in their place. */
function Dice() {
  const ref = useRef<HTMLDialogElement>(null);
  useModal(ref, () => {});
  return <dialog ref={ref}>Кубики</dialog>;
}
it("окно закрылось, и на его месте сразу метка: браузеру не дают показать её в снятом окне", async () => {
  const { frame } = await sit(), wrong: boolean[] = [], proto = Object.getPrototypeOf(document.createElement("div"));
  proto.showPopover = function (this: HTMLElement) { wrong.push(!this.isConnected); };
  try {
    await frame({}, { beside: <Dice/> });
    await frame({}, { beside: <OverWindows>Вопрос стола</OverWindows> });
  } finally { delete proto.showPopover; }
  expect([wrong.length > 0, wrong.some(Boolean)]).toEqual([true, false]);
});

it("окно броска над картой такое же, как остальные окна боя, а в листе прежнее", async () => {
  const { frame, press } = await sit(), roll = () => walk(page).find(e => isDialog(e) && e.getAttribute("class")?.split(" ").includes("roll"))!;
  const throwIt = () => act(async () => rollDamage("Неутомимый", dice(1, 8)));
  const { act } = await import("react");
  await throwIt();
  expect(roll().getAttribute("data-surface")).toBeNull();
  await press("Готово");
  await frame(fight);
  await throwIt();
  expect(roll().getAttribute("data-surface")).toBe("play");
  await press("Готово");
  await press("К герою");
  await throwIt();
  expect([map(), roll().getAttribute("data-surface")]).toEqual([false, null]);
});
