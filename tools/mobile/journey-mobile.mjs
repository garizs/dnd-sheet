// Supplementary narrow and rotated phone checks. The other suites exercise the complete flows.
import { runCases } from "./journey-ui.mjs";
import { expect } from "@playwright/test";
import { mira } from "./profiles.mjs";
async function resize(p,width,height,size=100) {
  await p.setViewportSize({width,height});
  await p.evaluate(size => { document.documentElement.style.fontSize = size+"%"; }, size);
  await p.waitForTimeout(120);
}
await runCases({
  "phone-growth": [["growth-07"],mira,async ({p,loc,tap,shot,hero,up,dialog,edit,button})=>{
    const before=await hero();
    await resize(p,320,676,200);
    await edit();
    await tap(loc(".editor-jump summary"));
    await shot("jump","Узкий телефон и увеличенный шрифт. Переходы к полям.");
    await tap(button("Характеристики",loc(".editor-jump")));
    await expect(loc("#edit-abilities")).toBeFocused();
    await shot("scores","Характеристики в редакторе с крупным текстом.");
    await tap("Отмена");
    await up();
    await shot("large","Переход с крупным текстом, доступны прокрутка и нижнее действие.");
    await resize(p,740,360);
    await tap("Далее");
    await p.getByLabel("Поиск заклинаний").fill("Молния");
    await tap(dialog.locator(".game-row-main").filter({hasText:"Молния"}).first());
    await shot("rotated","Чтение при повороте телефона.");
    await tap(dialog.locator(".sheet-close"));
    await resize(p,360,740);
    await expect(p.getByLabel("Поиск заклинаний")).toHaveValue("Молния");
    await expect(dialog).toContainText("Выбрано 0 из 2");
    await shot("return","После поворота поиск сохранён и выбор не совершён.");
    await tap("Назад"); await tap("Отмена"); expect(await hero()).toEqual(before);
  }],
  "phone-start": [["growth-01"],null, async ({p,tap,shot,loc})=>{
    await resize(p,320,676,200);
    await tap(/Новый персонаж/); await tap("Волшебник");
    await shot("narrow","Подсказки волшебника при 320 и 200%.");
    await tap("Далее"); await tap("Человек"); await tap("Далее"); await tap("Далее");
    await expect(loc(".wiz-step-title")).toHaveText("Характеристики");
    await shot("base","Распределение базы без горизонтальной прокрутки.");
    await resize(p,740,360);
    await tap("Покупка за 27 очков");
    await shot("purchase","Сумма и стоимость при повороте телефона.");
  }],
});
