// Changing race / subrace in the editor: picks of the old option don't sleep inside the character,
// the plain human's race card isn't empty, the build number is in the menu.
import { expect, test, type Page } from "@playwright/test";
import { expectNoGarbage, expectNoOverflow, seedCharacter, tab, watchErrors } from "./helpers";

const VARIANT_MONK = {
  id: "editor-monk",
  name: "Брат Тест",
  raceId: "human",
  subraceId: "variant-human",
  created: true,
  base: { str: 12, dex: 15, con: 13, int: 8, wis: 14, cha: 10 },
  classes: [{ classId: "monk", subclassId: "open-hand", level: 5, hpRolls: [] }],
  choices: {
    "variant-human-traits#0": ["dex", "wis"],
    "variant-human-traits#1": ["intimidation"],
    "variant-human-traits#2": ["tavern-brawler"],
    "feat:tavern-brawler#0": ["con"],
  },
  hp: { current: 38, temp: 0, maxOverride: null },
};

async function openEditor(page: Page) {
  await page.locator(".topbar button[aria-label='Меню']").click();
  await expect(page.locator(".sheet")).toContainText(/сборка/i);
  await page.getByRole("button", { name: /Редактировать/ }).click();
  await expect(page.locator(".topbar")).toContainText("Редактор");
}
const subraceSelect = (page: Page) => page.locator(".card", { has: page.locator("h2", { hasText: "Раса" }) }).locator("select").nth(1);
const done = (page: Page) => page.locator(".topbar button", { hasText: "Готово" }).click();

test("switching variant human → plain → variant leaves no sleeping choices", async ({ page }) => {
  const errors = watchErrors(page);
  await seedCharacter(page, VARIANT_MONK);
  await tab(page, "Умения");
  await expect(page.locator(".game-row-title", { hasText: "Драчун" })).toContainText("Драчун");
  // the variant's +1/+1 are picks inside its trait, the race card shows them too
  await expect(page.locator("details", { has: page.locator("summary", { hasText: /^Раса · Человек, / }) })).toContainText("ЛОВ +1, МДР +1");

  // to a plain human
  await openEditor(page);
  await subraceSelect(page).selectOption("");
  await done(page);
  const notice = page.locator(".notice");
  await expect(notice).toContainText("Убраны недоступные выборы");
  await expect(notice).toContainText("Драчун");
  await tab(page, "Умения");
  const raceCard = page.locator("details", { has: page.locator("summary", { hasText: /^Раса · Человек$/ }) });
  await expect(raceCard).toContainText("+1 ко всем характеристикам"); // not an empty card
  await expect(raceCard).toContainText("скорость 30 фт");
  await expect(page.locator(".game-row-title", { hasText: "Драчун" })).toHaveCount(0);

  // "Отменить" brings the picks back (and choosing plain again removes them again)
  await notice.getByRole("button", { name: "Отменить" }).click();
  await expect(notice).toHaveCount(0);

  // back to the variant: the old +1/+1, skill and feat must be chosen again, not silently restored
  await openEditor(page);
  await subraceSelect(page).selectOption("variant-human");
  await done(page);
  await tab(page, "Умения");
  await expect(page.locator(".game-row-title", { hasText: "Драчун" })).toContainText("Драчун"); // undo kept them
  await openEditor(page);
  await subraceSelect(page).selectOption("");
  await done(page);
  await expect(notice).toContainText("Убраны недоступные выборы");
  await notice.getByRole("button", { name: "Скрыть" }).click();
  await openEditor(page);
  await subraceSelect(page).selectOption("variant-human");
  await done(page);
  await expect(notice).toHaveCount(0); // nothing stale this time
  await tab(page, "Умения");
  await expect(page.locator(".game-row-title", { hasText: "Драчун" })).toHaveCount(0);
  await expect(page.getByText(/Выбрать ещё/).first()).toBeVisible();

  await expectNoOverflow(page, "features");
  await expectNoGarbage(page, "features");
  expect(errors).toEqual([]);
});
