// Дополнительная проверка трёх сценариев на мобильном личном листе.
// Используем общий мобильный контекст, но отдельную папку независимой ревизии.
import { bard, thea, leo } from "./profiles.mjs";
process.env.RESOURCE_RESULTS = "test-results/mobile/review";
const { scenario, expect, matchesAsset, finish, career } = await import("./resources-mobile.mjs");

try {
  for (const expires of [true, false]) await scenario(expires ? "donor" : "ally", bard,
    async ({ tab, tap, dialog, shot, saved, time, bar, reopen, close }) => {
    await tab("Бой");
    await tap(/^Вдохновить/);
    await dialog.getByLabel("Союзник").fill("Лев");
    await dialog.getByLabel("Расстояние, фт").fill("30");
    await dialog.getByLabel("Цель меня слышит").check();
    await tap(/Передать к8/, dialog);
    await tap(/^Готово$/, dialog);
    const granted = await saved();
    expect(granted.used["bardic-inspiration"]).toBe(4);
    expect(granted.resourceEffects.granted).toEqual([{target:"Лев", die:8, expires:600}]);
    const pool = bar("bardic-inspiration");
    const ally = dialog.locator("summary").filter({hasText:/Лев · к8/});
    await pool.tap();
    await ally.tap();
    await shot("granted");
    if (!expires) await tap(/^Союзник потратил кость$/, dialog);
    await close();
    if (expires) await time(10);
    await reopen();
    const end = await saved();
    expect(end.used["bardic-inspiration"]).toBe(4);
    const elapsed = end.vitals?.elapsed ?? 0;
    expect(elapsed).toBe(expires ? 600 : 0);
    const active = (end.resourceEffects?.granted ?? []).filter(g => g.expires > elapsed);
    expect(active).toEqual([]);
    await expect(pool).toHaveAccessibleName(/0 из 4/);
    await pool.tap();
    await expect(ally).toHaveCount(0);
    await shot("after");
    return { id:"RES-01", elapsed, before:granted.resourceEffects.granted,
      active, spent:end.used["bardic-inspiration"] };
  });
  const fighter = "psi-warrior-psionic-dice", rogue = "soulknife-psionic-dice";
  await scenario("owners", { ...leo,
    classes:[career("fighter", 5, "psi-warrior"), career("rogue", 5, "soulknife")],
    used:{ [fighter]:7, [rogue]:2 },
  }, async ({ page, tab, bar, tap, shot, saved, dialog, reopen }) => {
    await tab("Умения");
    await page.locator(".res-secondary summary").first().tap();
    await expect(bar(fighter)).toHaveAccessibleName(/Пси-воин.*к8.*1 из 8/);
    await expect(bar(rogue)).toHaveAccessibleName(/Клинок душ.*к8.*6 из 8/);
    await shot("initial");
    await tab("Бой");
    await tap(/Псионическая сила: защитное поле/i);
    await dialog.getByLabel("Входящий урон").fill("15");
    await dialog.getByLabel("Грань к8").fill("8");
    const submit = dialog.getByRole("button", { name:"Подтвердить снижение" });
    await expect(submit).toBeEnabled();
    await shot("priced");
    // Имитируем конкурирующую правку. Программно открываем поверх решения
    // обычный редактор. Значение меняем штатными кнопками и читаем из сохранения.
    const editing=page.locator('dialog[open][data-kind=resource]').last();
    const nested=!await bar(fighter).count();
    if(nested)await page.locator(".play-stocks").evaluate(el=>el.click());
    await bar(fighter).evaluate(el=>el.click());
    await editing.getByRole("button",{name:"Исправить остаток вручную"}).tap();
    await editing.getByRole("button",{name:"Уменьшить остаток"}).tap();
    await editing.getByRole("button",{name:"Сохранить",exact:true}).tap();
    await expect.poll(async()=>(await saved()).used[fighter]).toBe(8);
    await page.keyboard.press("Escape");
    if(nested)await page.keyboard.press("Escape");
    await expect(page.locator("dialog[open]")).toHaveCount(1);
    await expect(submit).toBeDisabled();
    await shot("blocked");
    await reopen("Умения");
    const end = await saved();
    expect(end.turn?.reaction).toBeFalsy();
    expect(end.used[fighter]).toBe(8);
    expect(end.used[rogue]).toBe(2);
    const secondary = page.locator(".res-secondary summary").first();
    if (!await bar(rogue).isVisible()) await secondary.tap();
    await expect(bar(fighter)).toHaveAccessibleName(/Пси-воин.*к8.*0 из 8/);
    await expect(bar(rogue)).toHaveAccessibleName(/Клинок душ.*к8.*6 из 8/);
    await shot("after");
    return { id:"RES-11", used:end.used, turn:end.turn, classes:end.classes };
  });
  await scenario("pact", { ...thea, pactUsed:0 }, async ({ page, tab, tap, dialog, shot, saved, reopen }) => {
    await tab("Бой");
    await tap(/^Дребезги/);
    await tap(/^Договор II 2\/2$/, dialog);
    await tap(/Наложить и бросить/, dialog);
    await tap(/^Готово$/, dialog);
    expect((await saved()).pactUsed).toBe(1);
    const file = "Warlock_Spell_Slot_Icon.webp";
    const images = page.locator('[data-art="resource:pact-magic"]');
    const battle = await matchesAsset(images.first(), file);
    await shot("battle");
    await reopen("Магия");
    const count = await images.count();
    expect(count).toBeGreaterThan(0);
    for (let i = 0; i < count; i++) {
      expect(await matchesAsset(images.nth(i), file)).toEqual(battle);
      await shot("book-" + i);
    }
    const end = await saved();
    expect(end.pactUsed).toBe(1);
    return { id:"RES-12", file, count, pixels:battle.pixels, filename: battle.path.split("/").at(-1),
      spent:end.pactUsed, event:end.resourceHistory[0] };
  });
} finally {
  await finish();
}
