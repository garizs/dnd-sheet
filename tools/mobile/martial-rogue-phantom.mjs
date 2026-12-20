import {strict as assert} from "node:assert";
import {suite} from "./martial-ui.mjs";
import {nika,item,armor,sword,history,d6,action,attack,hit,addSneak,next,reaction,start,note,verify} from "./martial-rogue-hero.mjs";
const wails="phantom-wails-from-the-grave";
const ghost="phantom-ghost-walk";
const tokens="phantom-tokens-of-the-departed";
const row=t=>t.action(wails).locator(".game-row-main");
const button=t=>t.dialog.locator("footer .primary");
const owned=c=>c.inventory.filter(i=>i.uid.startsWith(tokens+":"));
const token=name=>item(null,{uid:tokens+":"+name,equipped:false,custom:{name:"Безделушка · "+name,desc:"Частица души усопшего"}});
async function trigger(t){
  await attack(t);
  assert.equal(await t.dialog.getByText("Могильные вопли").count(),0);
  await addSneak(t,"Гоблин");
  await hit(t);
  await t.shot("first-damage");
  await t.close();
  await row(t).scrollIntoViewIfNeeded();
  await t.shot("wails");
}
async function target(t){
  await row(t).tap();
  await t.dialog.getByLabel("Цель",{exact:true}).fill("Гоблин");
  await t.dialog.getByLabel(/вижу второе/).check();
  assert(await button(t).isDisabled());
  await t.dialog.getByLabel("Цель",{exact:true}).fill("Огр");
  const range=t.dialog.getByLabel(/Между целями/);
  await range.fill("31");
  assert(await button(t).isDisabled());await t.shot("outside");
  await range.fill("30");
}
async function damage(t,expected) {
  const count=(await history(t.page)).length;
  await button(t).tap();await t.shot("other-damage");
  await d6(t,expected);
  const hist=await history(t.page);
  assert.equal(hist.length,count+1);assert.match(hist[0].label,/Огр/);
  assert.equal(hist[0].damageType,"necrotic");
  await t.close();
  assert.equal(await row(t).count(),0);
}
await suite({
  "rogue-13":async t=>{
    await start(t,nika("phantom"));
    await trigger(t);await target(t);
    await t.shot("cancel");await t.close();
    assert(!(await t.hero()).used[wails]);
    await note(t,"Отмена до оплаты. Вопли 3/3.");
    await target(t);await damage(t,2);
    await verify(t,"вопли",c=>assert.equal(c.used[wails],1));
    await next(t,1);await reaction(t);await addSneak(t,"Орк");await hit(t);await t.close();
    assert.equal(await row(t).count(),0);
    await t.shot("other-turn");await note(t,"На чужом ходу Вопли не предлагаются.");
    await next(t,1);await t.tap("Отдых");await t.tap("Продолжительный",t.dialog);await button(t).tap();
    if(await t.dialog.count())await t.tap("Готово",t.dialog);
    await verify(t,"после-отдыха",c=>assert(!c.used[wails]));
  },
  "rogue-21":async t=>{
    await start(t,nika("phantom",13,{used:{[wails]:5,[ghost]:1},inventory:[armor,sword,token("игла"),token("монета")]}));
    await trigger(t);
    await target(t);
    assert(await button(t).isDisabled());
    await t.dialog.locator("select").selectOption(tokens+":игла");
    await t.shot("decline");await t.close();
    assert.equal(owned(await t.hero()).length,2);await note(t,"Отмена сохраняет обе безделушки.");
    await target(t);await t.dialog.locator("select").selectOption(tokens+":игла");
    await t.shot("first-price");await damage(t,4);
    await verify(t,"вопли-безделушка",c=>{assert.equal(owned(c).length,1);assert.equal(c.used[wails],5)});
    await action(t,ghost);
    assert.equal(await t.dialog.locator("option",{hasText:"игла"}).count(),0);
    await t.dialog.locator("select").selectOption(tokens+":монета");
    await t.shot("last-price");
    await button(t).tap();await t.shot("flight");
    await verify(t,"походка",c=>{assert(!owned(c).length);assert.equal(c.used[ghost],1);assert(c.turn.bonus);assert(c.vitals.features.some(f=>f.id===ghost && f.remaining===600))});
    await action(t,tokens);
    await t.dialog.getByLabel(/Имя или примета/).fill("Лист");
    await t.dialog.getByLabel(/На моих глазах/).check();await t.shot("new-token");
    await button(t).tap();
    await verify(t,"частица-души",c=>{assert(c.turn.reaction);assert.equal(owned(c).length,1)});
  },
});
