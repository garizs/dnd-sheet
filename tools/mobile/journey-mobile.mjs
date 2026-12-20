// Portrait transitions between the two ends of the supported phone range. The other suites exercise the complete flows.
import { runCases } from "./journey-ui.mjs";
import { expect } from "@playwright/test";
import { mira } from "./profiles.mjs";
import { smallest,largest } from "./viewports.mjs";
async function resize(p,profile) {
  await p.setViewportSize(profile);
  await p.waitForTimeout(120);
}
await runCases({
  "phone-growth": [["growth-07"],mira,async ({p,loc,tap,shot,hero,up,dialog,edit,button})=>{
    const before=await hero();
    await resize(p,smallest);
    await edit();
    await tap(loc(".editor-jump summary"));
    await shot("jump","Наименьший телефон, обычный текст. Переходы к полям.");
    await tap(button("Характеристики",loc(".editor-jump")));
    await expect(loc("#edit-abilities")).toBeFocused();
    await shot("scores","Характеристики в редакторе на наименьшем экране.");
    await tap("Отмена");
    await up();
    await shot("large","Переход на новый уровень, доступны прокрутка и нижнее действие.");
    await resize(p,largest);
    await tap("Далее");
    await p.getByLabel("Поиск заклинаний").fill("Молния");
    await tap(dialog.locator(".game-row-main").filter({hasText:"Молния"}).first());
    await shot("wide","Чтение на наибольшем портретном экране.");
    await tap(dialog.locator(".sheet-close"));
    await resize(p,smallest);
    await expect(p.getByLabel("Поиск заклинаний")).toHaveValue("Молния");
    await expect(dialog).toContainText("Выбрано 0 из 2");
    await shot("return","После смены ширины экрана поиск сохранён и выбор не совершён.");
    await tap("Назад"); await tap("Отмена"); expect(await hero()).toEqual(before);
  }],
  "phone-start": [["growth-01"],null, async ({p,tap,shot,loc})=>{
    await resize(p,smallest);
    await tap(/Новый персонаж/); await tap("Волшебник");
    await shot("narrow","Подсказки волшебника при ширине 360 и тексте 100%.");
    await tap("Далее"); await tap("Человек"); await tap("Далее"); await tap("Далее");
    await expect(loc(".wiz-step-title")).toHaveText("Характеристики");
    await shot("base","Распределение базы без горизонтальной прокрутки.");
    await resize(p,largest);
    await tap("Покупка за 27 очков");
    await shot("purchase","Сумма и стоимость на наибольшем портретном экране.");
  }],
});
