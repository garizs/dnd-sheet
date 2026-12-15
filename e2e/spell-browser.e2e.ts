import { expect, test } from "@playwright/test";
import { expectNoOverflow, seedCharacter, tab, watchErrors } from "./helpers";

const base = {
  id: "spell-browser", name: "Выбор магии", created: true, raceId: "human",
  base: { str: 10, dex: 10, con: 14, int: 16, wis: 16, cha: 16 },
};

test("cleric previews costs and healing, keeps choices across filters and respects preparation limits", async ({ page }) => {
  const errors = watchErrors(page);
  await seedCharacter(page, {
    ...base, classes: [{ classId: "cleric", subclassId: "life", level: 1, hpRolls: [] }],
    spells: ["guidance", "light", "sacred-flame"].map((id) => ({ id, classId: "cleric", prepared: true })),
  });
  await tab(page, "Магия");
  await page.getByRole("button", { name: "+ Заклинания", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Заговоры 3/3");
  await expect(dialog).toContainText("Подготовлено 0/4");
  await dialog.getByLabel("Поиск заклинаний").fill("лечащее слово");
  await dialog.getByRole("button", { name: /^Лечащее слово/ }).click();
  await expect(dialog).toContainText("бонусное действие");
  await expect(dialog).toContainText("Ячейка 1 уровня");
  await expect(dialog).toContainText("Лечение: 1к4");
  await expect(dialog.getByRole("button", { name: /Наложить/ })).toHaveCount(0);
  await expectNoOverflow(page, "cleric browser and preview");
  const resourcesBefore = await page.evaluate(() => JSON.parse(localStorage.getItem("dnd-sheet-v1")!).state.chars["spell-browser"]);
  expect(resourcesBefore.slotsUsed).toEqual(Array(9).fill(0));
  expect(resourcesBefore.concentration).toBeNull();
  await dialog.getByRole("button", { name: "Выбрать: Лечащее слово", exact: true }).click();
  await expect(dialog).toContainText("Подготовлено 1/4");
  await dialog.getByLabel("Поиск заклинаний").fill("");
  await dialog.getByLabel("Фильтр заклинаний").selectOption("selected");
  await expect(dialog.locator('[data-spell-id="healing-word"]')).toBeVisible();
  await expect(dialog.locator('[data-spell-id="cure-wounds"]')).toContainText("вне лимита");
  await expect(dialog.getByRole("button", { name: "Убрать: Лечение ран" })).toBeDisabled();
  await dialog.getByLabel("Фильтр заклинаний").selectOption("all");
  for (const id of ["command", "detect-magic", "guiding-bolt"]) {
    await dialog.locator(`[data-spell-id="${id}"]`).getByRole("button", { name: /^Выбрать:/ }).click();
  }
  await expect(dialog).toContainText("Подготовлено 4/4");
  await expect(dialog.locator('[data-spell-id="bane"]').getByRole("button", { name: /^Выбрать:/ })).toBeDisabled();
  await dialog.getByRole("button", { name: "Убрать: Лечащее слово" }).click();
  await expect(dialog).toContainText("Подготовлено 3/4");
  await expect(dialog.locator('[data-spell-id="bane"]').getByRole("button", { name: /^Выбрать:/ })).toBeEnabled();
  await expectNoOverflow(page, "cleric selection quota");
  expect(errors).toEqual([]);
});

test("wizard book and preparation are separate, damage detail previews do not spend anything", async ({ page }) => {
  const errors = watchErrors(page);
  await seedCharacter(page, {
    ...base, classes: [{ classId: "wizard", subclassId: null, level: 3, hpRolls: [] }],
    spells: [{ id: "fire-bolt", classId: "wizard", prepared: true }],
  });
  await tab(page, "Магия");
  await page.getByRole("button", { name: "+ Заклинания", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Поиск заклинаний").fill("волшебная стрела");
  await dialog.getByRole("button", { name: "Выбрать: Волшебная стрела" }).click();
  await expect(dialog).toContainText("В книге 1");
  await expect(dialog).toContainText("Подготовлено 0/6");
  await dialog.getByRole("button", { name: "Подготовить из книги" }).click();
  await expect(dialog).toContainText("Подготовлено 1/6");
  await dialog.getByRole("button", { name: /^Волшебная стрела/ }).click();
  await expect(dialog).toContainText("Урон: 3×1к4");
  await expect(dialog).toContainText("силовое поле");
  await dialog.getByLabel("Уровень ячейки для расчёта").selectOption("2");
  await expect(dialog).toContainText("Урон: 4×1к4");
  await expectNoOverflow(page, "wizard book preview");
  const state = await page.evaluate(() => JSON.parse(localStorage.getItem("dnd-sheet-v1")!).state.chars["spell-browser"]);
  expect(state.slotsUsed).toEqual(Array(9).fill(0));
  expect(state.concentration).toBeNull();
  expect(state.turn).toBeUndefined();
  expect(errors).toEqual([]);
});

test("spell previews display all thirteen damage types with readable themed colors", async ({ page }) => {
  await seedCharacter(page, { ...base, classes: [{ classId: "wizard", subclassId: null, level: 20, hpRolls: [] }] });
  await tab(page, "Магия");
  await page.getByRole("button", { name: "+ Заклинания", exact: true }).click();
  const dialog = page.getByRole("dialog");
  const examples: Record<string, string> = {
    acid: "Acid Splash", bludgeoning: "Black Tentacles", cold: "Cone of Cold", fire: "Burning Hands",
    force: "Magic Missile", lightning: "Lightning Bolt", necrotic: "Blight", piercing: "Faithful Hound",
    poison: "Poison Spray", psychic: "Phantasmal Killer", radiant: "Sunbeam", slashing: "Cloud of Daggers", thunder: "Shatter",
  };
  const colors: string[] = [];
  for (const [type, name] of Object.entries(examples)) {
    await dialog.getByLabel("Поиск заклинаний").fill(name);
    const article = dialog.locator("article").first();
    await article.getByRole("button", { expanded: false }).first().click();
    const badge = article.locator(`[data-damage-type="${type}"]`).last();
    await expect(badge).toBeVisible();
    const color = await badge.evaluate((el) => getComputedStyle(el).color);
    expect(color).not.toBe("rgba(0, 0, 0, 0)");
    colors.push(color);
    await expectNoOverflow(page, `${type} spell preview`);
  }
  expect(new Set(colors).size).toBe(13);
  await expect(dialog).toContainText("В книге 0");
  const state = await page.evaluate(() => JSON.parse(localStorage.getItem("dnd-sheet-v1")!).state.chars["spell-browser"]);
  expect(state.spells).toEqual([]);
  expect(state.slotsUsed).toEqual(Array(9).fill(0));
});
