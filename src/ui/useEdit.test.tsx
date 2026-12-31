import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { installPage, send, walk } from "../../tools/snapshot/dom";
import { blankCharacter, type Character } from "../rules/character";
import { installTableSession, seatHero, useStore } from "../state/store";
import { ItemEditor } from "./tabs/ItemEditor";
import { useEdit } from "./useEdit";
import { useState } from "react";
import { enter, offers, play } from "../test/play";

const hero = (): Character => ({ ...blankCharacter(), id: "hero-1", name: "Лев", created: true, hp: { ...blankCharacter().hp, current: 20 }, used: { "sorcery-points": 5 },
  classes: [{ classId: "sorcerer", subclassId: null, level: 5, hpRolls: [] }] });
const now = () => useStore.getState().chars["hero-1"];
// Проверяем блокировку редактора независимо от представления карточки.
// Цену и результат преобразования ячейки определяет настоящая партия Core.
function Bar() {
  const {pending,edit} = useEdit("hero-1");
  const [open,setOpen] = useState(false), [reason,setReason] = useState("");
  if (!open) return <button onClick={()=>setOpen(true)}>Получить единицы</button>;
  return <dialog open>{reason}<button disabled={pending} onClick={() => edit(x=>{
    const next = structuredClone(x);
    if (!enter(next)) return false;
    const offer = offers(next).find(k=>k.art==="flexible-casting-converting-spell-slot" && k.command.slot===1 && !k.reason);
    if (!offer || !play(next,offer.command).done) return false;
    Object.assign(x,next);
    return true;
  },undefined,ok=>ok ? setOpen(false) : setReason("Запас полон"))}>Получить единицы · +1</button></dialog>;
}
const spent = () => [now().slotsUsed[0], now().used["sorcery-points"]];

installPage();
const page = document.body as unknown as Parameters<typeof walk>[0];
let close = () => {}, leave = () => {};
const button = (word: string) => walk(page).filter(e => e.nodeName === "BUTTON" && e.textContent.startsWith(word)).at(-1)!;
const opened = () => walk(page).some(e => e.nodeName === "DIALOG");
async function open(view: React.ReactNode) {
  const [{ act }, { createRoot }] = await Promise.all([import("react"), import("react-dom/client")]);
  const box = document.createElement("div");
  document.body.appendChild(box);
  const root = createRoot(box);
  act(() => root.render(view));
  close = () => act(() => root.unmount());
  return { act, press: (word: string) => act(async () => { send("click", button(word)); }) };
}
/** The table answers when the test says so, and only then the hero of the page changes. */
function table() {
  const answers: ((why?: string) => void)[] = [], commit = vi.fn((mutate: (c: Character) => void) => new Promise<string | undefined>(resolve => {
    answers.push(why => {
      const next = structuredClone(now());
      mutate(next);
      if (!why) seatHero(next);
      resolve(why);
    });
  }));
  seatHero(hero());
  leave = installTableSession({ id: "hero-1", commit });
  return { commit, answer: (why?: string) => answers.shift()!(why) };
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  useStore.setState({ chars: { "hero-1": hero() }, currentId: "hero-1", seated: null, refusal: null, notice: null });
});
afterEach(() => { close(); leave(); vi.unstubAllGlobals(); });

it("at home one press spends one slot and closes the window", async () => {
  const { press } = await open(<Bar />);
  await press("Получить единицы");
  await press("Получить единицы · +1");
  expect([spent(), opened()]).toEqual([[1, 4], false]);
});

it("at the table the window waits for the answer and spends one slot, however many times the button is pressed", async () => {
  const at = table(), { act, press } = await open(<Bar />);
  await press("Получить единицы");
  await press("Получить единицы · +1");
  expect([opened(), button("Получить единицы · +1").hasAttribute("disabled"), at.commit.mock.calls.length, spent()]).toEqual([true, true, 1, [0, 5]]);
  await press("Получить единицы · +1");
  await act(async () => at.answer());
  expect([at.commit.mock.calls.length, spent(), opened(), useStore.getState().refusal]).toEqual([1, [1, 4], false, null]);
});

it("a refusal of the table keeps the window and the number, says why and lets the player try again", async () => {
  const at = table(), { act, press } = await open(<Bar />);
  await press("Получить единицы");
  await press("Получить единицы · +1");
  await act(async () => at.answer("Нет связи."));
  expect([opened(), spent(), useStore.getState().refusal?.text]).toEqual([true, [0, 5], "Нет связи."]);
  expect(page.textContent).not.toContain("Запасы изменились");
  await press("Получить единицы · +1");
  await act(async () => at.answer());
  expect([spent(), opened()]).toEqual([[1, 4], false]);
});

it("an edit that no longer fits leaves the window open with the reason, though the table has nothing against it", async () => {
  const at = table(), { act, press } = await open(<Bar />);
  await press("Получить единицы");
  await press("Получить единицы · +1");
  // The GM has returned the points to the hero while the edit was waiting for its turn.
  await act(async () => { seatHero({ ...now(), used: {} }); at.answer(); });
  expect([opened(), now().slotsUsed[0]]).toEqual([true, 0]);
  expect(page.textContent).toContain("Запас полон");
});

it("a new thing is put once and its editor closes", async () => {
  const at = table(), done = vi.fn(), saved = vi.fn(), { act } = await open(<ItemEditor c={now()} preset={{ uid: "ring", baseId: null, magicId: null,
    custom: { name: "Кольцо", desc: "", weight: 0 }, qty: 1, equipped: false, attuned: false }} onClose={done} onSaved={saved} />);
  const save = () => act(async () => { send("submit", walk(page).find(e => e.nodeName === "FORM")!); });
  await save();
  await save();
  expect([at.commit.mock.calls.length, done.mock.calls.length]).toEqual([1, 0]);
  await act(async () => at.answer());
  expect([now().inventory.map(i => i.uid), done.mock.calls.length, saved.mock.calls]).toEqual([["ring"], 1, [["ring"]]]);
  expect(page.textContent).not.toContain("Предмет исчез");
});
