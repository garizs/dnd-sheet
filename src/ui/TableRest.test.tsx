import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Rest } from "@garizs/dnd-core/resources";
import { installPage, send, walk } from "../../tools/snapshot/dom";
import { blankCharacter, type Character } from "../rules/character";
import { derive } from "../rules/derive";
import { TableProvider, type TableBridge } from "../table/bridge";
import { tableRestPlan } from "../rules/rest";
import type { RestDie } from "../table/tableRest";
import { RestDialog } from "./Rest";
import { keepRestDraft, readRestDraft, restStep, TableRest } from "./TableRest";
import { FeaturesTab } from "./tabs/FeaturesTab";
import { MagicTab } from "./tabs/MagicTab";
import { CombatTab } from "./tabs/CombatTab";
import { MainTab } from "./tabs/MainTab";
import { Vitals } from "./Vitals";

const klass = (classId: string, level: number) => ({ classId, level, subclassId: null, hpRolls: [] });
function hero(classes: Character["classes"], change: (c: Character) => void = () => {}): Character {
  const c = blankCharacter();
  Object.assign(c, { name: "Мира", created: true, classes });
  c.base = { str: 10, dex: 12, con: 14, int: 16, wis: 14, cha: 14 };
  c.hp.current = 10;
  change(c);
  return c;
}
const whole = (c: Character) => { c.hp.current = derive(c).hpMax.value; return c; };
const wizard = () => hero([klass("wizard", 5)], c => { c.slotsUsed = [2, 1, 0, 0, 0, 0, 0, 0, 0]; });
const nothing = () => {};
interface Shown { dice?: RestDie[]; song?: RestDie; disabled?: boolean; stale?: boolean; done?: boolean }
const panel = (c: Character, kind: Rest, more: Shown = {}, onResult: Parameters<typeof TableRest>[0]["onResult"] = nothing, onDie: (die: number) => void = nothing) =>
  <TableRest c={c} sheet={derive(c)} kind={kind} rest="rest-1" dice={[]} done={false} stale={false} disabled={false} {...more} onDie={onDie} onResult={onResult} />;
const html = (...args: Parameters<typeof panel>) => renderToStaticMarkup(panel(...args));
/** The buttons of hit dice with their names and whether they are locked. */
const buttons = (text: string) => [...text.matchAll(/<button[^>]*data-id="d\d+"[^>]*>/g)].map(([tag]) =>
  [/aria-label="([^"]*)"/.exec(tag)![1], / disabled=/.test(tag)]);
const doneButton = (text: string) => / disabled=/.test(/<button[^>]*data-part="rest-done"[^>]*>/.exec(text)![0]);

afterEach(() => { vi.unstubAllGlobals(); });

describe("the panel of a short rest", () => {
  it("shows the dice that are left and locks them for a reason", () => {
    const c = hero([klass("fighter", 5)], c => { c.hitDiceUsed = { 10: 2 }; });
    expect(buttons(html(c, "short"))).toEqual([["к10 +2, осталось 3", false]]);
    expect(buttons(html(c, "short", { disabled: true }))).toEqual([["к10 +2, осталось 3", true]]);
    c.hitDiceUsed = { 10: 5 };
    expect(buttons(html(c, "short"))).toEqual([["к10 +2, осталось 0", true]]);
    expect(html(c, "short")).toContain("Кости хитов закончились.");
    expect(html(whole(hero([klass("fighter", 5)])), "short")).toContain("Хиты полны.");
    const down = html(hero([klass("fighter", 5)], c => { c.hp.current = 0; }), "short");
    expect(buttons(down)).toEqual([["к10 +2, осталось 5", true]]);
    expect(down).toContain("Сначала лечение");
  });

  it("adds up what has fallen, with the song on the first die", () => {
    const c = hero([klass("fighter", 5)]), text = html(c, "short", { dice: [{ die: 10, face: 4 }, { die: 10, face: 1 }], song: { die: 6, face: 5 } });
    expect(buttons(text)).toEqual([["к10 +2, осталось 3", false]]);
    expect([...text.matchAll(/Хиты \+(\d+)</g)].map(m => m[1])).toEqual(["11", "3"]);
    expect(text.match(/Песнь отдыха/g)).toHaveLength(1);
    expect(text).toContain("<b>24/");
    // Nothing of this is in the sheet until the rest is over for everybody.
    expect(c.hp.current).toBe(10);
  });

  it("offers slots, but neither its own dice nor its own clock", () => {
    const text = html(wizard(), "short");
    expect(text).toContain("rest-recover");
    for (const part of ["rest-modes", "rest-healing", "rest-clock", "Союзник"]) expect(text).not.toContain(part);
    expect(doneButton(text)).toBe(false);
    expect(doneButton(html(wizard(), "short", { disabled: true }))).toBe(true);
  });
});

it("a short rest does not list what it leaves as it was", () => {
  const cleric = () => hero([klass("cleric", 1)], c => { c.slotsUsed = [1, 0, 0, 0, 0, 0, 0, 0, 0]; });
  expect(html(cleric(), "short")).not.toContain("Обычные ячейки");
  expect(html(cleric(), "long")).toContain("Обычные ячейки");
});

it("tells first what a long rest returns, then asks for the preparation", () => {
  const text = html(wizard(), "long");
  expect(text.indexOf("rest-changes")).toBeLessThan(text.indexOf("rest-book"));
  for (const part of ["rest-dice\"", "rest-modes", "rest-clock"]) expect(text).not.toContain(part);
  expect(html(hero([klass("fighter", 5)], c => { c.hp.current = 0; }), "long")).toContain("нужен хотя бы 1 хит");
});

describe("what the phone answers by itself", () => {
  const quiet = { choice: false, done: false, stale: false, disabled: false, problem: null, changed: false, was: false, asked: false };
  it.each([
    ["nothing to choose", {}, { done: true }],
    ["there is a choice", { choice: true }, undefined],
    ["the table is busy", { disabled: true }, undefined],
    ["already answered", { asked: true }, undefined],
    ["answered before the page was reloaded", { was: true }, undefined],
    ["the GM has marked the hero", { done: true }, undefined],
    ["the rest cannot be counted", { problem: "Завершите атаку до отдыха" }, undefined],
    ["new numbers after done", { choice: true, stale: true, was: true }, { done: true }],
    ["new numbers before done", { choice: true, stale: true }, { done: false }],
    ["new numbers, and a slot is gone", { choice: true, stale: true, was: true, changed: true }, { done: false }],
    ["new numbers, the table is busy", { choice: true, stale: true, was: true, disabled: true }, undefined],
    ["new numbers without a choice, another phone", { stale: true }, { done: true }],
  ])("%s", (_name, change, step) => expect(restStep({ ...quiet, ...change })).toEqual(step));
});

it("keeps the marks of this rest while the page is open and forgets the ones of another", () => {
  const c = wizard(), plan = tableRestPlan(c, derive(c), "short"), marked = { rest: "rest-1", plan: { ...plan, slots: [1, 1, 0, 0, 0] }, done: true };
  keepRestDraft(marked);
  expect(readRestDraft("rest-1", plan)).toEqual(marked);
  expect(readRestDraft("rest-2", plan)).toEqual({ rest: "rest-2", plan, done: false });
});

describe("the ways into a rest", () => {
  const table = (more: Partial<TableBridge>): TableBridge => ({ seated: true, ...more });
  const at = (value: TableBridge | null, box: React.ReactNode) => renderToStaticMarkup(value ? <TableProvider value={value}>{box}</TableProvider> : box);
  const dialog = (c: Character) => <RestDialog c={c} sheet={derive(c)} kind="short" onClose={nothing}/>;

  it("gives its place to the screen of the table", () => {
    const Rest: TableBridge["Rest"] = ({ kind }) => <i>Отдых стола {kind}</i>;
    expect(at(table({ Rest }), dialog(wizard()))).toBe("<i>Отдых стола short</i>");
    expect(at(table({ Rest, fighting: true }), dialog(wizard()))).toBe("");
    // A table of an earlier build explains why nothing is returned here.
    expect(at(table({}), dialog(wizard()))).toContain("Отдых за столом общий. Он начнётся, когда вернётся связь.");
  });

  it("a hero without slots and resources calls the group from the sheet and from the page of the marks", () => {
    const c = hero([klass("rogue", 5)]), sheet = derive(c), Rest: TableBridge["Rest"] = () => <i>Отдых стола</i>;
    const screens = [<MainTab {...{ c, sheet }} onEdit={nothing} onFeatures={nothing} onMagic={nothing}/>,
      <CombatTab {...{ c, sheet }}/>];
    for (const screen of screens) {
      expect(at(table({ Rest }), screen)).toContain("Отдых</button>");
      expect(at(table({ Rest, fighting: true }), screen)).not.toContain("Отдых</button>");
    }
    // Alone at home the first page has no button without slots, the fight tab has a dialog of its own.
    expect(at(null, screens[0])).not.toContain("Отдых</button>");
  });

  it("leaves the dialog at home as it was", () => {
    const text = at(null, dialog(wizard()));
    const order = ["rest-modes", "От 1 часа.", "rest-recover", "rest-changes", "rest-healing", "rest-clock", "Учесть время без отдыха", "Отдых прерван", "Завершить короткий отдых"];
    const places = order.map(part => text.indexOf(part));
    expect(places.every(n => n >= 0)).toBe(true);
    expect(places.slice(0, 6)).toEqual([...places.slice(0, 6)].sort((a, b) => a - b));
  });

  // PHB 2014 p. 197: in a fight the table asks for the save at the start of the turn and refuses any other.
  it("offers the death save at the table only between fights", () => {
    const c = hero([klass("wizard", 5)], c => { c.hp.current = 0; }), button = "Спасбросок от смерти к20", later = "Следующая проверка в начале вашего хода";
    const shown = (fighting: boolean) => { const text = at(table({ fighting }), <Vitals c={c} sheet={derive(c)}/>); return [text.includes(button), text.includes(later)]; };
    expect([shown(false), shown(true)]).toEqual([[true, false], [false, true]]);
  });

  it("has no rest in a fight", () => {
    const c = wizard(), sheet = derive(c), fighter = hero([klass("fighter", 5)]);
    c.spells = [{ id: "magic-missile", classId: "wizard", prepared: true }];
    const screens = [<Vitals c={c} sheet={sheet}/>, <MagicTab c={c} sheet={sheet}/>, <FeaturesTab c={fighter} sheet={derive(fighter)}/>];
    for (const [i, word] of [">Отдых<", "Подготовка</button>", "Отдых</button>"].entries()) {
      expect(at(table({ fighting: false }), screens[i]), word).toContain(word);
      expect(at(table({ fighting: true }), screens[i]), word).not.toContain(word);
    }
  });
});

// Last: the page stays, and with it the renderer of static markup refuses dialogs.
describe("on a live page", () => {
  async function open(first: Character, kind: Rest) {
    installPage();
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const [{ act }, { createRoot }] = await Promise.all([import("react"), import("react-dom/client")]);
    const onResult = vi.fn<Parameters<typeof TableRest>[0]["onResult"]>(), onDie = vi.fn<(die: number) => void>();
    const box = document.createElement("div");
    document.body.appendChild(box);
    const root = createRoot(box), page = document.body as unknown as Parameters<typeof walk>[0];
    const show = (c: Character, more: Shown = {}) => act(() => root.render(panel(c, kind, more, onResult, onDie)));
    const press = (find: (e: ReturnType<typeof walk>[number]) => boolean) => act(() => send("click", walk(page).find(find)!));
    show(first);
    return { show, press, onResult, onDie, text: () => page.textContent, close: () => act(() => root.unmount()) };
  }

  it("a whole hero is ready at once, and only once", async () => {
    const c = whole(hero([klass("fighter", 5)])), page = await open(c, "short");
    page.show(c);
    page.show(structuredClone(c));
    expect(page.onResult).toHaveBeenCalledTimes(1);
    const [result, done] = page.onResult.mock.calls[0];
    expect(done).toBe(true);
    expect(result.hero.tableRest?.id).toBe("rest-1");
    page.close();
  });

  it("a wizard answers by hand, and new numbers bring the answer again", async () => {
    const c = wizard(), page = await open(c, "short");
    expect(page.onResult).not.toHaveBeenCalled();
    page.press(e => e.getAttribute("data-id") === "d6");
    expect(page.onDie).toHaveBeenCalledWith(6);
    page.press(e => e.nodeName === "BUTTON" && !!e.getAttribute("class")?.includes("recovery") && !e.getAttribute("disabled"));
    page.press(e => e.getAttribute("data-part") === "rest-done");
    expect(page.onResult.mock.lastCall![1]).toBe(true);
    const slots = page.onResult.mock.lastCall![0].profile.slots.used;
    expect(slots[0] + slots[1]).toBe(2);

    // The GM has healed him. The choice is still good.
    const healed = { ...structuredClone(c), hp: { ...c.hp, current: 12 } };
    page.show(healed, { stale: true, disabled: true });
    expect(page.onResult).toHaveBeenCalledTimes(1);
    page.show(healed, { stale: true });
    page.show(healed, { stale: true });
    expect(page.onResult).toHaveBeenCalledTimes(2);
    expect(page.onResult.mock.lastCall![1]).toBe(true);
    expect(page.onResult.mock.lastCall![0].profile).toMatchObject({ hp: { current: 12 }, slots: { used: slots } });

    // The GM has returned the slots himself, so there is nothing to take back.
    const full = { ...structuredClone(healed), slotsUsed: Array(9).fill(0) };
    page.show(full, { stale: true });
    expect(page.onResult).toHaveBeenCalledTimes(3);
    expect(page.onResult.mock.lastCall![1]).toBe(false);
    expect(page.text()).toContain("Сверьте выбор ещё раз");
    page.close();
  });

  it("closing the preparation keeps the new list", async () => {
    const c = hero([klass("cleric", 5)]), page = await open(c, "long");
    const head = (e: ReturnType<typeof walk>[number]) => e.nodeName === "BUTTON" && e.textContent.startsWith("Подготовка");
    const sent = () => page.onResult.mock.lastCall![0].hero.spells.map(s => s.id);
    page.press(head);
    page.press(e => e.nodeName === "BUTTON" && e.textContent.startsWith("I уровень"));
    page.press(e => e.getAttribute("aria-label") === "Подготовка · Благословение");
    page.press(head);
    expect(page.text()).not.toContain("Наборы");
    page.press(e => e.getAttribute("data-part") === "rest-done");
    expect(sent()).toEqual(["bless"]);
    page.press(head);
    expect(page.text()).toContain("Наборы");
    page.press(e => e.getAttribute("data-part") === "rest-done");
    expect(sent()).toEqual(["bless"]);
    page.close();
  });
});
