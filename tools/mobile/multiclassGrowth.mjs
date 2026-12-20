import { expect } from "@playwright/test";

async function growthMenu({ tap, dialog }) {
  await tap("Меню");
  await tap(/Повысить уровень/, dialog);
}
export const growth = {
  async "MX-16"(ui) {
    const { page, dialog, tap, button, capture, tab, saved, steps } = ui;
    await expect(button("Ячейки I 3/3")).toBeVisible();
    await growthMenu(ui);
    await tap(dialog.getByText("Новый класс · требования"));
    await tap("Колдун Можно добавить к8", dialog);
    await expect(button("Далее", dialog)).toBeDisabled();
    await capture("requires-patron");
    steps.push("Выбор покровителя «Исчадие»");
    await dialog.getByRole("combobox", { name: "Подкласс" }).selectOption("fiend");
    await tap("Далее", dialog);
    await expect(button("К итогам", dialog)).toBeDisabled();
    for (const spell of ["Мистический заряд", "Волшебная рука", "Сглаз", "Адское возмездие"])
      await tap("Выбрать: " + spell, dialog);
    await tap("К итогам", dialog);
    await expect(button(/^Договор .*I × 1/, dialog)).toBeVisible();
    await capture("preview");
    expect((await saved()).classes).toHaveLength(1);
    await tap("Повысить уровень", dialog);
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    const x = await saved();
    expect(x.classes).toMatchObject([{ classId: "fighter", level: 4, subclassId: "eldritch-knight" },
      { classId: "warlock", level: 1, subclassId: "fiend" }]);
    expect(x.hp.current).toBe(43);
    await tab("Бой");
    await tap(/Ячейки I 3\/3.*Договор I 1\/1/);
    await expect(dialog.locator('[data-mode="choice"][data-source="ordinary"][data-level="1"]')).toHaveText(/^I\s*·\s*3\/3$/);
    await expect(dialog.locator('[data-mode="choice"][data-source="pact"][data-level="1"]')).toHaveText(/^Договор I\s*·\s*1\/1$/);
    await capture("ordinary-and-pact");
    await ui.close();
  },

  async "MX-18"(ui) {
    const { dialog, tap, button, capture, saved, tab, steps, close } = ui;
    const start = await saved();
    await expect(button(/Вдохновение барда .*к6.*Продолжительный отдых/)).toBeVisible();
    await expect(button(/Ячейки I 4\/4 Ячейки II 3\/3.*Договор I 1\/1/)).toBeVisible();
    await growthMenu(ui);
    await expect(button("Вдохновение барда · к6 → к8", dialog)).toBeVisible();
    await expect(button("Ячейки III · 0 → 2", dialog)).toBeVisible();
    await capture("bard");
    steps.push("Вместо барда выбрать колдуна 1 → 2");
    await dialog.getByRole("combobox", { name: "Повысить уровень класса" }).selectOption({ label: "Колдун · 1 → 2" });
    await expect(button("Договор · I × 1 → I × 2", dialog)).toBeVisible();
    await expect(button("Ячейки III · 0 → 2", dialog)).toHaveCount(0);
    await capture("warlock");
    await tap("Далее", dialog);
    await expect(dialog).toContainText(/Воззвания\s*0\/2/);
    await tap(dialog.getByRole("checkbox", { name: "Мучительный взрыв", exact: true }));
    await expect(button("Далее", dialog)).toBeDisabled();
    await capture("incomplete-invocations");
    await close();
    const cancelled = await ui.reopen();
    expect(cancelled.classes).toEqual(start.classes);
    expect(cancelled.choices).toEqual(start.choices);
    expect(cancelled.spells).toEqual(start.spells);
    expect(cancelled.hp).toEqual(start.hp);
    await capture("cancelled");
    await growthMenu(ui);
    await tap("Далее", dialog);
    await expect(button("К итогам", dialog)).toBeDisabled();
    await tap("Выбрать: Гипнотический узор", dialog);
    await tap("К итогам", dialog);
    const inspiration = button("Вдохновение барда · к6 → к8", dialog);
    await expect(inspiration).toBeVisible();
    await expect(inspiration).toContainText("Осталось 4/4 · Короткий отдых");
    await expect(button(/^Ячейки III · 0 → 2/, dialog)).toBeVisible();
    await capture("bard-confirm");
    await tap("Повысить уровень", dialog);
    await tab("Бой");
    const live = await saved();
    expect(live.hp.current).toBe(45);
    expect(live.classes.map(x => x.level)).toEqual([5, 1]);
    expect(live.choices["eldritch-invocations"]).toBeUndefined();
    expect(live.spells.find(s => s.id === "hypnotic-pattern").classId).toBe("bard");
    await expect(button(/Вдохновение барда .*к8.*Короткий/)).toBeVisible();
    await expect(button(/Ячейки III 2\/2.*Договор I 1\/1/)).toBeVisible();
  },
};
