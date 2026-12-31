import { expect, test } from "@playwright/test";
import { expectNoOverflow, tab, watchErrors } from "./helpers";

test("desktop: app loads, creates a character, all tabs render", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/");
  await page.getByRole("button", { name: "+ Новый персонаж" }).click();
  await page.getByRole("button", { name: /Я знаю правила/ }).click();
  await page.locator(".topbar button", { hasText: "Готово" }).click();
  // The new hero is a fighter: a tab of magic would be empty.
  await expect(page.locator(".bottomnav").getByRole("button", { name: "Магия", exact: true })).toHaveCount(0);
  for (const t of ["Бой", "Вещи", "Умения", "Лор", "Заметки", "Лист"]) {
    await tab(page, t);
    await expectNoOverflow(page, t);
  }
  expect(errors).toEqual([]);
});
