import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { blankCharacter, type Character } from "../../rules/character";
import { listedSpells } from "../../rules/listedSpells";
import { attackOffer } from "./attackOffer";
import { spellOffer } from "./BattleSpells";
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

it("keeps the same full map before initiative, while fighting and after reconnect", () => {
  const c = blankCharacter();
  for (const fighting of [false, true]) {
    const screen = renderToStaticMarkup(
      <TableProvider value={{ fighting, project: hero => hero, Combat: () => <div>Поле</div> }}>
        <CombatTab c={c} sheet={derive(c)} />
      </TableProvider>,
    );
    expect(screen).toContain("Поле");
    expect(screen).toContain("combat-battle");
    expect(screen).toContain("hud-dock");
    expect(screen).not.toContain("combat-flow");
    expect(screen).not.toContain("react-plate");
  }
  const solo = renderToStaticMarkup(
    <TableProvider value={{ Combat: () => <div>Поле</div> }}>
      <CombatTab c={c} sheet={derive(c)} />
    </TableProvider>,
  );
  expect(solo).not.toContain("combat-board");
  expect(solo).not.toContain("Поле");
});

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

it("uses the first affordable casting source and the projected turn to explain each choice", () => {
  const c = blankCharacter();
  c.classes = [{ classId: "wizard", level: 5, subclassId: "evocation", hpRolls: [] }];
  c.spells = ["shield", "burning-hands"].map(id => ({ id, classId: "wizard", prepared: true }));
  c.slotsUsed[0] = 4;
  const sheet = derive(c);
  const spells = listedSpells(c, sheet);
  const shield = spells.find(s => s.spell.id === "shield")!;
  const hands = spells.find(s => s.spell.id === "burning-hands")!;
  expect(spellOffer(c, sheet, hands)).toMatchObject({ price: "ячейка 2 ур.", economy: "action", reason: null });
  expect(spellOffer(c, sheet, hands).higher.map(s => s.id)).toEqual(["spellcasting:2", "spellcasting:3"]);
  c.turn = { action: "Атака" };
  expect(spellOffer(c, sheet, hands).reason).toMatch(/потрачено/);
  expect(spellOffer(c, sheet, shield)).toMatchObject({ economy: "reaction", reason: null });
  c.slotsUsed[1] = 3;
  c.slotsUsed[2] = 2;
  expect(spellOffer(c, sheet, shield).reason).toMatch(/Нет подходящей ячейки/);
  expect(spellOffer(c, sheet, shield).higher).toEqual([]);
});

it("offers real higher slots separately from pact magic and never upgrades a racial use", () => {
  const c = blankCharacter();
  c.raceId = "tiefling";
  c.classes = [
    { classId: "wizard", level: 5, subclassId: "evocation", hpRolls: [] },
    { classId: "warlock", level: 3, subclassId: "fiend", hpRolls: [] },
  ];
  c.spells = [{ id: "magic-missile", classId: "wizard", prepared: true }];
  const sheet = derive(c);
  const spells = listedSpells(c, sheet);
  const missile = spells.find(l => l.spell.id === "magic-missile")!;
  const racial = spells.find(l => l.resourceId === "infernal-hellish-rebuke")!;
  expect(spellOffer(c, sheet, racial).higher).toEqual([]);
  expect(spellOffer(c, sheet, missile).higher.map(s => s.id)).toEqual(["spellcasting:2", "pact", "spellcasting:3"]);
  c.slotsUsed[1] = 3;
  expect(spellOffer(c, sheet, missile).higher.map(s => s.id)).toEqual(["pact", "spellcasting:3"]);
});

it("quotes granted strikes and extra attacks without mutating the pool or using a second action", () => {
  const c = blankCharacter();
  c.classes = [{ classId: "fighter", level: 5, subclassId: "champion", hpRolls: [] }];
  const sheet = derive(c);
  const punch = sheet.attacks.find(a => a.uid === "unarmed")!;
  c.turn = { action: "Атака", attacks: 1, pool: { label: "Умение", left: 1 } };
  expect(attackOffer(c, sheet, punch).price).toBe("Атака 2 из 2");
  expect(c.turn.attacks).toBe(1);
  c.turn.attacks = 2;
  expect(attackOffer(c, sheet, punch).price).toBe("Умение");
  expect(c.turn.pool?.left).toBe(1);
  c.turn.outsideTurn = true;
  expect(attackOffer(c, sheet, punch).blocked).toBe("Доступно в свой ход");
});
