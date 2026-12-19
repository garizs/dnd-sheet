import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { ACTS } from "../data/acts";
import { catalog } from "../data/catalog";
import { actCards, resolveAct } from "../rules/acts";
import { blankCharacter } from "../rules/character";
import { derive } from "../rules/derive";
import { actGuidance, requiresManual } from "../rules/manualActs";
import { installTableSession, useStore } from "../state/store";
import { abilityAim } from "../table/abilityAim";
import { installTableActs } from "../table/bridge";
import { heroProfile } from "../table/profile";
import { ActCardView, ActRow, applyCard, canPayResources, requestTableCards, rollCardDice, spendCost } from "./Acts";

const initial = useStore.getState();
const close: (() => void)[] = [];
afterEach(() => {
  for (const dispose of close.splice(0)) dispose();
  useStore.setState(initial);
});
const personal = !!catalog.subclasses["psi-warrior"];

it.each([false, true])("keeps the exact manual variants safe in the row, full card, hit chips and direct commands, connected=%s", connected => {
  const c = blankCharacter();
  const sheet = derive(c);
  useStore.setState({ chars: { [c.id]: c }, currentId: c.id });
  const send = vi.fn(), change = vi.fn();
  if (connected) close.push(installTableActs(send), installTableSession({ id: c.id, read: () => c, change }));
  const before = structuredClone(c);
  let manual = 0;
  for (const [id, guide] of Object.entries(actGuidance)) {
    const [key, variant] = id.split("#");
    const def = [ACTS[key]].flat()[Number(variant)];
    expect(def, id).toBeDefined();
    const card = resolveAct(def, Number(variant), { key, name: "Проверка", desc: [], source: "Книга", level: 1 }, sheet, c)!;
    const row = renderToStaticMarkup(<ActRow {...{ card, c, sheet }} />);
    const full = renderToStaticMarkup(<ActCardView {...{ card, c, sheet }} />);
    expect(row, id).toContain(guide!.hint);
    expect(full, id).toContain(guide!.hint);
    if (guide?.mode === "choice") {
      expect(row).toContain("Выбрать");
      expect(full).toContain(card.attacks ? "Дать атаку" : "Базовый вариант");
    }
    if (!requiresManual(id)) continue;
    manual++;
    expect(row).toContain("Вручную");
    expect(full).toContain("Вручную с мастером");
    expect(full).not.toMatch(/>Использовать|>На карте|появится чипом|кнопка спишет/);
    if (guide?.otherReaction) expect(full).not.toMatch(/Отметить только реакцию|Действия в бою/);
    expect(card.on).toBeUndefined();
    expect(abilityAim(card, sheet)).toBeUndefined();
    applyCard(c, sheet, card);
    applyCard(c, sheet, card, true);
    expect(spendCost(c, sheet, card)).toBeNull();
    rollCardDice(c, sheet, card);
    expect(requestTableCards(c, sheet, [card], () => { throw new Error(id); })).toBe(true);
  }
  expect(manual).toBe(43);
  expect(send).not.toHaveBeenCalled();
  expect(change).not.toHaveBeenCalled();
  expect(useStore.getState().chars[c.id]).toStrictEqual(before);
  expect(useStore.getState().lastRoll).toBeNull();
});

it.skipIf(!personal)("offers actual counters and both slot sources without forcing one option or an extra charge", () => {
  const c = blankCharacter();
  c.classes = [
    { classId: "fighter", level: 7, subclassId: "psi-warrior", hpRolls: [] },
    { classId: "druid", level: 3, subclassId: "moon", hpRolls: [] },
    { classId: "warlock", level: 2, subclassId: "fiend", hpRolls: [] },
  ];
  c.used["act:psi-warrior-telekinetic-adept"] = 1;
  const sheet = derive(c);
  const cards = actCards(c, sheet, ACTS);
  const full = (id: string) => renderToStaticMarkup(<ActCardView {...{ c, sheet }} card={cards.find(card => card.id === id)!} />);
  const repeated = full("psi-warrior-telekinetic-adept#0");
  expect(repeated).toContain('data-counter="act:psi-warrior-telekinetic-adept"');
  expect(repeated).toContain('data-counter="psi-warrior-psionic-dice"');
  const moon = full("moon-combat-wild-shape#1");
  for (const key of ["level-1", "level-2", "pact"]) expect(moon).toContain(`data-counter="${key}"`);
  expect(heroProfile(c).abilities.some(a => a.id === "moon-combat-wild-shape#1")).toBe(true);
});

it.skipIf(!personal)("retains poison immunity and applies only the racial armor restriction to flight", () => {
  const c = blankCharacter();
  c.raceId = "yuan-ti-pureblood";
  expect(heroProfile(c).abilities).toContainEqual(expect.objectContaining({ id: "trait:poison-immunity#0", economy: "passive" }));
  expect(derive(c).resists).not.toContain("poison");
  c.raceId = "aarakocra";
  for (const baseId of ["leather-armor", "hide-armor", "chain-mail"]) {
    c.inventory = [{ uid: "armor", baseId, custom: null, qty: 1, magicId: null, equipped: true, attuned: false }];
    expect(heroProfile(c).travel?.speeds?.fly).toBe(baseId === "leather-armor" ? 50 : undefined);
    c.inventory[0].equipped = false;
    expect(heroProfile(c).travel?.speeds?.fly).toBe(50);
  }
});

it("checks the combined cost of on-hit abilities before charging any of them", () => {
  const c = blankCharacter();
  c.classes = [{ classId: "monk", level: 3, subclassId: null, hpRolls: [] }];
  const sheet = derive(c);
  const card = resolveAct({ economy: "none", cost: { res: "ki" }, summary: "Тест" }, 0,
    { key: "one", name: "Проверка", desc: [], source: "Книга", level: 1 }, sheet, c)!;
  const cards = [card, { ...card, id: "two#0", key: "two" }];
  c.used.ki = 1;
  expect(canPayResources(c, cards)).toBe(true);
  c.used.ki = 2;
  expect(canPayResources(c, [card])).toBe(true);
  expect(canPayResources(c, cards)).toBe(false);
  expect(c.used.ki).toBe(2);
});
