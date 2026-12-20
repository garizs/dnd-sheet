// Verify the two distinct phone header buttons with actual touch and hit testing.
import { expect } from "@playwright/test";
import { ada, classEntry, scene } from "./gearart-ada.mjs";
import { button, current, menu, run, state } from "./gearart-run.mjs";

async function controls({page,modal,record},label){
  const title=modal.locator(".sheet-title").first();
  const buttons=title.locator(".roll-info,.sheet-close");
  await expect(buttons).toHaveCount(2);
  await buttons.first().scrollIntoViewIfNeeded();
  const [info,close]=await buttons.evaluateAll(elements=>elements.map(el=>{
    const {x,y,width,height}=el.getBoundingClientRect();
    const hit=[.15,.5,.85].every(u=>[.15,.5,.85].every(v=>
      document.elementFromPoint(x+width*u,y+height*v)?.closest("button")===el));
    return {x,y,width,height,hit,name:el.getAttribute("aria-label")};
  }));
  const vertical=Math.max(close.y-info.y-info.height,info.y-close.y-close.height);
  const horizontal=Math.max(close.x-info.x-info.width,info.x-close.x-close.width);
  const gap=Math.max(vertical,horizontal);
  record(label,{width:page.viewportSize().width,info,close,gap});
  expect(info.name).toMatch(/^Описание/);
  expect(close.name).toBe("Закрыть");
  for(const b of [info,close]){
    expect(Math.min(b.width,b.height)).toBeGreaterThanOrEqual(44);
    expect(b.hit).toBe(true);
  }
  expect(gap).toBeGreaterThanOrEqual(0);
}

const suite={};
for (const [width,height] of [[320,640],[390,844],[394,852],[430,932]]) {
  suite["header-"+width]=async ctx=>{
    const {page,capture}=ctx;
    const actions=scene(ctx);
    const {enter,tap,modal,act,close}=actions;
    await page.setViewportSize({width,height});
    await enter(ada());
    const before=await current(page);
    for(const scale of [100,200]){
      await page.evaluate(n=>{document.documentElement.style.fontSize=n+"%";},scale);
      await tap(act("lay-on-hands"));
      const info=modal.locator(".sheet-title .roll-info");
      await expect(info).toHaveAccessibleName("Описание. Наложение рук");
      await controls(actions,"Наложение рук "+scale+"%");
      await capture(scale+"-heal");
      await info.tap();
      await expect(page.getByRole("dialog")).toHaveCount(2);
      await expect(modal).toContainText("Наложение рук");
      await close();
      await expect(page.getByRole("dialog")).toHaveCount(1);
      await tap(button(modal,"Болезни и яды"));
      await tap(modal.getByText("Указать ещё один случай",{exact:true}));
      await modal.getByLabel("Название болезни или яда").fill("Сонная хворь");
      await tap(button(modal,"Добавить за 5"));
      await expect(modal.getByLabel("Сонная хворь")).toBeChecked();
      await capture(scale+"-cure");
      await page.setViewportSize({width:height,height:width});
      await controls(actions,"Поворот "+scale+"%");
      await capture(scale+"-rotated");
      await close();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await page.setViewportSize({width,height});
      expect(await current(page)).toEqual(before);
    }
  };
}
suite["header-classes"]=async ctx=>{
  const {page,capture,record}=ctx;
  const {enter,tap,modal,close}=scene(ctx);
  await page.setViewportSize({width:320,height:740});
  await enter(ada(),"Лист");
  await page.evaluate(()=>{document.documentElement.style.fontSize="200%";});
  const original=await current(page);
  await menu(page);await tap(button(modal,/Редактировать/));
  const section=page.locator("#edit-classes");
  await tap(section.getByText("+ Мультикласс",{exact:true}));
  await expect(section.locator("details .game-row")).toHaveCount(12);
  await capture("list");
  await tap(button(section,"Бард"));
  await expect(page.getByLabel("Класс 2",{exact:true})).toHaveValue("bard");
  await capture("second");
  await tap(button(page,"Убрать класс Бард"));
  await expect(page.getByLabel("Класс 2",{exact:true})).toHaveCount(0);
  await tap(button(page,"Отмена"));
  expect(await current(page)).toEqual(original);
  await menu(page);await tap(button(modal,/Повысить уровень/));
  await tap(modal.getByText("Новый класс · требования",{exact:true}));
  await expect(modal.locator(".growth-classes .game-row")).toHaveCount(12);
  await capture("growth");
  await tap(modal.locator(".growth-classes .game-row-main").filter({hasText:"Бард"}));
  await expect(page.getByLabel("Повысить уровень класса",{exact:true})).toHaveValue("bard");
  await capture("bard");
  await close();
  expect(await current(page)).toEqual(original);
  record("Паладин 6. Новый класс Бард в редакторе и при повышении.",{scale:200,choices:12,changed:false});
};
for (const blocked of [false,true]) suite[blocked?"header-blocked":"header-basic"]=async ctx=>{
  const {page,capture,record}=ctx;
  const {enter,nav,modal,tap,close,act}=scene(ctx);
  const hero=ada("devotion",1,{
    name:"Алек",classes:[classEntry("rogue",null,1)],inventory:[],conditions:blocked?["incapacitated"]:[],
    base:{str:11,dex:15,con:13,int:13,wis:11,cha:11},
    skills:["perception","stealth","acrobatics","deception"],choices:{"rogue-expertise-1":["perception","stealth"]},
  });
  await page.setViewportSize(blocked?{width:320,height:640}:{width:390,height:844});
  await enter(hero);
  if(blocked)await page.evaluate(()=>{document.documentElement.style.fontSize="200%";});
  const before=await current(page);
  const tabs=page.locator(".bottomnav button");
  await expect(tabs).toHaveCount(6);
  await expect(tabs.filter({hasText:"Магия"})).toHaveCount(0);
  await expect(page.locator("[data-act-group]")).toHaveCount(0);
  await expect(page.locator('[data-act="attack"]')).toContainText("Безоружный удар");
  const reason="Недееспособность исключает действия и реакции";
  if(blocked) await expect(page.locator('[data-act="attack"]')).toContainText(reason);
  await capture("battle");
  await tap(page.locator(".aa-base summary"));
  const base=page.locator(".aa-base [data-act]");
  await expect(base).toHaveCount(10);
  await act("base:dash").scrollIntoViewIfNeeded();await capture("actions");
  if(blocked){
    await tap(act("base:dash"));
    await expect(modal).toContainText(reason);
    await capture("reason");
    await close();
  }
  await nav("Умения");
  await tap(page.getByText("История расходов",{exact:true}));
  await expect(page.getByText("Расходов пока нет.",{exact:true})).toBeVisible();
  await capture("history");
  await nav("Вещи");await capture("inventory");
  await nav("Лист");
  expect(await current(page)).toEqual(before);
  expect((await state(page)).history).toHaveLength(0);
  record("Плут 1 без экипировки, магии и отдельных действий класса.",{tabs:6,base:10,blocked,changes:0});
};
await run(suite);
