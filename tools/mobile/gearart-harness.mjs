// Optional TCE feature on the personal phone. The three edits remain manual.
import { expect } from "@playwright/test";
import { ada, classEntry, scene } from "./gearart-ada.mjs";
import { button, current, run } from "./gearart-run.mjs";

const id = "paladin-harness-divine-power";
const solo = "channel-divinity-paladin";
const shared = "channel-divinity";
const choices = {"optional:paladin":[id]};
const classes = (paladin,cleric,warlock,sorcerer=0) => [
  classEntry("paladin","devotion",paladin),
  classEntry("cleric","war",cleric),classEntry("warlock","fiend",warlock),
  classEntry("sorcerer","draconic",sorcerer),
].filter(c=>c.level);
const cases = {
  solo:ada("devotion",6,{choices,slotsUsed:[0,1,0,0,0,0,0,0,0]}),
  multi:ada("devotion",3,{choices,classes:classes(3,6,3,3),used:{[solo]:1},
    base:{str:15,dex:9,con:13,int:7,wis:13,cha:15},slotsUsed:[0,1,1,1,0,0,0,0,0],pactUsed:1,
    resourceEffects:{createdSlots:[0,1,0,0,0,0,0,0,0]}}),
  limit:ada("devotion",6,{choices,classes:classes(6,0,5),slotsUsed:[0,1,0,0,0,0,0,0,0],pactUsed:1}),
};
const suite={};
for(const [key,hero] of Object.entries(cases)) suite["harness-"+key]=async ctx=>{
  const {page,snap,loc,tap,modal,enter,close,rest,again,record}=scene(ctx);
  const mixed=key==="multi", channel=mixed?shared:solo, before=mixed?1:0;
  if(mixed)await page.setViewportSize({width:320,height:740});
  await enter(hero);
  if(mixed)await page.evaluate(()=>{document.documentElement.style.fontSize="200%";});
  const row=loc('[data-act="'+id+'"]');
  const price=owner=>owner.locator('[data-resource]').evaluateAll(els=>els.map(el=>el.dataset.resource));
  const manual=modal.getByTestId("manual-act");
  const counter=source=>manual.locator('[data-counter="'+source+'"]');
  const adjust=(source,up=false)=>tap(button(counter(source),up?"Больше":"Меньше"));
  await row.scrollIntoViewIfNeeded();
  expect(await price(row)).toEqual([channel,id]);
  await snap("price");
  await tap(row.locator(".game-row-info"));
  expect(await price(modal)).toEqual([channel,id]);
  await expect(manual).toHaveCount(0);
  await snap("read");
  await close();
  await tap(row.locator(".game-row-main"));
  await expect(manual).toBeVisible();
  await expect(manual).not.toContainText("Часть счётчиков отсутствует");
  const ids=(await manual.locator("[data-counter]").evaluateAll(els=>els.map(e=>e.dataset.counter))).sort();
  const sources=["level-1","level-2",...(mixed?["level-3","pact"]:[])];
  expect(ids).toEqual([channel,id,...sources].sort());
  const targets=[];
  for (const control of await manual.getByRole("button").all()) {
    const size=await control.evaluate(el=>{
      el.scrollIntoView({block:"center",behavior:"instant"});
      const {width,height,left,top}=el.getBoundingClientRect();
      const hit=[.2,.5,.8].every(x=>[.2,.5,.8].every(y=>
        document.elementFromPoint(left+width*x,top+height*y)?.closest("button")===el));
      return {group:el.closest("[data-counter]")?.dataset.counter??"bonus",
        label:el.getAttribute("aria-label")??el.textContent,disabled:el.disabled,width,height,hit};
    });
    targets.push(size);
    expect(Math.min(size.width,size.height)).toBeGreaterThanOrEqual(44);
    if(!size.disabled) expect(size.hit).toBe(true);
  }
  expect(targets).toHaveLength(1+ids.length*2);
  record("Зоны кнопок и девять точек каждой активной кнопки",targets);
  const offer=await current(page);
  // Legacy saves keep the old key on disk until the first edit. The displayed
  // channel must already include that point and the next write must migrate it.
  expect((offer.used[shared]??0)+(offer.used[solo]??0)).toBe(before);
  await expect(counter(channel)).toContainText(mixed?"1/2":"1/1");
  expect(offer.used[id]??0).toBe(0);
  expect(offer.turn?.bonus??null).toBeNull();
  record("Доступные счётчики", {ids,created:offer.resourceEffects?.createdSlots});
  await tap(button(manual,/Отметить только бонусное действие/));
  await expect(button(manual,/бонус/i)).toBeDisabled();
  const bonus=await current(page);
  expect(bonus.turn.bonus).toBe("Праведное восстановление");
  expect(bonus.used[channel]??0).toBe(before);
  expect(bonus.used[id]??0).toBe(0);
  if(mixed)expect(bonus.used[solo]).toBeUndefined();
  await adjust(channel);
  const channelled=await current(page);
  expect(channelled.used[channel]).toBe(before+1);
  expect(channelled.used[id]??0).toBe(0);
  await expect(button(counter(channel),"Меньше")).toBeDisabled();
  await adjust(id);
  const counted=await current(page);
  expect(counted.used[id]).toBe(1);
  expect(counted.slotsUsed).toEqual(offer.slotsUsed);
  expect(counted.pactUsed).toBe(offer.pactUsed);
  await snap("both");
  const source=mixed?"pact":"level-2";
  await adjust(source,true);
  await expect(button(counter(source),"Больше")).toBeDisabled();
  const check=async label=>{
    const paid=await snap(label);
    const slots=offer.slotsUsed.slice();
    if(!mixed)slots[1]--;
    expect(paid.slotsUsed).toEqual(slots);
    expect(paid.pactUsed).toBe(offer.pactUsed-Number(mixed));
    expect(paid.used[channel]).toBe(before+1);
    expect(paid.used[id]).toBe(1);
    expect(paid.turn.bonus).toBe("Праведное восстановление");
    if(mixed){
      expect(paid.used[solo]).toBeUndefined();
      expect(paid.resourceEffects?.createdSlots).toEqual(hero.resourceEffects.createdSlots);
      record("Созданная II сохранена",paid.resourceEffects.createdSlots);
    }
  };
  await check("returned");
  await close();
  await again();
  await check("reopened");
  await rest();
  const short=await snap("short");
  expect(short.used[channel]??0).toBe(0);
  expect(short.used[id]).toBe(1);
  if(key==="solo"){
    await rest("long");
    const long=await snap("long");
    expect(long.used[id]??0).toBe(0);
  }
};
await run(suite);
