import { strict as assert } from "node:assert";
import { suite } from "./martial-ui.mjs";
import { leo } from "./profiles.mjs";

const ready = {action:"Атака",attacks:2,once:{"attack:attempt":2,"attack:monk":2}};
const prevent = async ({page,nav,seed,action,dialog,shot,face,tap,note,hero,close},{ki,amount,die,left}) => {
  await seed({...leo,used:{ki:5-ki},turn:{outsideTurn:true}});
  await nav("Бой");
  await action("deflect-missiles").locator(".game-row-main").tap();
  await tap("Правило",dialog);
  await shot("rule-" + amount);
  await close();
  assert(!((await hero()).turn?.reaction));
  await dialog.locator("input").first().fill(String(amount));
  await face(die,10);
  await tap("Отразить снаряд",dialog);
  await shot("result-" + amount);
  const outcome = await dialog.innerText();
  assert.equal(await dialog.locator(".aa-result strong").innerText(),String(left));
  assert(outcome.includes("= " + (8 + die)), outcome);
  assert((await hero()).turn?.reaction);
  assert.equal((await hero()).used.ki,5-ki);
  if (!left) {
    await dialog.getByRole("checkbox").check();
    await shot("caught-"+amount);
    if (ki === 0) {
      assert.match(await dialog.innerText(),/Нет ци/);
      await tap(/Бросить обратно/,dialog);
      await close();
      assert.equal((await hero()).used.ki,5);
    } else {
      await tap(/Бросить обратно/,dialog);
      assert.equal((await hero()).used.ki,5-ki+1);
      await shot("returned");
    }
  } else assert.equal(await dialog.getByText("Бросить обратно").count(),0);
  note("Снижение, поимка и возврат",{ki,amount,die,left,outcome,final:await hero().then(c=>({ki:5-c.used.ki,turn:c.turn,history:c.resourceHistory}))});
};
await suite({
  "monk-01":async ({page,seed,nav,hold,action,dialog,shot,note,hero,close}) => {
    await seed(leo);
    await nav("Бой");
    await shot("opening");
    const flurry = action("flurry-of-blows");
    assert.equal(await flurry.locator(".game-row").getAttribute("data-muted"),"true");
    assert.equal(await action("martial-arts").locator(".game-row").getAttribute("data-muted"),"true");
    const bottom=(await page.locator(".bottomnav").boundingBox()).y;
    const heading=page.locator("#combat-reactions h2");
    const reactions=await heading.boundingBox();
    assert.match(await heading.innerText(),/Реакции/);
    assert((await action("step-of-the-wind").boundingBox()).y < reactions.y);
    note("До прокрутки на 430×932 начало «Реакций» видно над навигацией.",{bottom,reactions});
    assert(reactions.y < bottom,"До прокрутки начало «Реакций» должно быть видно");
    await hold(flurry.locator(".game-row-main"));
    await dialog.waitFor();
    await shot("hold");
    assert.match(await dialog.innerText(),/Нужна Атака/);
    await close();
    assert.equal((await hero()).used.ki,2);
    assert.equal((await hero()).turn?.attacks||0,0);
    note("Без подходящей Атаки оба удара приглушены. Удержание показывает условие и ничего не тратит.");
  },
  "abilities-05": async ctx => prevent(ctx,{ki:0,amount:9,die:3,left:0}),
  "monk-06":async ctx => {
    await prevent(ctx,{ki:3,amount:12,die:4,left:0});
    await prevent(ctx,{ki:3,amount:13,die:4,left:1});
  },
  "abilities-03":async ({page,nav,seed,action,dialog,shot,tap,face,note,hero}) => {
    await seed({...leo,turn:ready,used:{ki:4}});
    await nav("Бой");
    await shot("ready");
    await face(7,20);
    const flurry = action("flurry-of-blows");
    await flurry.locator(".game-row-main").tap();
    await shot("first");
    const first = await hero();
    assert.equal(first.used.ki,5);
    assert.equal(first.turn.pool.left,1);
    assert.equal(first.turn.bonus,"Шквал ударов");
    await tap("Промах",dialog);
    await shot("second-ready");
    await face(8,20);
    await flurry.locator(".game-row-main").tap();
    await shot("second");
    const second = await hero();
    assert.equal(second.used.ki,5);
    assert.equal(second.turn?.pool?.left||0,0);
    await tap("Промах",dialog);
    await shot("third-blocked");
    assert.equal(await flurry.locator(".game-row").getAttribute("data-muted"),"true");
    await nav("Умения");
    await tap("История расходов");
    await shot("history");
    await page.reload();
    await nav("Умения");
    await tap("История расходов");
    await shot("reloaded");
    const history=(await hero()).resourceHistory;
    assert.equal(history.filter(e=>e.changes.some(x=>x.id==="ki")).length,1);
    note("Шквал, две попытки и одна запись расхода после перезагрузки", {first:first.turn,second:second.turn,history});
  },
});
