import { expect, test, type Page } from "@playwright/test";
import { closeSheet, expectNoOverflow, seedCharacter, tab, watchErrors } from "./helpers";

const base = {
  id: "spell-browser", name: "Выбор магии", created: true, raceId: "human",
  base: { str: 10, dex: 10, con: 14, int: 16, wis: 16, cha: 16 },
};

const modal = (page: Page) => page.locator("dialog[open]").last();
const button = (page: Page, name: string) => page.getByRole("button",{name,exact:true});
const hero = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("dnd-sheet-v1")!).state.chars["spell-browser"]);
const openChooser = async (page: Page) => {
  await tab(page,"Магия");
  await button(page,"Добавить заклинания").tap();
};

test("cleric previews costs and healing, keeps choices across filters and respects preparation limits", async ({ page }) => {
  const errors = watchErrors(page);
  await seedCharacter(page, {
    ...base, classes: [{ classId:"cleric", subclassId:"life", level:1, hpRolls:[] }],
    spells: ["guidance","light","sacred-flame"].map(id => ({ id, classId:"cleric", prepared:true })),
  });
  await openChooser(page);
  const dialog = modal(page);
  await expect(dialog).toContainText("Заговоры 3/3");
  await expect(dialog).toContainText("Подготовлено 0/4");
  await dialog.getByLabel("Поиск заклинаний").fill("лечащее слово");
  await dialog.getByRole("button",{ name:/^Лечащее слово/ }).first().tap();
  await expect(dialog).toContainText("бонусное действие");
  await expect(dialog.locator('.slot-price[data-mode="cost"][data-source="ordinary"][data-level="1"]')).toHaveText("Обычная I");
  await expect(dialog).toContainText("1к4 + 6");
  await expect(dialog).toContainText("Лечение");
  await expect(dialog.getByRole("button",{ name:/Наложить/ })).toHaveCount(0);
  await expectNoOverflow(page,"cleric browser and preview");
  const before = await hero(page);
  expect(before.slotsUsed).toEqual(Array(9).fill(0));
  expect(before.concentration).toBeNull();
  await closeSheet(page); await closeSheet(page);

  // The daily selection of an established hero is a draft until rest finishes.
  await button(page,"Подготовка").tap();
  const search = dialog.getByLabel("Поиск в книге");
  const select = (name: string) => dialog.getByRole("checkbox",{ name:"Подготовка · "+name, exact:true });
  await search.fill("лечащее слово");
  await select("Лечащее слово").tap();
  await expect(dialog).toContainText("Подготовлено 1/4");
  await search.clear();
  await button(page,"Только подготовленные").tap();
  await expect(select("Лечащее слово")).toBeChecked();
  await expect(dialog.locator(".game-row").filter({hasText:"Лечение ран"}).first()).toContainText("Всегда");
  await expect(select("Лечение ран")).toHaveCount(0);
  await button(page,"Только подготовленные").tap();
  for (const name of ["Приказ","Обнаружение магии","Направленный снаряд"]) {
    await search.fill(name); await select(name).tap();
  }
  await expect(dialog).toContainText("Подготовлено 4/4");
  await search.fill("Порча");
  await select("Порча").tap();
  await expect(dialog.getByRole("alert")).toContainText("лимит");
  await expect(select("Порча")).not.toBeChecked();
  await search.fill("Лечащее слово");
  await select("Лечащее слово").tap();
  await expect(dialog).toContainText("Подготовлено 3/4");
  await search.fill("Порча"); await select("Порча").tap();
  await expect(select("Порча")).toBeChecked();
  await expectNoOverflow(page,"cleric selection quota");
  expect((await hero(page)).spells).toEqual(before.spells);
  await dialog.locator(".sheet-footer .primary").tap();
  await dialog.getByRole("button", {name:"Готово",exact:true}).tap();
  await page.reload();
  expect((await hero(page)).spells.filter((s:{prepared:boolean})=>s.prepared)).toHaveLength(7);
  expect(errors).toEqual([]);
});

test("wizard book and preparation are separate, damage detail previews do not spend anything", async ({ page }) => {
  const errors = watchErrors(page);
  await seedCharacter(page, {
    ...base, classes: [{ classId:"wizard", subclassId:null, level:3, hpRolls:[] }],
    spells:[{ id:"fire-bolt", classId:"wizard", prepared:true }],
  });
  await openChooser(page);
  const dialog = modal(page);
  await dialog.getByLabel("Поиск заклинаний").fill("волшебная стрела");
  await dialog.getByRole("button",{ name:"Выбрать: Волшебная стрела" }).tap();
  await expect(dialog).toContainText("В книге 1");
  await expect(dialog).toContainText("Подготовлено 0/6");
  await dialog.getByRole("button",{name:/^Волшебная стрела/}).first().tap();
  await expect(dialog).toContainText("3 ×");
  await expect(dialog).toContainText("1к4 + 1");
  await expect(dialog).toContainText("силовым полем");
  await button(page,"Обычная II 2/2").tap();
  await expect(dialog).toContainText("4 ×");
  await expectNoOverflow(page,"wizard book preview");
  const state = await hero(page);
  expect(state.slotsUsed).toEqual(Array(9).fill(0));
  expect(state.concentration).toBeNull();
  expect(state.turn).toBeUndefined();
  await closeSheet(page); await closeSheet(page);
  await button(page,"Подготовка").tap();
  await dialog.getByRole("checkbox",{ name:"Подготовка · Волшебная стрела" }).tap();
  await expect(dialog).toContainText("Подготовлено 1/6");
  await dialog.locator(".sheet-footer .primary").tap();
  expect((await hero(page)).spells.find((s:{id:string})=>s.id==="magic-missile").prepared).toBe(true);
  expect(errors).toEqual([]);
});

test("spell previews display all thirteen damage types with readable themed colors", async ({ page }) => {
  await seedCharacter(page, { ...base, classes:[{ classId:"wizard", subclassId:null, level:20, hpRolls:[] }] });
  await openChooser(page);
  const dialog = modal(page);
  const examples: Record<string, string> = {
    acid:"Acid Splash", bludgeoning:"Black Tentacles", cold:"Cone of Cold", fire:"Burning Hands",
    force:"Magic Missile", lightning:"Lightning Bolt", necrotic:"Blight", piercing:"Faithful Hound",
    poison:"Poison Spray", psychic:"Phantasmal Killer", radiant:"Sunbeam", slashing:"Cloud of Daggers", thunder:"Shatter",
  };
  const colors:string[] = [];
  for (const [type,name] of Object.entries(examples)) {
    await dialog.getByLabel("Поиск заклинаний").fill(name);
    await dialog.locator(".game-row-main").first().tap();
    await dialog.locator("summary",{hasText:"Правила и компоненты"}).tap();
    const badge = dialog.locator(`[data-damage-type="${type}"]`).last();
    await expect(badge).toBeVisible();
    const color = await badge.evaluate(el => getComputedStyle(el).color);
    expect(color).not.toBe("rgba(0, 0, 0, 0)");
    colors.push(color);
    await expectNoOverflow(page, type+" spell preview");
    await closeSheet(page);
  }
  expect(new Set(colors).size).toBe(13);
  await expect(dialog).toContainText("В книге 0");
  const state = await hero(page);
  expect(state.spells).toEqual([]);
  expect(state.slotsUsed).toEqual(Array(9).fill(0));
});
