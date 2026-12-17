import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { blankCharacter, type Character } from "../../rules/character";
import { derive } from "../../rules/derive";
import { TableProvider } from "../../table/bridge";
import { CombatTab } from "./CombatTab";
import { SlotBalances } from "./CombatLayout";

function render(c: Character) {
  return renderToStaticMarkup(
    <TableProvider value={{ fighting: true, status: "connected", Combat: () => <div>Поле</div> }}>
      <CombatTab c={c} sheet={derive(c)} />
    </TableProvider>,
  );
}

it("uses the projected turn and real class counters without spending anything on entry", () => {
  const c = blankCharacter();
  c.classes = [{ classId: "monk", level: 5, subclassId: "open-hand", hpRolls: [] }];
  c.hp.current = 12;
  c.hp.temp = 7;
  c.conditions = ["poisoned"];
  c.used.ki = 2;
  c.turn = { action: "Атака", bonus: "Шквал ударов", outsideTurn: true };
  const before = structuredClone(c);
  const screen = render(c);
  expect(screen).toContain('data-testid="hud-turn"');
  expect(screen).toContain('data-kind="action" data-spent="true"');
  expect(screen).toContain('data-kind="bonus" data-spent="true"');
  expect(screen).toContain('data-kind="reaction" data-spent="false"');
  expect(screen).toContain("временные 7");
  expect(screen).toContain("hud-status");
  expect(screen).toContain("3/5");
  expect(screen).not.toContain("combat-attacks");
  expect(c).toEqual(before);
});

it("distinguishes a second action, exhausted slots and pact magic", () => {
  const c = blankCharacter();
  c.classes = [
    { classId: "wizard", level: 5, subclassId: "evocation", hpRolls: [] },
    { classId: "warlock", level: 3, subclassId: "fiend", hpRolls: [] },
  ];
  c.hp.current = 17;
  c.turn = { action: "Атака", extraActions: 1, reaction: "Щит" };
  c.slotsUsed[0] = 4;
  c.pactUsed = 1;
  const screen = render(c);
  expect(screen).toContain('data-kind="action" data-spent="false"');
  expect(screen).toContain('data-kind="reaction" data-spent="true"');
  expect(screen).toContain('data-spent="true" title="Ячейки 1 ур. · 0/4"');
  const detail = renderToStaticMarkup(<SlotBalances c={c} sheet={derive(c)} />);
  expect(detail).toContain("Договор · 2 ур. <b>1/2");
  expect(detail).toContain("3 ур. <b>2/2");
  const solo = renderToStaticMarkup(<CombatTab c={c} sheet={derive(c)} />);
  expect(solo).toContain("combat-attacks");
  expect(solo).not.toContain("battle-hud");
});
