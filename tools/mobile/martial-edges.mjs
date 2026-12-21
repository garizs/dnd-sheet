import {strict as assert} from "node:assert";
import {suite} from "./martial-ui.mjs";
import {leo} from "./profiles.mjs";
import {action,nika,start,addSneak,attack,hit,verify} from "./martial-rogue-hero.mjs";
import {smallest,largest} from "./viewports.mjs";

async function check(t,title) {
  const {width,height}=t.page.viewportSize();
  assert.equal(await t.page.evaluate(()=>getComputedStyle(document.documentElement).fontSize),"16px");
  await t.shot(title);
  const out=await t.page.evaluate(()=>Array.from(document.querySelectorAll("dialog[open] .aa-form,dialog[open] .aa-rule,dialog[open] footer,.aa-group,.aa-head,.aa-inline,.aa-check,.aa-filter,.aa-passive-grid,[data-mechanic=row],[data-mechanic=summary],[data-mechanic=effects]"))
    .filter(e=> e.clientWidth && e.scrollWidth>e.clientWidth+2)
    .map(e=>[e.className,e.scrollWidth,e.clientWidth,e.innerText.slice(0,34)]));
  t.note(title+" · "+width+"×"+height+" при 100%",{overflow:out});
  assert.deepEqual(out,[]);
}
for (const viewport of [smallest,largest]) await suite({
  ["skills-"+viewport.width]:async t=>{
    await t.seed(leo);await t.nav("Умения");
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
  ["sneak-"+viewport.width]:async t=>{
    await start(t,nika("thief",5));
    await check(t,"battle");
    const attacks=await t.page.locator('#combat-attacks .play-attack .game-row-main').evaluateAll(rows=>rows.map(row=>{
      const price=row.querySelector('.game-row-price [data-price="attack"]').getBoundingClientRect();
      const copy=row.querySelector(".game-row-copy").getBoundingClientRect();
      return {right:row.getBoundingClientRect().right-price.right, gap:price.left-copy.right};
    }));
    assert.equal(attacks.length,2);
    for (const a of attacks)assert(a.right>=-1 && a.right<=16 && a.gap>=0,"Цена к20 должна оставаться справа от описания");
    t.note("Обе атаки сохраняют к20 справа",{attacks});
    await action(t,"fast-hands");
    await check(t,"lock");
    await t.close();
    await attack(t);await addSneak(t,"Орк");await check(t,"hit");
    await hit(t);await check(t,"damage");await t.close();
    await verify(t,"урон",c=>assert(c.turn.once["sneak-attack"]));
    assert.equal(await t.page.evaluate(()=>getComputedStyle(document.documentElement).fontSize),"16px");
  }
},viewport);
