import { expect, test, type Page } from "@playwright/test";
import { expectNoGarbage, expectNoOverflow, seedCharacter, watchErrors } from "./helpers";

const pointBuy = (page: Page) => page.getByLabel("Покупка характеристик", { exact: true });
const ability = (page: Page, a: string) => pointBuy(page).locator(`[data-ability=${a}]`);
const increase = (page: Page, a: string) => ability(page, a).getByRole("button", { name: "Увеличить:" });
const decrease = (page: Page, a: string) => ability(page, a).getByRole("button", { name: "Уменьшить:" });
const base = (page: Page, a: string) => ability(page, a).locator(".pb-base > b");

test("wizard point buy: costs, refunds, cap, mode drafts and back navigation", async ({ page }, info) => {
  const errors = watchErrors(page);
  await page.goto("/");
  await page.getByRole("button", { name: "+ Новый персонаж" }).click();
  for (let i = 0; i < 5 && await page.locator(".wiz-step-title").innerText() !== "Характеристики"; i++) {
    await page.locator(".wiz-footer").getByRole("button", { name: "Далее", exact: true }).click();
  }
  await expect(page.locator(".wiz-step-title")).toHaveText("Характеристики");
  const standard = await page.locator(".ability-row select").evaluateAll((els) => els.map((el) => (el as HTMLSelectElement).value));
  await page.getByRole("button", { name: "Покупка за 27 очков" }).click();
  await expect(pointBuy(page).getByRole("status")).toContainText("Осталось: 0 из 27");
  await expect(increase(page, "str")).toBeDisabled();
  await pointBuy(page).getByRole("button", { name: /Сбросить к 8/ }).click();
  await expect(pointBuy(page).getByRole("status")).toContainText("Осталось: 27 из 27");
  await expect(decrease(page, "str")).toBeDisabled();
  for (const a of ["str", "dex", "con"]) {
    for (let n = 8; n < 15; n++) await increase(page, a).click();
  }
  await expect(pointBuy(page).getByRole("status")).toContainText("Осталось: 0 из 27");
  await expect(increase(page, "int")).toBeDisabled();
  await expect(increase(page, "str")).toBeDisabled();
  await expect(ability(page, "str")).toContainText("Цена: 9");
  await expect(ability(page, "str")).toContainText("Лимит 15");
  await decrease(page, "str").click();
  await expect(pointBuy(page).getByRole("status")).toContainText("Осталось: 2 из 27");
  await expect(ability(page, "str")).toContainText("Цена: 7");
  await increase(page, "int").click();
  await expect(increase(page, "str")).toBeDisabled();
  await decrease(page, "int").click();
  await increase(page, "str").click();
  await expectNoOverflow(page, "wizard point buy");
  await expectNoGarbage(page, "wizard point buy");
  await page.screenshot({ path: `/tmp/pointbuy-${info.project.name}.png`, fullPage: true });
  await page.getByRole("button", { name: "Стандартный набор", exact: true }).click();
  expect(await page.locator(".ability-row select").evaluateAll((els) => els.map((el) => (el as HTMLSelectElement).value))).toEqual(standard);
  await page.getByRole("button", { name: "Покупка за 27 очков" }).click();
  await expect(base(page, "dex")).toHaveText("15");
  await expect(base(page, "int")).toHaveText("8");
  await page.locator(".wiz-footer").getByRole("button", { name: "Далее", exact: true }).click();
  await page.locator(".wiz-footer").getByRole("button", { name: "Назад", exact: true }).click();
  await expect(pointBuy(page)).toBeVisible();
  await expect(base(page, "dex")).toHaveText("15");
  expect(errors).toEqual([]);
});

test("editor preserves manual scores, explains invalid purchase and repairs it explicitly", async ({ page }) => {
  const errors = watchErrors(page);
  await seedCharacter(page, {
    id: "pointbuy-test", name: "Покупатель", created: true, raceId: "human",
    base: { str: 20, dex: 14, con: 13, int: 12, wis: 10, cha: 8 },
    classes: [{ classId: "fighter", subclassId: null, level: 1, hpRolls: [] }],
  });
  await page.getByRole("button", { name: "Меню", exact: true }).click();
  await page.getByRole("button", { name: /Редактировать/ }).click();
  await page.getByRole("button", { name: "Покупка", exact: true }).click();
  await expect(base(page, "str")).toHaveText("20");
  await expect(pointBuy(page)).toContainText("Значения вне диапазона");
  await expect(page.locator(".topbar").getByRole("button", { name: "Готово", exact: true })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Готово", exact: true }).last()).toBeDisabled();
  await pointBuy(page).getByRole("button", { name: /Сбросить к 8/ }).click();
  await increase(page, "str").click();
  const result = ability(page, "str").locator('.pb-final [data-score="ability"]');
  await expect(result.locator(".main-stat-label")).toHaveText("Итог");
  await expect(result.locator("b")).toHaveText("+0");
  await expect(result.locator("span:not(.main-stat-label,.main-visually-hidden)")).toHaveText("10"); // human +1 is free
  await expect(pointBuy(page).getByRole("status")).toContainText("Потрачено: 1 из 27");
  await page.getByRole("button", { name: "Вручную", exact: true }).click();
  const card = page.locator(".card", { has: page.getByRole("heading", { name: "Характеристики", exact: true }) });
  await expect(card.getByLabel("База · Сила")).toHaveValue("20");
  await page.getByRole("button", { name: "Покупка", exact: true }).click();
  await expect(base(page, "str")).toHaveText("9");
  await expectNoOverflow(page, "editor point buy");
  await expectNoGarbage(page, "editor point buy");
  await page.locator(".topbar").getByRole("button", { name: "Готово", exact: true }).click();
  await page.reload();
  const persisted = await page.evaluate(() => JSON.parse(localStorage.getItem("dnd-sheet-v1")!).state.chars["pointbuy-test"].base);
  expect(persisted).toEqual({ str: 9, dex: 8, con: 8, int: 8, wis: 8, cha: 8 });
  expect(errors).toEqual([]);
});
