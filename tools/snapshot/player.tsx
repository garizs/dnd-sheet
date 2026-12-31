// Opens the sheet of a hero without a browser and presses everything in it, one
// path at a time. Some formulas live inside the buttons themselves: nothing but
// a press shows them. What is kept is numbers: what a card says, what is rolled
// and what changes in the hero.

import { useMemo, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import type { Character } from "../../src/rules/character";
import { derive, type Sheet } from "../../src/rules/derive";
import { useCurrent, useStore, type RollResult } from "../../src/state/store";
import { RestDialog } from "../../src/ui/Rest";
import { RollDialog } from "../../src/ui/RollDialog";
import { listedSpells } from "../../src/rules/listedSpells";
import { SpellCard } from "../../src/ui/tabs/SpellCard";
import { CombatTab } from "../../src/ui/tabs/CombatTab";
import { ItemsTab } from "../../src/ui/tabs/ItemsTab";
import { VitalsEditor } from "../../src/ui/VitalsEditor";
import type { Tree } from "./compare";
import { answer, isDialog, send, walk, type Element } from "./dom";
import { dice } from "./freeze";
import { damageTypes, latin, measures } from "./names";

export type Screen = "combat" | "spells" | "items" | "hits" | "short rest" | "long rest";
type Hero = { c: Character; sheet: Sheet; only?: string };
function Rest({ c, sheet, kind }: Hero & { kind: "short" | "long" }) {
  const [open, set] = useState(true);
  return open && <RestDialog c={c} sheet={sheet} kind={kind} onClose={() => set(false)} />;
}
const screens: Record<Screen, (hero: Hero) => ReactNode> = {
  combat: ({ c, sheet }) => <CombatTab c={c} sheet={sheet} />,
  // The rest of the fight takes no part in a cast, and without it a card opens ten times faster.
  spells: ({ c, sheet, only }) => listedSpells(c, sheet).filter(l => l.spell.id === only).map(l =>
    <SpellCard key={l.classId} c={c} sheet={sheet} l={l} onClose={() => {}}/>),
  items: p => <ItemsTab {...p} />, hits: p => <VitalsEditor c={p.c}/>,
  "short rest": p => <Rest {...p} kind="short" />, "long rest": p => <Rest {...p} kind="long" />,
};
function Stage({ screen, only }: { screen: Screen; only?: string }) {
  const c = useCurrent()!;
  const sheet = useMemo(() => derive(c), [c]);
  return <>{screens[screen]({ c, sheet, only })}<RollDialog /></>;
}

/** Texts, logs and marks of time. They repeat a number that is already here, or only name it. */
const quiet = new Set(["updatedAt", "createdAt", "resourceHistory", "history", "events", "log", "last", "pendingAttack", "pendingSpell", "elapsed", "lastLongRest",
  "spells", "cast", "classId", "name", "label", "text", "at", "art", "detail"]);
type Fact = string | number | boolean;
function facts(value: unknown, path = "", out = new Map<string, Fact>()) {
  if (value === undefined || value === null || value === "") return out;
  if (typeof value !== "object") { out.set(path, value as Fact); return out; }
  for (const [k, v] of Object.entries(value)) {
    if (quiet.has(k)) continue;
    // An item, an effect and a chosen name keep their own name instead of a place in the list.
    const own = v as { uid?: string; id?: string } | null;
    const key = Array.isArray(value) && own && typeof own === "object" ? own.uid ?? own.id ?? k : k;
    if (Array.isArray(value) && typeof v === "string") out.set(path + ":" + v, true);
    else facts(v, path ? path + "." + key : key, out);
  }
  return out;
}
const ascii = (s: string) => s.replace(/[^\x20-\x7e]+/g, "~");
/** "used.ki +1, hp.temp +9, turn.bonus": every number of the hero that a press has moved. */
export function moved(before: Character, after: Character): string {
  if (before === after) return "";
  const a = facts(before), b = facts(after);
  const out: string[] = [];
  for (const [path, now] of b) {
    const was = a.get(path);
    if (was === now) continue;
    const name = ascii(path).replace(/^vitals\.(?=effects|features)/, "");
    if (typeof now === "number") {
      const by = now - (typeof was === "number" ? was : 0);
      out.push(name + (by < 0 ? " " : " +") + by);
    } else out.push(now === true || typeof now === "string" && /[^\x20-\x7e]/.test(now) ? name : name + " " + now);
  }
  // A thing that is gone is named once, without everything it was made of.
  const gone = [...a.keys()].filter(path => !b.has(path));
  const whole = gone.filter(path => /\.(?:uid|id)$/.test(path)).map(path => path.replace(/[^.]+$/, ""));
  for (const path of gone) out.push("no " + ascii(whole.find(x => path.startsWith(x))?.slice(0, -1) ?? path));
  return [...new Set(out)].join(", ");
}

const says = (text: string | undefined, word = "says") => { const m = measures(text); return m && word + " " + m; };
const typed = (formula: string, type?: string) => [latin(formula), type !== "healing" && damageTypes(type)].filter(Boolean).join(" ");
/** "d20+7 from 19" or "2d8+3 slashing + 1d6 fire crit". */
function rolled(r: RollResult): string {
  if (r.face !== undefined) {
    const bonus = r.total - r.face;
    return ["d20" + (bonus < 0 ? bonus : "+" + bonus), r.critFrom && r.critFrom < 20 && "from " + r.critFrom, r.dc && "dc " + r.dc, says(r.verdict)].filter(Boolean).join(" ");
  }
  const body = r.groups?.length ? r.groups.map(g => typed(g.formula ?? "", g.type)).join(" + ") : typed(r.formula ?? r.dice, r.damageType);
  return [r.effectKind && r.effectKind !== "damage" && r.effectKind, body, r.crit && "crit", says(r.verdict), says(r.note, "note")].filter(Boolean).join(" ");
}

/** Steps in a row, buttons of one card, options of one list, ways through one row, and through a row without a name. */
const LIMIT = { steps: 7, buttons: 14, options: 3, ways: 40, unnamed: 24 };
type Step = { press: number } | { fill: number; except?: number };

let root: Root | undefined, box: Element | undefined;
const page = () => document.body as unknown as Element;
/** Cards are put straight into the body, the newest one last. */
const dialog = () => (page().childNodes as Element[]).findLast(isDialog);
const live = (e: Element) => !e.hasAttribute("disabled");
const isButton = (e: Element) => e.nodeName === "BUTTON" || e.getAttribute("role") === "button";
/** Help, closing, cancelling and plus-minus lead nowhere new. */
const buttons = (scope: Element) => walk(scope).filter(e => isButton(e) && live(e) && !e.hasAttribute("data-help") &&
  e.getAttribute("data-decision") !== "cancel" && !e.getAttribute("class")?.includes("sheet-close") && !e.closest("[data-field=counter]"));
const fields = (scope: Element) => walk(scope).filter(e => live(e) && ["INPUT", "SELECT", "TEXTAREA"].includes(e.nodeName));
/** The main button of a card that waits for an answer. */
const stuck = (scope: Element) => walk(scope).some(e => isButton(e) && !live(e) && e.getAttribute("data-mechanic") === "apply" && !!e.getAttribute("class")?.includes("primary"));
/** The name alone: the line under it changes with every choice. */
const caption = (d: Element) => d.querySelector(".sheet-title h2")?.textContent ?? "panel";
/** The numbers of a card or a row. The pieces of the text stay apart: "15" and "к20" are two numbers, not one.
 * A plain number is written once, a formula as many times as it is seen. */
function numbersOf(e: Element): string {
  const pieces: string[] = [];
  const go = (n: Element) => {
    if (n.nodeType === 3) { pieces.push(n.nodeValue ?? ""); return; }
    // A button may say to a screen reader more than it shows.
    const label = n.nodeType === 1 && isButton(n) && n.getAttribute("aria-label");
    if (label) pieces.push(label);
    for (const x of n.childNodes) go(x as Element);
  };
  go(e);
  const seen = new Set<string>();
  const out = measures(pieces.join(" ")).split(" ").filter(x => x && (/^\d*d\d/.test(x) || !seen.has(x) && !!seen.add(x)));
  for (const f of walk(e) as Input[]) if (f.nodeName === "SELECT") out.push("choose-" + f.options.filter(o => !o.disabled && o.value !== "").length);
  return out.join(" ");
}
type Input = Element & { value: string; checked: boolean; options: { value: string; disabled: boolean }[] };
const sign = (scope: Element) => [scope.textContent, ...buttons(scope).map(b => b.getAttribute("aria-pressed")), ...(fields(scope) as Input[]).map(f => f.value + f.checked)].join("|");

function mount(c: Character, screen: Screen, only?: string) {
  close();
  useStore.setState({ chars: { [c.id]: c }, currentId: c.id, history: [], lastRoll: null, notice: null, pendingUpdate: null, rollMode: "normal",
    physicalDice: false, physicalPrompt: null, animateDice: false });
  box = document.createElement("div") as unknown as Element;
  page().appendChild(box);
  root = createRoot(box as unknown as globalThis.Element);
  flushSync(() => root!.render(<Stage screen={screen} only={only} />));
}
function close() {
  if (root) flushSync(() => root!.unmount());
  root = undefined;
  page().textContent = "";
}

/** Names, distances and ticks. `option` takes another line of the lists, `except` leaves one tick out:
 * "full cover" and "the target is me" turn a good card into a useless one. */
function fill(scope: Element, option: number, except?: number) {
  const done = new Set<Element>();
  const put = (f: Element, value: string | boolean) => flushSync(() => answer(f, value));
  // An answer can bring up another question.
  for (let round = 0; round < 4; round++) {
    const next = (fields(scope) as Input[]).filter(f => !done.has(f));
    if (!next.length) return;
    for (const f of next) {
      done.add(f);
      if (!f.isConnected || !live(f)) continue;
      const type = f.getAttribute("type");
      if (f.nodeName === "SELECT") {
        const list = f.options.filter(o => o.value !== "" && !o.disabled);
        if (list.length) put(f, list[Math.min(option, list.length - 1)].value);
      } else if (type === "checkbox") {
        const index = (fields(scope) as Input[]).filter(x => x.getAttribute("type") === "checkbox").indexOf(f);
        if (f.checked !== (index !== except)) put(f, !f.checked);
      } else if (type === "radio") { if (!f.checked && option === 1) put(f, true); }
      else if (type === "number" || f.getAttribute("inputmode") === "numeric" || f.getAttribute("data-field") === "numeric") { if (!f.value) put(f, "3"); }
      else if (type !== "search" && type !== "file" && f.value !== "A") put(f, "A");
    }
  }
}
/** Untouched, filled in, and then with another option of a list. A long form is an editor, not a question. */
function forms(scope: Element): Step[][] {
  const all = fields(scope) as Input[];
  if (!all.length || all.length > 12) return [[]];
  const options = Math.max(1, ...all.filter(f => f.nodeName === "SELECT").map(f => Math.min(LIMIT.options, f.options.filter(o => o.value !== "" && !o.disabled).length)));
  return [[], ...Array.from({ length: options }, (_, i): Step[] => [{ fill: i }])];
}

/** What a row is about: the card, the weapon, the spell, else its picture. */
function subject(e: Element): string {
  for (const name of ["data-variant", "data-attack", "data-spell", "data-act"]) {
    const id = e.closest(`[${name}]`)?.getAttribute(name);
    if (id && id !== "attack") return id;
  }
  return walk(e).map(x => x.getAttribute("data-art")).find(Boolean) ?? "";
}

const rowOf = (e: Element) => { const n = numbersOf(e); return n && "row " + n; };

export interface Options {
  /** The only spell on the screen of spells. */
  only?: string;
  /** Ways through one row, when the usual number is not enough. */
  ways?: number;
  /** Which share of its faces a die shows. At 0.7 it is 15 of 20 and 6 of 8. */
  luck?: number;
}
export interface Row { subject: string; text: string; muted: boolean }

/** `chosen` and `paid` count the presses that left the same card open: a choice may
 * be made once, a payment by hand takes up to three. */
interface Card { path: Step[]; forms: Step[][]; chosen: number; paid: number }

/** Every way through the screen, up to the rolls. `wants` picks the rows to press. */
export function play(c: Character, screen: Screen, wants: (row: Row) => boolean, { only, ways: budget, luck = 0.7 }: Options = {}): Tree {
  const out: Record<string, Set<string>> = {};
  const seen = new Set<string>();
  /** The card on top, or the whole screen when it is a card by itself. */
  const top = () => dialog() ?? (screen === "hits" ? box : undefined);
  const state = () => { const { chars, lastRoll, notice } = useStore.getState(); return { hero: chars[c.id], roll: lastRoll, notice, top: top() }; };

  function replay(steps: Step[]) {
    dice.ids = 0;
    mount(c, screen, only);
    for (const step of steps) {
      const scope = top();
      if ("fill" in step) { if (scope) fill(scope, step.fill, step.except); continue; }
      const button = buttons(scope ?? box!)[step.press];
      if (button) flushSync(() => send("click", button));
    }
  }

  /** The nearest cards first: a long branch must not eat the short ones. A new card goes before the
   * same card with another button pressed: nine slots of a spell say less than the roll itself. */
  function walkCards(key: string, start: (next: (card: Card | undefined) => void, note: (text: string) => void) => void, budget: number) {
    const note = (text: string) => { if (text) (out[key] ??= new Set()).add(text); };
    const fresh: Card[] = [], again: Card[] = [];
    const keep = (card: Card | undefined) => { if (card) (card.chosen + card.paid ? again : fresh).push(card); };
    const following = () => fresh.shift() ?? again.shift();
    let ways = 0;
    start(keep, note);
    for (let card = following(); card; card = following()) {
      for (let f = 0; f < card.forms.length; f++) {
        const from = [...card.path, ...card.forms[f]];
        if (ways >= budget) return;
        replay(from);
        const filled = top();
        if (!filled) continue;
        if (card.forms[f].length) {
          if (f === 1 && stuck(filled)) {
            const ticks = (fields(filled) as Input[]).filter(x => x.getAttribute("type") === "checkbox").length;
            for (let i = 0; i < Math.min(ticks, 4); i++) card.forms.push([{ fill: 0, except: i }]);
          }
          if (seen.has(sign(filled))) continue;
          seen.add(sign(filled));
        }
        const count = Math.min(LIMIT.buttons, buttons(filled).length);
        for (let i = 0; i < count && ways < budget; i++, ways++) {
          if (i) replay(from);
          keep(press(from, i, card, note));
        }
      }
    }
  }

  function look(path: Step[], turns: { chosen: number; paid: number }, note: (text: string) => void): Card | undefined {
    const card = top();
    if (!card || seen.has(sign(card))) return;
    seen.add(sign(card));
    const numbers = numbersOf(card);
    note(numbers && "card " + numbers);
    return path.length < LIMIT.steps ? { path, forms: forms(card), ...turns } : undefined;
  }

  /** Presses one button, writes down what has changed and returns the card it leads to. */
  function press(path: Step[], i: number, turns: { chosen: number; paid: number }, note: (text: string) => void): Card | undefined {
    const was = state();
    const title = was.top && caption(was.top);
    const button = buttons(was.top ?? box!)[i];
    if (!button) return;
    flushSync(() => send("click", button));
    const now = state();
    const fresh = !!now.roll && now.roll.id !== was.roll?.id;
    const roll = fresh ? rolled(now.roll!) : now.roll && was.roll && now.roll.total !== was.roll.total ? "adds " + (now.roll.total - was.roll.total) : "";
    const change = moved(was.hero, now.hero);
    // The line at the bottom of the screen: "3/4 → 2/4".
    const line = now.notice && now.notice.id !== was.notice?.id ? says(now.notice.text, "notice") : "";
    note([roll, change, line].filter(Boolean).join("; "));
    if (!now.top) return;
    const same = !fresh && !!title && caption(now.top) === title;
    const chosen = same ? turns.chosen + Number(!change) : 0, paid = same ? turns.paid + Number(!!change) : 0;
    return chosen <= 1 && paid <= 3 ? look([...path, { press: i }], { chosen, paid }, note) : undefined;
  }

  const none = { chosen: 0, paid: 0 };
  dice.steady = true;
  dice.share = luck;
  try {
    replay([]);
    if (top()) walkCards(screen, (next, note) => next(look([], none, note)), budget ?? LIMIT.ways);
    else {
      const about = (e: Element) => ({ e, subject: subject(e), text: e.textContent, muted: !!e.closest("[data-muted]") });
      const pressable = buttons(box!);
      const write = (key: string) => (text: string) => { if (text) (out[key || "screen"] ??= new Set()).add(text); };
      // A row that cannot be pressed still shows its numbers: a shield of dice, a storm in the sky.
      for (const row of walk(box!).filter(e => e.getAttribute("data-mechanic") === "row" && !walk(e).some(x => pressable.includes(x))).map(about))
        if (wants(row)) write(row.subject)(rowOf(row.e));
      for (const [i, row] of pressable.map(about).entries()) {
        if (!wants(row)) continue;
        const numbers = rowOf(row.e);
        replay([]);
        walkCards(row.subject || "screen", (next, note) => {
          note(numbers);
          if (budget !== 0) next(press([], i, none, note));
        }, budget ?? (row.subject ? LIMIT.ways : LIMIT.unnamed));
      }
    }
    close();
  } finally { dice.steady = false; }
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, [...v]]));
}