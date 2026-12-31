// A player's first session: create a cleric through the editor, fill spells and
// gear, fight, rest, export and import — on a phone screen.
import { expect, test } from "@playwright/test";
import { closeSheet, expectNoGarbage, expectNoOverflow, tab, waitRoll, watchErrors } from "./helpers";
import { readFileSync } from "node:fs";
import { blankCharacter } from "../src/rules/character";

test("create a Light cleric from scratch and play a round", async ({ page }) => {
  const errors = watchErrors(page);
  const dialog = page.locator("dialog[open]").last();
  const tap = (name: string | RegExp) => page.getByRole("button", { name, exact: typeof name === "string" }).click();
  const hero = () => page.evaluate(() => {
    const store = JSON.parse(localStorage.getItem("dnd-sheet-v1")!).state;
    return store.chars[store.currentId];
  });
  const hideNotice = async () => {
    const hide = page.locator(".notice").getByRole("button", { name: "Скрыть" });
    // The ten-second auto-dismiss can remove the button while Playwright is about to click it.
    await expect(async () => {
      if (await hide.isVisible()) await hide.click({ timeout: 1000 });
      await expect(hide).toBeHidden({ timeout: 1000 });
    }).toPass({ timeout: 5000 });
  };
  await page.goto("/");
  await expectNoOverflow(page, "empty list");
  await page.getByRole("button", { name: "+ Новый персонаж" }).click();
  await page.getByRole("button", { name: /Я знаю правила/ }).click();

  // ---- editor ----
  await expect(page.locator(".topbar")).toContainText("Редактор");
  await page.locator(".card").first().locator("input").first().fill("Тиана");
  const raceCard = page.locator(".card", { has: page.locator("h2", { hasText: "Раса" }) });
  await raceCard.locator("select").nth(0).selectOption("elf");
  await raceCard.locator("select").nth(1).selectOption("wood-elf");
  const classCard = page.locator(".card", { has: page.locator("h2", { hasText: "Классы" }) });
  await classCard.locator("select").first().selectOption("cleric");
  for (let i = 0; i < 2; i++) await classCard.getByRole("button", { name: "Больше" }).first().click();
  await classCard.locator("select").nth(1).selectOption("light");

  const abil = page.locator(".card", { has: page.locator("h2", { hasText: "Характеристики" }) });
  const order: [string, string][] = [["Мудрость", "15"], ["Телосложение", "14"], ["Сила", "13"], ["Ловкость", "12"], ["Интеллект", "10"], ["Харизма", "8"]];
  for (const [name, v] of order) await abil.locator(".li", { hasText: name }).locator("select").selectOption(v);

  const skills = page.locator(".card", { has: page.locator("h2", { hasText: "Навыки" }) });
  await skills.locator(".chip", { hasText: "Медицина" }).click();
  await skills.locator(".chip", { hasText: "Проницательность" }).click();
  await expectNoOverflow(page, "editor");
  await expectNoGarbage(page, "editor");
  await page.locator(".topbar button", { hasText: "Готово" }).click();

  // ---- sheet ----
  await expect(page.locator(".topbar")).toContainText("Тиана");
  await expect(page.locator(".topbar .title")).toHaveAttribute("title", /Домен света/);
  const wis = page.locator(".main-stat", { hasText: "МДР" });
  await expect(wis).toContainText("+3"); // 15 + 1 wood elf = 16
  await expect(wis).toContainText("16");
  await expect(page.locator(".main-stat", { hasText: "КД" }).first()).toContainText("12"); // 10 + DEX 14
  await expect(page.locator(".main-stat", { hasText: "Скорость" }).first()).toContainText("35");
  await expectNoOverflow(page, "main tab");
  await expectNoGarbage(page, "main tab");

  // roll a skill
  await page.locator(".main-check", { hasText: "Медицина" }).click();
  const roll = await waitRoll(page);
  await expect(roll).toContainText("Медицина");
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("dnd-sheet-v1")!).state.history[0].faces.length)).toBe(1);
  await roll.getByRole("button", { name: "Закрыть" }).click();

  // ---- magic ----
  await tab(page, "Магия");
  const firstLevel = page.locator('[data-spell-level="1"] > button[aria-expanded=false]');
  if (await firstLevel.count()) await firstLevel.click();
  await expect(page.locator(".game-row", { hasText: "Огонь фей" })).toContainText("всегда подготовлено"); // Light domain spell, always prepared
  await tap("Добавить заклинания");
  await dialog.getByLabel("Поиск заклинаний").fill("Священное пламя");
  await tap("Выбрать: Священное пламя");
  await expectNoOverflow(page, "spell browser");
  await closeSheet(page);

  // A cleric learns cantrips, but prepares leveled spells during a long rest.
  await tap("Подготовка");
  const first = page.locator('.rest-modal [data-spell-level="1"] > button[aria-expanded=false]');
  if (await first.count()) await first.click();
  await dialog.getByRole("checkbox", { name: "Подготовка · Лечение ран" }).click();
  await tap("Завершить отдых и подготовить");
  await dialog.getByRole("button", { name: "Готово", exact: true }).click();
  expect((await hero()).spells).toContainEqual(expect.objectContaining({ id: "cure-wounds", prepared: true }));
  await tab(page, "Бой");
  await page.locator('.game-row-main:has([data-art="spell:cure-wounds"])').first().click();
  await expect(dialog).toContainText("1к8 + 3");
  await tap(/Обычная II 2\/2/);
  await expect(dialog).toContainText("2к8 + 3");
  await expectNoOverflow(page, "spell card");
  await tap(/Наложить и бросить 2к8/);
  await waitRoll(page); await closeSheet(page);
  await expect(page.locator('[aria-label="Ячейки II 1/2"]').first()).toBeVisible();
  expect((await hero()).slotsUsed[1]).toBe(1);

  // ---- items ----
  await tab(page, "Вещи");
  await tap("Стартовое снаряжение");
  await expect(dialog).toContainText("Щит");
  await tap("Взять");
  // The kit is equipped by default. Return to the original unarmoured AC
  // before checking the +1 granted by attuning a ring.
  const equipped = page.getByRole("checkbox", { checked: true, name: /^Надето или в руках/ });
  for (let i = await equipped.count(); i > 0; i--) await equipped.first().click();
  await expect(equipped).toHaveCount(0);
  await tap("+ Добавить");
  const query = dialog.getByLabel("Поиск в каталоге");
  await query.fill("Булава");
  await tap("Сразу добавить «Булава»");
  await tap("Магические");
  await query.fill("Кольцо защиты");
  await tap("Сразу добавить «Кольцо защиты»");
  await expectNoOverflow(page, "add item");
  await closeSheet(page);
  await page.getByRole("checkbox", { name: "Надето или в руках · Булава", exact: true }).last().click();
  await expect(page.getByRole("checkbox", { name: "Надето или в руках · Булава", exact: true, checked: true })).toHaveCount(1);
  await page.getByRole("checkbox", { name: "Надето или в руках · Кольцо защиты", exact: true }).check();
  await tap("Настроить · Кольцо защиты");
  await tap("Короткий отдых");
  await tap("Завершить короткий отдых");
  await dialog.getByRole("button", { name: "Готово", exact: true }).click();
  await expectNoOverflow(page, "items tab");
  await expectNoGarbage(page, "items tab");

  // ---- combat ----
  await tab(page, "Бой");
  await expect(page.locator(".vital-ac")).toHaveText("КД 13");
  await tap("Завершить ход"); await tap("Следующий ход");
  // Force only the d20 to a noncritical face so a natural 1 cannot skip the damage step.
  await page.evaluate(() => {
    const random = crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues = a => {
      if (a instanceof Uint32Array && a.length === 1) {
        a[0] = 2 ** 31;
        crypto.getRandomValues = random;
        return a;
      }
      return random(a);
    };
  });
  const equippedMaces = (await hero()).inventory.filter((item: { baseId: string; equipped: boolean }) => item.baseId === "mace" && item.equipped);
  expect(equippedMaces).toHaveLength(1);
  await page.locator(`[data-attack="${equippedMaces[0].uid}"] .game-row-main`, { hasText: "Булава" }).click();
  const attack = await waitRoll(page);
  await attack.locator(".hit").click();
  const damage = await waitRoll(page);
  await expect(damage).toContainText("Булава");
  await closeSheet(page);

  const hpInput = page.locator("#vital-amount");
  const hp = page.locator(".vital-hp");
  const enter = async (amount: number, kind: string) => {
    if (!await hpInput.isVisible()) await hp.click();
    await hpInput.fill(String(amount));
    await page.locator(".vital-entry").getByRole("button", { name: kind, exact: true }).click();
  };
  // A new cleric 3 with CON +2 starts full: 8 + 2×5 + 3×2 = 24.
  await expect(hp).toHaveAttribute("aria-label","Хиты 24 из 24");
  await enter(5, "Урон");
  await expect(hp).toHaveAttribute("aria-label","Хиты 19 из 24");
  await enter(3, "Врем.");
  await expect(page.locator(".vital-extra")).toContainText("+3 врем.");
  await expectNoOverflow(page, "combat tab");
  await expectNoGarbage(page, "combat tab");

  // The first preparation used this day's long rest. Account for elapsed time
  // without restoring either damage or spell slots, then complete the next rest.
  await tap("Отдых");
  await dialog.locator(".rest-clock summary").click();
  await tap("Учесть время без отдыха");
  await dialog.getByLabel("Прошло минут").fill("1440");
  await dialog.getByRole("button", { name: "Учесть время без отдыха" }).click();
  expect((await hero()).slotsUsed[1]).toBe(1);
  await tap("Отдых"); await tap("Долгий");
  await tap("Завершить долгий отдых");
  await dialog.getByRole("button", { name: "Готово", exact: true }).click();
  await expect(hp).toHaveAttribute("aria-label","Хиты 24 из 24");
  await tab(page, "Магия");
  await expect(page.locator('[aria-label="Ячейки II 2/2"]').first()).toBeVisible();
  expect((await hero()).slotsUsed[1]).toBe(0);

  // ---- features ----
  await tab(page, "Умения");
  await expectNoOverflow(page, "features tab");
  await expectNoGarbage(page, "features tab");

  // ---- export / import ----
  await hideNotice();
  await page.locator(".topbar button[aria-label='Меню']").click();
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /Сохранить в файл/ }).click()]);
  const path = await download.path();
  const data = JSON.parse(readFileSync(path!, "utf8"));
  expect(data).toMatchObject({ kind: "dnd-hero", version: 1, character: { name: "Тиана", v: 1 } });
  if (await dialog.count()) await closeSheet(page);
  await page.locator(".topbar button[aria-label='К списку']").click();
  await page.locator("input[type=file]").setInputFiles(path!);
  await expect(page.getByRole("dialog")).toContainText("Такой герой уже есть");
  await page.getByRole("button", { name: "Добавить копией" }).click();
  await expect(page.locator(".topbar")).toContainText("Тиана");
  await hideNotice();
  await page.locator(".topbar button[aria-label='К списку']").click();
  await expect(page.locator(".card", { hasText: "Тиана" })).toHaveCount(2);

  expect(errors).toEqual([]);
});

test("move only the selected character between offline devices without overwriting a namesake", async ({ page, browser }) => {
  const hero = { ...blankCharacter(), id: "hero", name: "Сора", notes: 'Личные заметки «Ёж» 🎲\n"Путь" C:\\Я\\u042f' };
  hero.hp.current = 7;
  const other = { ...blankCharacter(), id: "other", name: "Другой герой" };
  await page.addInitScript(() => Object.defineProperty(navigator, "canShare", { value: () => false, configurable: true }));
  await page.goto("/");
  await page.evaluate(({ hero, other }) => {
    const chars = { hero: { ...hero, seatToken: "secret" }, other };
    localStorage.setItem("dnd-sheet-v1", JSON.stringify({ state: { chars, currentId: "hero" }, version: 0 }));
  }, { hero, other });
  await page.reload();
  await page.getByRole("button", { name: "Меню" }).click();
  await page.context().setOffline(true);
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: /Сохранить в файл/ }).click(),
  ]);
  const path = (await download.path())!;
  const bytes = readFileSync(path);
  const sent = JSON.parse(bytes.toString("utf8"));
  expect(sent.character).toMatchObject({ id: hero.id, name: hero.name, notes: hero.notes, hp: hero.hp });
  expect(JSON.stringify(sent)).not.toMatch(/seatToken|Другой герой/);
  expect(JSON.parse(new TextDecoder("windows-1251").decode(bytes))).toEqual(sent);

  const destination = await browser.newContext({ viewport: { width: 430, height: 932 }, isMobile: true, hasTouch: true });
  try {
    const phone = await destination.newPage();
    await phone.goto(page.url());
    const original = { ...hero, notes: "Ранее сохранённый герой" };
    await phone.evaluate((hero) => {
      localStorage.setItem("dnd-sheet-v1", JSON.stringify({ state: { chars: { hero }, currentId: null }, version: 0 }));
    }, original);
    await phone.reload();
    await expect(phone.getByRole("button", { name: /Открыть файл/ })).toBeVisible();
    await destination.setOffline(true);
    const read = () => phone.evaluate(() => JSON.parse(localStorage.getItem("dnd-sheet-v1")!).state);
    const input = phone.locator("input[type=file]");
    await input.setInputFiles(path);
    await expect(phone.getByRole("dialog")).toContainText("Сора");
    await phone.getByRole("button", { name: "Отмена" }).click();
    expect((await read()).chars).toEqual({ hero: original });
    await input.setInputFiles(path);
    await phone.getByRole("button", { name: "Добавить копией" }).click();
    await expect(phone.locator(".topbar")).toContainText("Сора");
    const result = await read();
    expect(Object.keys(result.chars)).toHaveLength(2);
    expect(result.chars.hero).toEqual(original);
    expect(result.currentId).not.toBe(hero.id);
    expect(result.chars[result.currentId]).toMatchObject({ notes: hero.notes, hp: hero.hp });
  } finally {
    await destination.close();
  }
});
