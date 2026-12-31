import { expect, test, type Page } from "@playwright/test";
import { leo } from "../tools/mobile/profiles.mjs";
import { closeSheet, expectNoGarbage, expectNoOverflow, seedCharacter, tab, waitRoll, watchErrors } from "./helpers";

const item = (uid: string, baseId: string) => ({ uid, baseId, magicId: null, custom: null, qty: 1, equipped: true, attuned: false });

const MONK = {
  id: "turn-monk",
  name: "Брат Ход",
  raceId: "human",
  subraceId: "variant-human",
  created: true,
  base: { str: 10, dex: 16, con: 13, int: 8, wis: 15, cha: 10 },
  classes: [{ classId: "monk", subclassId: "open-hand", level: 5, hpRolls: [] }],
  choices: { "variant-human-traits#0": ["dex", "wis"], "variant-human-traits#1": ["acrobatics"], "variant-human-traits#2": ["tough"] },
  hp: { current: 38, temp: 0, maxOverride: null },
};
const FIGHTER = {
  id: "turn-fighter",
  name: "Сэр Ход",
  raceId: "human",
  created: true,
  base: { str: 16, dex: 12, con: 14, int: 8, wis: 10, cha: 10 },
  classes: [{ classId: "fighter", subclassId: "champion", level: 5, hpRolls: [] }],
  inventory: [item("i1", "longsword")],
  hp: { current: 44, temp: 0, maxOverride: null },
};
const ROGUE = {
  id: "turn-rogue",
  name: "Тень Ход",
  raceId: "human",
  created: true,
  base: { str: 8, dex: 16, con: 12, int: 10, wis: 12, cha: 14 },
  classes: [{ classId: "rogue", subclassId: "thief", level: 3, hpRolls: [] }],
  inventory: [item("i1", "rapier")],
  hp: { current: 20, temp: 0, maxOverride: null },
};

/** d20 always 13: no natural 1 hiding the chips, no crit changing the numbers */
async function steadyDice(page: Page) {
  // dice use crypto.getRandomValues: pin it (0.6 of the range → d20 = 13)
  await page.addInitScript(() => {
    crypto.getRandomValues = (<T extends ArrayBufferView | null>(a: T): T => {
      if (a instanceof Uint32Array) a.fill(Math.floor(0.6 * 2 ** 32));
      return a;
    }) as typeof crypto.getRandomValues;
    Math.random = () => 0.6;
  });
}

const slot = (page: Page, kind: string) => page.locator('.play-mark[data-kind="' + kind + '"]');
const notice = (page: Page) => page.locator(".notice");
const control = (page: Page, key: string) => page.locator('[data-act="' + key + '"] .game-row').first();
const ability = (page: Page, key: string) => page.locator('[data-ability="' + key + '"]').first();
const activeHero = (page: Page) => page.evaluate(() => {
  const state = JSON.parse(localStorage.getItem("dnd-sheet-v1")!).state;
  return state.chars[state.currentId];
});
async function attackWith(page: Page, weapon: string) {
  await page.locator('#combat-attacks .play-attack .game-row-main', { hasText: weapon }).click();
  return waitRoll(page);
}
async function miss(page: Page) {
  await page.locator("dialog.roll[open] .miss").click();
}
async function use(page: Page, key: string) {
  await control(page, key).locator(".game-row-main").click();
}
async function filter(page: Page, name: RegExp) {
  await page.getByRole("button", { name: "Фильтр умений" }).click();
  await page.locator("dialog[open]").getByRole("button", { name }).click();
}

test("monk: Attack ×2 → Flurry → Stunning Strike and open hand → new turn, with undo", async ({ page }) => {
  const errors = watchErrors(page);
  await steadyDice(page);
  await seedCharacter(page, MONK);
  await tab(page, "Бой");
  await expect(slot(page, "action")).toHaveAccessibleName(/свободно/);
  await attackWith(page, "Безоружный удар");
  await miss(page);
  expect((await activeHero(page)).turn.attacks).toBe(1);
  const box = await attackWith(page, "Безоружный удар");
  await expect(box).toContainText("Атака 2 из 2");
  const stun = box.locator(".rider .game-row-main", { hasText: "Ошеломляющий удар" });
  await expect(stun).toBeVisible();
  await expect(box.locator(".roll-technique")).toHaveCount(0);
  await miss(page);
  expect((await activeHero(page)).turn.attacks).toBe(2);
  await use(page, "flurry-of-blows");
  const roll = await waitRoll(page);
  await expect(roll).toContainText("Шквал ударов, 1 из 2");
  const paid = await activeHero(page);
  expect(paid.turn.bonus).toBe("Шквал ударов");
  expect(paid.pendingAttack.payment).toMatchObject({ n: 1, of: 2, from: "pool" });
  expect(paid.used.ki).toBe(1);
  await expect(control(page, "patient-defense")).toHaveAttribute("data-muted", "true");
  await expect(control(page, "flurry-of-blows")).toContainText("Второй удар");
  await stun.click();
  await expect(roll.locator(".roll-technique")).toHaveCount(3);
  for (const label of ["Сбить с ног", "Оттолкнуть", "Без реакций"])
    await expect(roll.getByRole("button", { name: label, exact: true })).toBeVisible();
  await roll.getByRole("button", { name: "Описание. Сбить с ног" }).click();
  await expect(page.locator("dialog[open]").last()).toContainText("ЛОВ");
  await closeSheet(page);
  await roll.getByRole("button", { name: "Оттолкнуть", exact: true }).click();
  await roll.locator(".hit").click();
  const result = await waitRoll(page);
  await expect(result).toContainText("Безоружный удар");
  await expect(result).toContainText("ТЕЛ против Сл 14");
  await expect(result).toContainText("СИЛ против Сл 14");
  await expect(result).toContainText("15 фт");
  await closeSheet(page);
  await expect(page.locator(".personal-combat")).toContainText("3/5");
  expect((await activeHero(page)).turn.pool.left).toBe(1);
  await slot(page, "reaction").click();
  await expect(page.locator("#combat-reactions")).toContainText("Отражение снарядов");
  await page.locator(".play-next").click();
  await expect(slot(page, "bonus")).toHaveAttribute("data-spent", "true");
  await page.getByRole("button", { name: "Отменить переход" }).click();
  await expect(slot(page, "bonus")).toContainText("Шквал ударов");
  await page.locator(".play-next").click();
  await page.locator(".play-next").click();
  for (const key of ["action","bonus","reaction"]) await expect(slot(page, key)).toHaveAccessibleName(/свободно/);
  await notice(page).getByRole("button", { name: "Отменить" }).click();
  await expect(slot(page, "bonus")).toContainText("Шквал ударов");
  await tab(page, "Умения");
  await filter(page, /^При попадании/);
  const palm = ability(page, "open-hand-technique");
  await expect(palm).toContainText("Шквала");
  await palm.locator(".game-row-main").click();
  const details = page.locator("dialog[open]").last();
  await expect(details).toContainText("ЛОВ");
  await expect(details.getByRole("button", { name: "Использовать" })).toHaveCount(0);
  await expect(details.getByRole("button", { name: "К бою" })).toBeVisible();
  await expectNoOverflow(page, "combat turn");
  await expectNoGarbage(page, "combat turn");
  expect(errors).toEqual([]);
});

test("fighter: Attack ×2 → Action Surge → Attack again", async ({ page }) => {
  const errors = watchErrors(page);
  await steadyDice(page);
  await seedCharacter(page, FIGHTER);
  await tab(page, "Бой");
  for (let n = 0; n < 2; n++) {
    await attackWith(page, "Длинный меч");
    await miss(page);
  }
  expect((await activeHero(page)).turn.attacks).toBe(2);
  await use(page, "action-surge-1-use");
  await page.getByRole("button", { name: "Получить +1 действие" }).click();
  await expect(notice(page)).toContainText("Всплеск действий");
  await expect(slot(page, "action")).toContainText("Действие +1");
  const box = await attackWith(page, "Длинный меч");
  await expect(box).toContainText("Всплеск · Атака 1 из 2");
  await expect(box).not.toContainText("уже сделаны");
  await miss(page);
  const after = await activeHero(page);
  expect(after.turn.attacks).toBe(1);
  await expect(slot(page, "action")).toContainText("Атака ×2");
  await expect(control(page, "action-surge-1-use")).toHaveAttribute("data-muted", "true");
  await use(page, "second-wind");
  await page.getByRole("button", { name: /Лечиться на 1к10/ }).click();
  const heal = await waitRoll(page);
  await expect(heal).toContainText("Хиты 44 → 44/44");
  expect((await activeHero(page)).used["second-wind"]).toBe(1);
  expect(errors).toEqual([]);
});

test("rogue: Attack + Sneak Attack once per turn → Cunning Action", async ({ page }) => {
  const errors = watchErrors(page);
  await steadyDice(page);
  await seedCharacter(page, ROGUE);
  await tab(page, "Бой");
  const box = await attackWith(page, "Рапира");
  const sneak = box.locator(".rider .game-row-main", { hasText: "Скрытая атака" });
  await expect(sneak).toContainText("2к6");
  await sneak.click();
  await box.locator(".hit").click();
  const dmg = await waitRoll(page);
  await expect(dmg).toContainText("Скрытая атака");
  await expect(dmg).toContainText("2к6");
  await closeSheet(page);
  // The spent action no longer opens a roll. A legitimate reaction on this
  // same turn still starts an attack, but cannot spend Sneak Attack twice.
  const spent = page.locator(".play-attack .game-row-main").first();
  await expect(spent).toHaveAccessibleName(/Атаки сделаны/);
  const readTray = () => page.evaluate(() => JSON.parse(localStorage.getItem("dnd-sheet-v1")!).state.history);
  const previous = await readTray();
  await spent.tap();
  await expect(page.locator("dialog[open]")).toContainText("Атаки сделаны");
  await expect(page.locator("dialog.roll[open]")).toHaveCount(0);
  expect(await readTray()).toEqual(previous);
  await closeSheet(page);
  expect((await activeHero(page)).turn.once["sneak-attack"]).toBe(1);
  await use(page, "base:opportunity-attack");
  await page.locator("dialog[open] .game-row-main", { hasText: "Рапира" }).click();
  const again = await waitRoll(page);
  await expect(again.locator(".rider", { hasText: "Скрытая атака" })).toHaveAttribute("data-muted", "true");
  await miss(page);
  await use(page, "cunning-action");
  await page.locator("dialog[open] .sheet-footer .primary").click();
  await expect(slot(page, "bonus")).toContainText(/Хитрое действие|Рывок/);
  await tab(page, "Умения");
  await filter(page, /^Бонусные/);
  const card = ability(page, "cunning-action");
  await expect(card).toContainText("Рывок, Отход, Засада");
  await card.locator(".game-row-main").click();
  const rule = page.locator("dialog[open]").last();
  await expect(rule.getByRole("button", { name: "К бою" })).toBeVisible();
  await expect(rule.locator("summary", { hasText: "Текст книги" })).toBeVisible();
  await expectNoOverflow(page, "features filter");
  expect(errors).toEqual([]);
});

for (const hero of [MONK, leo]) test(`combat-21 · ${hero.name} · the personal fight runs from initiative to its end: no rest inside, common actions in sight`, async ({ page }) => {
  const errors = watchErrors(page), rest = page.getByRole("button", { name: "Отдых", exact: true });
  const finish = page.getByRole("button", { name: "Закончить бой", exact: true });
  await seedCharacter(page, hero);
  await tab(page, "Бой");
  await expect(rest).toBeVisible();
  await expect(finish).toHaveCount(0);
  await page.getByRole("button", { name: /^Инициатива/ }).click();
  await waitRoll(page);
  await closeSheet(page);
  await expect(rest).toHaveCount(0);
  const base = page.locator(".base-actions"), dash = base.getByRole("button", { name: /^Рывок/ });
  const basics = base.getByRole("button");
  await expect(basics).toHaveCount(10);
  for (const id of ["dash", "disengage", "dodge", "help", "hide", "ready", "search", "use-object", "grapple", "shove"]) {
    const action = base.locator(`button[data-key="base:${id}"]`);
    await expect(action).toBeVisible();
    await expect(action).toHaveAttribute("data-cost", "action");
    await expect(action.locator('svg[data-shape="action"]')).toBeVisible();
  }
  await dash.click();
  await expect(slot(page, "action")).toContainText("Рывок");
  await expect(dash).toHaveAttribute("aria-disabled", "true");
  await dash.click({ force: true });
  await expect(page.locator("dialog[open]")).toContainText("Действие потрачено");
  await closeSheet(page);
  await expectNoOverflow(page, "personal fight");
  for (const name of ["Умения", "Вещи", "Лист", "Лор", "Заметки"]) {
    await tab(page, name);
    await expect(rest).toHaveCount(0);
  }
  await page.reload();
  await tab(page, "Бой");
  await expect(slot(page, "action")).toContainText("Рывок");
  await finish.click();
  await expect(rest).toBeVisible();
  expect((await activeHero(page)).turn).toBeUndefined();
  await notice(page).getByRole("button", { name: "Отменить" }).click();
  await expect(finish).toBeVisible();
  await expect(slot(page, "action")).toContainText("Рывок");
  await page.reload();
  await tab(page, "Бой");
  await expect(rest).toHaveCount(0);
  await expect(finish).toBeVisible();
  await expect(slot(page, "action")).toContainText("Рывок");
  await expect(dash).toHaveAttribute("aria-disabled", "true");
  await finish.click();
  await rest.click();
  await expect(page.locator("dialog.rest-modal")).toBeVisible();
  await expectNoGarbage(page, "rest after the fight");
  expect(errors).toEqual([]);
});
