import {strict as assert} from "node:assert";
import {suite} from "./martial-ui.mjs";
import {leo} from "./profiles.mjs";
import {next,note,verify,history,start,action} from "./martial-rogue-hero.mjs";
const palm="quivering-palm";
const monk=(level,ki)=>({...leo,classes:[{...leo.classes[0],level}],used:{ki:level-ki}});
const mark=c=>c.vitals?.features?.find(f=>f.id===palm);
await suite({
  "monk-21":async t=>{
    for (const outcome of ["Спасти","Успех","Провал"]){
      await start(t,monk(17,3));
      await t.page.locator('[data-attack="unarmed"] .game-row-main').tap();
      const row=t.dialog.locator(".roll-rider .game-row-main",{hasText:"Дрожащая ладонь"});
      await row.tap();
      await t.dialog.getByLabel("Цель Дрожащей ладони").fill("Орк");
      await t.shot("choose-"+outcome);
      await t.dialog.locator(".hit").tap();
      await t.shot("paid-"+outcome);await t.close();
      await verify(t,"метка-"+outcome,c=>{assert.equal(c.used.ki,17);assert.equal(mark(c)?.remaining,17*86400);assert.equal(mark(c)?.detail,"Орк")});
      await next(t);
      await action(t,palm);
      assert(await t.dialog.locator("footer .primary").isDisabled());
      await t.shot("plane-"+outcome);
      if(outcome==="Спасти") await t.tap(/Снять без вреда/,t.dialog);
      else {
        await t.dialog.getByLabel(/Цель на одном плане/).check();
        await t.tap(outcome,t.dialog);
        await t.shot("save-"+outcome);
        await t.dialog.locator("footer .primary").tap();
        if(outcome==="Успех") {
          const r=(await history(t.page))[0];
          assert.equal(r.faces.filter(f=>f.d===10).length,10);
          assert.equal(r.damageType,"necrotic");
          await t.shot("damage");await t.close();
        } else await t.shot("zero");
      }
      await verify(t,"снята-"+outcome,c=>{assert.equal(!!c.turn?.action,outcome!=="Спасти");assert(!mark(c));assert.equal(c.used.ki,17)});
    }
  },
  "monk-22":async t=>{
    for (const ki of [0,1]){
      await start(t,monk(20,ki));
      await t.tap("Кубы");await t.tap("к20",t.dialog);await t.shot("free-"+ki);
      assert.equal((await t.hero()).used.ki,20-ki);
      while(await t.dialog.count())await t.close();
      const initiative=t.button(/Инициатива/).first();
      await t.hold(initiative);await t.shot("explain-"+ki);await t.close();
      assert.equal((await t.hero()).used.ki,20-ki);
      await initiative.tap();await t.shot("initiative-"+ki);await t.close();
      const expected=ki?19:16;
      assert.equal((await t.hero()).used.ki,expected);
      await t.tap("Кубы");await t.hold(t.dialog.locator(".dice-history .li").first());
      await t.shot("history-"+ki);await t.close();
      await t.nav("Умения");
      await t.tap("История расходов");await t.shot("resource-"+ki);
      await note(t,"Свободный бросок и справка не восстанавливают ци. При инициативе "+ki+" → "+(20-expected)+".");
      await verify(t,"инициатива-"+ki,c=>assert.equal(c.used.ki,expected));
    }
  },
});
