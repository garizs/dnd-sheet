import {strict as assert} from "node:assert";
import {suite} from "./martial-ui.mjs";
import {
  nika, item, sword, dagger, armor, history, d6, mode, total, action, attack, hit, miss, sneak, addSneak, next, reaction, start, note, verify, sequence, seen
} from "./martial-rogue-hero.mjs";

await suite({
  "rogue-01": async t=>{
    await start(t,nika());
    const panel=await t.page.locator(".content").innerText();
    assert.match(panel,/38\s*\/\s*38/);
    assert.match(panel,/КД\s*16/);
    const block=t.action("base:opportunity-attack");
    const loc=await block.boundingBox();
    const bottom=(await t.page.locator(".bottomnav").boundingBox()).y;
    assert(loc && loc.y+loc.height<=bottom,"Обе реакции Ники должны помещаться над навигацией");
    t.note("Ника · первый экран",{panel,reactionBottom:loc?.y+loc?.height});
    const turn=(await t.hero()).turn;
    const help=t.page.locator(".aa-sneak .game-row-info");
    await help.tap();
    await t.dialog.waitFor();
    assert.match(await t.dialog.innerText(),/Скрытая атака[\s\S]*Раз за ход/);
    await t.close();
    assert.deepEqual((await t.hero()).turn,turn);
    t.note("Справка Скрытой атаки раскрывает условия и не расходует ход.");
    await mode(t);
    await sequence(t,[[8,20],[13,20]]);
    await attack(t);
    assert.equal(await total(t),20);
    await addSneak(t,"Орк");
    await t.shot("choice");
    await t.hold(sneak(t));
    await t.shot("read");
    await t.close();
    assert.equal(await total(t),20);
    assert.equal(await t.dialog.locator(".aa-inline input").inputValue(),"Орк");
    await t.shot("back");
    await sequence(t,[[3,6],[4,6],[6,6],[2,6]]);
    const before=(await history(t.page)).length;
    const confirm=t.dialog.locator("button.hit");
    await confirm.scrollIntoViewIfNeeded();
    const b=await confirm.boundingBox();
    const at=()=>t.page.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);
    const startTime=Date.now();
    await at();await at();
    const elapsed=Date.now()-startTime;
    const after=await history(t.page);
    assert.equal(after.length,before+1);
    assert.equal(after[0].total,19);
    assert.equal((await t.hero()).turn.once["sneak-attack"],1);
    t.note("Два касания одного места на кнопке попадания, одна новая запись урона.",{before,elapsed,history:after});
    if(await t.dialog.count())assert.equal(await total(t),19);
    else await t.tap("Кубы");
    await t.shot("damage");
    await d6(t,4);
    await t.close();
    await verify(t,"Орк",c=>assert.equal(c.turn.once["sneak-attack"],1));
    assert.equal((await history(t.page)).length,2);
    await note(t,"Две грани 8 и 13. Добавка один раз, урон 19.");
  },
  "rogue-02":async t=>{
    for (const used of [false,true]){
      await start(t,nika());
      await attack(t);
      if (used) {
        await addSneak(t,"Орк");
        await hit(t); await t.close();
      } else await miss(t);
      await t.shot("first-"+used);
      await t.page.locator(".play-hand .game-row-main",{hasText:"Кинжал"}).tap();
      if (!used) await addSneak(t,"Другой орк");
      else if(await sneak(t).count()) assert.match(await sneak(t).innerText(),/применено|использован/i);
      await t.shot("second-"+used);
      await hit(t);
      await d6(t,used ? 0 : 3);
      const row=(await history(t.page))[0];
      assert.equal(row.faces.filter(f=>f.d===4).length,1);
      assert.equal(row.total,row.faces.reduce((s,f)=>s+f.v,0));
      await t.shot("damage-"+used);
      await t.close();
      await verify(t,"две-руки-"+used,c=>{assert(c.turn.action&& c.turn.bonus);assert.equal(c.turn.once["sneak-attack"],1)});
    }
  },
  "rogue-03":async t=>{
    for (const scenario of ["cancel","blocked","axe","alone"]){
      const axe=scenario==="axe";
      await start(t,nika("thief",5,{inventory:[armor,sword,axe?item("handaxe"):dagger],
        conditions:["cancel","blocked"].includes(scenario)?["poisoned"]:[]}));
      if (scenario==="cancel") await mode(t);
      await t.tap(axe?/Метнуть ручной топор/i:"Метнуть кинжал");
      await attack(t,axe?"handaxe":"dagger");
      if (scenario==="cancel") {
        assert.equal((await t.hero()).pendingAttack.mode,"normal");
        await addSneak(t,"Минотавр");
      }
      if (scenario==="blocked") assert.match(await sneak(t).innerText(),/Помеха/);
      if (axe) assert.equal(await sneak(t).count(),0);
      if (scenario==="alone") assert.match(await sneak(t).innerText(),/дееспособный/);
      await t.shot("offer-"+scenario);
      await hit(t);
      if (!axe) await d6(t,scenario==="cancel"?3:0);
      await t.shot("roll-"+scenario);
      await t.close();
      await verify(t,scenario,c=>assert.equal(!!c.turn?.once?.["sneak-attack"],scenario==="cancel"));
    }
  },
  "rogue-04":async t=>{
    await start(t,nika());
    await attack(t);
    await addSneak(t,"Орк");
    await hit(t);await t.close();
    await t.shot("own");
    await next(t,1);
    await t.tap("Чей ход");
    await t.dialog.getByLabel("Сейчас ходит").fill("Орк");
    await t.tap("Указать участника",t.dialog);
    await t.shot("other");
    await reaction(t);
    await addSneak(t,"Гоблин");
    await hit(t);
    await d6(t,4);
    await t.shot("other-damage");
    await t.close();
    await verify(t,"реакция",c=>{assert.ok(c.turn.reaction);assert.equal(c.turn.once["sneak-attack"],1)});
    await t.tap(/Ход · Орк · сменить участника/);
    await t.dialog.getByLabel("Следующий участник").fill("Гоблин");
    await t.tap("Начать другой чужой ход",t.dialog);
    await t.shot("goblin");
    const goblin=await t.hero();
    assert(goblin.turn.reaction);assert(goblin.turn.outsideTurn);
    assert(!goblin.turn.once?.["sneak-attack"]);
    await note(t,"На ходу гоблина новое право Скрытой атаки. Реакция всё ещё потрачена.");
    await next(t,1);
    assert(!(await t.hero()).turn?.reaction);
    await t.shot("own-again");
    await note(t,"Свой и чужой ход · две добавки, реакция восстановлена в начале своего хода");
  },
  "rogue-05":async t=>{
    const flame={...sword,attuned:true,magicId:"flame-tongue"};
    await start(t,nika("thief",5,{inventory:[armor,flame,dagger],used:{"gear:fire:blade":1}}));
    await next(t,1);
    await t.face(20,20);
    await reaction(t);
    await addSneak(t,"Орк");
    await t.shot("critical");
    await hit(t);
    await d6(t,12);
    const row=(await history(t.page))[0];
    assert.deepEqual(row.groups.map(g=>[g.type,g.count]),[["piercing",2],["fire",4],["piercing",6]]);
    await t.shot("fire-damage");
    await t.close();await next(t,1);
    await t.tap(/Погасить/);
    await t.tap("Погасить",t.dialog);
    if (await t.dialog.count()) await t.close();
    await t.face(11,20);
    await attack(t);
    await hit(t);
    await d6(t,1);
    await t.shot("cold-damage");
    await t.close();
    await verify(t,"погашен",c=>assert(!c.used["gear:fire:blade"]));
  },
  "rogue-06":async t=>{
    await start(t,nika());
    await action(t,"uncanny-dodge");
    await t.page.locator("#vital-amount").fill("13");
    const accept=t.button("Применить 6 урона").first();
    assert(await accept.isDisabled());
    const b=await accept.boundingBox();
    await t.page.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);
    await t.page.locator("#vital-amount").press("Enter");
    await t.page.getByText("Подтвердите попадание видимого нападающего").waitFor();
    const area=await t.hero();
    assert(!area.turn?.reaction);
    assert.equal(area.hp.current,38);
    await note(t,"Урон области без видимого попадания. Кнопка недоступна, ввод с клавиатуры отклонён. 38/38, реакция свободна.");
    await t.shot("unconfirmed");
    await t.page.getByLabel(/Видимая атака попала/).check();
    await t.shot("preview");
    await t.tap("Применить 6 урона");
    const c=await t.hero();
    assert.equal(c.hp.current,32);
    assert.ok(c.turn?.reaction);
    await t.shot("taken");
    await note(t,"Урон 13 → 6, занята реакция");
    await t.tap("Отменить");
    await verify(t,"отмена",x=>{assert.equal(x.hp.current,38);assert(!x.turn?.reaction)});
  },
  "rogue-07":async t=>{
    await start(t,nika("thief",5,{choices:{"optional:rogue":["steady-aim"]}}));
    await action(t,"steady-aim");
    const moved=t.dialog.getByLabel(/перемещался/);
    await moved.check();await t.shot("moved");
    assert(await t.dialog.locator("footer .primary").isDisabled());
    await moved.uncheck();
    await t.dialog.locator("footer .primary").tap();
    await t.shot("aim");
    await attack(t);
    assert.equal((await t.hero()).pendingAttack.mode,"advantage");
    await t.shot("advantage");
    await miss(t);
    await t.nav("Лист");
    await t.shot("speed-zero");
    await t.nav("Бой");
    await verify(t,"прицел",c=>{assert(c.turn.once["steady-aim"]);assert(c.turn.once["steady-shot"])});
    await next(t,1);
    await t.nav("Лист");
    await t.shot("speed-back");
    await note(t,"Завершение хода возвращает скорость и снимает метку");
  },
  "rogue-10":async t=>{
    await start(t,nika());
    await action(t,"fast-hands");
    await t.shot("lock");
    const lock=t.dialog.locator('footer [data-mechanic="apply"]');
    assert.match(await lock.innerText(),/Открыть замок\s+к20\s*\+10/);
    await lock.tap();
    assert.equal(await total(t),21);
    await t.shot("roll");
    await t.close();
    await verify(t,"замок",c=>{assert(!c.turn.action);assert(c.turn.bonus)});
    await action(t,"cunning-action");
    assert.match(await t.dialog.innerText(),/бонусное уже потрачено/);
    await t.shot("blocked");await t.close();
    const base=t.page.locator(".aa-base summary",{hasText:"Базовые действия"});
    await seen(base);await base.tap();
    await seen(t.page.locator(".aa-base [data-act]",{hasText:"Засада"}).first());
    await t.shot("base");
  }
});
