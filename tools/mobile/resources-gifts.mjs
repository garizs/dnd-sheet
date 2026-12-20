import { scenario, career, expect, finish } from "./resources-mobile.mjs";
import { bard, leo } from "./profiles.mjs";
const B="bardic-inspiration", I="college-of-eloquence-infectious-inspiration";
const source=(sub,n)=>({...bard,name:"Тея",classes:[career("bard",n,sub)],used:{}});
const target={...leo,asi:{},inspiration:true};
const record=c=>({used:c.used,history:c.resourceHistory,turn:c.turn,effects:c.resourceEffects,hp:c.hp,damage:c.pendingAttack?.damage});
async function give(d,name){
  await d.getByLabel("Союзник",{exact:true}).fill(name);
  await d.getByLabel("Расстояние, фт").fill("60");
  await d.getByLabel("Цель меня слышит").check();
}
async function receive({tab,tap,dialog:d,shot,saved},valor=false) {
  await tab("Бой");await tap(/^к20 обычно/);
  await d.getByRole("checkbox",{name:"Физические кости"}).check();
  await d.getByText("Получить кость союзника").tap();
  await d.getByLabel("Кто вдохновил").fill("Тея");
  await d.getByLabel(valor?/Коллегия доблести/:/Коллегия созидания/).check();
  if (!valor) {
    await d.getByLabel("Сл барда").fill("15");
    await d.getByLabel("Модификатор ХАР барда").fill("4");
  }
  await tap(/^Получить к8/,d);
  if(!valor)await expect(d.locator('[data-fact="save"][data-save-ability="ТЕЛ"][data-dc="15"]')).toContainText(/ТЕЛ.*15/);
  await shot("gift",d);
  expect((await saved()).resourceEffects.ally.source).toBe("Тея");
}
try {
  for(const [id,sub,n] of [["gift-infectious","college-of-eloquence",14],["gift-mote","college-of-creation",5]]) {
    await scenario(id,source(sub,n),async({tab,tap,btn,dialog:d,shot,saved,reopen,rest})=>{
      await tab("Бой");await tap(/^Вдохновить/);await give(d,"Лев");
      if(n===5)await d.getByLabel(/Создать частицу/).check();
      await tap(/^Передать к/,d);
      await expect(d.getByRole("status").locator('[data-fact="die"]')).toContainText(n===5?"к8":"к10");
      await expect(d.getByRole("status").locator('[data-fact="duration"]')).toContainText("10 минут");
      if(n===5)await expect(d.locator('[data-fact="save"][data-save-ability="ТЕЛ"][data-dc="15"]')).toContainText(/ТЕЛ.*15/);
      await shot("grant",d);await tap(/^Готово/,d);
      const first=await reopen();
      expect(first.used[B]).toBe(1);
      if(n===5){
        expect(first.resourceEffects.granted[0].mote).toBe(true);
        return record(first);
      }
      await tap(/^Заразительное вдохновение/);
      await d.getByLabel("Кто использовал кость").selectOption("Лев");
      await give(d,"Мира");
      await expect(btn(/^Передать к/,d)).toBeDisabled();
      await d.getByLabel(/преуспел в броске/).check();await shot("cost",d);
      await tap(/^Передать к/,d);await shot("outcome",d);
      const after=await reopen();expect(after.used[I]).toBe(1);expect(after.used[B]).toBe(1);
      expect(after.resourceEffects.granted).toEqual([{target:"Мира",die:10,expires:600}]);
      const short=await rest(),long=await rest("long");
      expect([short.used[B]??0,short.used[I],long.used[I]??0]).toEqual([0,1,0]);
      return {first:record(first),after:record(after),short:record(short),long:record(long)};
    });
  }
  for(const type of ["save","check","attack","armor","damage"])await scenario("gift-"+type,target,async(ctx)=>{
    const {page,dialog:d,tap,btn,shot,tab,saved,reopen,submit}=ctx;
    const valor=["armor","damage"].includes(type);
    await receive(ctx,valor);
    if(type==="armor"){
      await d.getByText(/Боевое вдохновение · защита/).tap();
      await d.getByLabel("Грань к8, если бросили сами").fill("4");
      await tap(/^Защититься/,d);
      await shot("protected",d);
      const after=await reopen();
      expect(after.turn.reaction).toContain("КД +4");expect(after.resourceEffects?.ally).toBeFalsy();
      return record(after);
    }
    await tap(/^Готово/,d);
    if(type==="save"){
      await tab("Лист");
      await page.locator(".main-panel").filter({hasText:"Спасброски от смерти"}).locator(".main-check").nth(2).tap();
    } else if(type==="check"){
      await tab("Лист");await page.getByText("Скрытность",{exact:true}).first().tap();
    } else await tap(/^Атака Психический кинжал/);
    await submit(12);
    if(type==="damage") {
      await tap(/^Боевое вдохновение/,d);await d.getByLabel("Грань к8, если бросили сами").fill("5");
      await shot("selected",d);
      await tap(/^Попал/,d);
      const paid=await saved();
      expect(paid.pendingAttack.damage.extra.at(-1).expr.flat).toBe(5);
      expect(paid.resourceEffects?.ally).toBeFalsy();
      await shot("damage",d);
      return record(paid);
    }
    await tap(/^Вдохновение · Тея/,d);
    await d.getByLabel("Если бросили сами, укажите грань").fill("3");
    if(type==="attack")await expect(d.locator('[data-fact="save"][data-save-ability="ТЕЛ"][data-dc="15"]')).toContainText(/ТЕЛ.*15/);
    if(type==="check") {
      await d.getByLabel(/Повторная грань/).fill("7");
      await tap(/^Частица потенциала · выбрать из двух/,d);
      await shot("reroll",d);await tap(/^Выбрать 7/,d);
    } else await tap(/^Добавить грань/,d);
    const after=await saved();
    if(type==="save")expect(after.hp.temp).toBe(7);
    if(type==="attack")await expect(d).toContainText(/ТЕЛ Сл 15, при провале 3 звуком/);
    expect(after.resourceEffects?.ally).toBeFalsy();
    expect(after.inspiration).toBe(true);
    await shot("resolved",d);
    return {after:record(after),text:await d.getByRole("status").first().innerText()};
  });
} finally {await finish();}
