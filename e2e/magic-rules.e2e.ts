import { expect, test, type Page } from "@playwright/test";
import { closeSheet, expectNoOverflow, seedCharacter, tab, waitRoll } from "./helpers";

const caster = {
  id: "magic-rules", name: "Магия 2014", created: true, raceId: "tiefling",
  base: { str: 10, dex: 14, con: 14, int: 16, wis: 10, cha: 14 },
  classes: [{ classId: "wizard", subclassId: null, level: 3, hpRolls: [] }, { classId: "warlock", subclassId: null, level: 2, hpRolls: [] }],
  spells: [
    { id: "detect-magic", classId: "wizard", prepared: false },
    { id: "darkness", classId: "wizard", prepared: false },
    { id: "darkness", classId: "warlock", prepared: true },
    { id: "magic-missile", classId: "wizard", prepared: true },
    { id: "fire-bolt", classId: "wizard", prepared: true },
    { id: "shield", classId: "wizard", prepared: true },
    { id: "hex", classId: "warlock", prepared: true },
  ],
};
const card = (page: Page) => page.locator(".sheet");
const cast = (page: Page) => card(page).locator("button.primary");
const spell = (page: Page, name: string) => page.locator(".li.tap", { hasText: name });
async function nextTurn(page: Page) {
  await tab(page, "Бой");
  await page.getByRole("button", { name: "Новый ход", exact: true }).click();
  await tab(page, "Магия");
}

test("unprepared wizard rituals and separate duplicate spell sources", async ({ page }) => {
  await seedCharacter(page, { ...caster, classes: [caster.classes[0], { ...caster.classes[1], level: 3 }] });
  await tab(page, "Магия");
  await spell(page, "Обнаружение магии").click();
  await expect(cast(page)).toBeDisabled();
  await expect(card(page)).toContainText("Сначала подготовьте");
  await expect(card(page).getByRole("button", { name: /Завершить ритуал/ })).toBeEnabled();
  await expect(card(page)).toContainText("+ 10 минут, на 1 уровне");
  await expectNoOverflow(page, "ritual card");
  await card(page).getByRole("button", { name: /Завершить ритуал/ }).click();
  await expect(page.locator(".slot.used")).toHaveCount(0);
  await expect(page.locator(".info-box", { hasText: "Концентрация" })).toContainText("Обнаружение магии");

  await nextTurn(page);
  const duplicates = spell(page, "Тьма");
  await expect(duplicates).toHaveCount(3); // wizard, warlock, tiefling
  await duplicates.filter({ hasText: "Волшебник" }).click();
  await expect(cast(page)).toBeDisabled();
  await expect(card(page)).toContainText("Источник: Волшебник");
  await closeSheet(page);
  await duplicates.filter({ hasText: "Колдун" }).click();
  await expect(cast(page)).toBeEnabled();
  await expect(card(page)).toContainText("Источник: Колдун");
  await closeSheet(page);
});

test("same-level pact and ordinary slots are selectable and casting can be undone", async ({ page }) => {
  await seedCharacter(page, caster);
  await tab(page, "Магия");
  await spell(page, "Волшебная стрела").click();
  await card(page).getByRole("radio", { name: /Договор · 1 уровень/ }).check();
  await expectNoOverflow(page, "slot source selection");
  await cast(page).click();
  await expect(page.locator(".li", { hasText: "Договор" }).locator(".slot.used")).toHaveCount(1);
  await page.getByRole("button", { name: "Отменить", exact: true }).click();
  await expect(page.locator(".slot.used")).toHaveCount(0);
  await spell(page, "Волшебная стрела").click();
  await card(page).getByRole("radio", { name: /Обычная · 1 уровень/ }).check();
  await cast(page).click();
  await expect(page.locator(".slot.used")).toHaveCount(1);
  await expect(page.locator(".li", { hasText: "Договор" }).locator(".slot.used")).toHaveCount(0);
});

test("bonus-action rule applies in both orders and ends before an outside-turn reaction", async ({ page }) => {
  await seedCharacter(page, caster);
  await tab(page, "Магия");
  await spell(page, "Сглаз").click();
  await cast(page).click();
  await spell(page, "Волшебная стрела").click();
  await expect(cast(page)).toBeDisabled();
  await expect(card(page)).toContainText("только заговор за 1 действие");
  await closeSheet(page);
  await spell(page, "Огненный снаряд").click();
  await expect(cast(page)).toBeEnabled();
  await closeSheet(page);
  await spell(page, "Щит").click();
  await expect(cast(page)).toBeDisabled();
  await closeSheet(page);
  await tab(page, "Бой");
  await page.getByRole("button", { name: "Завершить ход", exact: true }).click();
  await tab(page, "Магия");
  await spell(page, "Щит").click();
  await expect(cast(page)).toBeEnabled();
  await cast(page).click();
  await nextTurn(page);
  await spell(page, "Волшебная стрела").click();
  await cast(page).click();
  await spell(page, "Сглаз").click();
  await expect(cast(page)).toBeDisabled();
  await expect(card(page)).toContainText("В этом ходу уже было заклинание");
});

test("poison automatically adds disadvantage and manual advantage cancels it", async ({ page }) => {
  await seedCharacter(page, { ...caster, conditions: ["poisoned"], exhaustion: 1 });
  const initiative = page.locator(".stat", { hasText: "Инициатива" });
  await initiative.click();
  let roll = await waitRoll(page);
  await expect(roll.locator(".die")).toHaveCount(2);
  await expect(roll).toContainText("Отравление");
  await expect(roll).toContainText("Истощение");
  await roll.getByRole("button", { name: "Закрыть", exact: true }).click();
  await page.getByRole("button", { name: "к20 обычно", exact: true }).click();
  await initiative.click();
  roll = await waitRoll(page);
  await expect(roll.locator(".die")).toHaveCount(1);
  await expect(roll).toContainText("отменяют друг друга");
});
