// Targeted personal checks for the shared phone controls. No changes are published.
import { expect } from "@playwright/test";
import { leo, thea } from "./profiles.mjs";
import { ada, classEntry, scene } from "./gearart-ada.mjs";
import { button, close, current, menu, run, setup, state } from "./gearart-run.mjs";

const suite={};
const phone=async(page,hero,scale=200)=>{
  await page.setViewportSize({width:320,height:740});
  await setup(page,[hero]);
  await page.evaluate(n=>{document.documentElement.style.fontSize=n+"%";},scale);
  await expect(page.locator(".main-tab")).toBeVisible();
};
const show=async target=>{
  await target.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
  await expect(target).toBeInViewport({ratio:0.95});
};
const fits=async target=>{
  const box=await target.boundingBox();
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.height).toBeGreaterThanOrEqual(44);
  expect(box.x).toBeGreaterThanOrEqual(-1);
  expect(box.x+box.width).toBeLessThanOrEqual(321);
  expect(await target.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
};
suite["library-score"]=async ctx=>{
  const {page,capture,record}=ctx;
  const {loc,faces,roll,modal}=scene(ctx);
  await phone(page,leo);
  await expect(loc('[data-score="ability"]')).toHaveCount(6);
  const dex=loc('.main-abilities [data-score="ability"]').nth(1);
  await expect(dex).toHaveAccessibleName(/ЛОВ.*\+3.*16/);
  await show(dex);await fits(dex);await capture("stats");
  const skill=loc('.main-skill-group [data-score="check"]').filter({hasText:"Акробатика"});
  const main=skill.locator(".main-check"),info=skill.locator(".main-info");
  await expect(main).toHaveAccessibleName(/Акробатика.*\+6.*Владение/);
  await expect(info).toHaveAccessibleName("Разбор · Акробатика");
  await expect(main.locator('[data-prof="prof"]')).toHaveCount(1);
  await show(skill);await fits(main);await fits(info);await capture("skill");
  await info.tap();await expect(modal).toHaveAttribute("data-mode","read");
  await expect(modal).toHaveAttribute("data-kind","stat");await capture("read");await close(page);
  expect((await state(page)).history).toHaveLength(0);
  await faces([[20,11]]);await main.tap();await roll();
  const history=(await state(page)).history;
  expect(history).toHaveLength(1);expect(history[0].total).toBe(17);expect(history[0].faces.map(v=>v.v)).toEqual([11]);
  await capture("roll");
  record("ЛОВ 16 и +3, Акробатика +6. Разбор, затем одно касание навыка",{scale:200,roll:history[0]});
};
suite["library-points"]=async ({page,capture,record})=>{
  await phone(page,{...leo,classes:[classEntry("fighter","champion",3)],asi:{},choices:{},
    base:{str:15,dex:15,con:15,int:8,wis:8,cha:8}});
  const original=await current(page);
  await menu(page);await button(page,/Редактировать/).first().tap();
  await button(page,"Покупка").tap();
  const row=page.locator('.pb-row[data-ability="int"]');
  const increase=button(row,"Увеличить: Интеллект");
  const decrease=button(page,"Уменьшить: Сила");
  await expect(increase).toBeDisabled();
  await expect(increase).toHaveAccessibleDescription(/Недостаточно очков.*нужно 1.*осталось 0/);
  await expect(row.locator('[data-fact="reason"]')).toBeVisible();
  await show(increase);await fits(increase);await fits(decrease);await capture("blocked");
  await decrease.tap();await expect(increase).toBeEnabled();
  await expect(row.locator('[data-fact="reason"]')).toHaveCount(0);
  await increase.tap();
  await expect(row.locator(".pb-base b")).toHaveText("9");
  await expect(row.locator('[data-score="ability"]')).toContainText("10");
  await expect(page.locator(".pb-budget")).toContainText("Осталось: 1 из 27");
  await show(increase);await capture("changed");
  await button(page,"Отмена").tap();expect(await current(page)).toEqual(original);
  record("При 27 из 27 не купить 8 → 9. Сила 15 → 14 вернула 2. Интеллект 8 → 9 стоил 1. Отмена.",{scale:200,remaining:1,persisted:false});
};
suite["library-growth"]=async ctx=>{
  const {page,capture,record}=ctx;
  const {modal}=scene(ctx);
  const hero={...thea,classes:[classEntry("bard","lore",4),classEntry("warlock","fiend",2)],pactUsed:1,
    used:{"bardic-inspiration":2},skills:["persuasion"],expertise:["persuasion"]};
  await phone(page,hero,100);
  await menu(page);await button(page,/Повысить уровень/).first().tap();
  await expect(modal).toHaveAttribute("data-mode","choose");
  const draft=page.locator(".level-up");
  const inspiration=draft.locator(".growth-change").filter({hasText:"к6 → к8"});
  await expect(inspiration.locator('[data-fact="die"]')).toHaveText(["к6","к8"]);
  await show(inspiration);await capture("bard");
  const ordinary=draft.locator(".growth-change").filter({hasText:"Ячейки III"});
  await ordinary.locator("button").tap();
  await expect(modal.locator('.slot-price[data-source="ordinary"][data-level="3"]').last()).toBeVisible();
  await capture("ordinary");await close(page);
  await page.getByLabel("Повысить уровень класса",{exact:true}).selectOption("warlock");
  await expect(inspiration).toHaveCount(0);await expect(ordinary).toHaveCount(0);
  const pact=draft.locator(".growth-change").filter({hasText:"I × 2 → II × 2"});
  await pact.locator("button").tap();
  await expect(modal.locator('.slot-price[data-source="pact"][data-level="1"]')).toContainText("1/2");
  await expect(modal.locator('.slot-price[data-source="pact"][data-level="2"]')).toContainText("1/2");
  await capture("pact");await close(page);await close(page);
  const c=await current(page);
  expect(c.classes).toEqual(hero.classes);expect(c.used).toEqual(hero.used);expect(c.pactUsed).toBe(1);
  record("Бард 4 / колдун 2. Выбор роста по очереди, два разбора, отмена.",{inspiration:[6,8],ordinary:3,pact:[1,2],used:c.pactUsed});
};
suite["library-paladin"]=async ctx=>{
  const {page,capture,record}=ctx;
  const {loc,modal,nav,act,tap,input,apply,next,again}=scene(ctx);
  await phone(page,ada("glory",20),100);
  await nav("Бой");
  const hands=act("lay-on-hands");
  await expect(hands.locator('[data-price="stock"] [data-resource="lay-on-hands"]')).toContainText("100/100");
  await tap(hands);await input("Сколько хитов восстановить",7);
  await expect(modal.locator('[data-effect="heal"][data-formula="7"]')).toBeVisible();
  await expect(modal.locator('[data-price="resource"] [data-resource="lay-on-hands"]')).toContainText("7");
  await capture("heal");await close(page);
  const id="glory-living-legend";
  await tap(act(id));await apply();await next();await tap(act(id));
  const pay=loc('dialog[open] .slot-price[data-level="5"][data-source="ordinary"]');
  await expect(button(modal,"Применить")).toBeDisabled();
  await expect(pay).toHaveAttribute("data-mode","choice");await pay.tap();
  await expect(pay).toHaveAttribute("data-mode","preview");await expect(pay).toContainText("2 → 1");
  await capture("slot");await apply();await again();
  const c=await current(page);
  expect(c.used[id]).toBe(1);expect(c.slotsUsed[4]).toBe(1);expect(c.hp.current).toBe(41);
  record("Лечение на 7 отменено. Повтор дара Славы за обычную ячейку V.",{uses:c.used[id],slotsUsed:c.slotsUsed,hp:c.hp.current});
};
suite["library-status"]=async ctx=>{
  const {page,capture,record}=ctx;
  const {enter,loc,modal,condition}=scene(ctx);
  await enter(ada());
  const aura=loc('.pal-aura[data-mechanic="status-group"]').first();
  await expect(aura).toHaveAccessibleName("Ауры · +3 к спасброскам · 10 фт");
  await expect(aura).toHaveAccessibleDescription(/Аура защиты · действует/);
  await expect(aura.locator('[data-status="active"]')).toHaveCount(1);
  const hands=await loc('[data-act="lay-on-hands"]').first().boundingBox();
  const nav=await loc(".bottomnav").boundingBox();
  await capture("devotion-six");
  expect(hands.y+hands.height).toBeLessThanOrEqual(nav.y);
  await enter(ada("devotion",7));
  await expect(aura.locator('[data-status="active"]')).toHaveCount(2);
  await expect(aura).toHaveAccessibleDescription(/Аура преданности · действует/);
  await capture("devotion-seven");await aura.tap();
  await expect(modal.locator('.game-row[data-kind="effect"]')).toHaveCount(2);
  await capture("read");await close(page);
  await enter(ada("watchers",7));await condition("Недееспособный");
  await expect(aura.locator('[data-status="active"]')).toHaveCount(1);
  await expect(aura.locator('[data-status="blocked"]')).toHaveCount(1);
  await expect(aura).toHaveAccessibleDescription(/Аура стража · Недееспособность/);
  await capture("limited");
  await enter(ada("glory",18));
  await expect(aura).toContainText("30 фт");await expect(loc(".pal-aura").nth(1)).toContainText("10 фт");
  await capture("different");
  await enter(ada("devotion",10,{conditions:["unconscious"]}));
  await expect(aura.locator('[data-status="blocked"]')).toHaveCount(3);
  await expect(aura).toContainText("Нет сознания");await capture("stopped");
  record("Ауры в бою. Преданность 6 → 7, Смотрители 7, Слава 18, Преданность 10.",{
    handsBottom:hands.y+hands.height,navTop:nav.y,active:[1,2],mixed:[1,1],radii:[30,10],blocked:3,
  });
};
suite["library-charisma"]=async ctx=>{
  const {page,capture,record}=ctx;
  const {modal}=scene(ctx);
  await phone(page,ada("devotion",15),100);
  await menu(page);await button(page,/Повысить уровень/).tap();
  await button(modal,"Далее").tap();await button(modal,"ХАР").tap();await button(modal,"ХАР +1").tap();
  await button(modal,"Далее").tap();await expect(modal).toContainText("Сейчас → После");
  const row = text=>modal.locator(".growth-change").filter({hasText:text});
  await expect(row("Лимит подготовки")).toContainText("10 → 12");
  await expect(row("Сл заклинаний")).toContainText("16 → 17");
  await expect(row("Атака заклинанием").locator('[data-fact="attack"] b')).toHaveText(["+8","+9"]);
  await expect(row("Аура защиты")).toContainText("+3 → +4");
  await row("Аура защиты").scrollIntoViewIfNeeded();await capture("magic");
  await expect(row("Божественное чувство")).toContainText("4/4 → 5/5");
  await expect(row("Очищающее касание")).toContainText("3/3 → 4/4");
  await row("Очищающее касание").scrollIntoViewIfNeeded();await capture("stock");
  await close(page);expect((await current(page)).classes[0].level).toBe(15);
  record("Паладин 15 → 16. Выбрано +2 к ХАР. Предпросмотр отменён.",{
    casting:[16,17],attack:[8,9],preparation:[10,12],aura:[3,4],sense:[4,5],touch:[3,4],
  });
};
await run(suite);
