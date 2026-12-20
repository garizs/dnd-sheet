import { smallest } from "../tools/mobile/viewports.mjs";
import { test, expect, type Page } from "@playwright/test";
import { expectNoOverflow, tab, watchErrors } from "./helpers";

const next = (page: Page) => page.locator(".wiz-footer button").filter({ hasText: /^(Далее|Взять и дальше)$/ }).click();
const step = (page: Page) => page.locator(".wiz-step-title").innerText();
const current = (page: Page) => page.evaluate(() => {
  const state = JSON.parse(localStorage.getItem("dnd-sheet-v1")!).state;
  return state.chars[state.currentId];
});

test("custom background, book template, editing and persistence", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/");
  await page.getByRole("button", { name: "+ Новый персонаж" }).click();
  for (let i = 0; i < 8 && await step(page) !== "Предыстория"; i++) await next(page);
  await page.getByText("Изменить «Солдат»", { exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Название предыстории")).toHaveValue("Солдат");
  await expect(dialog.getByLabel("Добавить навык")).toBeDisabled();
  await dialog.getByText("Отмена", { exact: true }).click();
  await page.getByText("+ Своя предыстория", { exact: true }).click();
  await dialog.getByLabel("Название предыстории").fill("Картограф");
  await dialog.getByLabel("Описание").fill("Составляю карты подземных рек");
  await dialog.getByLabel("Особенность предыстории").fill("Знаком с проводниками");
  for (const id of ["arcana", "nature"]) await dialog.getByLabel("Добавить навык").selectOption(id);
  const pick = dialog.getByLabel("Добавить язык или инструмент");
  await pick.selectOption("languages:elvish");
  await pick.selectOption("tools:cartographers-tools");
  await expect(pick).toBeDisabled();
  await dialog.getByLabel("Снаряжение предыстории").selectOption("sage");
  await expectNoOverflow(page, "custom background");
  await page.screenshot({ path: "e2e/shots/custom.png" });
  await dialog.getByText("Сохранить", { exact: true }).click();
  await next(page);
  await expect(page.locator(".content")).toContainText("Магия, Природа");
  for (let i = 0; i < 8 && await step(page) !== "Готово!"; i++) await next(page);
  await page.getByText("Начать играть", { exact: true }).click();
  await page.reload();
  await tab(page, "Лор");
  await expect(page.locator(".content")).toContainText("Составляю карты");
  await page.getByText("Изменить свою предысторию").click();
  await dialog.getByLabel("Название предыстории").fill("Следопыт глубин");
  await dialog.getByText("Сохранить", { exact: true }).click();
  await tab(page, "Умения");
  await expect(page.locator(".content")).toContainText("Следопыт глубин");
  await page.locator("summary").filter({ hasText: "Предыстория · Следопыт глубин" }).click();
  await expect(page.getByText("Знаком с проводниками", { exact: true })).toBeVisible();
  await tab(page, "Лист");
  await expect(page.locator(".content")).toContainText("Эльфийский");
  const c = await current(page);
  expect(c.money.gp).toBe(10);
  expect(c.customBackground.tools).toEqual(["cartographers-tools"]);
  expect(c.skills).toHaveLength(2);
  expect(errors).toEqual([]);
});

for (const name of ["Варвар", "Бард", "Жрец", "Друид", "Воин", "Монах", "Паладин", "Следопыт", "Плут", "Чародей", "Колдун", "Волшебник", "Изобретатель"]) {
  test(`quick build · ${name}`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/");
    await page.getByRole("button", { name: "+ Новый персонаж" }).click();
    await page.locator(".choice .game-row-title").filter({ hasText: new RegExp(`^${name}$`) }).click();
    for (let i = 0; i < 16 && await step(page) !== "Готово!"; i++) await next(page);
    await page.getByText("Начать играть", { exact: true }).click();
    await expect(page.locator(".topbar")).toContainText(name);
    await expect(page.locator(".main-questions")).toHaveCount(0);
    const c = await current(page);
    expect(c.hp.current).toBeGreaterThan(0);
    if (["Жрец", "Чародей", "Колдун"].includes(name)) expect(c.classes[0].subclassId).toBeTruthy();
    if (["Бард", "Жрец", "Друид", "Чародей", "Колдун", "Волшебник", "Изобретатель"].includes(name))
      expect(c.spells.some((s: { prepared: boolean }) => s.prepared)).toBe(true);
    expect(errors).toEqual([]);
  });
}

test("a book background can be customized on a narrow phone without losing the player's draft", async ({ page }) => {
  const errors = watchErrors(page);
  await page.setViewportSize(smallest);
  await page.goto("/");
  await page.getByRole("button", { name: "+ Новый персонаж" }).click();
  for (let i = 0; i < 8 && await step(page) !== "Предыстория"; i++) await next(page);
  const search = page.getByLabel("Поиск предыстории");
  await search.fill("Мудрец");
  await page.locator(".choice .game-row-title", { hasText: "Мудрец" }).click();
  await page.getByRole("button", { name: "Изменить «Мудрец»" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Название предыстории").fill("Архивариус");
  await dialog.getByRole("button", { name: "Убрать: История" }).click();
  await dialog.getByLabel("Добавить навык").selectOption("nature");
  await dialog.getByLabel("Взять особенность из книги").selectOption("soldier");
  await expect(dialog.getByLabel("Особенность предыстории")).toHaveValue(/Воинское звание/);
  expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await dialog.getByRole("button", { name: "Сохранить" }).click();
  await page.locator(".choice .game-row-title", { hasText: "Мудрец" }).click();
  expect((await current(page)).backgroundId).toBe("sage");
  await page.getByText("Вернуться к своей предыстории").click();
  await expect(dialog.getByLabel("Название предыстории")).toHaveValue("Архивариус");
  await dialog.getByRole("button", { name: "Сохранить" }).click();
  const c = await current(page);
  expect(c.backgroundId).toBeNull();
  expect(c.customBackground).toMatchObject({ skills: ["arcana", "nature"], equipmentId: "sage" });
  expect(errors).toEqual([]);
});
