// A whole game session with a level 5 monk (variant human, Tavern Brawler): fighting, going down,
// death saves, ki, hit dice, rests, exhaustion, conditions, gear, money, lore, reload.
// Numbers are checked against the PHB (2014) by hand in the comments.
import { expect, test, type Page } from "@playwright/test";
import { closeSheet, expectNoGarbage, expectNoOverflow, seedCharacter, tab, waitRoll, watchErrors } from "./helpers";

const MONK = {
  id: "session-monk",
  name: "Брат Тест",
  raceId: "human",
  subraceId: "variant-human",
  backgroundId: "acolyte",
  alignment: "lawful-good",
  created: true,
  base: { str: 12, dex: 15, con: 13, int: 8, wis: 14, cha: 10 },
  classes: [{ classId: "monk", subclassId: "open-hand", level: 5, hpRolls: [] }],
  asi: { "monk:4": { kind: "asi", abilities: { dex: 2 } } },
  skills: ["acrobatics", "athletics"],
  languages: ["giant", "dwarvish"],
  choices: {
    "variant-human-traits#0": ["dex", "wis"],
    "variant-human-traits#1": ["intimidation"],
    "variant-human-traits#2": ["tavern-brawler"],
    "feat:tavern-brawler#0": ["con"],
  },
  inventory: [
    { uid: "sw", baseId: "shortsword", magicId: null, custom: null, qty: 1, equipped: true, attuned: false },
    { uid: "dt", baseId: "dart", magicId: null, custom: null, qty: 10, equipped: true, attuned: false },
  ],
  money: { cp: 0, sp: 0, ep: 0, gp: 15, pp: 0 },
  // DEX 18, CON 14, WIS 15: HP 8 + 4*5 + 2*5 = 38, AC 10 + 4 + 2 = 16
  hp: { current: 38, temp: 0, maxOverride: null },
};

const hpCard = (page: Page) => page.locator(".card", { has: page.locator("h2", { hasText: "Хиты" }) });
const hpNow = async (page: Page) => Number(await hpCard(page).locator(".row span").first().innerText());
async function hit(page: Page, n: number, button: "Урон" | "Лечение" | "Врем.") {
  await hpCard(page).locator("input[placeholder='Число']").fill(String(n));
  await hpCard(page).getByRole("button", { name: button, exact: true }).click();
}
const failDots = (page: Page) => page.locator(".death-saves button.dot.fail");
const okDots = (page: Page) => page.locator(".death-saves button.dot.on");
const resource = (page: Page, name: string) => page.locator(".sheet").locator(".li", { hasText: name });
const hitDice = (page: Page) => page.locator(".card", { has: page.locator("h2", { hasText: "Кости Хитов" }) });
async function rest(page: Page, kind: "Короткий отдых" | "Продолжительный отдых") {
  await page.getByRole("button", { name: kind }).click();
  await page.locator(".sheet").getByRole("button", { name: "Отдохнуть" }).click();
}

test("a game session as a level 5 monk", async ({ page }) => {
  const errors = watchErrors(page);
  await seedCharacter(page, MONK);
  await tab(page, "Бой");
  await expect(hpCard(page)).toContainText("/ 38");
  await expect(page.locator(".stat", { hasText: "КД" }).first()).toContainText("16");
  await expect(page.locator(".stat", { hasText: "Скорость" }).first()).toContainText("40 фт");

  // ---- attacks: unarmed strike +7, 1d6+4 (Martial Arts d6 beats Tavern Brawler d4) ----
  const unarmed = page.locator(".li.tap", { hasText: "Безоружный удар" });
  await expect(unarmed).toContainText("+7");
  await expect(unarmed).toContainText("1к6 + 4");
  await unarmed.click();
  let r = await waitRoll(page);
  await r.getByRole("button", { name: /Урон/ }).click();
  r = await waitRoll(page);
  await expect(r).toContainText("Урон: Безоружный удар");
  const dmg = Number(await r.locator(".total").innerText());
  expect(dmg).toBeGreaterThanOrEqual(5);
  expect(dmg).toBeLessThanOrEqual(2 * 6 + 4); // a crit doubles the die
  await r.getByRole("button", { name: "Закрыть" }).click();

  // ---- damage, temporary HP, healing ----
  await hit(page, 10, "Урон");
  expect(await hpNow(page)).toBe(28);
  await hit(page, 5, "Врем.");
  await expect(hpCard(page).locator(".pill", { hasText: "+5 врем." })).toBeVisible();
  await hit(page, 3, "Врем."); // temp HP don't stack: keep 5
  await expect(hpCard(page).locator(".pill", { hasText: "+5 врем." })).toBeVisible();
  await hit(page, 7, "Урон"); // 5 from temp, 2 from HP
  expect(await hpNow(page)).toBe(26);
  await expect(hpCard(page).locator(".pill", { hasText: "врем." })).toHaveCount(0);
  await hit(page, 100, "Лечение");
  expect(await hpNow(page)).toBe(38);

  // ---- going down: death saves ----
  await hit(page, 40, "Урон"); // 2 over zero: not massive damage
  expect(await hpNow(page)).toBe(0);
  await expect(page.locator(".death-saves")).toBeVisible();
  await expect(failDots(page)).toHaveCount(0);
  await hit(page, 3, "Урон"); // damage at 0 HP = one failure
  await expect(failDots(page)).toHaveCount(1);
  await page.getByRole("button", { name: "Провалов: 2" }).click(); // it was a crit: two failures
  await expect(failDots(page)).toHaveCount(2);
  await page.getByRole("button", { name: "Успехов: 1" }).click();
  await expect(okDots(page)).toHaveCount(1);
  // a long rest at 0 HP does nothing (PHB: need at least 1 hit point)
  await page.getByRole("button", { name: "Продолжительный отдых" }).click();
  await expect(page.locator(".sheet").getByRole("button", { name: "Отдохнуть" })).toBeDisabled();
  await closeSheet(page);
  // (rolled after the rest check: a natural 20 brings the character back with 1 HP)
  await page.getByRole("button", { name: "Спасбросок от смерти" }).click();
  r = await waitRoll(page);
  await r.getByRole("button", { name: "Закрыть" }).click();
  // healed: the saves are reset
  await hpCard(page).getByRole("button", { name: "Полностью" }).click();
  expect(await hpNow(page)).toBe(38);
  await hit(page, 38, "Урон");
  await expect(failDots(page)).toHaveCount(0);
  await expect(okDots(page)).toHaveCount(0);
  await hit(page, 1, "Лечение");
  expect(await hpNow(page)).toBe(1);
  await expect(page.locator(".death-saves")).toHaveCount(0);

  // massive damage: 1 HP, 39 damage leaves 38 over zero = max HP -> dead
  await hit(page, 39, "Урон");
  await expect(failDots(page)).toHaveCount(3);
  await expect(hpCard(page)).toContainText("персонаж погиб");
  await expect(page.getByRole("button", { name: "Спасбросок от смерти" })).toBeDisabled(); // the dead don't roll
  await hpCard(page).getByRole("button", { name: "Полностью" }).click();
  await expect(page.locator(".death-saves")).toHaveCount(0);
  // temporary HP can be taken off by hand (the spell ended)
  await hit(page, 6, "Врем.");
  await hpCard(page).getByRole("button", { name: "Убрать временные хиты" }).click();
  await expect(hpCard(page).locator(".pill", { hasText: "врем." })).toHaveCount(0);
  await expectNoOverflow(page, "combat after death saves");
  await expectNoGarbage(page, "combat after death saves");

  // ---- ki: spend 2, short rest restores ----
  await page.getByRole("button", { name: "Ресурсы", exact: true }).click();
  const ki = resource(page, "Ци");
  await expect(ki).toContainText("5/5");
  await expect(ki).toContainText("Сл 13"); // 8 + 3 + WIS 2
  await ki.getByRole("button", { name: "Меньше" }).click();
  await ki.getByRole("button", { name: "Меньше" }).click();
  await expect(ki).toContainText("3/5");
  await closeSheet(page);
  await rest(page, "Короткий отдых");
  await page.getByRole("button", { name: "Ресурсы", exact: true }).click();
  await expect(ki).toContainText("5/5");
  await closeSheet(page);

  // ---- hit dice: spend one, a long rest gives back half (2) ----
  await hit(page, 20, "Урон");
  await hitDice(page).getByRole("button", { name: "Потратить" }).click();
  r = await waitRoll(page);
  await r.getByRole("button", { name: "Закрыть" }).click();
  await expect(hitDice(page)).toContainText("осталось 4 из 5");
  const afterDie = await hpNow(page);
  expect(afterDie).toBeGreaterThanOrEqual(18 + 1 + 2);
  expect(afterDie).toBeLessThanOrEqual(18 + 8 + 2);
  await hit(page, 4, "Врем.");
  await rest(page, "Продолжительный отдых");
  expect(await hpNow(page)).toBe(38);
  await expect(hitDice(page)).toContainText("осталось 5 из 5");
  await expect(hpCard(page).locator(".pill", { hasText: "врем." })).toHaveCount(0); // temp HP end on a long rest

  // ---- exhaustion 4 halves max HP; a long rest lowers it to 3 and HP come back to 38 ----
  const conditions = page.locator(".card", { has: page.locator("h2", { hasText: "Состояния" }) });
  for (let i = 0; i < 4; i++) await conditions.getByRole("button", { name: "Больше" }).click();
  await expect(hpCard(page)).toContainText("/ 19");
  await expect(page.locator(".stat", { hasText: "Скорость" }).first()).toContainText("20 фт"); // 40 halved
  await rest(page, "Продолжительный отдых");
  await expect(hpCard(page)).toContainText("/ 38");
  expect(await hpNow(page)).toBe(38);
  for (let i = 0; i < 3; i++) await conditions.getByRole("button", { name: "Меньше" }).click();

  // ---- conditions ----
  await conditions.locator(".chip", { hasText: "Ошеломлённый" }).click();
  await expect(conditions.locator("details summary", { hasText: "Ошеломлённый" })).toBeVisible();
  await conditions.locator(".chip", { hasText: "Ошеломлённый" }).click();
  await expect(conditions.locator("details")).toHaveCount(0);

  // ---- gear: a shield turns off Unarmored Defense, Unarmored Movement and Martial Arts ----
  await tab(page, "Вещи");
  await page.getByRole("button", { name: "+ Добавить" }).click();
  await page.locator(".sheet input[placeholder='Поиск']").fill("щит");
  await page.locator(".sheet .li.tap", { hasText: /^Щит/ }).first().click();
  await closeSheet(page);
  await page.locator(".li", { hasText: "Щит" }).locator("input[type=checkbox]").check();
  await tab(page, "Бой");
  await expect(page.locator(".stat", { hasText: "КД" }).first()).toContainText("16"); // 10 + 4 + shield 2
  await expect(page.locator(".stat", { hasText: "Скорость" }).first()).toContainText("30 фт");
  await expect(unarmed).toContainText("+4"); // STR 1 + 3
  await expect(unarmed).toContainText("1к4 + 1"); // Tavern Brawler d4 + STR
  await tab(page, "Вещи");
  await page.locator(".li", { hasText: "Щит" }).locator(".grow").click();
  await page.locator(".sheet").getByRole("button", { name: "Удалить" }).click();
  await expect(page.locator(".li", { hasText: "Щит" })).toHaveCount(0);

  // ---- darts: thrown, qty goes down by hand ----
  await page.locator(".li", { hasText: "Дротик" }).locator(".grow").click();
  await page.locator(".sheet").getByRole("button", { name: "Меньше" }).click();
  await closeSheet(page);
  await expect(page.locator(".li", { hasText: "Дротик" })).toContainText("×9");

  // ---- money and an own item ----
  const gp = page.getByTestId("hero-money-gp");
  await expect(gp).toHaveValue("15");
  const platinum = page.getByTestId("hero-money-pp");
  await gp.fill("120");
  await expect(platinum).toHaveValue("0");
  await expect(page.locator(".stat", { hasText: "Золото" })).toContainText("120");
  await gp.fill("");
  await expect(gp).toHaveValue("0");
  await gp.fill("75");
  await page.getByRole("button", { name: "+ Добавить" }).click();
  await page.locator(".sheet .seg").getByRole("button", { name: "Своё" }).click();
  await page.locator(".sheet input[placeholder='Медальон бабушки']").fill("Котелок повара");
  await page.locator(".sheet input[inputmode='decimal']").fill("2,5");
  await page.locator(".sheet").getByRole("button", { name: "Добавить", exact: true }).click();
  await expect(page.locator(".li", { hasText: "Котелок повара" })).toBeVisible();
  await expectNoOverflow(page, "items");
  await expectNoGarbage(page, "items");

  // ---- lore ----
  await tab(page, "Лор");
  await expect(page.locator(".card.empty")).toBeVisible();
  await page.getByRole("button", { name: "Заполнить" }).click();
  await page.locator(".sheet textarea[placeholder='Учителя, друзья, орден или гильдия, враги']").fill("Учитель — старший брат ордена.\nВраг — бывший ученик.");
  await closeSheet(page);
  const allies = page.locator(".card", { has: page.locator("h2", { hasText: "Союзники и организации" }) });
  await expect(allies).toContainText("Враг — бывший ученик.");
  await expectNoOverflow(page, "lore");
  await expectNoGarbage(page, "lore");

  // ---- everything survives a reload ----
  await page.reload();
  await tab(page, "Лор");
  await expect(allies).toContainText("старший брат");
  await tab(page, "Вещи");
  await expect(page.locator(".stat", { hasText: "Золото" })).toContainText("75");
  await expect(page.locator(".li", { hasText: "Котелок повара" })).toBeVisible();
  await expect(page.locator(".li", { hasText: "Дротик" })).toContainText("×9");
  await tab(page, "Бой");
  expect(await hpNow(page)).toBe(38);
  await page.getByRole("button", { name: "Ресурсы", exact: true }).click();
  await expect(resource(page, "Ци")).toContainText("5/5");
  await closeSheet(page);

  for (const t of ["Лист", "Магия", "Умения"]) {
    await tab(page, t);
    await expectNoOverflow(page, t);
    await expectNoGarbage(page, t);
  }
  expect(errors).toEqual([]);
});
