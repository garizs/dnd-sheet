import { smallest, largest } from "./viewports.mjs";
import { expect } from "@playwright/test";
import { button, download, list, menu, run, state, upload } from "./gearart-run.mjs";
import { ada, channel, scene } from "./gearart-ada.mjs";

const suite = {};
const check = (key,body)=>{suite["extra-"+key]=ctx=>body(scene(ctx));};
const effect = (c,id)=>c.vitals?.features?.find(e=>e.id===id);
const action = async (page,what) => page.locator("summary").filter({hasText:what}).first().tap();

check("save",async({page,enter,tap,btn,act,apply,next,strike,select,close,modal,again,snap,land,done})=>{
  const hero=ada();
  await enter(hero);await tap(act("divine-sense"));await apply();await next();
  await strike();await select("II");await close();
  const before=await snap("before");
  expect(before.pendingAttack.last.total).toBe(17);expect(before.pendingAttack.smite.level).toBe(2);
  await menu(page);const own=await download(btn(/Сохранить в файл/));
  // An attack half way stays with the sheet. Only the backup of the whole sheet keeps it.
  expect(own.character.pendingAttack).toBeUndefined();expect(own.character.profiles).toEqual(before.profiles);
  const file=await download(btn(/Резервная копия всех героев/));
  expect(file.characters[0].pendingAttack).toEqual(before.pendingAttack);
  await tap(btn(/Создать копию/));await again();const duplicate=await snap("duplicate");
  expect(duplicate.id).not.toBe(hero.id);expect(duplicate.pendingAttack).toBeUndefined();
  await list(page);await upload(btn(/Открыть файл/),file);await tap(button(modal,"Добавить копией"));
  await again();const loaded=await snap("restored");
  expect(loaded.id).not.toBe(hero.id);expect(loaded.pendingAttack).toEqual(before.pendingAttack);
  expect(loaded.profiles).toEqual(before.profiles);expect(loaded.slotsUsed[1]).toBe(0);
  await tap(btn("Продолжить атаку · 17"));await expect(button(modal,/Обычная II ·/)).toHaveAttribute("aria-pressed","true");
  await land();await done();await again();
  const after=await snap("after");
  expect(after.slotsUsed[1]).toBe(1);expect(after.turn.attacks).toBe(1);
  expect((await state(page)).chars[hero.id].slotsUsed[1]).toBe(0);
});

check("hands",async({page,enter,tap,act,modal,input,again,snap,close,hide})=>{
  await page.setViewportSize(smallest);
  await enter(ada());
  await snap("narrow");await tap(act("lay-on-hands"));await input("Сколько хитов восстановить",7);
  await tap(modal.locator(".sheet-title .roll-info"));
  await close();await expect(modal.getByLabel("Сколько хитов восстановить")).toHaveValue("7");
  await page.setViewportSize(largest);
  await expect(modal.getByLabel("Сколько хитов восстановить")).toHaveValue("7");
  const submit=button(modal,"Восстановить 7 хитов");
  await submit.scrollIntoViewIfNeeded();await expect(submit).toBeInViewport({ratio:0.95});await snap("wide");
  await page.setViewportSize(smallest);
  await expect(modal.getByLabel("Сколько хитов восстановить")).toHaveValue("7");
  await tap("Восстановить 7 хитов");await hide();await again();
  const paid=await snap("saved");expect(paid.hp.current).toBe(48);expect(paid.used["lay-on-hands"]).toBe(7);
});

check("cleanse",async({enter,act,tap,apply,snap,modal,again,btn})=>{
  const ward={id:"shield-of-faith",slot:1,target:"self",concentration:true,remaining:600};
  const light={id:"light",slot:0,target:"self",remaining:3600};
  await enter(ada("devotion",14,{concentration:ward.id,concentrationSlot:1,vitals:{effects:[ward,light]}}));
  await expect(btn("КД 20")).toBeVisible();await tap(act("cleansing-touch"));
  await modal.getByLabel("Заклинание на вас").selectOption(ward.id);
  await expect(modal).toContainText("Останется 2 из 3");await snap("choice");await apply();await again();
  const after=await snap("spent");expect(after.concentration).toBeNull();expect(after.vitals.effects.map(e=>e.id)).toEqual([light.id]);
  expect(after.used["act:cleansing-touch"]).toBe(1);await expect(btn("КД 18")).toBeVisible();
});

check("ancients",async({page,enter,tap,act,apply,snap,btn,again,modal,hide,next})=>{
  await enter(ada("ancients",15));await tap(btn(/^Хиты/));
  await page.getByLabel("Итог после защиты").first().fill("41");await tap("Урон");
  await expect(modal).toContainText("Хиты упадут до нуля");await snap("falling");
  await tap(button(modal,/Бессмертный страж/));await hide();await again();
  const saved=await snap("one-hp");expect(saved.hp.current).toBe(1);expect(saved.used["ancients-undying-sentinel"]).toBe(1);
  await enter(ada("ancients",20));await tap(act("ancients-elder-champion"));await apply();await next();
  const regen=await snap("regeneration");expect(regen.hp.current).toBe(51);
  expect(effect(regen,"ancients-elder-champion").remaining).toBe(54);
});
check("vengeance",async({page,enter,act,oath,input,modal,apply,tap,loc,btn,faces,snap,roll})=>{
  await enter(ada("vengeance",15));await oath("vengeance-vow-of-enmity#0");
  await input("Цель","Огр");await modal.getByLabel("Вижу цель").check();await apply();
  await tap(loc(".play-next"));await action(page,"Душа мести");
  await page.getByLabel("Цель Обета совершает атаку").check();
  await page.getByLabel("Расстояние до цели, фт").fill("10");
  await expect(btn(/Цель вне досягаемости/)).toBeDisabled();
  await page.getByLabel("Расстояние до цели, фт").fill("5");
  await faces([[20,7],[20,9]]);await tap(btn(/Атаковать реакцией/));await roll();
  const reaction=await snap("reaction");
  expect(reaction.turn.reaction).toBe("Душа мести");expect(reaction.used[channel]).toBe(1);
  expect(reaction.history[0].total).toBe(17);await tap(loc(".roll .miss"));
  await enter(ada("vengeance",20));await tap(act("vengeance-avenging-angel"));await apply();
  const wing=await snap("wings");expect(effect(wing,"vengeance-avenging-angel").remaining).toBe(3600);
});

check("crown",async({enter,tap,act,apply,snap,condition,again})=>{
  const id="crown-exalted-champion";
  await enter(ada("crown",20));await tap(act(id));await apply();await again();
  expect(effect(await snap("active"),id).remaining).toBe(3600);
  await condition("Недееспособный");const off=await snap("lost");
  expect(effect(off,id)).toBeUndefined();expect(off.used[id]).toBe(1);
});

for(const [oath,id] of [["glory","glory-living-legend"],["watchers","watchers-mortal-bulwark"]]){
  check(oath,async({enter,tap,act,apply,snap,modal,again,next})=>{
    await enter(ada(oath,20));await tap(act(id));await apply();
    const first=await snap("first");expect(first.used[id]).toBe(1);expect(first.slotsUsed[4]).toBe(0);
    await next();await tap(act(id));await expect(button(modal,"Применить")).toBeDisabled();
    const slot=modal.locator('.slot-price[data-source="ordinary"][data-level="5"]');
    await expect(slot).toContainText("Обычная V");await tap(slot);
    await expect(slot).toHaveAttribute("data-mode","preview");await snap("price");await apply();await again();
    const repeat=await snap("second");expect(repeat.slotsUsed[4]).toBe(1);expect(repeat.used[id]).toBe(1);
    expect(effect(repeat,id).remaining).toBe(60);
  });
}
check("treachery",async({enter,tap,act,apply,snap,rest,again})=>{
  const id="treachery-icon";
  await enter(ada("treachery",20));await tap(act(id));await apply();await again();
  const active=await snap("active");expect(effect(active,id).remaining).toBe(60);expect(active.used[id]).toBe(1);
  await rest();const off=await snap("spent");expect(effect(off,id)).toBeUndefined();expect(off.used[id]).toBe(1);
});
check("redemption",async({page,enter,tap,btn,snap,rest,again,hide})=>{
  await enter(ada("redemption",20));await action(page,"Эмиссар искупления");
  const target=page.getByLabel("Существо",{exact:true});
  await target.fill("Огр");await page.getByLabel("Урон после сопротивления").fill("11");
  await expect(page.locator('.pal-form [data-damage-type="radiant"][data-formula="5"]')).toBeVisible();await snap("reflected");
  await tap(btn(/Атаковал, применил/));await hide();await again();await action(page,"Эмиссар искупления");
  await target.fill("Огр");await expect(page.getByText(/против этой цели не действуют/)).toBeVisible();
  expect((await snap("exempt")).profiles.paladin.exempt.targets).toEqual(["Огр"]);
  await rest("long");await again();expect((await snap("reset")).profiles.paladin.exempt).toBeUndefined();
});
check("conquest",async({enter,tap,act,apply,snap,next,strike,modal})=>{
  await enter(ada("conquest",20));await tap(act("conquest-invincible-conqueror"));await apply();
  await next();await strike(19);await expect(modal).toContainText("Критическое попадание");
  await expect(modal).toContainText("Атака 1 из 3");
  expect((await snap("critical")).history[0].crit).toBe(true);
});
await run(suite);
