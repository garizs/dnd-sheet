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
const card = (page: Page) => page.locator("dialog[open]").last();
const cast = (page: Page) => card(page).locator(".sheet-footer .primary");
const spell = (page: Page, id: string) => page.locator('[data-kind="spell"] > .game-row-main:has([data-art="spell:' + id + '"])');
const button = (page: Page, name: string) => page.getByRole("button",{name,exact:true});
const used = (page: Page) => page.locator(".slot-square[data-empty=true]");
const spend = async (page: Page) => { await cast(page).tap(); await waitRoll(page); await closeSheet(page); };

test("unprepared wizard rituals and separate duplicate spell sources", async ({ page }) => {
  await seedCharacter(page, { ...caster, classes: [caster.classes[0], { ...caster.classes[1], level: 3 }] });
  await tab(page, "Магия");
  await page.locator('[data-spell-level="1"] > button[aria-expanded=false]').tap();
  await spell(page, "detect-magic").tap();
  await expect(button(page,"К применению")).toHaveCount(0);
  await expect(card(page)).toContainText("Не подготовлено");
  await button(page,"Ритуал · без ячейки").tap();
  await expect(cast(page)).toBeEnabled();
  await expect(card(page)).toContainText("+ 10 мин");
  await expectNoOverflow(page, "ritual card");
  await cast(page).tap();
  await expect(button(page,"Завершить ритуал")).toBeDisabled();
  await page.getByRole("checkbox",{name:/Прошло/}).check();
  await button(page,"Завершить ритуал").tap();
  await expect(used(page)).toHaveCount(0);
  await expect(page.locator(".game-row-main",{hasText:"Концентрация"})).toContainText("Обнаружение магии");

  // One entry must preserve each independent right, even with the same spell in the book.
  const duplicates = spell(page,"darkness");
  await expect(duplicates).toHaveCount(1);
  await duplicates.tap();
  await expect(card(page).locator("button[aria-pressed]").filter({hasText:"ХАР"})).toHaveCount(2);
  await button(page,"Волшебник · ИНТ").tap();
  await expect(button(page,"К применению")).toHaveCount(0);
  await expect(card(page)).toContainText("Не подготовлено");
  await button(page,"Колдун · ХАР").tap();
  await button(page,"К применению").tap();
  await expect(cast(page)).toBeEnabled();
  await expect(card(page)).toContainText("Колдун · ХАР");
  await closeSheet(page);
});

test("same-level pact and ordinary slots are selectable and casting can be undone", async ({ page }) => {
  await seedCharacter(page, caster);
  await tab(page,"Бой");
  await spell(page,"magic-missile").tap();
  await button(page,"Договор I 2/2").tap();
  await expectNoOverflow(page,"slot source selection");
  await spend(page);
  await expect(page.locator("[data-pact][data-empty]")).toHaveCount(1);
  await button(page,"Отменить").tap();
  await expect(used(page)).toHaveCount(0);
  await spell(page,"magic-missile").tap();
  await button(page,"Обычная I 4/4").tap();
  await spend(page);
  await expect(used(page)).toHaveCount(1);
  await expect(page.locator("[data-pact][data-empty]")).toHaveCount(0);
});

test("bonus-action rule applies in both orders and ends before an outside-turn reaction", async ({ page }) => {
  await seedCharacter(page, caster);
  await tab(page,"Бой");
  await spell(page,"hex").tap();
  await cast(page).tap();
  await spell(page,"magic-missile").tap();
  await expect(cast(page)).toHaveCount(0);
  await expect(card(page)).toContainText("только заговор за 1 действие");
  await closeSheet(page);
  await spell(page,"fire-bolt").tap();
  await expect(cast(page)).toBeEnabled();
  await closeSheet(page);
  await spell(page,"shield").tap();
  await expect(cast(page)).toHaveCount(0);
  await expect(card(page)).toContainText("только заговор за 1 действие");
  await closeSheet(page);
  await button(page,"Завершить ход").tap();
  await spell(page,"shield").tap();
  await expect(cast(page)).toBeEnabled();
  await cast(page).tap();
  await button(page,"Следующий ход").tap();
  await spell(page,"magic-missile").tap();
  await spend(page);
  await spell(page,"hex").tap();
  await expect(cast(page)).toHaveCount(0);
  await expect(card(page)).toContainText("В этом ходу уже было заклинание");
});

test("poison automatically adds disadvantage and manual advantage cancels it", async ({ page }) => {
  await seedCharacter(page, { ...caster, conditions: ["poisoned"], exhaustion: 1 });
  await tab(page,"Бой");
  const initiative = page.getByRole("button",{name:/^Инициатива/}).first();
  await initiative.tap();
  let roll = await waitRoll(page);
  await expect(roll.locator(".die")).toHaveCount(2);
  await expect(roll).toContainText("Отравление");
  await expect(roll).toContainText("Истощение");
  await closeSheet(page);
  await button(page,"к20 обычно").tap();
  await button(page,"С преимуществом").tap();
  await initiative.tap();
  roll = await waitRoll(page);
  await expect(roll.locator(".die")).toHaveCount(1);
  await expect(roll).toContainText("отменяют друг друга");
});
