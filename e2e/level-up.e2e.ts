import { test, expect, type Page } from "@playwright/test";
import { closeSheet, expectNoOverflow, seedCharacter, tab, watchErrors } from "./helpers";

const hero = {
  id: "up", name: "Север", raceId: "human", created: true,
  base: { str: 15, dex: 13, con: 13, int: 10, wis: 12, cha: 8 },
  classes: [{ classId: "fighter", subclassId: null, level: 2, hpRolls: [] }],
  hp: { current: 15, temp: 2, maxOverride: null }, used: { "second-wind": 1 },
};
const read = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("dnd-sheet-v1")!).state.chars.up);
async function openLevel(page: Page) {
  const notice = page.locator(".notice");
  if (await notice.count()) await notice.getByRole("button", { name: "Скрыть" }).click();
  await page.getByRole("button", { name: "Меню" }).click();
  await page.getByRole("button", { name: /Повысить уровень/ }).click();
  return page.getByRole("button", { name: "Повысить уровень", exact: true });
}

test("level up preserves damage and spent resources, cancel discards the entire draft", async ({ page }) => {
  const errors = watchErrors(page);
  await seedCharacter(page, hero);
  const initial = await read(page);
  const button = await openLevel(page);
  await expect(next(page)).toBeDisabled();
  await page.getByLabel("Подкласс").selectOption("champion");
  await expect(page.locator(".level-up")).toContainText("Среднее 6");
  await page.getByRole("button", { name: "Отмена" }).click();
  expect(await read(page)).toEqual(initial);
  await openLevel(page);
  await page.getByLabel("Подкласс").selectOption("champion");
  await expectNoOverflow(page, "subclass");
  await next(page).click();
  await expect(page.locator('[data-feature="improved-critical"]')).toBeVisible();
  await expect(page.locator(".level-up")).toHaveAttribute("data-step", "review");
  await button.click();
  expect(await read(page)).toMatchObject({
    classes: [{ classId: "fighter", level: 3, subclassId: "champion" }],
    hp: { current: 23, temp: 2 }, used: hero.used,
  });
  await openLevel(page);
  await next(page).click();
  await expect(next(page)).toBeDisabled();
  const str = page.locator(".level-up .chip").filter({ hasText: /СИЛ/ });
  await str.click();
  await expect(next(page)).toBeDisabled();
  await str.click();
  await expectNoOverflow(page, "ability score increase");
  await page.screenshot({ path: "e2e/shots/level-up.png" });
  await next(page).click();
  await button.click();
  await page.reload();
  expect(await read(page)).toMatchObject({
    classes: [{ classId: "fighter", level: 4, subclassId: "champion" }],
    asi: { "fighter:4": { kind: "asi", abilities: { str: 2 } } }, hp: { current: 31, temp: 2 },
  });
  expect(errors).toEqual([]);
});

test("spell selection belongs to the draft, closing the level dialog leaves the spellbook unchanged", async ({ page }) => {
  const errors = watchErrors(page);
  await seedCharacter(page, { ...hero, classes: [{ classId: "wizard", subclassId: null, level: 1, hpRolls: [] }] });
  const initial = await read(page);
  await openLevel(page);
  await page.getByLabel("Подкласс").selectOption("evocation");
  await next(page).click();
  await chooseSpell(page, "fire-bolt");
  await expect(page.getByRole("dialog")).toContainText("1/3");
  await page.getByRole("button", { name: "Назад" }).click();
  await expect(page.getByLabel("Подкласс")).toHaveValue("evocation");
  await closeSheet(page);
  expect(await read(page)).toEqual(initial);
  expect(errors).toEqual([]);
});

const conclude = (page: Page) => page.getByRole("button", { name: "К итогам", exact: true });
const next = (page: Page) => page.getByRole("dialog").getByRole("button", { name: "Далее", exact: true });
async function chooseSpell(page: Page, id: string) {
  await page.locator(`.game-row:has([data-art="spell:${id}"])`).getByRole("button", { name: /^Выбрать:/ }).click();
}
async function sheetFits(page: Page) {
  await expectNoOverflow(page, "level-up dialog");
  expect(await page.getByRole("dialog").evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
}
const clericSpells = ["guidance", "light", "sacred-flame"];

test("Life cleric 2→3 previews new domain spells without spending slots or requiring full preparation", async ({ page }) => {
  const errors = watchErrors(page);
  await seedCharacter(page, { ...hero, classes: [{ classId: "cleric", subclassId: "life", level: 2, hpRolls: [] }],
    slotsUsed: [1, 0, 0, 0, 0, 0, 0, 0, 0], spells: clericSpells.map((id) => ({ id, classId: "cleric", prepared: true })) });
  const button = await openLevel(page);
  await next(page).click();
  if (await page.locator('[data-step="features"]').count()) await next(page).click();
  const wizard = page.locator(".level-up");
  await expect(wizard).toHaveAttribute("data-step", "review");
  await expect(wizard).toContainText("Малое восстановление");
  await wizard.getByText("Божественное оружие", { exact: true }).click();
  const readSpell = page.getByRole("dialog").last();
  await expect(readSpell).toContainText(/II|2 уровня/);
  await expect(readSpell).toContainText(/бонусное действие/i);
  await expect(readSpell).toContainText(/силов/i);
  await expectNoOverflow(page, "domain spell");
  await closeSheet(page);
  await sheetFits(page);
  await button.click();
  await page.reload();
  const saved = await read(page);
  expect(saved.classes[0].level).toBe(3);
  expect(saved.spells).toHaveLength(3);
  expect(saved.slotsUsed.slice(0, 2)).toEqual([1, 0]);
  // Daily preparation is now a separate draft. Neither a domain spell nor
  // opening the rest dialog should spend a slot or use a preparation place.
  await tab(page, "Магия");
  await page.getByRole("button", { name: "Подготовка", exact: true }).click();
  const prepare = page.locator(".rest-modal");
  const book = prepare.locator(".rest-book .rest-die[aria-expanded=false]");
  if (await book.count()) await book.click();
  const expand = async (n: number) => {
    const control = prepare.locator(`[data-spell-level="${n}"] > button[aria-expanded=false]`);
    if (await control.count()) await control.click();
  };
  await expand(2);
  const granted = prepare.locator('.game-row:has([data-art="spell:spiritual-weapon"])');
  await expect(granted).toBeVisible();
  await expect(granted.getByRole("checkbox")).toHaveCount(0);
  await expand(1);
  await prepare.getByRole("checkbox", { name: "Подготовка · Лечащее слово" }).click();
  await expect(prepare.locator(".sheet-footer")).toContainText("1/4");
  expect((await read(page)).slotsUsed.slice(0, 2)).toEqual([1, 0]);
  await prepare.getByRole("button", { name: "Завершить отдых и подготовить" }).click();
  await page.reload();
  const prepared = await read(page);
  expect(prepared.spells).toHaveLength(4);
  expect(prepared.spells).toContainEqual(expect.objectContaining({ id: "healing-word", prepared: true }));
  expect(errors).toEqual([]);
});

test("new Knowledge domain requires two languages, two skills and three cantrips, none leak before apply", async ({ page }) => {
  const errors = watchErrors(page);
  await seedCharacter(page, hero);
  const original = await read(page);
  const button = await openLevel(page);
  const cls = page.getByLabel("Повысить уровень класса");
  await expect(cls.locator('option[value="wizard"]')).toBeDisabled();
  await cls.selectOption("cleric");
  await page.getByLabel("Подкласс").selectOption("knowledge");
  await next(page).click();
  const panel = page.locator('[data-feature="knowledge-blessings-of-knowledge"]');
  await expect(next(page)).toBeDisabled();
  for (const group of [0, 1]) {
    const chips = panel.locator(".chips").nth(group).getByRole("button");
    await chips.nth(0).click();
    await chips.nth(1).click();
  }
  await sheetFits(page);
  await next(page).click();
  await expect(conclude(page)).toBeDisabled();
  for (const id of clericSpells) await chooseSpell(page, id);
  await conclude(page).click();
  expect(await read(page)).toEqual(original);
  await sheetFits(page);
  // The button lies where «К итогам» was: a second tap within 270 ms is not a decision, see protectTap in Sheet.tsx.
  await page.waitForTimeout(300);
  await button.click();
  await page.reload();
  const saved = await read(page);
  expect(saved.classes[1]).toMatchObject({ classId: "cleric", level: 1, subclassId: "knowledge" });
  for (const i of [0, 1]) expect(new Set(saved.choices["knowledge-blessings-of-knowledge#" + i]).size).toBe(2);
  expect(saved.spells).toHaveLength(3);
  expect(errors).toEqual([]);
});

test("Battle Master learns exactly three maneuvers and an artisan tool with a description before choosing", async ({ page }) => {
  const errors = watchErrors(page);
  await seedCharacter(page, hero);
  const button = await openLevel(page);
  await page.getByLabel("Подкласс").selectOption("battle-master");
  await next(page).click();
  const maneuvers = page.locator('[data-owner="battle-master-maneuvers"]');
  await maneuvers.getByRole("button", { name: /Описание/ }).first().click();
  await expect(page.locator("dialog[open]")).toHaveCount(2);
  await expect(page.getByRole("dialog").last()).not.toBeEmpty();
  await closeSheet(page);
  const boxes = maneuvers.getByRole("checkbox");
  for (const i of [0, 1, 2]) await boxes.nth(i).check();
  await expect(boxes.nth(3)).toBeDisabled();
  await expect(next(page)).toBeDisabled();
  await page.locator('[data-feature="battle-master-student-of-war"] .chips button').first().click();
  await sheetFits(page);
  await next(page).click();
  await page.getByRole("button", { name: "Назад" }).click();
  await expect(boxes.nth(1)).toBeChecked();
  await next(page).click();
  await button.click();
  const saved = await read(page);
  expect(saved.choices["battle-master-maneuvers"]).toHaveLength(3);
  expect(saved.choices["battle-master-student-of-war#0"]).toHaveLength(1);
  expect(errors).toEqual([]);
});

test("feat with an ability choice requires its subchoice and survives a reload", async ({ page }) => {
  const errors = watchErrors(page);
  await seedCharacter(page, { ...hero, classes: [{ classId: "fighter", level: 3, subclassId: "champion", hpRolls: [] }] });
  const button = await openLevel(page);
  await next(page).click();
  await page.getByRole("button", { name: "Черта", exact: true }).click();
  await page.getByLabel("Выберите черту").selectOption("resilient");
  await expect(next(page)).toBeDisabled();
  await expect(page.locator(".feat-description")).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: /^МДР / }).click();
  await sheetFits(page);
  await next(page).click();
  await button.click();
  await page.reload();
  expect((await read(page)).choices["feat:resilient#0"]).toEqual(["wis"]);
  expect(errors).toEqual([]);
});

test("wizard 19→20 uses one signature spell without spending the other or any slot", async ({ page }) => {
  const errors = watchErrors(page);
  await seedCharacter(page, { ...hero, classes: [{ classId: "wizard", level: 19, subclassId: "evocation", hpRolls: [] }],
    spells: ["fire-bolt", "light", "mage-hand", "prestidigitation", "minor-illusion", "magic-missile", "web", "fireball", "fly"]
      .map((id) => ({ classId: "wizard", id, prepared: false })),
  });
  const apply = await openLevel(page);
  await next(page).click();
  await expect(conclude(page)).toBeDisabled();
  await page.getByLabel("Поиск заклинаний").fill("shield");
  await chooseSpell(page, "shield");
  await page.getByLabel("Поиск заклинаний").fill("alarm");
  await chooseSpell(page, "alarm");
  await conclude(page).click();
  await expect(next(page)).toBeDisabled();
  const choices = page.locator('[data-owner="signature-spell"]');
  await choices.getByRole("button", { name: "Выбрать · Огненный шар" }).click();
  await choices.getByRole("button", { name: "Выбрать · Полёт" }).click();
  await sheetFits(page);
  await next(page).click();
  await apply.click();
  await page.reload();
  await page.locator(".bottomnav button", { hasText: "Магия" }).click();
  const circle = page.locator('[data-spell-level="3"] > button[aria-expanded=false]');
  if (await circle.count()) await circle.click();
  await page.locator('.game-row-main:has([data-art="spell:fireball"])').first().click();
  await page.getByRole("button", { name: "К применению" }).click();
  await expect(page.getByRole("button", { name: /^Фирменное III / })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: /Наложить и бросить/ }).click();
  const saved = await read(page);
  expect(saved.used["signature-spell:fireball"]).toBe(1);
  expect(saved.used["signature-spell:fly"]).toBeUndefined();
  expect(saved.slotsUsed).toEqual(Array(9).fill(0));
  expect(errors).toEqual([]);
});

test("backtracking from an Eldritch Knight to a Champion discards the abandoned subclass spells", async ({ page }) => {
  const errors = watchErrors(page);
  await seedCharacter(page, hero);
  const button = await openLevel(page);
  await page.getByLabel("Подкласс").selectOption("eldritch-knight");
  await next(page).click();
  await chooseSpell(page, "fire-bolt");
  await expect(page.getByRole("dialog")).toContainText("1/2");
  await page.getByRole("button", { name: "Назад" }).click();
  await page.getByLabel("Подкласс").selectOption("champion");
  await page.getByRole("button", { name: "Изменить", exact: true }).click();
  await next(page).click();
  await button.click();
  await page.reload();
  const saved = await read(page);
  expect(saved.classes[0].subclassId).toBe("champion");
  expect(saved.spells).toEqual([]);
  expect(errors).toEqual([]);
});
