import {strict as assert} from "node:assert";
import {suite} from "./martial-ui.mjs";
import {leo} from "./profiles.mjs";
import {action,attack,next,addSneak,nika,armor,hit,miss,total,verify,start,note,reload,history} from "./martial-rogue-hero.mjs";
const luck="act:stroke-of-luck";
const payLuck=async t=>{
  await t.dialog.locator(".aa-follow .game-row-main",{hasText:"Удача"}).tap();
  await t.shot("price");
  await t.dialog.locator(".aa-follow .primary").tap();
};
const monk=(subclassId,level,extra={})=>({...leo,classes:[{classId:"monk",subclassId,level,hpRolls:[]}],...extra});
await suite({
  "monk-body":async t=>{
    for (const project of [false,true]) {
      await start(t,monk("open-hand",18,{used:{ki:10}}));
      const row=t.page.locator('[data-variant="empty-body#'+Number(project)+'"] .game-row-main').first();
      await row.tap();await t.shot("choose-"+project);
      if(project) {
        await t.tap(/Начать наложение/,t.dialog);
        await t.shot("cast");
        const c=await t.hero();
        assert.equal(c.pendingSpell?.stage,"casting");
        assert.equal(c.used.ki,10);
        await reload(t);
        await t.page.getByLabel(/Прошло/).check();
        await t.shot("confirm");
        await t.tap("Завершить наложение");
        await t.shot("spent");
        await verify(t,"проекция",x=>{assert(!x.pendingSpell);assert.equal(x.used.ki,18)});
        await note(t,"Проекция в астрал за 8 ци");
      }else{
        await t.tap(/Стать невидимым/,t.dialog);
        await t.shot("invisible");
        const c=await t.hero();
        assert.equal(c.used.ki,14);
        assert.equal(c.vitals.features.find(f=>f.id==="empty-body").remaining,60);
        await next(t);await attack(t,"unarmed");
        assert.equal((await t.hero()).pendingAttack.mode,"advantage");
        await t.shot("advantage");await miss(t);
        await verify(t,"минута",x=>assert.equal(x.vitals.features.find(f=>f.id==="empty-body").remaining,54));
      }
    }
  },
  "monk-calm":async t=>{
    await start(t,monk("open-hand",7,{conditions:["charmed","frightened"]}));
    await action(t,"stillness-of-mind");
    await t.dialog.locator("select").selectOption({label:"Испуганный"});
    await t.shot("one");
    await t.tap(/Снять эффект/,t.dialog);
    await verify(t,"одно-состояние",x=>{assert(x.turn.action);assert.deepEqual(x.conditions,["charmed"])});
  },
  "rogue-luck":async t=>{
    await start(t,nika("thief",20));
    await t.face(1,20);
    await attack(t);await t.shot("natural");
    assert.equal(await t.dialog.locator("button.hit").count(),0);
    await payLuck(t);
    await t.shot("forced");
    const c=await t.hero();
    assert(c.pendingAttack.last.forcedHit);
    assert(!c.pendingAttack.last.fumble);
    assert.equal(c.used[luck],1);
    assert.equal(await t.dialog.locator("button.miss").count(),0);
    await t.close();
    await reload(t);
    await t.tap(/Продолжить атаку/);
    await t.shot("reopened");
    assert.equal(await t.dialog.locator("button.miss").count(),0);
    assert.equal((await t.hero()).pendingAttack.last.forcedHit,"Удача");
    await addSneak(t,"А");await hit(t);
    await t.shot("damage");await t.close();
    const rows=await history(t.page);
    assert.equal(rows.length,2);
    assert(!rows[0].crit);
    assert.equal(rows[0].faces.length,11);
    assert.equal(rows[1].faces[0].v,1);
    await t.tap("Отдых");await t.dialog.locator("footer .primary").tap();
    if(await t.dialog.count())await t.tap("Готово",t.dialog);
    await verify(t,"короткий-отдых",x=>assert(!x.used[luck]));
  },
  "rogue-check":async t=>{
    await start(t,nika("thief",20));
    await t.nav("Лист");
    await t.face(6,20);
    await t.page.getByText("Скрытность",{exact:true}).first().tap();
    assert.equal(await total(t),22);await t.shot("low");
    await t.tap(/Надёжный талант/,t.dialog);await t.shot("reliable");
    assert.equal(await total(t),26);
    await payLuck(t);
    assert.equal(await total(t),36);
    await t.shot("twenty");await t.close();
    await verify(t,"применение",x=>assert.equal(x.used[luck],1));
  },
  "rogue-rend":async t=>{
    const id="soulknife-rend-mind",psi="soulknife-psionic-dice";
    await start(t,nika("soulknife",17,{inventory:[armor]}));
    for(const repeat of [false,true]){
      await t.page.locator('[data-blade="soulknife-psychic-blades"] .game-row-main').tap();
      assert.equal(await t.dialog.locator('[data-art="feature:'+id+'#0"]').count(),0);
      await addSneak(t,"Орк");await hit(t);await t.close();
      await action(t,id);await t.tap(repeat?"Успех":"Провал",t.dialog);
      await t.shot("cost-"+repeat);
      await t.dialog.locator("footer .primary").tap();
      assert.equal((await t.hero()).used[id],1);
      assert.equal((await t.hero()).used[psi]||0,repeat?3:0);
      await t.shot("paid-"+repeat);
      await next(t);
    }
    await verify(t,"цена",c=>assert.equal(c.used[psi],3));
  },
  "monk-mercy":async t=>{
    await start(t,monk("mercy",11,{used:{ki:10},turn:{action:"Атака",attacks:2,once:{"attack:attempt":2,"attack:monk":2}}}));
    for(const i of [1,2]){
      await action(t,"flurry-of-blows");await t.dialog.locator("footer .primary").tap();
      const harm=t.dialog.locator(".roll-rider .game-row-main",{hasText:"Повреждающая рука"});
      await harm.waitFor();await t.shot("attempt-"+i);
      if(i===1) {
        await harm.tap();await hit(t);await t.shot("harm");await t.close();
      } else {
        assert.match(await harm.innerText(),/Уже применено/);
        await miss(t);
      }
    }
    await verify(t,"шквал",x=>{assert.equal(x.used.ki,11);assert.equal(x.turn.once["mercy-hand-of-harm"],1)});
  },
  "monk-save":async t=>{
    await start(t,monk("open-hand",14,{used:{ki:13}}));
    await t.nav("Лист");
    await t.face(8,20);
    await t.page.getByText("Ловкость",{exact:true}).nth(0).tap();
    await t.shot("save");
    const old=await total(t);
    await t.dialog.locator(".game-row-main",{hasText:"Алмазная душа"}).tap();
    await t.face(3,20);await t.tap("Перебросить",t.dialog);
    assert.equal(await total(t),old-5);await t.shot("reroll");await t.close();
    await verify(t,"переброс",c=>assert.equal(c.used.ki,14));
    await note(t,"Переброс спасброска принят при худшем результате.");
  }
});
