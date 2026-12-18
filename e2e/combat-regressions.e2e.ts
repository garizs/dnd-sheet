import { expect, test, type Page } from "@playwright/test";
import { closeSheet, expectNoOverflow, seedCharacter, tab, waitRoll } from "./helpers";

const character = {
  id: "combat-regressions", name: "Боец", raceId: "human", created: true,
  base: { str: 16, dex: 16, con: 14, int: 10, wis: 14, cha: 16 },
  classes: [{ classId: "monk", subclassId: null, level: 5, hpRolls: [] }],
  inventory: [{ uid: "staff", baseId: "quarterstaff", magicId: null, custom: null, qty: 1, equipped: true, attuned: false }],
  hp: { current: 20, temp: 0, maxOverride: 30 },
};

async function damage(page: Page, n: number) {
  await page.getByRole("textbox", { name: "Сколько хитов" }).fill(String(n));
  await page.getByRole("button", { name: "Урон", exact: true }).click();
}
async function attack(page: Page, text: string) {
  await page.locator("#combat-attacks .li.tap", { hasText: text }).click();
  return waitRoll(page);
}
async function closeRoll(page: Page) {
  await page.locator(".roll .box").getByRole("button", { name: "Закрыть", exact: true }).click();
}

test("stabilization clears failures and damage starts with a single new failure", async ({ page }) => {
  await seedCharacter(page, { ...character, hp: { current: 0, temp: 0, maxOverride: 30 }, deathSaves: { ok: 2, fail: 2 } });
  await tab(page, "Бой");
  await page.getByRole("button", { name: "Успехов: 3" }).click();
  await expect(page.locator(".death-saves .dot.on, .death-saves .dot.fail")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Спасбросок от смерти", exact: true })).toBeDisabled();
  await damage(page, 1);
  await expect(page.locator(".death-saves .dot.fail")).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Спасбросок от смерти", exact: true })).toBeEnabled();
  await expectNoOverflow(page, "stabilization in landscape");
});

test("Flurry requires Attack and weapon rolls cannot spend its two unarmed strikes; undo keeps damage", async ({ page }) => {
  await seedCharacter(page, character);
  await tab(page, "Бой");
  const flurry = page.locator('.act-row[data-act="flurry-of-blows"] button').first();
  await expect(flurry).toBeDisabled();
  await attack(page, "Боевой посох");
  await closeRoll(page);
  await expect(flurry).toBeDisabled();
  await attack(page, "Боевой посох");
  await closeRoll(page);
  await flurry.click();
  await damage(page, 4);
  await page.locator(".notice").getByRole("button", { name: "Отменить" }).click();
  await expect(page.locator(".hp-bar").locator("..")).toContainText("16");
  await expect(page.locator(".turn-slot.bonus")).toContainText("свободно");
  await flurry.click();
  await attack(page, "Боевой посох");
  await closeRoll(page);
  await expect(page.locator(".turn .info-box")).toContainText("осталось 2 удара");
  await attack(page, "Безоружный удар");
  await closeRoll(page);
  await expect(page.locator(".turn .info-box")).toContainText("остался 1 удар");
  await page.getByRole("button", { name: "Новый ход", exact: true }).click();
  await damage(page, 3);
  await page.locator(".notice").getByRole("button", { name: "Отменить" }).click();
  await expect(page.locator(".hp-bar").locator("..")).toContainText("13");
  await expect(page.locator(".turn-slot.bonus")).toContainText("Шквал ударов");
  await page.getByRole("button", { name: "Ресурсы", exact: true }).click();
  await expect(page.locator(".sheet")).toContainText("4/5");
  await expectNoOverflow(page, "combat resources in landscape");
  await closeSheet(page);
});

test("Divine Smite uses the chosen actual slot level and undead bonus", async ({ page }) => {
  await page.addInitScript(() => {
    crypto.getRandomValues = (<T extends ArrayBufferView | null>(a: T): T => { if (a instanceof Uint32Array) a.fill(Math.floor(0.6 * 2 ** 32)); return a; }) as typeof crypto.getRandomValues;
  });
  await seedCharacter(page, {
    ...character,
    classes: [{ classId: "paladin", subclassId: null, level: 5, hpRolls: [] }],
    inventory: [{ uid: "sword", baseId: "longsword", magicId: null, custom: null, qty: 1, equipped: true, attuned: false }],
    slotsUsed: [4, 0, 0, 0, 0, 0, 0, 0, 0],
  });
  await tab(page, "Бой");
  const roll = await attack(page, "Длинный меч");
  await roll.locator(".chip.rider", { hasText: "Божественная кара" }).click();
  await roll.getByRole("button", { name: "Урон", exact: true }).click();
  await expect(page.locator(".sheet")).toContainText("Божественная кара");
  await expect(page.getByLabel("Затратить ячейку")).toHaveValue("spell:2");
  await page.getByRole("checkbox", { name: /Цель — нежить/ }).check();
  await expect(page.locator(".sheet .info-box")).toContainText("4к8");
  await expectNoOverflow(page, "smite selection in landscape");
  await page.getByRole("button", { name: "Затратить ячейку и бросить урон" }).click();
  const result = await waitRoll(page);
  await expect(result).toContainText("4к8");
  await expect(result).toContainText("ячейка 2, нежить/исчадие");
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("dnd-sheet-v1")!).state.chars["combat-regressions"]);
  expect(saved.slotsUsed).toEqual([4, 1, 0, 0, 0, 0, 0, 0, 0]);
});

test("a failed concentration save ends the spell and undo preserves the damage", async ({ page }) => {
  await page.addInitScript(() => {
    crypto.getRandomValues = (<T extends ArrayBufferView | null>(a: T): T => { if (a instanceof Uint32Array) a.fill(0); return a; }) as typeof crypto.getRandomValues;
  });
  await seedCharacter(page, { ...character, concentration: "bless" });
  await tab(page, "Бой");
  await damage(page, 4);
  await waitRoll(page);
  await closeRoll(page);
  await expect(page.locator(".hp-bar").locator("..")).not.toContainText("Концентрация:");
  await page.locator(".notice").getByRole("button", { name: "Отменить" }).click();
  await expect(page.locator(".hp-bar").locator("..")).toContainText("Концентрация:");
  await expect(page.locator(".hp-bar").locator("..")).toContainText("16");
});
