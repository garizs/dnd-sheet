import { expect } from "@playwright/test";
import { readFile } from "node:fs/promises";

async function mixedBook({ page, capture }, limits, frame = "mixed-book") {
  await expect(page.getByRole("heading", { name: "Заклинания", exact: true })).toBeVisible();
  for (const [name, expected] of limits) {
    const line = page.locator("b").filter({ hasText: new RegExp("^" + name + "$") });
    await expect(line.locator("..")).toContainText(expected);
  }
  const firstLevel = page.locator('[data-spell-level="1"] > button');
  await expect(firstLevel).toContainText("в списке");
  await capture(frame);
}

async function spellLists({ tap, tab, button, dialog, capture, close }, classes) {
  await tab("Магия");
  for (const [title, max] of classes) {
    await tap("Добавить заклинания · " + title);
    await expect(button(max, dialog)).toBeVisible();
    await expect(button(max + "I", dialog)).toHaveCount(0);
    await capture("list-" + title);
    await close();
  }
}

// Both pools offer a level-II spell. Preserve its identity in the selected
// button, the cost in the card and its picture, including while unavailable.
async function healingQuote(dialog, source, blocked = false) {
  const slot = '[data-source="' + source + '"][data-level="2"]';
  const cost = dialog.locator('[data-price="slot"] [data-mode="cost"]');
  const active = dialog.locator('button[aria-pressed="true"] [data-mode="choice"]');
  await expect(dialog).toHaveAttribute("data-kind", "spell");
  await expect(dialog).toHaveAttribute("data-mode", blocked ? "blocked" : "apply");
  await expect(active).toHaveCount(1);
  await expect(cost).toHaveCount(1);
  for (const item of [cost, active]) {
    await expect(item).toHaveAttribute("data-source", source);
    await expect(item).toHaveAttribute("data-level", "2");
    await expect(item).toContainText(source === "pact" ? "Договор II" : "Обычная II");
  }
  const art = source === "pact" ? "resource:pact-magic" : "resource:spell-slot";
  const images = dialog.locator(slot + ' [data-art="' + art + '"] img');
  const files = await images.evaluateAll(es => es.map(e => e.currentSrc));
  expect(files.length).toBeGreaterThanOrEqual(2);
  expect(new Set(files).size).toBe(1);
}

async function heal({ dialog, tap, button, capture, saved, history }, pact, used) {
  await tap(/^Лечащее слово ·/);
  await tap(pact ? /^Договор II / : /^Обычная II /, dialog);
  await healingQuote(dialog, pact ? "pact" : "ordinary");
  await expect(dialog).toContainText("2к4 + 4");
  await expect(dialog).toContainText("Бард · ХАР");
  await expect(dialog).toContainText(pact ? "Останется 1/2 · короткий отдых" : "Останется 2/3 · долгий отдых");
  await expect(button("На союзника", dialog)).toHaveAttribute("aria-pressed", "true");
  await capture(pact ? "choose-pact" : "choose-ordinary");
  const before = (await history()).length;
  await tap("Наложить и бросить 2к4 + 4", dialog);
  await expect(button("Готово", dialog)).toBeVisible();
  await expect(dialog).toContainText("Лечение");
  await capture(pact ? "paid-pact" : "paid-ordinary");
  const rolls = await history();
  expect(rolls).toHaveLength(before + 1);
  expect(rolls[0].label).toBe("Лечащее слово");
  expect(rolls[0].subtitle).toBe(pact ? "Бард · II · Договор" : "Бард · II");
  expect(rolls[0].effectKind).toBe("heal");
  expect(rolls[0].faces.map(f => f.d)).toEqual([4, 4]);
  expect(rolls[0].total).toBe(rolls[0].faces.reduce((total, f) => total + f.v, 4));
  await tap("Готово", dialog);
  const c = await saved();
  expect([c.slotsUsed[1], c.pactUsed]).toEqual(used);
  expect(c.turn.bonus).toBe("Лечащее слово");
}

export const magic = {
  async "MX-01"(ui) {
    const { tap, page, button, capture, dialog, type, saved, turn, rest } = ui;
    await tap("I");
    await expect(button("КД 13")).toBeVisible();
    await expect(button(/Вдохновение барда · Бард · к8 · 1 из 4/)).toBeVisible();
    await expect(button(/Ячейки I 4\/4 Ячейки II 3\/3 Ячейки III 2\/2 .*Договор II 2\/2/)).toBeVisible();
    for (const name of [/^Адское возмездие ·/, /^Провоцированная атака /, /^Лечащее слово ·/]) {
      const b = await button(name).boundingBox();
      const bottom = (await page.locator(".bottomnav").boundingBox()).y;
      expect(b.y + b.height, String(name)).toBeLessThanOrEqual(bottom + 1);
    }
    await capture("thea-I");
    await heal(ui, false, [1, 0]);
    await turn();
    await heal(ui, true, [1, 1]);
    await rest("short", async d => {
      await expect(d).toContainText("1/2 → 2/2");
      await expect(d).toContainText("1/4 → 4/4");
    });
    const c = await saved();
    expect([c.slotsUsed[1], c.pactUsed, c.used["bardic-inspiration"] ?? 0]).toEqual([1, 0, 0]);
    await expect(button(/Вдохновение барда · Бард · к8 · 4 из 4/)).toBeVisible();
    await tap(/^Сглаз ·/);
    await tap(/^Обычная II /, dialog);
    await type(dialog.getByRole("textbox", { name: "Цель 1" }), "Огр");
    await capture("warlock-ordinary");
    await tap("Наложить «Сглаз»", dialog);
    await expect.poll(async () => (await saved()).concentration).toBe("hex");
    const after = await saved();
    expect([after.slotsUsed[1], after.pactUsed, after.concentrationSlot]).toEqual([2, 0, 2]);
  },

  async "MX-02"(ui) {
    const { tap, button, dialog, capture, close, tab, saved } = ui;
    await tap(/Ячейки I 4\/4 Ячейки II 3\/3 Ячейки III 2\/2/);
    await expect(dialog).toContainText("3 + 2 = 5");
    await expect(dialog).toContainText("III · Для усиления");
    await capture("caster-level");
    await close();
    await tap("Показатели магии");
    await expect(dialog).toContainText(/Волшебник · ИНТ.*к20 \+6.*Жрец · МДР.*к20 \+5/s);
    await capture("spell-abilities");
    await close();
    await tap(/^Огненный снаряд ·/);
    await expect(dialog).toContainText("+6 к попаданию");
    await capture("wizard");
    await close();
    await tap(/^Направленный снаряд ·/);
    await expect(dialog).toContainText("+5 к попаданию");
    await tap(/^Обычная III /, dialog);
    await expect(dialog).toContainText("6к6");
    await capture("cleric-upcast");
    await close();
    await tap(/^Священное пламя ·/);
    await expect(dialog).toContainText(/Спасбросок ЛОВ\s*Сложность 13/);
    await expect(button(/Наложить и бросить к20/, dialog)).toHaveCount(0);
    await capture("target-save");
    await close();
    await tab("Магия");
    await mixedBook(ui, [["Волшебник", "Подготовлено 6/6"], ["Жрец", "Подготовлено 4/4"]]);
    await tap("Подготовка");
    await expect(button("Волшебник 6/6", dialog)).toBeVisible();
    await tap("Жрец 4/4", dialog);
    await capture("preparation");
    await close();
    await spellLists(ui, [["Волшебник", "II"], ["Жрец", "I"]]);
    expect((await saved()).slotsUsed).toEqual(Array(9).fill(0));
  },

  async "MX-09"(ui) {
    const { button, tap, capture, dialog, close, saved } = ui;
    await tap(/Ячейки I 4\/4 Ячейки II 3\/3/);
    await expect(dialog.locator('[data-mode="choice"][data-source="ordinary"][data-level="2"]')).toHaveText(/^II\s*·\s*3\/3$/);
    await expect(dialog).toContainText("2 + 2 = 4");
    await expect(dialog).toContainText("Изобретатель 3 · половина вверх → 2");
    await expect(dialog).toContainText("II · Для усиления");
    await capture("slot-contributions");
    await close();
    await tap(/^Волшебная стрела ·/);
    await tap(/^Обычная II /, dialog);
    await expect(dialog).toContainText(/4 × \(1к4 \+ 1\)/);
    await expect(button(/^Наложить/, dialog)).toBeEnabled();
    await capture("upcast");
    await close();
    await spellLists(ui, [["Изобретатель", "I"], ["Волшебник", "I"]]);
    expect((await saved()).slotsUsed[1]).toBe(0);
  },

  async "MX-10"(ui) {
    const { page, button, dialog, tap, tab, capture, saved, close, history } = ui;
    await tap(/^Усыпление ·/);
    await expect(button("Бард · ХАР", dialog)).toBeVisible();
    await tap("Волшебник · ИНТ", dialog);
    await capture("two-rights");
    await close();
    await tab("Магия");
    await mixedBook(ui, [["Волшебник", "Подготовлено 4/4"], ["Бард", "Известно 6/6"]]);
    await tap("Подготовка");
    const box = dialog.getByRole("checkbox", { name: "Подготовка · Усыпление" });
    await expect(box).toBeChecked();
    await tap(box);
    await expect(box).not.toBeChecked();
    await capture("remove-wizard");
    await tap("Завершить отдых и подготовить");
    await tap("Готово", dialog);
    await mixedBook(ui, [["Волшебник", "Подготовлено 3/4"], ["Бард", "Известно 6/6"]], "book-after-rest");
    const original = await saved();
    const available = async label => {
      await tab("Бой");
      const row = button(/^Усыпление ·/);
      await expect(row).toHaveCount(1);
      await tap(row);
      await expect(button("Волшебник · ИНТ", dialog)).toHaveCount(0);
      await expect(button(/^Наложить/, dialog)).toBeEnabled();
      await capture(label);
      await close();
    };
    await available("bard-only");
    if (await button("Скрыть").isVisible()) await tap("Скрыть");
    await tap("Меню");
    const file = page.waitForEvent("download");
    await tap(/Сохранить героя/);
    const filePath = await (await file).path();
    await close();
    await tap(/К списку/);
    const upload = page.waitForEvent("filechooser");
    await tap(/Загрузить героя/);
    await (await upload).setFiles({ name: "Кир.json", mimeType: "application/json", buffer: await readFile(filePath) });
    await tap("Добавить копию", dialog);
    await expect.poll(async () => (await saved()).id).not.toBe(original.id);
    expect((await saved()).spells).toEqual(original.spells);
    await available("imported-bard-only");
    await tap(/Ячейки I 4\/4/);
    for (const [slot, count] of [["I", 4], ["II", 3], ["III", 2]]) {
      for (let n = 0; n < count; n++) await tap("Потратить · " + slot, dialog);
      await expect(button("Потратить · " + slot, dialog)).toBeDisabled();
    }
    await close();
    const exhausted = await saved();
    expect(exhausted.slotsUsed.slice(0, 3)).toEqual([4, 3, 2]);
    const before = await history();
    await tap(/^Усыпление ·/);
    await expect(dialog).toContainText("Бард · ХАР");
    await expect(button("Волшебник · ИНТ", dialog)).toHaveCount(0);
    await expect(dialog).toContainText(/Нет доступной ячейки/);
    await expect(button(/^Наложить/, dialog).and(dialog.locator(":enabled"))).toHaveCount(0);
    await capture("no-slots");
    expect(await history()).toEqual(before);
    expect((await saved()).slotsUsed).toEqual(exhausted.slotsUsed);
    await close();
  },

  async "MX-12"({ tap, button, capture, tab, close, dialog }) {
    await expect(button("Ячейки I 3/3")).toBeVisible();
    await tap("Ячейки I 3/3");
    await expect(dialog.locator('[data-mode="choice"][data-source="ordinary"][data-level="1"]')).toHaveText(/^I\s*·\s*3\/3$/);
    await expect(dialog).toContainText("1 + 1 = 2");
    await expect(dialog).toContainText("Мистический рыцарь 4 · треть вниз → 1");
    await expect(dialog).toContainText("Мистический ловкач 4 · треть вниз → 1");
    await expect(button("Потратить · II", dialog)).toHaveCount(0);
    await capture("thirds");
    await close();
    await tab("Лист");
    await expect(button("Мастерство +3")).toBeVisible();
    await tap("Владения и языки");
    await capture("proficiency");
  },

  async "MX-13"({ tap, dialog, button, capture, saved, close, history }) {
    const row = button(/^Огненный снаряд ·/);
    await expect(row).toHaveCount(1);
    await expect(row.locator('[data-art="spell:fire-bolt"] img')).toHaveCount(1);
    const before = await saved(), rolls = await history();
    await tap(row);
    for (const [name, mod, label] of [["Чародей · ХАР", "+7", "sorcerer"], ["Волшебник · ИНТ", "+5", "wizard"]]) {
      await tap(name, dialog);
      await expect(dialog).toContainText(mod + " к попаданию");
      await expect(dialog).toContainText("2к10");
      await capture(label);
    }
    await close();
    const after = await saved();
    expect(after.turn).toEqual(before.turn);
    expect(after.used).toEqual(before.used);
    expect(await history()).toEqual(rolls);
  },

  async "MX-14"({ tap, dialog, capture, saved, close, rest, button }) {
    const name = /^Трясина разума/;
    const key = "act:eldritch-invocation-mire-the-mind";
    const cost = async (scope, uses, slots) => {
      await expect(scope.locator('[data-resource="' + key + '"]').first()).toBeVisible();
      const pact = scope.locator('[data-source="pact"][data-level="3"]').first();
      await expect(pact).toContainText("Договор III");
      const stocks = scope.locator('[data-price="stock"]');
      if (scope === dialog) {
        await expect(scope).toContainText("Трясина разума");
        await expect(stocks).toHaveText([uses + "/1", slots + "/2"]);
        await expect(scope).toContainText("долгий отдых");
      } else {
        await expect(scope).toContainText(/Замедление.*Воззвание.*Договор/s);
        await expect(stocks).toHaveText([uses + "/1", slots + "/2"]);
      }
    };
    await cost(button(name), 1, 0);
    await tap(name);
    await expect(dialog).toContainText("Нет ячейки договора");
    await expect(dialog).toContainText("Договор III 0/2");
    await expect(dialog).toContainText("Осталось 1/1");
    await capture("empty-pact");
    await close();
    expect((await saved()).slotsUsed[2]).toBe(0);
    await rest();
    await tap(name);
    await cost(dialog, 1, 2);
    await expect(dialog).toContainText("Спасбросок МДР");
    await expect(dialog).toContainText("Сложность 16");
    await capture("slow");
    await close();
    const pending = await saved();
    expect([pending.pactUsed, pending.used[key] ?? 0, pending.slotsUsed[2]]).toEqual([0, 0, 0]);
    expect(pending.turn?.action).toBeFalsy();
    await tap(name);
    await tap("Наложить «Замедление»", dialog);
    await expect.poll(async () => (await saved()).pactUsed).toBe(1);
    const paid = await saved();
    expect([paid.used[key], paid.slotsUsed[2]]).toEqual([1, 0]);
    expect(paid.turn.action).toBe("Замедление");
    expect(paid.concentration).toBe("slow");
    await cost(button(name), 0, 1);
    await capture("dual-cost");
    await rest();
    expect((await saved()).pactUsed).toBe(0);
    await cost(button(name), 0, 2);
    await tap(name);
    await expect(dialog).toContainText("Осталось 0/1");
    await expect(dialog.getByText("Воззвание 0/1 · восстановится после продолжительного отдыха")).toBeVisible();
    await expect(button("Наложить «Замедление»", dialog)).toHaveCount(0);
    await capture("short-rest-limit");
    await close();
    expect((await saved()).used[key]).toBe(1);
    await rest("long");
    expect((await saved()).used[key] ?? 0).toBe(0);
    await cost(button(name), 1, 2);
  },

  async "MX-17"({ page, dialog, button, tap, capture, history, saved, steps }) {
    const reason = "Нет доступной ячейки выбранного источника. Выберите другую оплату или отдохните.";
    await tap(/^Лечащее слово ·/);
    await tap(/^Договор II /, dialog);
    await healingQuote(dialog, "pact");
    await expect(button("На союзника", dialog)).toHaveAttribute("aria-pressed", "true");
    await expect(dialog).toContainText("Останется 1/2 · короткий отдых");
    await expect(dialog).not.toContainText(reason);
    const quote = await capture("quote");
    expect([quote.slotsUsed[1], quote.pactUsed]).toEqual([0, 0]);
    const rolls = await history();
    // Open a second editor while the spell is pending. The bank is inert behind
    // the first dialog, so opening it is the only synthetic click. Use its own
    // ordinary touch controls to spend the two slots in the production build.
    steps.push("Для проверки параллельной правки программно открыть редактор ячеек поверх выбора заклинания");
    await page.locator("button").filter({ has: page.locator('[data-mode="stock"][data-source="pact"]') })
      .first().evaluate(el => el.click());
    const bank = page.locator('dialog[open][data-kind="resource"][data-mode="edit"]');
    await expect(bank).toHaveAccessibleName("Ячейки");
    const spend = button("Потратить · Договор", bank);
    for (const used of [1, 2]) {
      await tap(spend);
      await expect.poll(async () => (await saved()).pactUsed).toBe(used);
      await expect(bank.locator('[data-source="pact"][data-mode="choice"]')).toContainText((2 - used) + "/2");
      await capture("bank-" + used);
      await page.waitForTimeout(300);
    }
    await expect(spend).toBeDisabled();
    await tap("Закрыть", bank);
    await expect(bank).toHaveCount(0);
    await expect(button(/^Договор II 0\/2/, dialog)).toHaveAttribute("aria-pressed", "true");
    await expect(button(/^Договор II 0\/2/, dialog)).toBeDisabled();
    await healingQuote(dialog, "pact", true);
    await expect(dialog.getByRole("status")).toHaveText(reason);
    await expect(dialog.getByText(reason, { exact: true })).toBeInViewport({ ratio: 1 });
    await expect(dialog).not.toContainText("Останется 1/2 · короткий отдых");
    await expect(button(/^Наложить/, dialog)).toBeDisabled();
    const blocked = await capture("stale");
    expect([blocked.slotsUsed[1], blocked.pactUsed]).toEqual([0, 2]);
    expect(blocked.turn?.bonus).toBeFalsy();
    expect(await history()).toEqual(rolls);
    await tap("Обычная II 3/3", dialog);
    await healingQuote(dialog, "ordinary");
    await expect(button("На союзника", dialog)).toHaveAttribute("aria-pressed", "true");
    await expect(dialog).not.toContainText(reason);
    await expect(dialog).toContainText("Останется 2/3 · долгий отдых");
    const reselected = await capture("reselected");
    expect([reselected.slotsUsed[1], reselected.pactUsed]).toEqual([0, 2]);
    await tap("Наложить и бросить 2к4 + 4", dialog);
    await expect(button("Готово", dialog)).toBeVisible();
    await capture("confirmed");
    await tap("Готово", dialog);
    const paid = await saved();
    expect([paid.slotsUsed[1], paid.pactUsed]).toEqual([1, 2]);
    expect(paid.turn.bonus).toBe("Лечащее слово");
    expect(await history()).toHaveLength(rolls.length + 1);
  },
};
