import { expect, test } from "@playwright/test";
import { closeSheet, expectNoOverflow, seedCharacter, waitRoll } from "./helpers";

const wizard = {
  id: "combat-spells", name: "Ирис", created: true, raceId: "human",
  base: { str: 10, dex: 14, con: 14, int: 16, wis: 10, cha: 10 },
  classes: [{ classId: "wizard", subclassId: "evocation", level: 5, hpRolls: [] }],
  spells: ["magic-missile", "fire-bolt", "misty-step", "shield", "fireball", "darkness"].map(id =>
    ({ id, classId: "wizard", prepared: id !== "darkness" })),
};

test("theme follows the system, persists a personal shade and keeps hero data separate", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  const root = page.locator("html");
  await expect(root).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "Оформление" }).click();
  await page.getByRole("button", { name: "Система" }).click();
  await page.getByRole("button", { name: "Готово" }).click();
  await expect(root).toHaveAttribute("data-theme", "light");
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(root).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "Оформление" }).click();
  for (const name of ["Кремовый", "Песочный", "Бежевый", "Пудровый", "Персиковый", "Айвори"]) {
    const swatch = page.getByRole("button", { name, exact: true });
    await swatch.click();
    await expect(swatch).toHaveAttribute("aria-pressed", "true");
  }
  await expectNoOverflow(page, "palette");
  await page.getByLabel("Свой цвет").fill("#172937");
  await page.getByRole("button", { name: "Готово" }).click();
  await page.emulateMedia({ colorScheme: "light" });
  await seedCharacter(page, wizard);
  await expect(root).toHaveAttribute("data-theme", "dark");
  await expect(root).toHaveAttribute("style", /#172937/);
  const before = await page.evaluate(() => localStorage.getItem("dnd-sheet-v1"));
  await page.getByRole("button", { name: "Меню" }).click();
  await page.getByRole("button", { name: "Оформление" }).click();
  await page.getByRole("button", { name: "Светлая" }).click();
  await expect(root).not.toHaveAttribute("data-tinted", "");
  await page.getByRole("button", { name: "Классическая тёмная" }).click();
  await expect(root).toHaveAttribute("data-theme", "dark");
  await expect(root).not.toHaveAttribute("data-tinted", "");
  expect(await page.evaluate(() => localStorage.getItem("dnd-sheet-v1"))).toBe(before);
});

test("combat rolls initiative and opens an upcast without spending until confirmation", async ({ page }) => {
  await seedCharacter(page, wizard);
  await page.getByRole("button", { name: "Бой", exact: true }).click();
  await page.getByRole("button", { name: /^Инициатива/ }).click();
  const roll = await waitRoll(page);
  await expect(roll).toContainText("Инициатива");
  await roll.getByRole("button", { name: "Закрыть" }).click();
  await page.getByRole("button", { name: "Меню" }).click();
  await page.getByRole("button", { name: "Заклинания", exact: true }).click();
  const spells = page.locator("#battle-spells");
  await expect(spells).toBeFocused();
  await expect(spells.locator("[data-spell-level] h3")).toHaveText(["Заговоры", "I уровень", "II уровень", "III уровень"]);
  const counts = await spells.locator("[data-spell-level]").evaluateAll(groups => groups.map(g => g.querySelectorAll(".game-row-main").length));
  expect(counts).toEqual([1, 1, 1, 1]); // Shield is shown exactly once, in Reactions.
  await expect(page.locator('[data-art="spell:shield"]')).toHaveCount(1);
  await expect(page.locator('[data-art="spell:darkness"]')).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Туманный шаг ·/ })).toContainText("▲");
  await expect(page.getByRole("region", {name:"Реакции"}).getByRole("button", {name:/^Щит ·/})).toContainText("◆");
  await spells.getByRole("button",{name:"Поиск и доступность"}).click();
  await expect(spells.locator("[data-spell-level='0'] button:not(.game-row button)")).toHaveCount(0);
  await expectNoOverflow(page, "phone spells");
  const higher = spells.getByRole("button", { name: "Волшебная стрела · III", exact:true });
  await higher.click();
  const card = page.getByRole("dialog");
  await expect(card.getByRole("button", { name: "Обычная III 2/2" })).toHaveAttribute("aria-pressed", "true");
  await expect(card).toContainText("5 ×");
  await closeSheet(page);
  await expect(spells.getByRole("button", {name:/Ячейки III 2\/2/})).toBeVisible();
  await higher.click();
  await card.getByRole("button", { name: /^Наложить и бросить/ }).click();
  await waitRoll(page);
  await expect(card).toContainText("всего 5 ×");
  await closeSheet(page);
  await expect(spells.getByRole("button", {name:/Ячейки I 4\/4.*Ячейки III 1\/2/})).toBeVisible();
  await expect(higher).toBeDisabled();
  await expect(spells.locator('.game-row:has([data-art="spell:magic-missile"])')).toHaveAttribute("data-muted","true");
  await page.getByRole("button", { name: "Отменить", exact: true }).click();
  await expect(spells.getByRole("button", {name:/Ячейки III 2\/2/})).toBeVisible();
  await expect(higher).toBeEnabled();
});
