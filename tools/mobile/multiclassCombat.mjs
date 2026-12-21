import { expect } from "@playwright/test";

// Enter physical die results through the public dice prompt. In particular,
// MX-07 uses an actual natural 20 and MX-04 uses two separate Attack actions.
async function physical({ tap, dialog }) {
  await tap("к20 обычно");
  await tap(dialog.getByRole("checkbox", { name: "Физические кости" }));
  await tap("Готово", dialog);
}
async function face({ dialog, type, tap }, n) {
  await type(dialog.getByRole("textbox"), String(n));
  await tap("Подтвердить", dialog);
}
async function attack(ui, name, n = 14) {
  await ui.tap(name);
  await face(ui, n);
  await expect(ui.button("Промах", ui.dialog)).toBeVisible();
}
async function damage(ui, formula, total) {
  const { dialog, tap } = ui;
  await tap("Попал Урон", dialog);
  if (Array.isArray(formula)) {
    const parts = dialog.locator('[data-mechanic="effects"][data-mode="card"] [data-effect="damage"]');
    await expect(parts).toHaveCount(formula.length);
    for (const [n, value] of formula.entries()) {
      const part = parts.nth(n);
      await expect(part).toHaveAttribute("data-damage-type", "piercing");
      await expect(part).toHaveAttribute("data-formula", value);
      await expect(part).toContainText(value);
      await expect(part).toContainText("колющий");
    }
    await ui.capture(formula.length === 2 ? "extra-damage" : "base-damage");
  } else await expect(dialog).toContainText(formula);
  await face(ui, total);
  await tap("Готово", dialog);
}

async function defense({ hero, tab, page, tap, dialog, capture, close, saved, reopen }) {
  const monk = hero.classes[0].classId === "monk";
  const base = monk ? 14 : 15;
  const box = page.getByRole("checkbox", { name: "Надето или в руках · Щит" });
  async function inspect(ac, label, shield = false) {
    await tap("КД " + ac);
    await expect(dialog).toContainText("Класс доспеха " + ac);
    if (monk && shield) {
      await expect(dialog).not.toContainText(/Модификатор (МДР|ТЕЛ)/);
    } else {
      await expect(dialog).toContainText(monk ? "Защита без доспехов (монах)" : "Защита без доспехов (варвар)");
      await expect(dialog).toContainText(monk ? "Модификатор МДР" : "Модификатор ТЕЛ");
      await expect(dialog).not.toContainText(monk ? "Модификатор ТЕЛ" : "Модификатор МДР");
    }
    await capture(label);
    await close();
  }
  await inspect(base, "unarmored");
  await tab("Вещи");
  await tap(box);
  await expect(box).toBeChecked();
  expect((await saved()).inventory[0].equipped).toBe(true);
  await reopen();
  await inspect(monk ? 14 : 17, "shield", true);
  await tab("Вещи");
  await tap(box);
  await expect(box).not.toBeChecked();
  await tab("Бой");
  await inspect(base, "removed");
}

export const combat = {
  async "MX-03"({ button, dialog, tap, capture, close, turn, saved, rest }) {
    const pool = "channel-divinity";
    const spend = [/^Изгнание нежити /, /^Божественный канал: Изгнать нечистого/];
    const shared = button(/^Божественный канал · Жрец и паладин · общий запас/);
    await expect(shared).toContainText("2/2");
    await expect(button(spend[0])).toContainText("14");
    await expect(button(spend[1])).toContainText("16");
    for (const [i, key] of spend.entries()) {
      await tap(key);
      if (i === 0) {
        await expect(dialog.locator('[data-fact="save"][data-save-ability="МДР"][data-dc="14"]')).toContainText("Спасбросок МДР Сложность 14");
        await tap("Добавить цель", dialog);
        await expect(dialog).toContainText("ПО 1/2 · Уничтожена");
        await capture("turn-undead");
        await tap("Применить за 1 канал", dialog);
      } else {
        await expect(dialog.locator('[data-fact="save"][data-save-ability="МДР"][data-dc="16"]')).toContainText("Спасбросок МДР Сложность 16");
        await expect(dialog).toContainText("Останется 0 из 2");
        await capture("turn-unholy");
        await tap("Применить", dialog);
      }
      await expect.poll(async () => (await saved()).used[pool]).toBe(i + 1);
      const c = await capture("channel-" + (i + 1));
      expect(c.turn.action).toContain(i === 0 ? "Изгнание нежити" : "Изгнать нечистого");
      await expect(shared).toContainText((1 - i) + "/2");
      expect(c.used["channel-divinity-paladin"]).toBeUndefined();
      await turn();
    }
    for (const [i, key] of spend.entries()) {
      await tap(key);
      await expect(dialog).toContainText(i === 0 ? "Нет зарядов" : "Осталось 0/2");
      await capture("exhausted-" + i);
      await close();
      const current = await saved();
      expect(current.used[pool]).toBe(2);
      expect(current.turn?.action).toBeFalsy();
    }
    await rest("short", async d => {
      await expect(d).toContainText("0/2 → 2/2");
      await expect(d.getByText("0/2 → 2/2", { exact: true })).toHaveCount(1);
    });
    expect((await saved()).used[pool] ?? 0).toBe(0);
  },

  async "MX-04"(ui) {
    const { tap, dialog, button, capture, saved } = ui;
    const axe = /^Атака Ручной топор/;
    await physical(ui);
    await expect(button(axe)).toContainText("1к6 + 4");
    await tap(/^Впасть в ярость /);
    await tap("Впасть в ярость", dialog);
    await expect(button(axe)).toContainText("1к6 + 6");
    await expect(button(/^Атака Длинный лук/)).toContainText("1к8 + 3");
    await capture("rage");
    for (let i = 0; i < 2; i++) {
      if (i) {
        await tap(/^Всплеск действий/);
        await tap("Получить +1 действие", dialog);
        expect((await saved()).used["action-surge"]).toBe(1);
      }
      await expect(button("Атаки · 2 из 2")).toBeVisible();
      await attack(ui, axe);
      await expect(dialog).toContainText("Атака 1 из 2");
      await damage(ui, "1к6 + 6", 10);
      await attack(ui, /^Атака Длинный лук/);
      await expect(dialog).toContainText("Атака 2 из 2");
      await damage(ui, "1к8 + 3", 8);
      await expect(button("Атаки · 0 из 2")).toBeVisible();
      await expect(button(axe)).toHaveAccessibleName(/Атаки закончились/);
      await capture("series-" + (i + 1));
      const completed = await saved();
      await tap(axe);
      await expect(dialog).toContainText("Атаки закончились");
      await capture("refused-" + (i + 1));
      await ui.close();
      expect((await saved()).turn).toEqual(completed.turn);
    }
    const c = await saved();
    expect(c.turn.attacks).toBe(2);
    expect(c.used.rage).toBe(1);
    expect(c.inventory.find(x => x.baseId === "arrow").qty).toBe(18);
  },

  async "MX-05"(ui) {
    const { dialog, tap, button, capture, saved, close } = ui;
    await physical(ui);
    const dagger = /^Атака Кинжал/;
    await attack(ui, dagger);
    await expect(button(/^Скрытая атака /, dialog).locator('[data-conditional="true"][data-formula="2к6"][data-damage-type="piercing"]')).toBeVisible();
    await tap(/^Скрытая атака /, dialog);
    await capture("sneak");
    await damage(ui, ["1к6 + 4", "2к6"], 14);
    await attack(ui, dagger);
    await expect(button(/^Скрытая атака/, dialog)).toContainText(/Уже применено в этом ходу/i);
    await capture("no-repeat");
    await tap("Промах", dialog);
    await tap(/^Шквал ударов /);
    await face(ui, 16);
    await expect(button(/^Скрытая атака/, dialog)).toHaveCount(0);
    await expect(button("Сбить с ног", dialog)).toBeVisible();
    await capture("unarmed");
    await tap("Промах", dialog);
    await tap(/^Хитрое действие/);
    await expect(dialog).toContainText(/бонусное.*потрачено|занято/i);
    await capture("blocked-bonus");
    await close();
    const c = await saved();
    expect(c.used.ki).toBe(1);
    expect(c.turn.bonus).toBe("Шквал ударов");
    expect(c.turn.once["sneak-attack"]).toBe(1);
  },

  async "MX-06"({ tap, close, saved, dialog, capture, button }) {
    await tap(/^Опутывание ·/);
    await tap("Наложить «Опутывание»", dialog);
    const before = await saved();
    expect(before.concentration).toBe("entangle");
    await tap(/^Впасть в ярость /);
    await expect(dialog).toContainText("Прервётся Опутывание");
    await expect(dialog).toContainText("Ячейка останется потраченной");
    await capture("warning");
    await close();
    expect((await saved()).concentration).toBe("entangle");
    expect((await saved()).used).toEqual(before.used);
    await tap(/^Впасть в ярость /);
    await tap("Впасть в ярость", dialog);
    await expect(button(/^Концентрация ·/)).toHaveCount(0);
    const after = await saved();
    expect(after.concentration).toBeFalsy();
    expect(after.used.rage).toBe(1);
    expect(after.toggles.rage).toBe(true);
    expect(after.slotsUsed[0]).toBe(1);
  },

  async "MX-06b"(ui) {
    const { page, saved, dialog, button, tap, type, close, turn, capture, history, reopen, rest } = ui;
    await physical(ui);
    await tap(/^Опутывание ·/);
    await tap("Наложить «Опутывание»", dialog);
    const before = await saved();
    expect(before.concentration).toBe("entangle");
    expect(before.slotsUsed[0]).toBe(1);
    expect(before.used["wild-shape"] ?? 0).toBe(0);
    await tap("Описание. Боевой дикий облик");
    await expect(dialog).toContainText("Боевой дикий облик");
    await capture("info");
    await close();
    expect((await saved()).used).toEqual(before.used);
    expect((await saved()).turn).toEqual(before.turn);

    await tap(/^Боевой дикий облик /);
    await type(dialog.getByLabel("Поиск облика"), "медведь");
    await tap(dialog.locator('[data-shape="polar-bear"]'));
    await expect(dialog).toContainText("ПО выше 1");
    await expect(button(/^Принять облик/, dialog)).toBeDisabled();
    await capture("limit");
    await close();
    await tap(dialog.locator('[data-shape="brown-bear"]'));
    await expect(dialog).toContainText(/Хиты тела\s*34\/34/);
    await expect(button(/^Принять облик/, dialog)).toBeDisabled();
    await tap(dialog.getByRole("checkbox", { name: /Видели зверя/ }));
    await capture("choice");
    expect((await saved()).used).toEqual(before.used);
    await tap("Принять облик · ▲ · 1", dialog);
    await expect(button("Хиты 34 из 34")).toBeVisible();
    const shape = await capture("shape");
    expect(shape.vitals.form).toMatchObject({ id: "brown-bear", current: 34, max: 34, con: 3 });
    expect(shape.concentration).toBe("entangle");
    expect(shape.used["wild-shape"]).toBe(1);
    expect(shape.used.rage ?? 0).toBe(0);
    expect(shape.toggles.rage).toBeFalsy();
    expect(shape.turn.bonus).toContain("Боевой дикий облик");

    await tap("Хиты 34 из 34");
    await type(page.locator("#vital-amount"), "24");
    await tap("Урон");
    await expect(dialog).toContainText("Концентрация · ТЕЛ, Сл 12");
    await expect(dialog).toContainText("к20 +6");
    await face(ui, 6);
    await expect(dialog).toContainText("Успех · концентрация сохранена");
    await capture("save");
    await tap("Готово", dialog);
    const hit = await reopen();
    expect(hit.vitals.form.current).toBe(10);
    expect(hit.hp.current).toBe(67);
    expect(hit.concentration).toBe("entangle");
    expect(hit.slotsUsed[0]).toBe(1);
    expect((await history())[0]).toMatchObject({ purpose: "concentration", dc: 12, face: 6, total: 12 });
    await expect(button("Хиты 10 из 34")).toBeVisible();
    await capture("wounded");
    await turn();
    await expect(page.getByText("Тай 67/67", { exact:true })).toBeVisible();
    await tap("Вернуться Бонусное действие");
    await tap("Вернуться · ▲", dialog);
    await expect(button("Хиты 67 из 67")).toBeVisible();
    expect((await saved()).concentration).toBe("entangle");
    await rest("short");
    const rested = await saved();
    expect(rested.used["wild-shape"] ?? 0).toBe(0);
    expect(rested.slotsUsed[0]).toBe(1);
    expect(rested.vitals?.form).toBeFalsy();
  },

  async "MX-07"(ui) {
    const { dialog, button, tap, capture, close, saved, reopen, history } = ui;
    await physical(ui);
    await attack(ui, /^Атака Длинный меч/, 20);
    await expect(dialog).toContainText("Критическое попадание");
    await tap("Божественная кара", dialog);
    await tap(/^Обычная II · 3/, dialog);
    await expect(dialog.getByRole("checkbox", { name: "Нежить или исчадие" })).not.toBeChecked();
    await capture("critical");
    await close();
    const pending = await saved();
    expect(pending.slotsUsed[1]).toBe(0);
    expect(pending.pendingAttack).toBeTruthy();
    await reopen();
    await capture("pending");
    await tap("Продолжить атаку · 25");
    await expect(button(/^Обычная II · 3/, dialog)).toHaveAttribute("aria-pressed", "true");
    await tap("Крит Урон", dialog);
    // The new session starts in automatic mode. The previous natural 20 must
    // survive reopening, with two weapon dice and six radiant dice.
    await expect(dialog).toContainText("рубящий · 2к8 + 4");
    await expect(dialog).toContainText("излучение · 6к8");
    await capture("smite");
    expect((await history())[0].faces.map(f => f.d)).toEqual(Array(8).fill(8));
    await expect(dialog).toContainText("Божественная кара");
    await tap("Готово", dialog);
    const done = await saved();
    expect(done.slotsUsed.slice(0, 3)).toEqual([0, 1, 0]);
    expect(done.used["sorcery-points"] ?? 0).toBe(0);
    expect(done.pendingAttack).toBeFalsy();
  },

  async "MX-08"(ui) {
    const { button, dialog, tap, type, capture, turn, saved } = ui;
    await physical(ui);
    await tap(/^Метка охотника ·/);
    await type(dialog.getByRole("textbox", { name: "Цель 1" }), "Огр");
    await tap("Наложить «Метка охотника»", dialog);
    const bow = /^Атака Длинный лук/;
    const mark = /^Метка охотника 1к6 колющий Огр/;
    for (let n = 0; n < 4; n++) {
      if (n === 2) {
        await tap(/^Всплеск действий/);
        await tap("Получить +1 действие", dialog);
      }
      await attack(ui, bow);
      await expect(dialog).toContainText("Атака " + (1 + n % 2) + " из 2");
      await expect(button(mark, dialog)).toHaveCount(1);
      await expect(button(mark, dialog).locator('[data-conditional="true"][data-formula="1к6"][data-damage-type="piercing"]')).toBeVisible();
      const marked = n % 2 === 0;
      if (marked) await tap(mark, dialog);
      await expect(button(mark, dialog)).toHaveAttribute("aria-pressed", String(marked));
      if (n < 2) await capture(marked ? "mark" : "another");
      await damage(ui, marked ? ["1к8 + 4", "1к6"] : ["1к8 + 4"], 10);
    }
    const c = await saved();
    expect(c.slotsUsed[0]).toBe(1);
    expect(c.used["action-surge"]).toBe(1);
    expect(c.inventory.find(i => i.baseId === "arrow").qty).toBe(16);
    await turn();
    await tap(/^Концентрация ·/);
    await tap(dialog.getByText(/Перенести отметку/));
    await type(dialog.getByRole("textbox", { name: "Новая цель" }), "Орк");
    await expect(button("Перенести без ячейки", dialog)).toBeDisabled();
    await capture("condition");
    await tap(dialog.getByRole("checkbox", { name: /У прежней цели 0 хитов/ }));
    await tap("Перенести без ячейки", dialog);
    const next = await saved();
    expect(next.slotsUsed).toEqual(c.slotsUsed);
    expect(next.turn.bonus).toContain("Перенести");
    expect(next.concentration).toBe("hunters-mark");
    expect(next.vitals.effects.filter(e => e.concentration)).toMatchObject([{ id: "hunters-mark", targetName: "Орк" }]);
    if (await dialog.isVisible()) await ui.close();
    await attack(ui, bow);
    await expect(button(/^Метка охотника 1к6 колющий Орк/, dialog)).toBeVisible();
    await expect(button(mark, dialog)).toHaveCount(0);
    await capture("new-target");
    await tap("Промах", dialog);
  },

  "MX-11": defense,
  "MX-11b": defense,

  async "MX-15"({ page, dialog, tap, type, button, capture, close, saved, turn, rest }) {
    const fighter = "psi-warrior-psionic-dice", rogue = "soulknife-psionic-dice";
    const field = /^Псионическая сила: защитное поле/i;
    const recover = /^Псионическая сила: вернуть кость/;
    const both = async (n, label) => {
      await tap("Все запасы ›");
      await expect(button(/Псионические кости · Пси-воин/, dialog)).toHaveAccessibleName(new RegExp("к8 · " + n + " из 6"));
      await expect(button(/Псионические кости · Клинок душ/, dialog)).toHaveAccessibleName(/к6 · 6 из 6/);
      await capture(label);
      await close();
    };
    await both(6, "both");
    await tap(field);
    await type(dialog.getByRole("textbox", { name: "Входящий урон" }), "15");
    const die = dialog.getByRole("textbox", { name: "Грань к8" });
    await type(die, "9");
    await expect(button("Подтвердить снижение", dialog)).toBeDisabled();
    await type(die, "8");
    await tap("Подтвердить снижение", dialog);
    await expect(dialog).toContainText("15 − 11");
    await capture("field");
    await tap("К хитам · −4", dialog);
    await expect(page.getByRole("textbox", { name: "Итог после защиты" })).toHaveValue("4");
    await tap("Урон");
    expect((await saved()).hp.current).toBe(61);
    await both(5, "spent");
    await turn();
    await tap(recover);
    const returned = await saved();
    expect([returned.used[fighter], returned.used[rogue] ?? 0]).toEqual([0, 0]);
    expect(returned.turn.bonus).toBeTruthy();
    await both(6, "returned");
    await tap(field);
    await type(dialog.getByRole("textbox", { name: "Входящий урон" }), "1");
    await type(die, "1");
    await tap("Подтвердить снижение", dialog);
    await tap("Готово", dialog);
    await rest();
    await both(5, "after-short-rest");
    await tap(recover);
    expect((await saved()).used[fighter]).toBe(0);
  },
};
