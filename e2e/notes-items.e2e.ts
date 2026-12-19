import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { closeSheet, expectNoOverflow, seedCharacter, tab, waitRoll } from "./helpers";

const fighter = {
  id: "smith", name: "Таль", created: true, raceId: "human",
  base: { str: 15, dex: 14, con: 13, int: 8, wis: 12, cha: 10 },
  classes: [{ classId: "fighter", level: 1, subclassId: null, hpRolls: [] }],
};

test("private notes and an enchanted weapon survive reload and can be used in combat", async ({ page }) => {
  await seedCharacter(page, fighter);
  await tab(page, "Заметки");
  await page.getByLabel("Заметки персонажа").fill("Ключ у стражника.\nПароль — Сова.");
  await expectNoOverflow(page, "journal");
  await tab(page, "Вещи");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await button("+ Добавить").click();
  await button("Своё").click();
  await button("Оружие").click();
  const form = page.locator(".item-editor");
  await form.getByLabel("Название").fill("Светоч");
  await form.getByLabel("Кубы урона").fill("2к6 + 1d4");
  await form.getByLabel("Тип урона").selectOption("radiant");
  await form.getByRole("button", { name: "+1", exact: true }).click();
  await expect(form.getByLabel("Бонус к атаке")).toHaveValue("1");
  await expect(form.getByLabel("Бонус к урону")).toHaveValue("1");
  await expect(form.getByLabel("Магическое оружие")).toBeChecked();
  await form.getByLabel("Уникальный эффект").fill("Сияние против нежити");
  await form.getByLabel("Кубы эффекта").fill("0к6");
  await form.getByLabel("Надето или в руках").check();
  await expectNoOverflow(page, "weapon editor");
  await form.getByRole("button", { name: "Добавить" }).click();
  await expect(form.getByRole("alert")).toContainText("Проверьте кубы");
  await form.getByLabel("Кубы эффекта").fill("2к6");
  await form.getByRole("button", { name: "Добавить" }).click();
  const row = page.locator(".item-line").filter({ hasText: "Светоч" });
  await row.click();
  await page.getByLabel("Личная заметка").fill("Подарок кузнеца");
  await button("Бросить эффект · 2к6").click();
  const roll = await waitRoll(page);
  await expect(roll).toContainText("Светоч");
  await expect(roll.locator(".die")).toHaveCount(2);
  await roll.getByRole("button", { name: "Закрыть" }).click();
  await closeSheet(page);
  await page.reload();
  await tab(page, "Заметки");
  await expect(page.getByLabel("Заметки персонажа")).toHaveValue("Ключ у стражника.\nПароль — Сова.");
  await expect(page.locator(".item-note")).toContainText("Подарок кузнеца");
  await tab(page, "Бой");
  const attack = page.locator(".li.tap").filter({ hasText: "Светоч" });
  await expect(attack).toContainText("2к6 + 1к4 + 4");
  await expect(attack).toContainText("магическое");
  await expect(attack).toContainText("Сияние против нежити");
  await expect(attack.locator(".val")).toHaveText("+6");
  await button("Бросить эффект · Светоч").click();
  await expect((await waitRoll(page)).locator(".die")).toHaveCount(2);
});

test("the personal download retains private fields and the game file uses the original item", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "canShare", { value: () => false, configurable: true }));
  const stats = { name: "Светоч", effectDice: "2d6", attackBonus: 1, damageBonus: 1, magical: true };
  const item = { uid: "sun", baseId: "longsword", magicId: null, custom: null, qty: 1, equipped: true, attuned: false, stats, notes: "Заказчик" };
  await seedCharacter(page, { ...fighter, notes: "Пароль", inventory: [item] });
  await page.getByRole("button", { name: "Меню" }).click();
  const personal = page.waitForEvent("download");
  await page.getByRole("button", { name: /Сохранить героя/ }).click();
  const local = JSON.parse(await readFile(await (await personal).path(), "utf8"));
  expect(local).toMatchObject({ notes: "Пароль", inventory: [item] });
  await expect(page.getByText(/Стол пока получит базовые предметы/)).toBeVisible();
  const game = page.waitForEvent("download");
  await page.getByTestId("game-export").click();
  const file = JSON.parse(await readFile(await (await game).path(), "utf8"));
  expect(file.character.inventory[0].baseId).toBe("longsword");
  expect(JSON.stringify(file)).not.toMatch(/Пароль|Заказчик|Светоч|effectDice/);
});

test("editing one catalogue copy preserves its sibling and handles cancellation", async ({ page }) => {
  const inventory = ["one", "two"].map(uid => ({ uid, baseId: "longsword", magicId: null, custom: null, qty: 1, equipped: false, attuned: false }));
  await seedCharacter(page, { ...fighter, inventory });
  await tab(page, "Вещи");
  const rows = page.locator(".item-line");
  const original = await rows.nth(1).innerText();
  await rows.first().click();
  const edit = page.getByRole("button", { name: "Изменить предмет" });
  await edit.click();
  const form = page.locator(".item-editor");
  await form.getByLabel("Название").fill("Ворон");
  await form.getByLabel("Кубы урона").fill("1к12");
  await form.getByRole("button", { name: "Сохранить" }).click();
  await edit.click();
  await form.getByLabel("Название").fill("Отмена");
  await form.getByRole("button", { name: "Отмена" }).click();
  await closeSheet(page);
  await expect(rows.first()).toContainText("Ворон");
  await expect(rows.first()).toContainText("1к12");
  expect(await rows.nth(1).innerText()).toBe(original);
});

test("a custom charm and armour apply bonuses while equipped", async ({ page }) => {
  await seedCharacter(page, fighter);
  await tab(page, "Вещи");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const form = page.locator(".item-editor");
  await button("+ Добавить").click();
  await button("Своё").click();
  await form.getByLabel("Название").fill("Печать");
  await form.getByText("Бонусы к характеристикам").click();
  await form.getByLabel("Бонус · Сила").fill("2");
  await form.getByLabel("Надето или в руках").check();
  await button("Добавить").click();
  const seal = page.locator(".item-line").filter({ hasText: "Печать" });
  await expect(seal).toContainText("+2");
  await button("+ Добавить").click();
  await button("Своё").click();
  await button("Доспех").click();
  await form.getByLabel("Название").fill("Кольчуга теней");
  await form.getByLabel("Основа предмета").selectOption("chain-mail");
  await form.getByLabel("Базовый КД доспеха").fill("17");
  await form.getByLabel("Бонус к КД").fill("1");
  await form.getByLabel("Надето или в руках").check();
  await button("Добавить").click();
  await expect(page.locator(".item-line").filter({ hasText: "Кольчуга теней" })).toContainText("КД 17");
  await tab(page, "Бой");
  await expect(page.locator(".stat").filter({ has: page.getByText("КД", { exact: true }) }).first()).toContainText("18");
});
