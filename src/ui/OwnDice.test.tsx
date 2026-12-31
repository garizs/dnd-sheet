import { renderToStaticMarkup as html } from "react-dom/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { RollInput } from "@garizs/dnd-core/mechanic";
import { RollOutcome } from "@garizs/dnd-ui/Outcomes";
import { blankCharacter } from "../rules/character";
import { derive } from "../rules/derive";
import { decide } from "../table/personalFight";
import { add, dice, flat } from "../rules/dice";
import type { RollContext } from "../rules/rollcontext";
import { leaveTable, seatHero, useStore } from "../state/store";
import { ownDice } from "../table/bridge";
import { installTableRolls } from "../table/rolls";
import { OwnDiceMode } from "./OwnDice";
import { askFaces, rollCheck, rollDamage, rollFree } from "./roll";
import { rollView } from "./rollView";

const state = useStore.getState, saved = state();
const plus = (value: number) => ({ value, parts: [{ label: "Модификатор", value }] });
const context = (): RollContext => {
  const character = state().chars[state().currentId!]!;
  return { character, sheet: derive(character), kind: "attack", ability: "dex" };
};
const answer = (input: RollInput) => state().physicalPrompt!.onRoll!(input);
const last = () => state().lastRoll!;

beforeEach(() => {
  const c = blankCharacter();
  c.created = true;
  useStore.setState({ chars: { [c.id]: c }, currentId: c.id, history: [], lastRoll: null, physicalPrompt: null, physicalDice: true, rollMode: "normal" });
});
afterEach(() => useStore.setState(saved));

const wound = (beforeRoll = () => true, onResult = vi.fn()) => {
  rollDamage("Урон", add(dice(1, 6), flat(3)), { damageType: "piercing", crit: true, beforeRoll, onResult,
    extraDamage: [{ expr: dice(1, 8), label: "Огонь", type: "fire" }] });
  return onResult;
};

it("shows both own d20 of an attack with advantage and adds the bonus once", () => {
  useStore.setState({ rollMode: "advantage" });
  rollCheck("Атака", plus(6), { context: context() });
  expect(state().physicalPrompt!.plan).toMatchObject({ kind: "attack", mode: "advantage", groups: [{ flat: 6, dice: [{ d: 20 }, { d: 20 }] }] });
  answer({ by: "hand", faces: [5, 17] });
  expect(last()).toMatchObject({ total: 23, face: 17, crit: false, faces: [{ d: 20, v: 5, dropped: true }, { d: 20, v: 17, dropped: false }] });
  expect(rollView(last()).physical).toBe(true);
  expect(state().rollMode).toBe("normal");
  const shown = html(<RollOutcome roll={rollView(last())} landed animate={false} land={() => {}}/>);
  expect(shown).toContain('data-total="23"');
  expect(shown).toContain("5, 17 → 17");
});

it("takes a ready total and the named face, and never invents an unnamed one", () => {
  expect(decide(state().chars[state().currentId!]!, { type: "manual", actor: "self", change: { op: "apply", ref: "effect:bless", rounds: 10 } })).toBeUndefined();
  const roll = (input: { totals: number[]; natural?: number }) => {
    rollCheck("Атака", plus(6), { context: context() });
    answer({ by: "self", ...input });
    return last();
  };
  expect(roll({ totals: [29], natural: 20 })).toMatchObject({ total: 29, crit: true, face: 20 });
  useStore.setState({ rollMode: "advantage" });
  const quiet = roll({ totals: [21], natural: 0 });
  expect(quiet).toMatchObject({ total: 21, crit: false, fumble: false, parts: [{ label: "к20 + Благословение", value: 15 }, { value: 6 }] });
  expect(quiet.face).toBeUndefined();
  expect(state().rollMode).toBe("normal");
});

it("counts the own critical dice of two damage types once, whatever the player has entered", () => {
  const paid = vi.fn(() => true), result = wound(paid);
  expect(state().physicalPrompt!.plan).toMatchObject({ kind: "damage", crit: true, groups: [
    { type: "piercing", flat: 3, dice: [{ d: 6 }, { d: 6 }] }, { type: "fire", flat: 0, dice: [{ d: 8 }, { d: 8 }] }] });
  // A total out of bounds and a closed window cost nothing.
  answer({ by: "self", totals: [16, 7] });
  expect(paid).not.toHaveBeenCalled();
  answer({ by: "hand", faces: [2, 5, 8, 1] });
  expect(paid).toHaveBeenCalledOnce();
  expect(result).toHaveBeenCalledWith(expect.objectContaining({ total: 19 }));
  expect(last()).toMatchObject({ total: 19, groups: [{ type: "piercing", total: 10 }, { type: "fire", total: 9 }], faces: [{ v: 2 }, { v: 5 }, { v: 8 }, { v: 1 }] });
  for (const input of [{ by: "hand", sums: [7, 9] }, { by: "self", totals: [10, 9] }] satisfies RollInput[]) {
    wound();
    answer(input);
    expect(last()).toMatchObject({ total: 19, crit: true, groups: [{ type: "piercing", total: 10, formula: "2к6 + 3" }, { type: "fire", total: 9, formula: "2к8" }] });
    expect(last().faces).toBeUndefined();
    expect(rollView(last()).physical).toBe(true);
  }
});

it("speaks of the sheet, not of the table, and lets it roll a single throw", () => {
  const choice = html(<OwnDiceMode/>);
  expect(choice.match(/data-dice-mode="(table|hand|self)"/g)).toHaveLength(3);
  expect(choice).not.toMatch(/стол/i);
  wound();
  answer({ by: "table", faces: [1, 1, 1, 1] });
  expect(rollView(last())).toMatchObject({ physical: false, total: 7 });
});

it("asks for every thrown again die at once, and takes nothing out of bounds", () => {
  const done = vi.fn();
  askFaces("Усиленное заклинание", [{ label: "Вместо 1", d: 6 }, { label: "Вместо 2", d: 8 }], done);
  expect(state().physicalPrompt!.plan!.groups.map(g => [g.label, g.dice[0]!.d])).toEqual([["Вместо 1", 6], ["Вместо 2", 8]]);
  answer({ by: "hand", faces: [7, 1] });
  expect(done).not.toHaveBeenCalled();
  answer({ by: "hand", faces: [5, 8] });
  answer({ by: "self", totals: [5, 8] });
  expect(done.mock.calls).toEqual([[[5, 8]], [[5, 8]]]);
});

it("keeps the setting of home away from the rolls of a hero at the table, and has it again at home", () => {
  const c = { ...state().chars[state().currentId!]!, created: true };
  expect(ownDice()).toBe(true);
  seatHero(c);
  const request = vi.fn(), leave = installTableRolls({ request });
  try {
    expect(ownDice()).toBe(false);
    rollFree(dice(2, 8));
    rollCheck("Атака", plus(6), { context: context() });
  } finally { leave(); }
  expect(request.mock.calls.map(([formula]) => formula)).toEqual(["2d8", "1d20+6"]);
  expect(state().physicalPrompt).toBeNull();
  leaveTable();
  expect(ownDice()).toBe(true);
  useStore.setState({ chars: { [c.id]: c } });
  rollFree(dice(2, 8));
  expect(state().physicalPrompt).toMatchObject({ formula: "2к8" });
});
