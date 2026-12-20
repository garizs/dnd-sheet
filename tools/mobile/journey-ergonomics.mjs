// One browser at a time. Interact at each phone size rather than scaling a final PNG.
import { expect } from "@playwright/test";
import { runCases } from "./journey-ui.mjs";
import { leo, mira, thea } from "./profiles.mjs";

const long = { ...thea, name:"Ариэль Лазурная Звезда из Серебряного Предела",
  appearance:{age:"48 лет",height:"167 см",hair:"Серебристо-пепельные",eyes:"Светло-карие",skin:"Смуглая",weight:"127 фунтов"},
  story:{history:"Каждую осень я возвращалась в Серебряный Предел, чтобы проводить караван к источнику. ".repeat(7),
    allies:"Союз картографов Серебряного Предела",personality:"Никогда не выбрасываю старые карты."},
  alignment:"chaotic-good",backgroundId:"acolyte" };
const cases={};
for (const [width,height] of [[320,640],[390,844]]) for (const size of [100,200]) {
  const suffix = "-"+width+"-"+size;
  const profile = (id,ids,character,run) => {
    cases["phone-"+id+suffix] = [ids, character, async u=>{
      const {p,loc,shot,log} = u;
      await p.setViewportSize({width,height});
      await p.evaluate(size=>{document.documentElement.style.fontSize=size+"%"},size);
      await p.evaluate(()=>document.fonts.ready);
      log.actions.push("Телефон "+width+" × "+height+" · текст "+size+"%");
      const record=async(tag,note)=>{
        await p.waitForTimeout(120);
        const info = await p.evaluate(()=>{
          const layer=Array.from(document.querySelectorAll("dialog[open]")).at(-1) || document.body;
          const targets=Array.from(layer.querySelectorAll("button, summary, [role=button], select")).filter(b=>b.offsetHeight>0);
          const small=targets.filter(b=>b.offsetHeight<44||b.offsetWidth<44).map(b=>[
            (b.getAttribute("aria-label")||b.innerText).slice(0,54),b.offsetWidth,b.offsetHeight]);
          const cut=targets.filter(b=>b.scrollWidth>b.clientWidth+2&&b.tagName!=="SELECT").map(b=>[
            b.innerText.slice(0,60),b.clientWidth,b.scrollWidth]);
          return {text:getComputedStyle(document.documentElement).fontSize,small,cut};
        });
        await shot(tag,note,info);
        expect(info.small,tag+" · размер области нажатия").toEqual([]);
        expect(info.cut,tag+" · ширина элемента").toEqual([]);
      };
      await run({...u,record});
    }];
  };
  profile("monk",["sheet-05"],leo,async ({loc,tap,dialog,hold,record,close,faces,state,dismiss})=>{
    await dismiss();
    await record("top","Переходы к разделам и показатели.");
    const grid = loc(".main-abilities");
    await grid.evaluate(g=>g.scrollIntoView({block:"center"}));
    await expect(grid.locator("button")).toHaveCount(6);
    await record("scores","Шесть характеристик, значение под модификатором.");
    await tap("Навыки");
    const skill=loc(".main-skill-group .main-check").first();
    await expect(skill).toContainText("Акробатика");
    await record("skills","Группировка и доступ к сильнейшим навыкам.");
    await hold(skill);
    await expect(dialog).toContainText("+6");
    expect((await state()).history).toHaveLength(0);
    await close(); await faces(20,11);
    await tap(skill);
    await expect.poll(async()=> (await state()).history[0]?.total).toBe(17);
    await tap(loc(".roll button[aria-label*='Разбор'],.roll button[aria-label*='Описание']").first());
    await expect(dialog).toContainText("+6");
    await close();
    expect((await state()).history).toHaveLength(1);
    await record("result","Прежний результат 17 после разбора.");
  });
  profile("names",["sheet-15","growth-13"],long,async ({loc,record,nav,tap,edit,hero,dismiss,p,dialog,close})=>{
    await dismiss(); await nav("Лор");
    await expect(loc(".lore-profile h2")).toHaveText(long.name);
    await record("lore","Полное имя барда и колдуна, мировоззрение и предыстория.");
    await tap("Изменить"); await expect(dialog).toContainText("О персонаже");
    await record("look","Правка внешности и истории.");
    await close();
    await tap(loc(".lore-links button").last());
    await expect(loc("#lore-history")).toBeFocused();
    await record("history","Переход к длинной истории персонажа.");
    const before=await hero();
    await edit();
    await record("editor","Правка героя с длинным именем.");
    await tap(loc(".editor-jump summary"));
    await tap(loc(".editor-jump").getByText("Классы",{exact:true}));
    await expect(loc("#edit-classes")).toBeFocused();
    await record("classes","Оба класса и текущая специализация.");
    await tap(loc(".editor-jump").getByText("Характеристики",{exact:true}));
    await tap("Покупка"); await record("buy","Покупка и доступ к редактору характеристик.");
    await tap(/Сбросить к 8/);
    await tap("Увеличить: Сила");
    await record("purchase","Покупка одного очка Силы после сброса.");
    await tap("Отмена"); expect(await hero()).toEqual(before);
  });
  profile("level",["growth-07"],mira,async ({p,tap,dialog,close,up,record,hero})=>{
    const before=await hero();
    await up();
    await record("level","Уровень и выбор способа расчёта хитов.");
    await tap("Далее"); await expect(dialog).toContainText("Выбрано 0 из 2");
    const query=p.getByLabel("Поиск заклинаний");
    await query.fill("Молния");
    await tap(dialog.locator(".game-row-main").filter({hasText:"Молния"}).first());
    await record("read","Справка без выбора заклинания.");
    await close(); await expect(dialog).toContainText("Выбрано 0 из 2");
    for(const spell of ["Отражения","Контрзаклинание"]) {
      await query.fill(spell); await tap("Выбрать: "+spell);
    }
    await tap("К итогам");
    await expect(dialog).toContainText("21/27 → 26/32");
    await record("summary","До и после повышения, доступ к обеим кнопкам.");
    await dialog.locator(".growth-change").first().evaluate(row=>row.scrollIntoView({block:"center"}));
    await record("change","Потеряно шесть хитов до и после повышения.");
    await tap(dialog.locator('[data-feature="potent-cantrip"] .game-row-main'));
    await expect(dialog).toContainText("цель получает 4");
    await record("feature","Мощный заговор в предпросмотре.");
    await close(); await close(); expect(await hero()).toEqual(before);
  });
  profile("creation",["growth-01"],null,async ({p,tap,loc,record,hero})=>{
    await tap(/Новый персонаж/);
    await tap("Волшебник");
    await record("first","Выбор класса и основное действие.");
    await tap("Далее"); await tap("Человек");
    await record("race","Расовые бонусы.");
    await tap("Далее"); await tap("Далее");
    await expect(loc(".wiz-step-title")).toHaveText("Характеристики");
    await p.getByLabel("Телосложение",{exact:true}).selectOption("12");
    await p.getByLabel("Телосложение",{exact:true}).evaluate(el=>el.scrollIntoView({block:"center"}));
    await record("scores","Значения после прибавок человека.");
    for(let i=0;i<6 && await loc(".wiz-step-title").innerText()!=="Заклинания";i++) await tap("Далее");
    await tap(/Взять стартовый набор/); await tap("Далее"); await tap("Взять и дальше");
    await p.getByLabel("Имя",{exact:true}).fill(long.name);
    await tap("Далее");
    await p.getByText(long.name,{exact:true}).last().evaluate(el=>el.scrollIntoView({block:"center"}));
    if(size===200) await p.evaluate(()=>scrollBy(0,document.querySelector(".wiz-footer").clientHeight/2));
    await record("review","Итог с длинным именем и завершение создания.");
    await tap("Начать играть");
    const fresh=await hero();
    expect(fresh.name).toBe(long.name); expect(fresh.hp.current).toBe(7); expect(fresh.spells).toHaveLength(9);
  });
}
await runCases(cases);
