import { test, expect, type Page } from "@playwright/test";
import { closeSheet, expectNoOverflow, seedCharacter, watchErrors } from "./helpers";

const base = { id: "options", name: "Искатель", raceId: "human", created: true,
  base: { str: 10, dex: 14, con: 12, int: 12, wis: 16, cha: 16 },
  hp: { current: 8, temp: 2, maxOverride: null }, used: { inspiration: 1 }, pactUsed: 1,
};
const spells = (classId: string, ids: string[]) => ids.map((id) => ({ id, classId, prepared: false }));
const read = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("dnd-sheet-v1")!).state.chars.options);
const next = (page: Page) => page.getByRole("button", { name: "Далее", exact: true });
async function open(page: Page) {
  await page.getByRole("button", { name: "Меню", exact: true }).click();
  await page.getByRole("button", { name: /Повысить уровень/ }).click();
}
async function addSpell(page: Page, name: string) {
  await page.getByRole("button", { name: "Выбрать заклинания", exact: true }).click();
  await page.getByLabel("Поиск заклинаний").fill(name);
  await page.getByRole("button", { name: `Выбрать: ${name}`, exact: true }).click();
  await expectNoOverflow(page, `spell browser: ${name}`);
  await closeSheet(page);
}
async function save(page: Page) {
  await next(page).click();
  await expect(page.locator('.level-up[data-step="review"]')).toBeVisible();
  await expectNoOverflow(page, "level review");
  await page.getByRole("button", { name: "Повысить уровень", exact: true }).click();
  await page.reload();
}

test("land druid chooses terrain at level three, can revise it, and receives the matching circle spells", async ({ page }) => {
  const errors = watchErrors(page);
  await seedCharacter(page, { ...base, classes: [{ classId: "druid", subclassId: "land", level: 2, hpRolls: [] }],
    choices: { "bonus-cantrip": ["druidcraft"] }, spells: spells("druid", ["guidance", "produce-flame"]) });
  const initial = await read(page);
  await open(page); await next(page).click();
  const terrain = page.locator('[data-owner="circle-of-the-land"]');
  await expect(next(page)).toBeDisabled();
  await terrain.getByRole("radio", { name: "Лес", exact: true }).check();
  await terrain.getByRole("radio", { name: "Побережье", exact: true }).check();
  await expect(terrain.getByRole("radio", { name: "Лес", exact: true })).not.toBeChecked();
  await expectNoOverflow(page, "druid terrain");
  await closeSheet(page);
  expect(await read(page)).toEqual(initial);
  await open(page); await next(page).click();
  await terrain.getByRole("radio", { name: "Побережье", exact: true }).check();
  await next(page).click();
  await expect(page.locator(".level-up")).toContainText("Туманный шаг");
  await expect(page.locator(".level-up")).toContainText("Отражения");
  await save(page);
  expect(await read(page)).toMatchObject({ classes: [{ classId: "druid", level: 3, subclassId: "land" }], choices: { "circle-of-the-land": ["circle-of-the-land-coast"] }, hp: { current: 14, temp: 2 } });
  expect(errors).toEqual([]);
});

test("lore bard gains exactly three skills and two expertise choices, then one known spell", async ({ page }) => {
  const errors = watchErrors(page);
  await seedCharacter(page, { ...base, skills: ["performance", "persuasion", "insight"],
    classes: [{ classId: "bard", subclassId: null, level: 2, hpRolls: [] }],
    spells: spells("bard", ["dancing-lights", "light", "animal-friendship", "bane", "charm-person", "cure-wounds", "healing-word"]) });
  const initial = await read(page);
  await open(page); await expect(next(page)).toBeDisabled();
  await page.getByLabel("Подкласс").selectOption("lore"); await next(page).click();
  const skills = page.locator('[data-feature="bonus-proficiencies"]');
  for (const name of ["Акробатика", "Атлетика", "История"]) await skills.getByRole("button", { name, exact: true }).click();
  await expect(skills.getByRole("button", { name: "Магия", exact: true })).toBeDisabled();
  const expert = page.locator('[data-owner="bard-expertise-1"]');
  await expect(next(page)).toBeDisabled();
  await expert.getByRole("checkbox").nth(0).check(); await expert.getByRole("checkbox").nth(1).check();
  await expect(expert.getByRole("checkbox").nth(2)).toBeDisabled();
  await expectNoOverflow(page, "lore skills and expertise");
  await next(page).click(); await expect(next(page)).toBeDisabled();
  await addSpell(page, "Понимание языков");
  await next(page).click();
  await expect(page.locator('.level-up[data-step="review"]')).toContainText("Компетентность");
  await closeSheet(page); expect(await read(page)).toEqual(initial);
  await open(page); await page.getByLabel("Подкласс").selectOption("lore"); await next(page).click();
  for (const name of ["Акробатика", "Атлетика", "История"]) await skills.getByRole("button", { name, exact: true }).click();
  await expert.getByRole("checkbox").nth(0).check(); await expert.getByRole("checkbox").nth(1).check();
  await next(page).click(); await addSpell(page, "Понимание языков"); await save(page);
  const saved = await read(page);
  expect(saved.classes[0]).toMatchObject({ level: 3, subclassId: "lore" });
  expect(saved.choices["bonus-proficiencies#0"]).toHaveLength(3);
  expect(saved.choices["bard-expertise-1"]).toHaveLength(2);
  expect(saved.expertise).toEqual(saved.choices["bard-expertise-1"]);
  expect(saved.spells).toHaveLength(8); expect(errors).toEqual([]);
});

test("warlock learns two eligible invocations and one spell, then chooses a pact on the following level", async ({ page }) => {
  const errors = watchErrors(page);
  await seedCharacter(page, { ...base, classes: [{ classId: "warlock", subclassId: "fiend", level: 1, hpRolls: [] }],
    spells: spells("warlock", ["eldritch-blast", "mage-hand", "charm-person", "hellish-rebuke"]) });
  await open(page); await next(page).click();
  const inv = page.locator('[data-owner="eldritch-invocations"]');
  await expect(inv.getByRole("checkbox", { name: "Книга древних секретов", exact: true })).toBeDisabled();
  await expect(next(page)).toBeDisabled();
  await inv.getByRole("checkbox", { name: "Мучительный взрыв", exact: true }).check();
  await inv.getByRole("checkbox", { name: "Доспех теней", exact: true }).check();
  await expect(inv.getByRole("checkbox", { name: "Животная речь", exact: true })).toBeDisabled();
  await expectNoOverflow(page, "warlock invocations");
  await next(page).click(); await expect(next(page)).toBeDisabled(); await addSpell(page, "Понимание языков"); await save(page);
  expect(await read(page)).toMatchObject({ classes: [{ level: 2 }], choices: { "eldritch-invocations": ["eldritch-invocation-agonizing-blast", "eldritch-invocation-armor-of-shadows"] }, pactUsed: 1 });
  await open(page); await next(page).click(); await expect(next(page)).toBeDisabled();
  await page.locator('[data-owner="pact-boon"]').getByRole("radio", { name: "Договор клинка", exact: true }).check();
  await next(page).click(); await addSpell(page, "Невидимый слуга"); await save(page);
  expect(await read(page)).toMatchObject({ classes: [{ level: 3 }], choices: { "pact-boon": ["pact-of-the-blade"] }, pactUsed: 1 });
  expect(errors).toEqual([]);
});

test("sorcerer requires two metamagic options and one new known spell", async ({ page }) => {
  const errors = watchErrors(page);
  await seedCharacter(page, { ...base, classes: [{ classId: "sorcerer", subclassId: "wild-magic", level: 2, hpRolls: [] }],
    spells: spells("sorcerer", ["acid-splash", "fire-bolt", "light", "mage-hand", "burning-hands", "charm-person", "detect-magic"]) });
  await open(page); await next(page).click();
  const meta = page.locator('[data-owner="metamagic-1"]');
  await expect(next(page)).toBeDisabled();
  await meta.getByRole("checkbox", { name: "Ускоренное заклинание", exact: true }).check();
  await expect(next(page)).toBeDisabled();
  await meta.getByRole("checkbox", { name: "Неуловимое заклинание", exact: true }).check();
  await expect(meta.getByRole("checkbox", { name: "Удвоенное заклинание", exact: true })).toBeDisabled();
  await expectNoOverflow(page, "sorcerer metamagic");
  await next(page).click(); await addSpell(page, "Понимание языков"); await save(page);
  expect(await read(page)).toMatchObject({ classes: [{ level: 3 }], choices: { "metamagic-1": ["metamagic-quickened-spell", "metamagic-subtle-spell"] } });
  expect(errors).toEqual([]);
});
