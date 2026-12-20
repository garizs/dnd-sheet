import { expect, test } from "@playwright/test";
import { expectNoGarbage, expectNoOverflow, seedCharacter, tab, watchErrors } from "./helpers";

test("creation skips subraces and offers both ability distributions", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/");
  await page.getByRole("button", { name: "+ Новый персонаж" }).click();
  const next = () => page.locator(".wiz-footer button", { hasText: /^Далее$/ }).click();
  await page.locator(".choice .game-row-title", { hasText: /^Плут$/ }).click();
  await next();
  await page.locator(".choice .game-row-title", { hasText: "Аасимар Мультивселенной" }).click();
  await expectNoOverflow(page, "расы");
  await next();
  await expect(page.locator(".wiz-step-title")).toHaveText("Характеристики");
  await expect(page.getByLabel("Прибавка 1")).toHaveValue("dex");
  const second = await page.getByLabel("Прибавка 2").inputValue();
  await page.getByLabel("Прибавка 1").selectOption(second);
  await expect(page.getByLabel("Прибавка 2")).toHaveValue("dex");
  await page.getByRole("button", { name: "Три по +1" }).click();
  await expect(page.getByLabel("Прибавка 3")).toBeVisible();
  await expectNoOverflow(page, "три прибавки");
  await page.getByRole("button", { name: "+2 и +1" }).click();
  await expect(page.getByLabel("Прибавка 3")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("level 3 prompts for a single persistent revelation during advancement", async ({ page }) => {
  await seedCharacter(page, {
    id: "aasimar-up", name: "Заря", raceId: "aasimar-mpmm", created: true,
    base: { str: 15, dex: 12, con: 14, int: 10, wis: 12, cha: 8 }, raceBonusChoice: ["str", "con"],
    classes: [{ classId: "fighter", subclassId: null, level: 2, hpRolls: [] }],
  });
  await page.getByRole("button", { name: "Меню" }).click();
  await page.getByRole("button", { name: /Повысить уровень/ }).click();
  await page.getByLabel("Подкласс").selectOption("champion");
  const next = page.getByRole("button", { name: "Далее", exact: true });
  await next.click();
  await expect(next).toBeDisabled();
  await page.getByRole("radio", { name: /Сияющая душа/ }).check();
  await expectNoOverflow(page, "откровение при повышении уровня");
  await next.click();
  await expect(page.locator(".level-up")).toContainText("Сияющая душа");
  await page.getByRole("button", { name: "Повысить уровень", exact: true }).click();
  await page.reload();
  await tab(page, "Бой");
  await expect(page.getByText("Сияющая душа", { exact: true })).toBeVisible();
});

test("chaotic aasimar chooses wings, flies, reloads and ends the revelation", async ({ page }) => {
  const errors = watchErrors(page);
  await seedCharacter(page, {
    id: "aasimar-test", name: "Заря", raceId: "human", alignment: "chaotic-neutral", created: true,
    base: { str: 12, dex: 15, con: 13, int: 8, wis: 14, cha: 10 },
    classes: [{ classId: "monk", subclassId: "open-hand", level: 6, hpRolls: [] }],
  });
  await page.locator(".topbar button[aria-label='Меню']").click();
  await page.getByRole("button", { name: /Редактировать/ }).click();
  const race = page.locator(".card", { has: page.locator("h2", { hasText: "Раса" }) }).first();
  await race.locator("select").first().selectOption("aasimar-mpmm");
  await race.getByRole("combobox", { name: "Размер" }).selectOption("small");
  await race.getByRole("button", { name: "Три по +1" }).click();
  await race.getByLabel("Прибавка 3").selectOption("cha");
  await race.getByRole("radio", { name: /Сияющая душа/ }).check();
  await expectNoOverflow(page, "выбор откровения");
  await page.locator(".topbar button", { hasText: "Готово" }).click();
  await tab(page, "Умения");
  await expect(page.getByText("размер: маленький", { exact: true })).toBeVisible();
  await expect(page.getByText("Сияющая душа", { exact: true }).first()).toBeVisible();
  await tab(page, "Бой");
  const use = (name: string) => page.locator(".game-row-main", { has: page.getByText(name, { exact: true }) }).first().click();
  await use("Сияющая душа");
  await expect(page.locator(".play-state", { hasText: "Полёт 45 фт" })).toBeVisible();
  await page.reload();
  await tab(page, "Бой");
  await expect(page.locator(".play-state", { hasText: "Сияющая душа · 10 раундов" })).toBeVisible();
  await expectNoOverflow(page, "полёт аасимара");
  await page.getByRole("button", { name: "Завершить ход", exact: true }).click();
  await page.getByRole("button", { name: "Следующий ход", exact: true }).click();
  await expect(page.locator(".play-state", { hasText: "Сияющая душа · 9 раундов" })).toBeVisible();
  await use("Завершить откровение");
  await expect(page.locator(".play-state", { hasText: "Полёт 45 фт" })).toHaveCount(0);
  const start = page.locator(".game-row").filter({ has: page.getByText("Сияющая душа", { exact: true }) }).first();
  for (const rest of ["Короткий", "Продолжительный"]) {
    await page.getByRole("button", { name: "Отдых", exact: true }).click();
    await page.getByRole("button", { name: rest, exact: true }).click();
    await page.getByRole("button", { name: /Завершить .*отдых/ }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Готово", exact: true }).click();
    await expect(start).toBeVisible();
    if (rest === "Короткий") await expect(start).toHaveAttribute("data-muted", "true");
    else {
      await expect(start).not.toHaveAttribute("data-muted", "true");
      await use("Сияющая душа");
      await expect(page.locator(".play-state")).toContainText("Полёт 45 фт");
    }
  }
  await expectNoGarbage(page, "бой аасимара");
  await expectNoOverflow(page, "бой аасимара");
  expect(errors).toEqual([]);
});
