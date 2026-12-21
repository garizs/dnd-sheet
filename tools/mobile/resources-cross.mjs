import { scenario, career, expect, finish, faces, blockedSpell } from "./resources-mobile.mjs";
import { leo,mira,bard,thea } from "./profiles.mjs";
import { item } from "./equipment-guide.mjs";

const B="bardic-inspiration";
const insp=c=>c.used[B]??0;
const slot=(...levels)=>[...levels,...Array(9-levels.length).fill(0)];
const report=c=>({resources:c.used,pactUsed:c.pactUsed,slot:c.slotsUsed,turn:c.turn,prices:c.resourceHistory,ally:c.resourceEffects?.ally});
const lyra={...bard,name:"Тея",spells:[...bard.spells,{id:"hypnotic-pattern",classId:"bard",prepared:true}]};
const active={...lyra,concentration:"hypnotic-pattern",concentrationSlot:3};
const recipient={...leo,asi:{},inspiration:true};
const price="gear:charges:";
const wand=uid=>item(null,"wand-of-magic-missiles",1,{uid,equipped:true});
const magician={...mira,slotsUsed:slot(),concentration:null,inventory:[wand("first"),wand("second")],
  used:{[price+"first"]:4,[price+"second"]:3}};
async function accept(d,tap) {
  await tap(/^Наложить/,d);await tap(/^Готово/,d);
}

try {
  await scenario("RES-05-channel",{...leo,name:"Ада",classes:[career("cleric",6,"war"),career("paladin",3,"devotion")],
    base:{str:15,dex:9,con:13,int:7,wis:13,cha:15},asi:{},used:{},inventory:[],skills:[]},
    async({page,tab,tap,dialog:d,shot,next,saved,reopen,rest})=>{
      const entry = key=>page.locator('[data-act="channel-divinity-'+key+'"] .game-row').first();
      const channel=c=>2-(c.used["channel-divinity"]??0);
      await tab("Бой");
      const first=await saved();
      await entry("turn-undead").locator(".game-row-main").tap();await shot("cleric",d);
      await tap(/^Применить за 1 канал/,d);
      const second=await saved();
      await next();await entry("turn-the-unholy").locator(".game-row-main").tap();await shot("paladin",d);
      await tap(/^Применить$/,d);await next();
      for(const key of ["turn-undead","turn-the-unholy"])await expect(entry(key)).toHaveAttribute("data-muted","true");
      const third=await reopen();await shot("empty");
      expect(third.slotsUsed).toEqual(first.slotsUsed);expect(third.used["lay-on-hands"]??0).toBe(0);
      const short=await rest("short","short");
      expect([first,second,third,short].map(channel)).toEqual([2,1,0,2]);
      return {first:report(first),second:report(second),third:report(third),short:report(short)};
    });

  for (const level of [10,20]) await scenario("RES-07-"+level,{...mira,name:"Веда",classes:[career("druid",level,"moon")],
    concentration:null,used:{"wild-shape":1},spells:[],inventory:[],slotsUsed:slot()},async({page,tab,dialog:d,shot,btn,tap,saved,reopen,rest})=>{
    await tab("Бой");
    const activate=()=>page.locator('[data-act="moon-combat-wild-shape"] .game-row-main').first().tap();
    const choose=async()=>{await activate();await page.locator('[data-shape="air-elemental"]').tap();};
    const commit=btn(level===10 ? /^Принять облик · ▲ · 2/ : /^Принять облик · ▲ · Без ограничений/,d);
    if(level===10) {
      await choose();await expect(commit).toBeDisabled();await shot("one",d);
      await tap(/^Закрыть/,d);
      await expect(page.locator('[data-shape="dire-wolf"]')).toContainText("1");await shot("compare",d);
      await tap(/^Закрыть/,d);
      expect((await saved()).used["wild-shape"]).toBe(1);
      await rest();
    } else {
      await expect(page.locator('.res-bar[data-resource="wild-shape"]').first()).toContainText(/ез ограничений/);
    }
    await choose();await expect(commit).toBeEnabled();await shot("cost",d);
    await commit.tap();
    const c=await reopen();expect(c.vitals.form.id).toBe("air-elemental");
    expect(c.turn.bonus).toBeTruthy();
    if(level===10)expect(c.used["wild-shape"]).toBe(2);
    else expect((c.used["wild-shape"]??0)).toBeLessThanOrEqual(1);
    expect(c.used["wild-shape"]??0).toBeGreaterThanOrEqual(0);
    await shot("paid");
    return {form:c.vitals.form.id,costs:report(c)};
  });

  const psi="soulknife-psionic-dice";
  await scenario("RES-13",{...leo,classes:[career("rogue",5,"soulknife")],skills:["stealth"],used:{[psi]:2}},
    async({page,tab,dialog:d,btn,tap,bar,shot,saved,reopen,rest,close})=>{
      await tab("Лист");
      const totals=[];
      for (const points of [2,3]) {
        await faces(page,[20,7]);
        await page.getByText("Скрытность",{exact:true}).first().tap();
        await d.locator(".aa-follow .game-row-main").first().tap();
        await faces(page,[8,points]);
        await tap(/^Проверка провалена/,d);
        await expect(d).toContainText("12 + "+points+" = "+(12+points));
        await shot("check-"+points,d);
        expect((await saved()).used[psi]).toBe(2);
        await tap(points===2?/^Нет ·/:/^Да ·/,d);
        await expect(d.locator(".result-sum .total")).toHaveText(String(12+points));
        totals.push({face:7,extra:points,left:6-(await saved()).used[psi]});
        await shot("outcome-"+points,d);await close();
      }
      expect(totals.map(t=>t.left)).toEqual([4,3]);
      await tab("Бой");const short=await rest();
      expect(short.used[psi]).toBe(3);await tab("Умения");
      await bar(psi).tap();await shot("short",d);
      await tap(/Вернуть одну кость/,d);await expect(btn(/Вернуть одну кость/,d)).toBeDisabled();
      await shot("recovered",d);
      const after=await reopen("Умения");expect(after.used[psi]).toBe(2);expect(after.turn.bonus).toBeTruthy();
      return {totals,short:report(short),after:report(after)};
    });

  for(const [id,unfailing,n,face] of [["bard-02",false,12,4],["bard-15-eloquence",true,7,3],["bard-15-lore",false,7,3]]) {
    await scenario(id,recipient,async({page,tab,dialog:d,shot,btn,tap,submit,saved,reopen})=>{
      await tab("Бой");
      await tap(/^к20 обычно/);
      await d.getByRole("checkbox",{name:"Физические кости"}).check();
      await d.getByText("Получить кость союзника").tap();
      await d.getByLabel("Кто вдохновил").fill("Тея");
      if(unfailing)await d.getByLabel(/Коллегия красноречия/).check();
      await tap(/^Получить к8/,d);
      await shot("received",d);await tap(/^Готово/,d);
      const gift=(await saved()).resourceEffects.ally;
      await tap(/^Атака Психический кинжал/);await submit(n);
      await expect(d.getByRole("status").first()).toContainText("Итог "+(n+5));
      const add=btn(/^Вдохновение · Тея/,d);
      await expect(add).toHaveAttribute("aria-expanded","false");
      if(id==="bard-02") {
        await add.scrollIntoViewIfNeeded();
        const box=await add.boundingBox();
        const touch=await page.context().newCDPSession(page);
        await touch.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2}]});
        await page.waitForTimeout(600);
        await touch.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
        await expect(d).toContainText("после к20");
        await shot("hold",d);await tap(/^Закрыть/,d);
        expect((await saved()).resourceEffects.ally).toEqual(gift);
      }
      await add.tap();
      await expect(add).toHaveAttribute("aria-expanded","true");
      await d.getByLabel("Если бросили сами, укажите грань").fill(String(face));
      await shot("before",d);await tap(/^Добавить грань/,d);
      await expect(d.getByRole("status").first()).toContainText("Итог "+(n+5+face));
      await shot("after",d);
      if (unfailing) { await tap(/^Провал · сохранить кость/,d);await shot("kept",d); }
      await expect(add).toHaveCount(0);
      await tap(/^Промах/,d);
      const c=await reopen();
      expect(c.resourceEffects?.ally).toEqual(unfailing?gift:undefined);
      expect(c.inspiration).toBe(true);
      return {initial:gift,before:n+5,after:n+5+face,kept:unfailing,paid:report(c)};
    });
  }
  await scenario("bard-02-expired",{...recipient,resourceEffects:{ally:{source:"Тея",die:8,expires:600}}},
    async({tab,time,tap,btn,shot,dialog:d,saved})=>{
      await tab("Бой");const expired=await time(10);
      expect(expired.vitals.elapsed).toBe(600);
      await tap(/^Атака Психический кинжал/);
      await expect(btn(/^Промах/,d)).toBeEnabled();
      await expect(btn(/^Вдохновение · Тея/,d)).toHaveCount(0);
      await shot("expired",d);
      expect((await saved()).inspiration).toBe(true);
      return {elapsed:expired.vitals.elapsed,giftAvailable:false};
    });

  await scenario("bard-03",active,async({tab,tap,btn,dialog:d,shot,reopen,saved})=>{
    await tab("Бой");await tap(/^Лечащее слово/);
    await tap(/^Обычная II /,d);await expect(d).toContainText("2к4 + 4");await shot("heal",d);
    await accept(d,tap);const after=await saved();expect(after.slotsUsed[1]).toBe(1);
    await tap(/^Вдохновить/);await expect(d).toContainText(/бонусн/i);
    await shot("busy",d);await tap(/^Закрыть/,d);
    await tap(/^Злая насмешка/);await expect(d).toContainText("2к4");await shot("mock",d);
    await accept(d,tap);
    const c=await reopen();expect(c.concentration).toBe("hypnotic-pattern");
    expect(insp(c)).toBe(3);
    return {heal:report(after),mockery:report(c),focus:c.concentration};
  });
  await scenario("bard-03-reverse",lyra,async({page,tab,tap,dialog:d,close,shot,saved})=>{
    await tab("Бой");await tap(/^Гипнотический узор/);await tap(/^Наложить/,d);
    await blockedSpell({page,dialog:d,close,saved},"Лечащее слово","В этом ходу уже было заклинание, отличное от заговора за 1 действие");
    await shot("blocked",d);
    const c=await saved();expect(c.slotsUsed[2]).toBe(1);
    expect(c.slotsUsed[0]).toBe(0);expect(c.concentration).toBe("hypnotic-pattern");
    return report(c);
  });

  await scenario("bard-04",{...lyra,hp:{...lyra.hp,current:19},slotsUsed:slot(0,2)},
    async({page,tab,tap,dialog:d,shot,saved,reopen,close})=>{
      await tab("Бой");
      const choose = async()=>{
        await tap(/^Отдых$/);await d.locator(".rest-healing summary").tap();
        await d.locator(".rest-die").first().tap();await d.getByLabel("Песнь отдыха").selectOption("6");
      };
      await choose();await shot("preview",d);await close();
      expect((await saved()).hp.current).toBe(19);expect(insp(await saved())).toBe(3);
      await choose();await faces(page,[8,3],[6,4]);await tap(/^Завершить отдых и потратить/,d);
      await expect(d).toContainText("Песнь отдыха к6 · 4");
      await tap(/^Готово/,d);
      await faces(page,[8,3]);await tap(/^Ещё кость/,d);
      await tap(/^Готово/,d);await shot("result",d);
      const c=await reopen();expect(c.hp.current).toBe(33);expect(insp(c)).toBe(0);
      expect(c.slotsUsed[1]).toBe(2);
      return {hp:c.hp,dice:c.hitDiceUsed,costs:report(c)};
    });
  await scenario("bard-04-early",{...lyra,classes:[career("bard",4,"lore")],hp:{...lyra.hp,current:19}},
    async({tab,rest})=>{
      await tab("Бой");const short=await rest("short","short"),long=await rest("long","long");
      expect(short.hp.current).toBe(19);expect(insp(short)).toBe(3);expect(insp(long)).toBe(0);
      return {short:report(short),long:report(long),hpBeforeLong:short.hp.current};
    });

  await scenario("bard-07",thea,async({tab,tap,dialog:d,shot,saved,reopen,rest})=>{
    await tab("Бой");await tap(/^Лечащее слово/);await tap(/^Договор II /,d);
    await expect(d).toContainText("2к4 + 4");await shot("pact",d);
    await accept(d,tap);
    const a=await saved();expect(a.pactUsed).toBe(1);expect(a.slotsUsed[1]).toBe(0);
    await tap(/^Завершить ход/);await tap(/^Адское возмездие/);await tap(/^Обычная III /,d);
    await expect(d).toContainText("4к10");await expect(d).toContainText("60");await shot("reaction",d);
    await accept(d,tap);
    const b=await reopen();expect(b.pactUsed).toBe(1);expect(b.slotsUsed[2]).toBe(1);
    expect(b.turn.reaction).toContain("Адское возмездие");
    await shot("spent");
    const short=await rest("short","short"),long=await rest("long","long");
    expect([short.pactUsed,short.slotsUsed[2],insp(short)]).toEqual([0,1,0]);
    expect([long.pactUsed,long.slotsUsed[2]]).toEqual([0,0]);
    return {a:report(a),b:report(b),short:report(short),long:report(long)};
  });

  for(const [level,start] of [[20,5],[20,4],[19,5]])await scenario("bard-17-"+level+"-"+start,{
    ...lyra,classes:[career("bard",level,"lore")],used:{[B]:start},base:{...lyra.base,cha:19}},
    async({tab,tap,dialog:d,btn,bar,shot,saved,reopen})=>{
      await tab("Бой");await expect(bar(B)).toHaveAccessibleName(new RegExp("к12.*"+(5-start)+" из 5"));
      await shot("before");await tap(/^Инициатива/);await tap(/^Готово/,d);
      await bar(B).tap();await shot("after",d);await tap(/^Закрыть/,d);
      const c=await reopen();expect(insp(c)).toBe(level===20?4:start);
      expect(c.resourceHistory?.length??0).toBe(level===20 && start===5?1:0);
      return report(c);
    });

  await scenario("RES-16",magician,async({page,tab,tap,dialog:d,shot,saved,reopen,rest})=>{
    const open=uid=>page.locator('[data-gear-uid="'+uid+'"] .game-row-main').tap();
    const left=c=>["first","second"].map(id=>7-(c.used[price+id]??0));
    await tab("Вещи");await shot("before");await open("first");
    await d.locator(".gear-use button").first().tap();await d.locator("select").selectOption("1");
    await tap(/^Выпустить снаряды/,d);await page.waitForTimeout(850);
    const spent=await saved();expect(left(spent)).toEqual([2,4]);await shot("spent",d);
    await reopen();const short=await rest();expect(left(short)).toEqual([2,4]);
    const restored=await reopen("Вещи");expect(left(restored)).toEqual([2,4]);await shot("reopened");
    for(const [id,value] of [["first",2],["second",6]]) {
      await open(id);await d.locator(".gear-use button").last().tap();
      await faces(page,[6,value]);await tap(/^Подтвердить рассвет/,d);await page.waitForTimeout(820);
      await shot("dawn-"+id,d);await reopen("Вещи");
    }
    const final=await saved();expect(left(final)).toEqual([5,7]);
    await tab("Умения");await tap(/^История расходов/);await shot("history");
    expect(final.resourceHistory.flatMap(e=>e.changes).find(e=>e.id===price+"first"&&e.from===3)?.to).toBe(2);
    const wands=final.resourceHistory.flatMap(e=>e.changes).filter(e=>e.id.startsWith(price));
    expect(wands).toHaveLength(3);
    expect(wands.every(e=>e.art==="item:wand-of-magic-missiles")).toBe(true);
    await expect(page.locator('.res-change[data-resource="gear:charges:first"] [data-art="item:wand-of-magic-missiles"] img').first()).toBeVisible();
    return {spent:left(spent),short:left(short),afterReload:left(restored),final:left(final),events:final.resourceHistory};
  });
}finally{await finish();}
