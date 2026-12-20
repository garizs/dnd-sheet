import { strict as assert } from "node:assert";
import { suite } from "./martial-ui.mjs";
import { leo } from "./profiles.mjs";

const monk=(subclassId,level,other={})=>({...leo, base:{...leo.base,dex:15},asi:{},used:{},
  classes:[{classId:"monk",subclassId,level,hpRolls:[]}],hp:{current:12,temp:0,maxOverride:null},...other});
const ready = {action:"Атака",attacks:1,once:{"attack:attempt":1,"attack:monk":1}};
const begin = async (ctx,id,level,other={})=>{
  await ctx.seed(monk(id,level,other));
  await ctx.nav("Бой");
  await ctx.page.locator('[data-art="badge:'+id+'"] img').first().waitFor();
  await ctx.shot("opening");
};
const row = (ctx,id) => ctx.action(id).locator(".game-row-main").first();
const reload = async ctx=>{
  const before=await ctx.hero();
  await ctx.page.reload();
  await ctx.nav("Бой");
  const after = await ctx.hero();
  assert.deepEqual(after.used,before.used);
  assert.deepEqual(after.turn?.bonus,before.turn?.bonus);
  await ctx.shot("reopened");
  ctx.note("Повторное открытие сохраняет оплату",{before:before.used,after:after.used,turn:after.turn,vitals:after.vitals,history:after.resourceHistory});
};
const mercy=async (ctx,level)=>{
  const {tap,hero,face,dialog,shot,note} = ctx;
  const high = level===11;
  await begin(ctx,"mercy",level,{turn:{...ready,attacks:high?2:1},used:{ki:high?10:1}});
  const flurry=row(ctx,"flurry-of-blows");
  await flurry.tap();
  await tap("Исцелить",dialog);
  await shot("choice");
  assert.equal((await hero()).used.ki,high?10:1);
  await face(high?4:3,high?8:4);
  await dialog.locator("footer button").tap();
  await shot("healed");
  assert.equal((await hero()).hp.current,high?19:18);
  assert.equal((await hero()).used.ki,high?11:2);
  await tap("Готово",dialog);
  await flurry.tap();
  if(high){
    await tap("Исцелить",dialog);
    await face(6,8);
    await dialog.locator("footer button").tap();
    assert.equal((await hero()).hp.current,28);
    assert.equal((await hero()).used.ki,11);
  } else assert(await dialog.getByRole("button",{name:"Исцелить",exact:true}).isDisabled());
  await shot("second");
  await ctx.close();
  const c=await hero();
  note("Подмена до броска, остаток серии и исцеление", {hp:c.hp,turn:c.turn,used:c.used,history:c.resourceHistory});
  await reload(ctx);
};
await suite({
  "monk-11":async ctx=>{
    const {page,dialog,tap,shot,hero,note,close} = ctx;
    await begin(ctx,"shadow",3);
    const shadow=row(ctx,"shadow-shadow-arts");
    await shadow.tap();
    await shot("options");
    await dialog.locator('[data-art="spell:darkness"]').tap();
    await shot("cast");
    await dialog.locator("footer .primary").first().tap();
    await shot("concentration");
    assert.equal((await hero()).used.ki,2);
    assert.equal((await hero()).concentration,"darkness");
    await tap(/Завершить ход/);
    await tap(/Следующий ход/);
    await shadow.tap();
    await shot("one-left");
    assert.equal(await dialog.locator('.game-row:has([data-art="spell:darkness"])').getAttribute("data-muted"),"true");
    assert(!await dialog.locator('.game-row:has([data-art="spell:minor-illusion"])').getAttribute("data-muted"));
    note("Тьма за 2 ци и отдельный бесплатный заговор", (await hero()).used);
    await close();
    await reload(ctx);
  },
  "monk-12":async ctx=>{
    const {dialog,tap,shot,hero,note,face} = ctx;
    const key="discipline-sweeping-cinder-strike";
    for (const n of [2,3]){
      await begin(ctx,"four-elements",5,{choices:{"four-elements-disciplines":[key,"discipline-elemental-attunement"]}});
      await row(ctx,key).tap();
      await shot("options-"+n);
      const opts=dialog.locator(".aa-line button");
      assert.equal(await opts.count(),2);
      await opts.nth(n-2).tap();
      await dialog.locator('[data-art="spell:burning-hands"]').tap();
      await shot("preview-"+n);
      await face(4,6);
      await dialog.locator("footer .primary").first().tap();
      await shot("result-"+n);
      assert.equal((await hero()).used.ki,n);
      const result=await dialog.innerText();
      assert(result.includes("14"));
      assert.equal(Number(await dialog.locator(".total").first().innerText()),4*(n+1));
      note("Огненные ладони за "+n+" ци",{result,used:(await hero()).used});
    }
    await reload(ctx);
  },
  "monk-13":async ctx=>{
    const {tap,hero,dialog,shot,note,close}=ctx;
    await begin(ctx,"long-death",3,{hp:{current:12,temp:4,maxOverride:null}});
    const touch=row(ctx,"long-death-touch-of-death");
    await touch.tap();
    await dialog.getByRole("checkbox").check();
    await dialog.getByLabel(/Расстояние/).fill("10");
    assert(await dialog.getByRole("button",{name:/Заменить/}).isDisabled());
    await shot("too-far");
    await tap("Сохранить 4",dialog);
    assert.equal((await hero()).hp.temp,4);
    await touch.tap();
    await dialog.getByRole("checkbox").check();
    await dialog.getByLabel(/Расстояние/).fill("5");
    await tap("Заменить на 6",dialog);
    assert.equal((await hero()).hp.temp,6);
    note("На 10 фт отказ, на 5 фт замена 4 → 6, суммирования нет.",(await hero()).hp);
    await reload(ctx);
  },
  "monk-14":async ctx=>{
    const {tap,hero,dialog,shot,note,face,close}=ctx;
    await begin(ctx,"astral-self",3);
    await row(ctx,"astral-self-arms-of-the-astral-self").tap();
    await dialog.locator("input").fill("А и Б");
    await shot("targets");
    await face(3,4);
    await tap(/Призвать руки/,dialog);
    await shot("result");
    const c=await hero();
    assert.equal(c.used.ki,1);
    assert.equal(c.vitals.features.find(x=>x.id==="astral-self-arms-of-the-astral-self").remaining,600);
    assert.match(await dialog.innerText(),/13/);
    note("Сл ЛОВ 13, при провале 2к4, потрачена одна ци", {result:await dialog.innerText(),effects:c.vitals.features});
    await close();
    await reload(ctx);
    await tap("Состояния");
    await tap("Недееспособный",dialog);
    await shot("incapacitated");
    await close();
    assert(!(await hero()).vitals?.features?.some(f=>f.id==="astral-self-arms-of-the-astral-self"));
    await shot("ended");
    note("Недееспособность сняла руки до истечения десяти минут.",{vitals:(await hero()).vitals});
  },
  "monk-15":ctx=>mercy(ctx,3),
  "monk-16":async ctx=>{
    const {tap,hero,dialog,page,shot,note,face,nav}=ctx;
    await begin(ctx,"kensei",3);
    await face(3,20);
    await page.locator('[data-attack="unarmed"] .game-row-main').tap();
    await tap("Промах",dialog);
    await row(ctx,"agile-parry").tap();
    await shot("weapon");
    await tap(/КД/,dialog);
    await shot("parry");
    assert((await hero()).turn.once["agile-parry"]);
    await nav("Лист");
    await shot("ac");
    assert.match(await page.locator(".content").innerText(),/КД\s*19|19\s*КД/);
    await nav("Вещи");
    await page.locator('[data-gear-uid=psy] input[type=checkbox]').first().uncheck();
    await nav("Лист");
    await shot("no-weapon");
    assert.match(await page.locator(".content").innerText(),/КД\s*17|17\s*КД/);
    note("Ловкое парирование даже при промахе, КД 17 → 19 → 17 после снятия оружия.",(await hero()).turn);
    await reload(ctx);
    await begin(ctx,"kensei",3,{choices:{"kensei-melee":["psy"]}});
    await face(8,20);
    await page.locator('[data-attack="psy"] .game-row-main').tap();
    await tap("Промах",dialog);
    await shot("weapon-attempt");
    await row(ctx,"martial-arts").tap();
    await shot("bonus-unarmed");
    await tap("Промах",dialog);
    const c=await hero();
    assert(c.turn.action && c.turn.bonus);
    assert.equal(c.turn.once["attack:weapon"],1);
    assert(!c.turn.once["attack:unarmed"]);
    assert(!c.turn.once["agile-parry"]);
    assert.equal(await row(ctx,"agile-parry").count(),0);
    await shot("no-parry");
    await nav("Лист");await shot("ac-unchanged");
    const sheetText=await page.locator(".content").innerText();
    assert.match(sheetText,/КД\s*17|17\s*КД/);
    note("Кинжал в действии Атака, кулак только за ▲. Парирование не предлагается, КД по-прежнему 17.",
      {turn:c.turn,classes:c.classes,choices:c.choices,sheetText,history:await page.evaluate(()=>JSON.parse(localStorage.getItem("dnd-sheet-v1")).state.history)});
  },
  "monk-17":async ctx=>{
    const {tap,hero,dialog,shot,note,page}=ctx;
    await begin(ctx,"drunken-master",3,{turn:ready});
    const flurry=row(ctx,"flurry-of-blows");
    for(const i of [1,2]){
      await flurry.tap();
      await tap("Промах",dialog);
      await shot("miss-"+i);
    }
    assert.equal((await hero()).used.ki,1);
    const speed=page.locator('.content [data-score="passive"]',{hasText:"Скорость, фт"});
    assert.match(await page.locator(".content").innerText(),/Техника пьяницы\s+До конца хода\s+Отход · \+10 фт/);
    assert.equal(await speed.locator("b").innerText(),"50");
    await speed.scrollIntoViewIfNeeded();await shot("speed-50");
    const before=await hero();
    await tap(/Завершить ход/);
    await shot("other-turn");
    assert.equal(await speed.locator("b").innerText(),"40");
    assert.doesNotMatch(await page.locator(".content").innerText(),/Отход · \+10 фт/);
    await speed.scrollIntoViewIfNeeded();await shot("speed-40");
    note("После двух промахов скорость 50 фт и Отход. После окончания хода 40 фт.", {before:before.vitals,after:(await hero()).vitals});
    await reload(ctx);
  },
  "monk-18":async ctx=>{
    const {tap,hero,dialog,shot,note,page,face}=ctx;
    await begin(ctx,"sun-soul",5,{used:{ki:2}});
    const key="sun-soul-radiant-sun-bolt";
    const pair=ctx.action(key);
    assert.equal(await pair.locator(".game-row").getAttribute("data-muted"),"true");
    const history=()=>page.evaluate(()=>JSON.parse(localStorage.getItem("dnd-sheet-v1")).state.history);
    const before=await hero();
    await face(11,20);
    await page.locator('[data-attack="psy"] .game-row-main').tap();
    await tap("Промах",dialog);
    await tap(/Пропустить 2/);
    assert.equal((await hero()).turn.attacks,2);
    assert.equal(await pair.locator(".game-row").getAttribute("data-muted"),"true");
    await pair.locator(".game-row-main").tap();
    await shot("without-ray");
    assert.match(await dialog.innerText(),/Сначала используйте Луч сияющего солнца/);
    await ctx.close();
    const blocked=await hero();
    assert(!blocked.turn.bonus && !blocked.turn.pool);
    assert.equal(blocked.used.ki,2);
    assert.equal((await history()).length,1);
    note("Без луча в действии Атака бонусная пара закрыта. Тап открыл объяснение без траты.",
      {turn:blocked.turn,used:blocked.used,history:await history()});
    await tap(/Завершить ход/);await tap(/Следующий ход/);
    const line=page.locator('[data-attack="sun-soul-radiant-sun-bolt"]');
    assert.match(await line.innerText(),/30 фт/);
    await page.locator('[data-attack="sun-soul-radiant-sun-bolt"] .game-row-main').tap();
    await shot("sun");
    assert(!((await dialog.innerText()).includes("Ошеломляющий")));
    assert.equal(await dialog.locator(".result-sum .total").innerText(),"17");
    await face(4,6);
    await dialog.locator("button.hit").tap();
    await shot("radiant");
    const damage=(await history())[0];
    assert.equal(damage.damageType,"radiant");
    assert.equal(damage.total,7);
    assert.deepEqual(damage.faces.map(({d,v})=>[d,v]),[[6,4]]);
    assert.equal(damage.parts.at(-1).value,3);
    await ctx.close();await face(11,20);
    await tap(/Пропустить 2/);
    for(const n of [1,2]){
      await pair.locator(".game-row-main").tap();
      await shot("bonus-"+n);
      assert.equal(await dialog.locator(".total").innerText(),"17");
      await tap("Промах",dialog);
    }
    assert.equal((await hero()).used.ki,3);
    assert(!(await hero()).turn.pool);
    assert.equal((await history()).filter(r=>r.label.startsWith("Атака: Луч сияющего солнца")).length,3);
    assert.deepEqual((await hero()).slotsUsed,before.slotsUsed);
    note("Первый луч 11 + 6 = 17, излучение 1к6 + 3 = 7. Ещё два отдельных к20, ци 3/5 → 2/5, ячейки без изменений.",
      {turn:(await hero()).turn,used:(await hero()).used,history:await history(),slots:(await hero()).slotsUsed});
    await reload(ctx);
  },
  "monk-19":ctx=>mercy(ctx,11),
  "monk-20":async ctx=>{
    const {hero,tap,dialog,shot,note}=ctx;
    for(const sequence of [["А","А"],["А","Б","В","Г","Д"]]){
      await begin(ctx,"drunken-master",17,{turn:{...ready,attacks:2},used:{ki:16}});
      for (const target of sequence){
        await row(ctx,"flurry-of-blows").tap();
        await dialog.locator("input").fill(target);
        await dialog.locator("footer button").tap();
        await shot("strike-"+sequence.length+"-"+target);
        await tap("Промах",dialog);
      }
      const c=await hero();
      assert.equal(c.used.ki,17);
      assert(!c.turn.pool);
      assert.equal(c.turn.once["flurry-total"],sequence.length);
      note("Удары по целям "+sequence.join(", "),{turn:c.turn,used:c.used});
    }
    await reload(ctx);
  },
});
