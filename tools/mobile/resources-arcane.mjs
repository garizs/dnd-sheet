import { career, scenario, finish, expect, faces, expectDamagePrompt, blockedSpell } from "./resources-mobile.mjs";
import { smallest } from "./viewports.mjs";
import { warlock, bard } from "./profiles.mjs";
import { item } from "./equipment-guide.mjs";

const tome="pact-of-the-tome", secrets="eldritch-invocation-book-of-ancient-secrets", mire="eldritch-invocation-mire-the-mind";
const agony="eldritch-invocation-agonizing-blast",repel="eldritch-invocation-repelling-blast";
const known=ids=>ids.map(id=>({id,classId:"warlock",prepared:true}));
const spells=known(["eldritch-blast","minor-illusion","prestidigitation","hex","armor-of-agathys","hellish-rebuke","misty-step","scorching-ray","fireball"]);
const book={"pact-boon":[tome],[tome]:["light","guidance","mage-hand"]};
const mark={concentration:"hex",concentrationSlot:3,pactUsed:1,
  vitals:{elapsed:3600,cast:1,effects:[{id:"hex",cast:1,slot:3,remaining:25200,target:"other",targetName:"Огр",concentration:true}]}};
const firstTurn={...mark,vitals:{elapsed:600,cast:1,effects:[{...mark.vitals.effects[0],remaining:28200,hexAbility:"str"}]}};
const ren={...warlock,name:"Рен",classes:[career("warlock",5,"fiend")],spells,choices:{...book,"eldritch-invocations":[agony,repel,secrets],[secrets]:["alarm","identify"]},
  inventory:[item("dagger",null,1,{equipped:true}),item("leather-armor",null,1,{equipped:true})],hp:{...warlock.hp,current:38}};
const used=(c,id)=>c.used[id]??0;
const capture=c=>({used:c.used,pactUsed:c.pactUsed,slots:c.slotsUsed,turn:c.turn,focus:c.concentration,clock:c.vitals?.elapsed,
  effects:c.vitals?.effects,pending:c.pendingSpell,prices:c.resourceHistory,powers:c.profiles?.powers});
const targets=async(d,list)=>{
  await d.getByText(/^Цели · /).first().tap();
  for(const [i,v] of list.entries()) await d.getByLabel("Цель "+(i+1),{exact:true}).fill(v);
};
try{
  for(const hit of [true,false])await scenario(hit?"warlock-01":"warlock-01-miss",{...ren,...firstTurn,base:{...ren.base,wis:9},hp:{...ren.hp,current:28}},
    async({page,tab,dialog:d,btn,tap,physical,submit,shot,saved,reopen})=>{
      await tab("Бой");await shot("start");
      await expect(btn(/^Хиты 28 из 38/)).toBeVisible();
      await expect(btn(/^Договор III 1.2/)).toBeVisible();
      await expect(btn(/^Концентрация.*7 ч 50 мин.*Сглаз.*Огр/)).toBeVisible();
      await expect(btn(/^Концентрация.*Сглаз/)).toContainText("СИЛ");
      const reaction=btn(/^Адское возмездие/);
      await expect(reaction).toContainText("III");
      await expect(reaction.locator('[data-fact="save"][data-save-ability="ЛОВ"][data-dc="15"]')).toContainText(/ЛОВ.*15/);
      const edge=await btn(/^Мистический заряд/).evaluate(el=>{
        const lower=document.querySelector(".bottomnav").getBoundingClientRect().top;
        const range=document.createRange();range.selectNodeContents(el);
        const cursor=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
        const rows=[];
        while(cursor.nextNode()){
          if(!cursor.currentNode.textContent.trim())continue;
          range.selectNodeContents(cursor.currentNode);
          const rect=range.getBoundingClientRect();
          rows.push({text:cursor.currentNode.textContent,y:rect.y,bottom:rect.bottom});
        }
        return {lower,bottom:el.getBoundingClientRect().bottom,lastInk:Math.max(...rows.map(r=>r.bottom)),rows};
      });
      expect(edge.lastInk,"Мистический заряд полностью виден над вкладками").toBeLessThanOrEqual(edge.lower);
      const first=await saved();
      await physical();await tap(/^Мистический заряд/);await targets(d,["Огр","Тролль"]);
      await tap(/^Наложить/,d);await submit(20);
      await expect(btn(/^Крит/,d)).toBeVisible();
      await tap(/^Отмеченная цель/,d);await tap(/^Отталкивающий заряд/,d);
      await shot("crit",d);
      await tap(/^Описание. Отталкивающий заряд/,d);
      await expect(d.getByRole("heading").first()).toContainText("Отталкивающий заряд");
      await shot("info",d);await tap(/^Закрыть/,d);
      await expect(btn(/^Крит/,d)).toBeVisible();
      await expect(d).toContainText(/к20: 20/);
      await tap(/^Крит/,d);
      await expectDamagePrompt(d,[["force","2к10 + 4"],["necrotic","2к6"]],8,36);
      await shot("first",d);
      await submit(19);await tap(/^Следующий луч/,d);
      await submit(12);
      await expect(btn(/^Отмеченная цель/,d)).toHaveCount(0);
      if(hit) {
        await tap(/^Попал/,d);await expect(d).toContainText("1к10 + 4");await shot("second",d);
        await submit(11);await tap(/^Готово/,d);
      } else {
        await tap(/^Отталкивающий заряд/,d);await tap(/^Промах/,d);
      }
      const c=await reopen();
      expect(c.profiles.powers.events.filter(e=>e.title==="Отталкивающий заряд")).toHaveLength(1);
      expect(c.turn.spells).toHaveLength(1);expect(c.pactUsed).toBe(1);
      expect(c.concentration).toBe("hex");expect(c.pendingSpell).toBeFalsy();
      return {before:{...capture(first),hp:first.hp,known:first.spells,edge},first:{face:20,total:19},second:hit?11:"miss",after:capture(c)};
    });

  await scenario("warlock-02",{...ren,classes:[career("warlock",9,"fiend")]},async(ctx)=>{
    const {page,tab,dialog:d,btn,tap,physical,submit,shot,saved,reopen}=ctx;
    await tab("Бой");await physical();
    await tap(/^Палящий луч/);await expect(d).toContainText("6 ×");await shot("six",d);
    await tap(/^Наложить/,d);
    const checks=[];
    for(let i=1;i<=6;i++){
      await page.waitForTimeout(300);
      await submit(i+8);
      await expect(d.getByRole("heading").first()).toContainText(i+"/6");
      await expect(btn(/^Отталкивающий заряд/,d)).toHaveCount(0);
      await shot("ray-"+i,d);
      const paid=await saved();expect(paid.pactUsed).toBe(1);
      checks.push({face:i+8,total:paid.pendingSpell.last.total,number:paid.pendingSpell.number,pactUsed:paid.pactUsed});
      if(i===4) {
        await tap(/^Закрыть/,d);
        const resumed=await reopen();
        expect(resumed.pendingSpell.number).toBe(4);
        expect(resumed.pendingSpell.outcomes).toHaveLength(3);
        await physical();await btn(/^Продолжить.*4/).scrollIntoViewIfNeeded();await shot("resume");
        await tap(/^Продолжить.*4/);
        await expect(d).toContainText("4/6");
      }
      if(i%2===0)await tap(/^Промах/,d);
      else {
        // The physical-entry and hit buttons can overlap on a narrow phone.
        // Make a separate tap outside Sheet's 270 ms guard.
        await page.waitForTimeout(300);
        await tap(/^Попал/,d);
        await expectDamagePrompt(d,[["fire","2к6"]],2,12);
        await shot("damage-"+i,d);
        await page.waitForTimeout(300);
        await submit(4+i);
        await page.waitForTimeout(300);
        await tap(/^Следующий луч/,d);
      }
    }
    const c=await reopen();expect(c.pactUsed).toBe(1);expect(c.pendingSpell).toBeFalsy();
    expect(c.resourceHistory.filter(e=>e.changes.some(j=>j.id==="pact"))).toHaveLength(1);
    expect(new Set(checks.map(x=>x.total)).size).toBe(6);
    return {checks,after:capture(c)};
  },smallest.width);

  await scenario("warlock-03",{...ren,...mark},async({page,tab,tap,btn,dialog:d,close,shot,saved,reopen,rest,physical,submit})=>{
    await tab("Бой");await tap(/^Концентрация.*Сглаз/);
    await d.getByText(/Перенести отметку/).tap();
    await d.getByLabel(/Новая цель/).fill("Тролль");
    await expect(btn(/^Перенести без ячейки/,d)).toBeDisabled();
    await shot("blocked",d);await d.getByLabel(/У прежней цели/).check();
    await tap(/^Перенести без ячейки/,d);await close();
    const moved=await saved();expect(moved.pactUsed).toBe(1);
    expect(moved.vitals.effects.find(e=>e.id==="hex")).toMatchObject({remaining:25200,targetName:"Тролль"});
    await shot("moved");
    await tap(/^Отдых$/);await shot("cancel",d);await close();
    expect((await saved()).vitals.effects[0].remaining).toBe(25200);
    const short=await rest();expect(short.pactUsed).toBe(0);
    expect(short.vitals.effects.find(e=>e.id==="hex").remaining).toBe(21600);
    await reopen();await shot("after");await physical();
    await tap(/^Хиты /);await page.getByLabel(/Итог после защиты/).fill("4");
    await tap(/^Урон$/);await submit(2);
    await expect(d).toContainText(/концентрация прервана/i);await shot("failed",d);
    const end=await reopen();expect(end.concentration).toBeFalsy();
    await expect(btn(/^Концентрация.*Сглаз/)).toHaveCount(0);
    return {moved:capture(moved),short:capture(short),after:capture(end)};
  });

  await scenario("warlock-05",{...ren,...mark,pactUsed:2},async({tab,tap,btn,dialog:d,shot,saved,reopen,close,page})=>{
    await tab("Магия");await tap(/^Ритуалы$/);await tap(/^Сигнал тревоги/);await tap(/^Ритуал/,d);
    await expect(d).toContainText("Прервёт концентрацию");await expect(d).toContainText("11 мин");
    await shot("preview",d);
    await tap(/^Начать ритуал/,d);
    const begun=await saved();expect(begun.concentration).toBe("alarm");
    expect(begun.pendingSpell.stage).toBe("casting");
    await expect(btn(/^Завершить ритуал/)).toBeDisabled();
    await page.getByLabel(/Сохранялась концентрация/).check();
    await tap(/^Завершить ритуал/);
    const end=await saved();expect(end.pactUsed).toBe(2);expect(end.vitals.elapsed).toBe(4260);
    expect(end.concentration).toBeFalsy();expect(end.pendingSpell).toBeFalsy();await shot("done");
    await tab("Вещи");await tap(/^Книга теней/);await tap(/^Отметить потерю/,d);await shot("lost",d);
    await close();await reopen();
    for(const spell of [/^Волшебная рука/,/^Свет /,/^Указание/]) {
      await tap(spell);await expect(d).toContainText(/Книги теней нет при вас/);await shot("blocked-"+spell.source.length,d);await close();
    }
    await tab("Вещи");await tap(/^Книга теней/);await tap(/^Провести церемонию замены/,d);
    await expect(d).toContainText("Прошёл один час");await shot("returned",d);
    const again=await reopen();expect(again.profiles.powers?.bookLost).toBeFalsy();
    expect(again.spells).toHaveLength(ren.spells.length);
    await tap(/^Волшебная рука/);await expect(btn(/^Наложить/,d)).toBeEnabled();
    return {begun:capture(begun),end:capture(end),restored:capture(again),known:again.spells.length};
  });

  const six="act:mystic-arcanum-6th-level",seven="act:mystic-arcanum-7th-level";
  await scenario("warlock-06",{...ren,pactUsed:1,classes:[career("warlock",13,"fiend")],
    choices:{...ren.choices,"mystic-arcanum-6th-level":["circle-of-death"],"mystic-arcanum-7th-level":["finger-of-death"]}},
    async({page,tab,tap,dialog:d,shot,saved,reopen,rest,close})=>{
      await tab("Бой");await tap(/^Круг смерти/);
      await d.getByRole("checkbox").first().check();
      await expect(d).toContainText("8к6");await shot("cost",d);
      await tap(/^Наложить/,d);await tap(/^Готово/,d);
      const now=await reopen();expect([now.pactUsed,used(now,six),used(now,seven)]).toEqual([1,1,0]);
      const short=await rest();expect([short.pactUsed,used(short,six),used(short,seven)]).toEqual([0,1,0]);
      await blockedSpell({page,dialog:d,close,saved},"Круг смерти","Использования закончились до отдыха",true);
      await shot("blocked",d);
      await close();const long=await rest("long","long");expect(used(long,six)).toBe(0);
      return {now:capture(now),short:capture(short),long:capture(long)};
    });

  await scenario("warlock-19",{...ren,classes:[career("warlock",5,"fiend"),career("bard",5,"lore")],
    choices:{...ren.choices,"eldritch-invocations":[agony,secrets,mire]},spells:[...ren.spells,...bard.spells],pactUsed:2},
    async({tab,tap,btn,dialog:d,shot,close,saved,reopen,rest})=>{
      await tab("Бой");await tap(/^Трясина разума/);
      await expect(d).toContainText("Нет ячейки договора");await shot("blocked",d);
      await expect(btn(/^Наложить/,d)).toHaveCount(0);
      await close();const before=await saved();
      expect(before.slotsUsed[2]).toBe(0);expect(used(before,"act:"+mire)).toBe(0);
      const short=await rest();expect(short.pactUsed).toBe(0);
      await tap(/^Трясина разума/);await expect(d).toContainText("Договор III");
      await shot("enabled",d);await tap(/^Наложить/,d);
      const c=await reopen();expect(c.slotsUsed[2]).toBe(0);expect(c.pactUsed).toBe(1);
      expect(used(c,"act:"+mire)).toBe(1);expect(c.concentration).toBe("slow");await shot("paid");
      return {before:capture(before),after:capture(c)};
    });
}finally{await finish();}
