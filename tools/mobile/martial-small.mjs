import {strict as assert} from "node:assert";
import {suite} from "./martial-ui.mjs";
import {leo} from "./profiles.mjs";
import {action,nika,start,addSneak,attack,hit,verify} from "./martial-rogue-hero.mjs";

async function narrow(t){
  await t.page.setViewportSize({width:320,height:720});
  await t.page.addInitScript(()=>document.addEventListener("DOMContentLoaded",()=>{
    document.documentElement.style.fontSize="200%";
  },{once:true}));
}
async function check(t,title) {
  assert.equal(await t.page.evaluate(()=>getComputedStyle(document.documentElement).fontSize),"32px");
  await t.shot(title);
  const out=await t.page.evaluate(()=>Array.from(document.querySelectorAll("dialog[open] .aa-form,dialog[open] .aa-rule,dialog[open] footer,.aa-group,.aa-head,.aa-inline,.aa-check,.aa-filter,.aa-passive-grid,[data-mechanic=row],[data-mechanic=summary],[data-mechanic=effects]"))
    .filter(e=> e.clientWidth && e.scrollWidth>e.clientWidth+2)
    .map(e=>[e.className,e.scrollWidth,e.clientWidth,e.innerText.slice(0,34)]));
  t.note(title+" · 320×720 при 200%",{overflow:out});
  assert.deepEqual(out,[]);
}
await suite({
  "small-skills":async t=>{
    await narrow(t);await t.seed(leo);await t.nav("Умения");
    await check(t,"skills");
    await t.tap("Фильтр умений");await check(t,"filter");
    await t.tap(/^Реакции/,t.dialog);await t.dialog.waitFor({state:"hidden"});await check(t,"reactions");
    const deflect=t.ability("deflect-missiles").locator(".game-row-main");
    await deflect.scrollIntoViewIfNeeded();
    await deflect.tap();
    await t.dialog.waitFor();assert.match(await t.dialog.innerText(),/Отражение снарядов/);
    await check(t,"rule");
    await t.close();
    await t.nav("Бой");
    await action(t,"deflect-missiles");await check(t,"reaction");
  },
  "small-rogue":async t=>{
    await narrow(t);await start(t,nika("thief",5));
    await check(t,"battle");
    await action(t,"fast-hands");
    await check(t,"lock");
    await t.close();
    await attack(t);await addSneak(t,"Орк");await check(t,"hit");
    await hit(t);await check(t,"damage");await t.close();
    await verify(t,"урон",c=>assert(c.turn.once["sneak-attack"]));
    assert.equal(await t.page.evaluate(()=>getComputedStyle(document.documentElement).fontSize),"32px");
  }
});
