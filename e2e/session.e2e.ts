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

const hpNow = async (page: Page) => Number((await page.locator(".vital-hp .res-balance").innerText()).split("/")[0]);
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: typeof name === "string" });
async function hit(page: Page, n: number, action: "Урон" | "Лечение" | "Врем.") {
  if (!await page.locator("#vital-amount").count()) await page.locator(".vital-hp").click();
  await page.locator("#vital-amount").fill(String(n));
  await page.locator(".vital-entry").getByRole("button", { name: action, exact: true }).click();
}

// Keep attack and death-save outcomes deterministic. Leave all damage and healing dice random.
async function nextD20(page: Page, face: number) {
  await page.evaluate(value => {
    const roll = crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues = values => {
      if (values instanceof Uint32Array && values.length === 1) {
        values[0] = Math.floor((value - 0.5) / 20 * 2 ** 32);
        crypto.getRandomValues = roll;
        return values;
      }
      return roll(values);
    };
  }, face);
}

test("a game session as a level 5 monk", async ({ page }) => {
  const errors = watchErrors(page);
  const tap = async (name: string | RegExp) => button(page, name).click();
  const dialog = page.locator("dialog[open]").last();
  const hp = page.locator(".vital-hp");
  const temp = page.locator(".vital-extra");
  const ki = page.locator(".res-bar[data-resource=ki]").first();
  const armor = page.locator(".vital-ac");
  const death = page.locator(".vital-death");
  const fail = death.locator(".fail button[aria-pressed=true]");
  const success = death.locator(".ok button[aria-pressed=true]");
  const save = button(page, "Спасбросок от смерти к20");
  const beginRest = async (long = false) => { await tap("Отдых"); if (long) await tap("Продолжительный"); };
  const finishRest = page.locator(".rest-modal .sheet-footer button.primary");
  const checkSpeed = async (feet: number) => {
    await tap("Состояния");
    await expect(dialog).toContainText("Скорость " + feet + " фт");
    await closeSheet(page);
  };
  await seedCharacter(page, MONK);
  await tab(page, "Бой");
  await expect(hp).toHaveText("38/38");
  await expect(armor).toContainText("КД 16");
  await checkSpeed(40);

  // Martial Arts d6 beats Tavern Brawler d4. The second attack remains available.
  const unarmed = page.locator("#combat-attacks .game-row-main", { hasText: "Безоружный удар" }).first();
  await expect(unarmed).toContainText("+7");
  await expect(unarmed).toContainText(/1к6\s*\+\s*4/);
  await nextD20(page, 12);
  await unarmed.click();
  let r = await waitRoll(page);
  await expect(r.locator(".total")).toHaveText("19");
  await r.getByRole("button", { name: /Попал/ }).click();
  r = await waitRoll(page);
  await expect(r).toContainText("Безоружный удар");
  const dmg = Number(await r.locator(".total").innerText());
  expect(dmg).toBeGreaterThanOrEqual(5);
  expect(dmg).toBeLessThanOrEqual(6 + 4);
  await closeSheet(page);

  // Damage, temporary hit points and healing with a cap.
  await hit(page, 10, "Урон");
  expect(await hpNow(page)).toBe(28);
  await hit(page, 5, "Врем.");
  await expect(temp).toContainText("+5 врем.");
  await hit(page, 3, "Врем.");
  await tap(/^Оставить 5/);
  await expect(temp).toContainText("+5 врем.");
  await hit(page, 7, "Урон");
  expect(await hpNow(page)).toBe(26);
  await expect(temp).toHaveCount(0);
  await hit(page, 100, "Лечение");
  expect(await hpNow(page)).toBe(38);

  // At zero a hit gives a failure. Correct the hit to a critical, then record one success.
  await hit(page, 40, "Урон");
  expect(await hpNow(page)).toBe(0);
  await expect(death).toBeVisible();
  await expect(fail).toHaveCount(0);
  await hit(page, 3, "Урон");
  await expect(fail).toHaveCount(1);
  await tap("Провалы · 2");
  await expect(fail).toHaveCount(2);
  await tap("Успехи · 1");
  await expect(success).toHaveCount(1);
  await beginRest(true);
  await expect(finishRest).toBeDisabled();
  await expect(dialog).toContainText("хотя бы 1 хит");
  await closeSheet(page);
  await nextD20(page, 20);
  await save.click();
  r = await waitRoll(page);
  await expect(r.locator(".total")).toHaveText("20");
  await closeSheet(page);
  expect(await hpNow(page)).toBe(1);
  await tap("Полностью");
  expect(await hpNow(page)).toBe(38);
  await hit(page, 38, "Урон");
  await expect(fail).toHaveCount(0);
  await expect(success).toHaveCount(0);
  await hit(page, 1, "Лечение");
  expect(await hpNow(page)).toBe(1);
  await expect(death).toHaveCount(0);

  // 1 HP, 39 damage leaves 38 over zero, exactly the maximum. Death prevents rolling or healing.
  await hit(page, 39, "Урон");
  await expect(fail).toHaveCount(3);
  await expect(death).toContainText("Погиб");
  await expect(save).toHaveCount(0);
  await expect(button(page, "Полностью")).toBeDisabled();
  // Manually correct the last failure before continuing this same hero's session.
  await tap("Провалы · 3");
  await expect(fail).toHaveCount(2);
  await tap("Полностью");
  await expect(death).toHaveCount(0);
  await hit(page, 6, "Врем.");
  await tap("Убрать временные хиты");
  await expect(temp).toHaveCount(0);
  await expectNoOverflow(page, "combat after death saves");
  await expectNoGarbage(page, "combat after death saves");

  // Ki save DC 8 + 3 + WIS 2, spend twice and meditate during a short rest.
  await tab(page, "Умения");
  await page.locator('[data-ability="ki"]').first().click();
  await expect(dialog).toContainText(/Сл[^0-9]*13/i);
  await closeSheet(page);
  await tab(page, "Бой");
  await expect(ki).toContainText("5/5");
  await ki.click();
  await tap("Исправить остаток вручную");
  await tap("Уменьшить остаток");
  await tap("Уменьшить остаток");
  await tap("Сохранить");
  await closeSheet(page);
  await expect(ki).toContainText("3/5");
  await beginRest();
  await finishRest.click();
  await tap("Готово");
  await expect(ki).toContainText("5/5");

  // Hit dice. A short rest spends one. A long rest gives back up to two.
  await hit(page, 20, "Урон");
  await beginRest();
  await page.locator(".rest-healing summary").click();
  await page.locator(".rest-healing .rest-die").click();
  await finishRest.click();
  await waitRoll(page);
  await closeSheet(page);
  await expect(dialog.locator(".rest-die")).toContainText("4/5");
  await tap("Готово");
  const afterDie = await hpNow(page);
  expect(afterDie).toBeGreaterThanOrEqual(18 + 1 + 2);
  expect(afterDie).toBeLessThanOrEqual(18 + 8 + 2);
  await hit(page, 4, "Врем.");
  await beginRest(true);
  await finishRest.click();
  await expect(dialog).toContainText("Кости Хитов к8 · 5/5");
  await tap("Готово");
  expect(await hpNow(page)).toBe(38);
  await expect(temp).toHaveCount(0);

  // Exhaustion 4 halves max HP. Twenty-four hours between long rest completions.
  await tap("Состояния");
  for (let i = 0; i < 4; i++) await tap("Больше");
  await closeSheet(page);
  await expect(hp).toHaveText("19/19");
  await checkSpeed(20);
  await beginRest(true);
  await expect(finishRest).toBeDisabled();
  await page.locator(".rest-clock summary").click();
  await tap("Учесть время без отдыха");
  await page.getByLabel("Прошло минут").fill("960");
  await dialog.getByText("Учесть время без отдыха").click();
  await beginRest(true);
  await finishRest.click();
  await tap("Готово");
  await expect(hp).toHaveText("38/38");
  expect(await hpNow(page)).toBe(38);
  await tap("Состояния");
  for (let i = 0; i < 3; i++) await tap("Меньше");
  await tap("Ошеломлённый");
  await closeSheet(page);
  await expect(page.locator(".effect-summary")).toContainText("Ошеломлённый");
  await tap("Состояния");
  await tap("Ошеломлённый");
  await closeSheet(page);
  await expect(page.locator(".effect-summary")).toHaveCount(0);

  // Equipping a shield turns off Unarmored Defense, Unarmored Movement and Martial Arts.
  const item = (name: string) => page.locator(".game-row-main", { hasText: name }).first();
  await tab(page, "Вещи");
  await tap("+ Добавить");
  await page.getByLabel("Поиск в каталоге").fill("щит");
  await tap("Сразу добавить «Щит»");
  await closeSheet(page);
  await page.getByLabel("Надето или в руках · Щит").click();
  await tab(page, "Бой");
  await expect(armor).toContainText("КД 16");
  await checkSpeed(30);
  await expect(unarmed).toContainText("+4");
  await expect(unarmed).toContainText(/1к4\s*\+\s*1/);
  await tab(page, "Вещи");
  await item("Щит").click();
  await tap("Удалить");
  await dialog.getByRole("button", { name: "Удалить", exact: true }).click();
  await expect(item("Щит")).toHaveCount(0);

  // A thrown dart reduces the stack from 10 to 9.
  await item("Дротик").click();
  await dialog.getByRole("button", { name: "Меньше" }).click();
  await closeSheet(page);
  await expect(item("Дротик")).toContainText("×9");

  // Money and a custom item.
  const gp = page.getByTestId("hero-money-gp");
  const platinum = page.getByTestId("hero-money-pp");
  const gold = page.locator(".stat", { hasText: "Золото" });
  await expect(gp).toHaveValue("15");
  await gp.fill("120");
  await expect(platinum).toHaveValue("0");
  await expect(gold).toContainText("120");
  await gp.fill("");
  await gp.blur();
  await expect(gp).toHaveValue("0");
  await gp.fill("75");
  await gp.blur();
  await tap("+ Добавить");
  await tap("Своё");
  await dialog.locator("input[name=title]").fill("Котелок повара");
  await dialog.locator("input[name=weight]").fill("2,5");
  await dialog.getByRole("button", { name: "Добавить", exact: true }).click();
  await expect(item("Котелок повара")).toBeVisible();
  await expectNoOverflow(page, "items");
  await expectNoGarbage(page, "items");

  // Lore.
  await tab(page, "Лор");
  const allies = page.locator("#lore-allies");
  await expect(allies).toHaveCount(0);
  await tap("Заполнить");
  await page.getByLabel("Союзники и организации").fill("Учитель — старший брат ордена.\nВраг — бывший ученик.");
  await closeSheet(page);
  await expect(allies).toContainText("Враг — бывший ученик.");
  await expectNoOverflow(page, "lore");
  await expectNoGarbage(page, "lore");

  // Everything survives a reload.
  await page.reload();
  await tab(page, "Лор");
  await expect(allies).toContainText("старший брат");
  await tab(page, "Вещи");
  await expect(gold).toContainText("75");
  await expect(item("Котелок повара")).toBeVisible();
  await expect(item("Дротик")).toContainText("×9");
  await tab(page, "Бой");
  expect(await hpNow(page)).toBe(38);
  await expect(ki).toContainText("5/5");

  // screen-03. The human monk has no source of spells.
  await expect(page.locator(".bottomnav").getByRole("button", { name: "Магия" })).toHaveCount(0);
  for (const t of ["Лист", "Умения", "Заметки"]) {
    await tab(page, t);
    await expectNoOverflow(page, t);
    await expectNoGarbage(page, t);
  }
  expect(errors).toEqual([]);
});

test("the same monk class with a racial spell exposes the mobile spellbook", async ({ page }) => {
  const errors = watchErrors(page);
  await seedCharacter(page, { ...MONK, raceId: "tiefling", subraceId: null, choices: {} });
  await tab(page, "Магия");
  await expectNoOverflow(page, "Магия");
  await expectNoGarbage(page, "Магия");
  expect(errors).toEqual([]);
});
