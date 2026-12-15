// A game session with a level 5 tiefling warlock (Fiend): Eldritch Blast beam by beam, pact slots,
// concentration, the once-per-long-rest racial Hellish Rebuke, short and long rests.
// Numbers are checked against the PHB (2014) by hand in the comments.
import { expect, test, type Page } from "@playwright/test";
import { closeSheet, expectNoGarbage, expectNoOverflow, seedCharacter, tab, waitRoll, watchErrors } from "./helpers";

const WARLOCK = {
  id: "session-warlock",
  name: "Тест Колдун",
  raceId: "tiefling",
  backgroundId: "charlatan",
  created: true,
  // CHA 15 + 2 tiefling + 2 ASI = 19 (+4); CON 14 (+2); DEX 14 (+2)
  base: { str: 8, dex: 14, con: 14, int: 10, wis: 12, cha: 15 },
  classes: [{ classId: "warlock", subclassId: "fiend", level: 5, hpRolls: [] }],
  asi: { "warlock:4": { kind: "asi", abilities: { cha: 2 } } },
  skills: ["arcana", "deception"],
  choices: { "eldritch-invocations": ["eldritch-invocation-agonizing-blast", "eldritch-invocation-devils-sight", "eldritch-invocation-mask-of-many-faces"] },
  spells: ["eldritch-blast", "minor-illusion", "hex", "armor-of-agathys", "hold-person", "misty-step"].map((id) => ({ id, classId: "warlock", prepared: true })),
  inventory: [
    { uid: "dg", baseId: "dagger", magicId: null, custom: null, qty: 1, equipped: true, attuned: false },
    { uid: "la", baseId: "leather-armor", magicId: null, custom: null, qty: 1, equipped: true, attuned: false },
  ],
  // d8: 8 + 2 + 4 × (5 + 2) = 38
  hp: { current: 38, temp: 0, maxOverride: null },
};

const spell = (page: Page, name: string) => page.locator(".li.tap", { hasText: name }).first();
const castButton = (page: Page) => page.locator(".sheet button.primary").first();
const usedPact = (page: Page) => page.locator(".slots .slot.used");
const hpCard = (page: Page) => page.locator(".card", { has: page.locator("h2", { hasText: "Хиты" }) });
const hpNow = async (page: Page) => Number(await hpCard(page).locator(".row > span").first().innerText());
async function hit(page: Page, n: number, button: "Урон" | "Лечение") {
  await hpCard(page).locator("input[placeholder='Число']").fill(String(n));
  await hpCard(page).getByRole("button", { name: button, exact: true }).click();
}
async function rest(page: Page, kind: "Короткий отдых" | "Продолжительный отдых") {
  await page.getByRole("button", { name: kind }).click();
  await page.locator(".sheet").getByRole("button", { name: "Отдохнуть" }).click();
}

test("a game session as a level 5 tiefling warlock", async ({ page }) => {
  const errors = watchErrors(page);
  await seedCharacter(page, WARLOCK);
  await tab(page, "Магия");

  // ---- the numbers: DC 8 + 3 + 4 = 15, attack +7, two pact slots of 3rd level ----
  const head = page.locator(".card", { has: page.locator("h2", { hasText: "Колдун" }) });
  await expect(head).toContainText("15");
  await expect(head).toContainText("+7");
  await expect(page.locator(".slots .slot")).toHaveCount(2);
  await expect(page.locator(".card", { hasText: "Договор" })).toContainText("3 ур.");
  // known casters have nothing to prepare: no "prepared" checkboxes
  await expect(page.locator(".li.tap input[type=checkbox]")).toHaveCount(0);

  // ---- Eldritch Blast: 2 beams at 5th level, each 1d10 + 4 (Agonizing Blast), each its own attack ----
  await expect(spell(page, "Мистический заряд")).toContainText("2×1к10 + 4");
  await spell(page, "Мистический заряд").click();
  await expect(page.locator(".sheet")).toContainText("2 атаки — по одной на каждый луч");
  await page.locator(".sheet .stat", { hasText: "Атака заклинанием" }).click();
  let r = await waitRoll(page);
  await expect(r).toContainText("(один луч)");
  await r.getByRole("button", { name: /Урон/ }).click();
  r = await waitRoll(page);
  await expect(r).toContainText("один луч");
  const beam = Number(await r.locator(".total").innerText());
  expect(beam).toBeGreaterThanOrEqual(1 + 4);
  expect(beam).toBeLessThanOrEqual(2 * 10 + 4); // one beam, even on a crit
  await r.getByRole("button", { name: "Закрыть" }).click();
  await closeSheet(page);

  // ---- Hex: a pact slot and concentration ----
  await spell(page, "Сглаз").click();
  await expect(castButton(page)).toHaveText(/Наложить · договор 3 ур. · концентрация/);
  await castButton(page).click();
  await expect(usedPact(page)).toHaveCount(1);
  await expect(page.locator(".info-box", { hasText: "Концентрация" })).toContainText("Сглаз");
  await expect(spell(page, "Сглаз").locator(".pill", { hasText: "концентрация" })).toBeVisible();

  // ---- Hold Person: the second slot; a new concentration spell replaces Hex ----
  // Hex used a bonus action: a leveled action spell requires the next turn (2014).
  await tab(page, "Бой");
  await page.getByRole("button", { name: "Новый ход", exact: true }).click();
  await tab(page, "Магия");
  await spell(page, "Удержание личности").click();
  await castButton(page).click();
  await expect(usedPact(page)).toHaveCount(2);
  await expect(page.locator(".info-box", { hasText: "Концентрация" })).toContainText("Удержание личности");

  // ---- out of slots: Misty Step can't be cast ----
  await spell(page, "Туманный шаг").click();
  await expect(castButton(page)).toBeDisabled();
  await expect(page.locator(".sheet")).toContainText("Нет доступной ячейки выбранного источника.");
  await closeSheet(page);

  // ---- Hellish Rebuke from Infernal Legacy: 3d10 (as a 2nd-level spell), once per long rest, no slot ----
  await expect(spell(page, "Адское возмездие")).toContainText("3к10");
  await spell(page, "Адское возмездие").click();
  await expect(castButton(page)).toHaveText(/особое использование/);
  await expect(castButton(page)).toBeEnabled(); // pact slots are spent, the racial spell doesn't need one
  await castButton(page).click();
  await spell(page, "Адское возмездие").click();
  await expect(castButton(page)).toBeDisabled();
  await expect(page.locator(".sheet")).toContainText("Использования закончились до отдыха.");
  await closeSheet(page);
  await expectNoOverflow(page, "magic");
  await expectNoGarbage(page, "magic");

  // ---- combat: damage asks for a concentration save (DC 10 or half), 0 HP ends concentration ----
  await tab(page, "Бой");
  await expect(hpCard(page)).toContainText("Удержание личности");
  await hit(page, 8, "Урон");
  r = await waitRoll(page);
  await expect(r).toContainText("Концентрация: спасбросок ТЕЛ, Сл 10");
  await r.getByRole("button", { name: "Закрыть" }).click();
  expect(await hpNow(page)).toBe(30);
  await hit(page, 30, "Урон");
  expect(await hpNow(page)).toBe(0);
  await expect(page.locator(".roll .box")).toHaveCount(0); // no save to roll: unconscious drops it
  await expect(hpCard(page).locator(".info-box", { hasText: "Концентрация" })).toHaveCount(0);
  await hit(page, 38, "Лечение");

  // ---- short rest: pact slots come back, the racial spell does not ----
  await rest(page, "Короткий отдых");
  await tab(page, "Магия");
  await expect(usedPact(page)).toHaveCount(0);
  await spell(page, "Адское возмездие").click();
  await expect(castButton(page)).toBeDisabled();
  await closeSheet(page);

  // ---- long rest: everything is back ----
  await tab(page, "Бой");
  await rest(page, "Продолжительный отдых");
  await tab(page, "Магия");
  await spell(page, "Адское возмездие").click();
  await expect(castButton(page)).toBeEnabled();
  await closeSheet(page);

  // ---- survives a reload ----
  await spell(page, "Сглаз").click();
  await castButton(page).click();
  await page.reload();
  await tab(page, "Магия");
  await expect(usedPact(page)).toHaveCount(1);
  await expect(page.locator(".info-box", { hasText: "Концентрация" })).toContainText("Сглаз");

  for (const t of ["Лист", "Бой", "Вещи", "Умения"]) {
    await tab(page, t);
    await expectNoOverflow(page, t);
    await expectNoGarbage(page, t);
  }
  expect(errors).toEqual([]);
});
