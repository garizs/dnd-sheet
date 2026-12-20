import { smallest } from "../tools/mobile/viewports.mjs";
import { expect, test, type Page } from "@playwright/test";
import { closeSheet, expectNoOverflow, seedCharacter, tab, waitRoll } from "./helpers";

const character = {
  id: "combat-regressions", name: "Боец", raceId: "human", created: true,
  base: { str: 16, dex: 16, con: 14, int: 10, wis: 14, cha: 16 },
  classes: [{ classId: "monk", subclassId: null, level: 5, hpRolls: [] }],
  inventory: [{ uid: "staff", baseId: "quarterstaff", magicId: null, custom: null, qty: 1, equipped: true, attuned: false }],
  hp: { current: 20, temp: 0, maxOverride: 30 },
};

async function openBattle(page: Page) {
  await tab(page, "Бой");
  await page.setViewportSize(smallest);
  await expect(page.locator(".personal-combat")).toBeVisible();
}

async function damage(page: Page, n: number) {
  if (await page.locator(".vital-hp").getAttribute("aria-expanded") === "false") await page.locator(".vital-hp").click();
  await page.locator("#vital-amount").fill(String(n));
  await page.locator(".vital-entry").getByText("Урон", { exact: true }).click();
}
async function attack(page: Page, text: string) {
  await page.locator("#combat-attacks .game-row-main", { hasText: text }).click();
  return waitRoll(page);
}
async function saved(page: Page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem("dnd-sheet-v1")!).state.chars["combat-regressions"]);
}
async function miss(page: Page) {
  await page.locator("dialog.roll[open] .miss").click();
}

test("stabilization clears failures and damage starts with a single new failure", async ({ page }) => {
  await seedCharacter(page, { ...character, hp: { current: 0, temp: 0, maxOverride: 30 }, deathSaves: { ok: 2, fail: 2 } });
  await openBattle(page);
  await page.getByRole("button", { name: "Успехи · 3" }).click();
  await expect(page.locator(".vital-marks [aria-pressed=true]")).toHaveCount(0);
  const save = page.getByRole("button", { name: /^Спасбросок от смерти к20/ });
  await expect(save).toBeDisabled();
  await damage(page, 1);
  await expect(page.locator(".vital-marks.fail [aria-pressed=true]")).toHaveCount(1);
  await expect(save).toBeEnabled();
  await expectNoOverflow(page, "stabilization on a 360px phone");
});

test("Flurry requires Attack and weapon rolls cannot spend its two unarmed strikes; undo keeps damage", async ({ page }) => {
  await seedCharacter(page, character);
  await openBattle(page);
  const flurry = page.locator('[data-act="flurry-of-blows"] .game-row');
  await expect(flurry).toHaveAttribute("data-muted", "true");
  await attack(page, "Боевой посох");
  await miss(page);
  await expect(flurry).toHaveAttribute("data-muted", "true");
  await attack(page, "Боевой посох");
  await miss(page);
  await flurry.locator(".game-row-main").click();
  // The first of the two paid strikes now starts immediately.
  await expect(await waitRoll(page)).toContainText("Шквал ударов, 1 из 2");
  await miss(page);
  await damage(page, 4);
  await page.locator('.play-mark[data-kind="bonus"]').click();
  await page.getByRole("button", { name: "Отменить Шквал и вернуть 1 ци" }).click();
  await expect(page.locator(".vital-hp")).toContainText("16");
  expect((await saved(page)).turn.bonus).toBeFalsy();
  expect((await saved(page)).used.ki || 0).toBe(0);
  await flurry.locator(".game-row-main").click();
  await waitRoll(page);
  const initial = await saved(page);
  expect(initial.pendingAttack.payment).toMatchObject({ from: "pool", n: 1, of: 2 });
  expect(initial.turn.pool.left).toBe(1);
  await miss(page);
  const staff = page.locator('[data-attack="staff"] .game-row');
  await expect(staff).toHaveAttribute("data-muted", "true");
  await staff.locator(".game-row-main").click();
  await closeSheet(page);
  expect((await saved(page)).turn.pool.left).toBe(1);
  await expect(flurry).toContainText("Второй удар");
  await page.locator(".play-next").click();
  await damage(page, 3);
  await page.getByRole("button", { name: "Отменить переход" }).click();
  await expect(page.locator(".vital-hp")).toContainText("13");
  await expect(page.locator('.play-mark[data-kind="bonus"]')).toContainText("Шквал ударов");
  expect((await saved(page)).turn.pool.left).toBe(1);
  await page.getByRole("button", { name:/Все запасы/ }).click();
  await expect(page.locator("dialog[open]").last()).toContainText("4/5");
  await expectNoOverflow(page, "combat resources on a 360px phone");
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
  await openBattle(page);
  const roll = await attack(page, "Длинный меч");
  await roll.locator(".rider .game-row-main", { hasText: "Божественная кара" }).click();
  await expect(roll.locator(".smite-choices button[aria-pressed=true]")).toContainText("Обычная II");
  await roll.getByRole("checkbox", { name: "Нежить или исчадие" }).check();
  await expect(roll.locator(".smite-picker")).toContainText("4к8");
  await expectNoOverflow(page, "smite selection on a 360px phone");
  await roll.locator(".hit").click();
  const result = await waitRoll(page);
  await expect(result).toContainText("4к8");
  await expect(result).toContainText("Обычная II · нежить или исчадие");
  expect((await saved(page)).slotsUsed).toEqual([4, 1, 0, 0, 0, 0, 0, 0, 0]);
});

test("a failed concentration save ends the spell and undo preserves the damage", async ({ page }) => {
  await page.addInitScript(() => {
    crypto.getRandomValues = (<T extends ArrayBufferView | null>(a: T): T => { if (a instanceof Uint32Array) a.fill(0); return a; }) as typeof crypto.getRandomValues;
  });
  await seedCharacter(page, { ...character, concentration: "bless" });
  await tab(page, "Бой");
  await damage(page, 4);
  await expect(await waitRoll(page)).toContainText("Провал");
  await closeSheet(page);
  await expect(page.locator(".effect-stop")).toHaveCount(0);
  expect((await saved(page)).concentration).toBeFalsy();
  await page.locator(".notice").getByRole("button", { name: "Отменить" }).click();
  expect((await saved(page)).concentration).toBe("bless");
  await expect(page.locator(".effect-stop")).toHaveCount(1);
  await expect(page.locator(".vital-hp")).toContainText("16");
});
