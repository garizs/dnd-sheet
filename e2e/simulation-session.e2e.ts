import { test, expect, type Page } from "@playwright/test";
import { blankCharacter } from "../src/rules/character";
import { expectNoGarbage, expectNoOverflow, seedCharacter, tab, waitRoll, watchErrors } from "./helpers";

const fighter = () => ({ ...blankCharacter(), id: "simulation", name: "Симуляция боя", created: true, hp: { current: 30, temp: 0, maxOverride: 30 } });
const hp = (page: Page) => page.locator(".vital-hp");
const conditions = (page: Page) => page.getByRole("dialog",{name:"Состояния"});
const saved = (page: Page, id = "simulation") => page.evaluate((key) => JSON.parse(localStorage.getItem("dnd-sheet-v1")!).state.chars[key], id);
async function changeHp(page: Page, amount: number, kind: "Урон" | "Лечение" | "Врем.") {
  if (!await page.locator(".vital-entry").isVisible()) await hp(page).tap();
  const entry = page.locator(".vital-entry");
  await entry.getByRole("textbox").fill(String(amount));
  await entry.getByRole("button", { name: kind, exact: true }).tap();
}
async function rest(page: Page, kind: "Короткий отдых" | "Продолжительный отдых") {
  await page.getByRole("button", {name:"Отдых",exact:true}).tap();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: kind.split(" ")[0], exact: true }).tap();
  // With three sizes of Hit Dice the player chooses the distribution, up to one common limit.
  const regain = dialog.locator(".rest-regain");
  if (kind === "Продолжительный отдых" && await regain.isVisible()) {
    await expect(regain).toContainText("0 из 5");
    for (const [die, count] of [[10, 2], [8, 2], [12, 1]]) {
      const row = regain.locator(".rest-between", { has: page.getByText("к" + die, { exact:true }) });
      for (let i = 0; i < count; i++) await row.getByRole("button", { name:"Больше", exact:true }).tap();
    }
    await expect(regain).toContainText("5 из 5");
    await expect(regain.locator("button[aria-label='Больше']:enabled")).toHaveCount(0);
  }
  await dialog.getByRole("button", { name: "Завершить " + kind.toLowerCase(), exact: true }).tap();
  await expect(dialog.getByRole("heading", {name:kind,exact:true})).toBeVisible();
  await dialog.getByRole("button", {name:"Готово",exact:true}).tap();
}

test("rage ends when damage drops the barbarian to zero, including after reload and healing", async ({ page }) => {
  const c = fighter();
  c.classes = [{ classId: "barbarian", subclassId: null, level: 5, hpRolls: [] }];
  c.toggles.rage = true;
  await seedCharacter(page, c);
  await tab(page, "Бой");
  await changeHp(page, 30, "Урон");
  expect((await saved(page)).toggles.rage).toBe(false);
  await changeHp(page, 3, "Лечение");
  await page.reload();
  await tab(page, "Бой");
  expect((await saved(page)).toggles.rage).toBe(false);
  await expect(hp(page)).toHaveAccessibleName("Хиты 3 из 30");
  await expect(page.getByRole("button", {name:/Завершить ярость/})).toHaveCount(0);
});

for (const kind of ["Короткий отдых", "Продолжительный отдых"] as const) {
  test(`${kind} ends a one-minute rage and one-minute concentration`, async ({ page }) => {
    const c = fighter();
    c.classes = [{ classId: "barbarian", subclassId: null, level: 5, hpRolls: [] }];
    c.toggles.rage = true;
    // Testing independently tracked effects even on an imported character.
    c.concentration = "bless";
    await seedCharacter(page, c);
    await tab(page, "Бой");
    await rest(page, kind);
    expect.soft((await saved(page)).toggles.rage).toBe(false);
    expect.soft((await saved(page)).concentration).toBeNull();
    await expectNoOverflow(page, kind);
  });
}

for (const name of ["Недееспособный", "Парализованный", "Окаменевший", "Ошеломлённый", "Бессознательный"]) {
  test(`${name} ends concentration immediately`, async ({ page }) => {
    await seedCharacter(page, { ...fighter(), concentration: "bless" });
    await tab(page, "Бой");
    await expect(page.locator(".effect-stop")).toBeVisible();
    await page.getByRole("button",{name:"Состояния",exact:true}).tap();
    await conditions(page).getByRole("button", {name,exact:true}).tap();
    await conditions(page).getByRole("button",{name:"Закрыть",exact:true}).tap();
    expect((await saved(page)).concentration).toBeNull();
    await expect(page.locator(".effect-stop")).toHaveCount(0);
  });
}

test("lifting exhaustion four increases maximum HP without restoring current HP", async ({ page }) => {
  await seedCharacter(page, fighter());
  await tab(page, "Бой");
  await page.getByRole("button",{name:"Состояния",exact:true}).tap();
  for (let n = 0; n < 4; n++) await conditions(page).getByRole("button", { name: "Больше" }).click();
  await expect(hp(page)).toHaveAttribute("aria-label","Хиты 15 из 15");
  await page.reload();
  await tab(page, "Бой");
  await page.getByRole("button",{name:"Состояния",exact:true}).tap();
  await conditions(page).getByRole("button", { name: "Меньше", exact:true }).tap();
  await conditions(page).getByRole("button",{name:"Закрыть",exact:true}).tap();
  expect((await saved(page)).hp.current).toBe(15);
  await expect(hp(page)).toHaveAccessibleName("Хиты 15 из 30");
});

test("80 phone actions preserve two characters, temporary HP, hit dice and class resources across rests and reloads", async ({ page }) => {
  test.setTimeout(180_000);
  const errors = watchErrors(page);
  const c = fighter();
  c.classes = [
    { classId: "fighter", subclassId: null, level: 5, hpRolls: [] },
    { classId: "monk", subclassId: null, level: 3, hpRolls: [] },
    { classId: "barbarian", subclassId: null, level: 2, hpRolls: [] },
  ];
  c.hp = { current: 100, temp: 0, maxOverride: 100 };
  c.hitDiceUsed = { 10: 5, 8: 3, 12: 2 };
  c.used = { "second-wind": 1, "action-surge": 1, ki: 3, rage: 2 };
  await seedCharacter(page, c);
  const other = { ...fighter(), id: "other", name: "Другой персонаж", notes: "Не менять", hp: { current: 13, temp: 2, maxOverride: 30 } };
  await page.evaluate((ch) => {
    const raw = JSON.parse(localStorage.getItem("dnd-sheet-v1")!);
    raw.state.chars[ch.id] = ch;
    raw.state.animateDice = false;
    localStorage.setItem("dnd-sheet-v1", JSON.stringify(raw));
  }, other);
  await page.reload();
  await tab(page, "Бой");
  let expected = 100;
  for (let i = 0; i < 20; i++) {
    const temp = i % 5 + 1;
    const damage = i % 7 + 2;
    const heal = i % 3 + 1;
    await changeHp(page, temp, "Врем.");
    await changeHp(page, damage, "Урон");
    expected = Math.max(0, expected - Math.max(0, damage - temp));
    const remainingTemp = Math.max(0, temp - damage);
    await changeHp(page, heal, "Лечение");
    expected = Math.min(100, expected + heal);
    // Remove a surviving temp pool before the next independently modelled encounter.
    if (remainingTemp) await page.getByRole("button", { name: "Убрать временные хиты" }).click();
    expect((await saved(page)).hp).toEqual({ current: expected, temp: 0, maxOverride: 100 });
    await page.getByRole("button", { name: "Завершить ход", exact:true }).tap();
    await page.getByRole("button", { name: "Следующий ход", exact:true }).tap();
    if (i % 5 === 4) {
      await expectNoOverflow(page, `encounter ${i}`);
      await page.reload();
      await tab(page, "Бой");
      expect((await saved(page)).hp.current).toBe(expected);
    }
  }
  await rest(page, "Короткий отдых");
  const short = await saved(page);
  expect(short.hp.current).toBe(expected);
  expect(short.hitDiceUsed).toEqual({ 10: 5, 8: 3, 12: 2 });
  expect(short.used).toEqual({ rage: 2 });
  await rest(page, "Продолжительный отдых");
  const long = await saved(page);
  expect(long.hp.current).toBe(100);
  expect(long.used).toEqual({});
  expect(long.hitDiceUsed).toEqual({ 10:3, 8:1, 12:1 });
  expect(Object.values(long.hitDiceUsed).reduce((sum: number, n) => sum + Number(n), 0)).toBe(5);
  await page.getByRole("button", { name: "К списку" }).click();
  await page.getByRole("button", { name: /^Другой персонаж(?:\s|$)/ }).click();
  await tab(page, "Бой");
  expect((await saved(page, "other")).hp).toEqual(other.hp);
  await changeHp(page, 6, "Урон");
  expect((await saved(page, "other")).hp.current).toBe(9);
  expect((await saved(page)).hp.current).toBe(100);
  await expectNoGarbage(page, "second hero after a long session");
  await expectNoOverflow(page, "second hero after a long session");
  expect(errors).toEqual([]);
});

for (const [spell, slot] of [["suggestion", undefined], ["hex", 3], ["hunters-mark", 5]] as const) {
  test(`short rest preserves longer concentration ${spell} slot ${slot ?? "base"}`, async ({ page }) => {
    await seedCharacter(page, { ...fighter(), concentration: spell, ...(slot ? { concentrationSlot: slot } : {}) });
    await tab(page, "Бой");
    await rest(page, "Короткий отдых");
    expect((await saved(page)).concentration).toBe(spell);
    await page.reload();
    expect((await saved(page)).concentration).toBe(spell);
    if (slot) expect((await saved(page)).concentrationSlot).toBe(slot);
  });
}

test("a general saving-throw item bonus applies to death saves", async ({ page }) => {
  await page.addInitScript(() => {
    crypto.getRandomValues = (<T extends ArrayBufferView | null>(array: T): T => {
      if (array instanceof Uint32Array) array.fill(Math.floor(0.425 * 4294967296));
      return array;
    }) as typeof crypto.getRandomValues;
  });
  const c = fighter();
  c.hp.current = 0;
  c.inventory = [{ uid: "ring", baseId: null, magicId: "ring-of-protection", custom: null, qty: 1, equipped: true, attuned: true }];
  await seedCharacter(page, c);
  await tab(page, "Бой");
  await page.getByRole("button", { name: /^Спасбросок от смерти/ }).click();
  const roll = await waitRoll(page);
  await expect(roll.locator(".total")).toHaveText("10"); // natural 9 plus Ring of Protection +1
  expect((await saved(page)).deathSaves).toMatchObject({ ok: 1, fail: 0 });
});
