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

const spell = (page: Page, name: string) => page.locator(".game-row-main", { hasText: name }).first();
const dialog = (page: Page) => page.locator("dialog[open]").last();
const castButton = (page: Page) => dialog(page).locator(".sheet-footer .primary");
const usedPact = (page: Page) => page.locator("[data-pact][data-empty]");
const hpNow = async (page: Page) => Number((await page.locator(".vital-hp").getAttribute("aria-label"))!.match(/\d+/)![0]);
async function hit(page: Page, n: number, button: "Урон" | "Лечение") {
  if (!await page.locator("#vital-amount").count()) await page.locator(".vital-hp").tap();
  await page.locator("#vital-amount").fill(String(n));
  await page.locator(".vital-entry").getByRole("button", { name: button, exact: true }).tap();
}
async function rest(page: Page, kind: "Короткий отдых" | "Продолжительный отдых") {
  await page.getByRole("button", {name:"Отдых",exact:true}).tap();
  if (kind === "Продолжительный отдых") await page.getByRole("button", {name:"Продолжительный",exact:true}).tap();
  await page.locator(".rest-modal .sheet-footer .primary").tap();
  await dialog(page).getByRole("button", {name:"Готово",exact:true}).tap();
}
const next = async (page: Page) => {
  await page.getByRole("button",{name:"Завершить ход",exact:true}).tap();
  await page.getByRole("button",{name:"Следующий ход",exact:true}).tap();
};
const concentration = (page: Page) => page.locator(".effect-read").filter({hasText:"Концентрация"});

test("a game session as a level 5 tiefling warlock", async ({ page }) => {
  const errors = watchErrors(page);
  await seedCharacter(page, WARLOCK);
  await tab(page, "Магия");
  // DC 8 + 3 + 4, attack +7, two pact slots of 3rd level. Known casters do not prepare.
  const head = page.getByRole("button",{name:"Показатели магии"});
  await expect(head).toContainText("15");
  await expect(head).toContainText("+7");
  await expect(page.locator("[data-pact]")).toHaveCount(2);
  await expect(page.getByRole("button", { name: /Договор.*III/ })).toContainText("2/2");
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  await expect(page.getByRole("button",{name:"Подготовка",exact:true})).toHaveCount(0);

  await tab(page, "Бой");
  // Natural 11 on the first beam, to exercise the hit route on every run.
  await page.evaluate(() => {
    const random = crypto.getRandomValues.bind(crypto);
    let pending = true;
    crypto.getRandomValues = a => {
      if (pending && a instanceof Uint32Array && a.length === 1) { pending = false; a[0] = 0x80000000; return a; }
      return random(a);
    };
  });
  await expect(spell(page,"Мистический заряд")).toContainText("2 × (1к10 + 4)");
  await spell(page,"Мистический заряд").tap();
  await expect(dialog(page)).toContainText("2 ×");
  await castButton(page).tap();
  let r = await waitRoll(page);
  await expect(r).toContainText("1/2");
  await expect(r.locator(".total")).toHaveText("18");
  await r.locator(".hit").tap();
  r = await waitRoll(page);
  await expect(r).toContainText("1/2");
  const beam = Number(await r.locator(".total").innerText());
  expect(beam).toBeGreaterThanOrEqual(1+4);
  expect(beam).toBeLessThanOrEqual(10+4);
  await r.getByRole("button",{name:"Следующий луч"}).tap();
  r = await waitRoll(page);
  await expect(r).toContainText("2/2");
  await r.locator(".miss").tap();

  // The earlier action was a cantrip. It is legal to cast Hex for the bonus action.
  await spell(page,"Сглаз").tap();
  await expect(dialog(page)).toContainText("Договор III");
  await expect(dialog(page)).toContainText("Концентрация");
  await castButton(page).tap();
  await expect(usedPact(page)).toHaveCount(1);
  await expect(concentration(page)).toContainText("Сглаз");
  await next(page);
  await spell(page, "Удержание личности").tap();
  await expect(dialog(page)).toContainText("Прервёт концентрацию");
  await castButton(page).tap();
  await expect(usedPact(page)).toHaveCount(2);
  await expect(concentration(page)).toContainText("Удержание личности");
  await next(page);
  await spell(page,"Туманный шаг").tap();
  await expect(castButton(page)).toHaveCount(0);
  await expect(dialog(page)).toContainText("Нет доступной ячейки");
  await closeSheet(page);

  // Infernal Legacy still works after both pact slots have gone.
  const rebuke = () => spell(page,"Адское возмездие").tap();
  await expect(spell(page,"Адское возмездие")).toContainText("3к10");
  await rebuke();
  await expect(dialog(page)).toContainText("1/1");
  await expect(castButton(page)).toBeEnabled();
  await castButton(page).tap();
  await waitRoll(page);
  await closeSheet(page);
  await expect(usedPact(page)).toHaveCount(2);
  await next(page);
  await rebuke();
  await expect(castButton(page)).toHaveCount(0);
  await expect(dialog(page)).toContainText("Использования закончились до отдыха");
  await closeSheet(page);
  await expectNoOverflow(page,"magic");
  await expectNoGarbage(page,"magic");

  await expect(concentration(page)).toContainText("Удержание личности");
  await hit(page,8,"Урон");
  r = await waitRoll(page);
  await expect(r).toContainText(/Концентрация.*ТЕЛ.*Сл 10/);
  await closeSheet(page);
  expect(await hpNow(page)).toBe(30);
  await hit(page,30,"Урон");
  expect(await hpNow(page)).toBe(0);
  await expect(page.locator(".roll[open]")).toHaveCount(0);
  await expect(concentration(page)).toHaveCount(0);
  await hit(page,38,"Лечение");
  expect(await hpNow(page)).toBe(38);
  await page.locator(".vital-hp").tap();
  await rest(page,"Короткий отдых");
  await expect(usedPact(page)).toHaveCount(0);
  await rebuke();
  await expect(castButton(page)).toHaveCount(0);
  await expect(dialog(page)).toContainText("0/1");
  await closeSheet(page);
  await rest(page,"Продолжительный отдых");
  await rebuke();
  await expect(castButton(page)).toBeEnabled();
  await closeSheet(page);

  await spell(page,"Сглаз").tap();
  await castButton(page).tap();
  await page.reload();
  await tab(page,"Бой");
  await expect(usedPact(page)).toHaveCount(1);
  await expect(concentration(page)).toContainText("Сглаз");
  for (const t of ["Лист","Бой","Магия","Вещи","Умения"]) {
    await tab(page,t);
    await expectNoOverflow(page,t);
    await expectNoGarbage(page,t);
  }
  expect(errors).toEqual([]);
});
