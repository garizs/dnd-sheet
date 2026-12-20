import { career, scenario, expect, finish } from "./resources-mobile.mjs";
import { bard,warlock } from "./profiles.mjs";
const learned=(classId,ids)=>ids.map(id=>({id,classId,prepared:true}));
const song=["mage-hand","vicious-mockery","light","sleep","healing-word","thunderwave","charm-person","bane","dissonant-whispers","shatter","invisibility"];
const singer=n=>({...bard,name:"Тея",classes:[career("bard",n,"lore")],hp:{...bard.hp,current:n*7+3},
  spells:learned("bard",song.slice(0,n+6))});
const spellList=["eldritch-blast","minor-illusion","prestidigitation","hex","hellish-rebuke","armor-of-agathys",
  "misty-step","scorching-ray","fireball","hunger-of-hadar","banishment","dimension-door"];
const invocations="eldritch-invocations",prefix="eldritch-invocation-",mire=prefix+"mire-the-mind",secrets=prefix+"book-of-ancient-secrets";
const character=n=>({...warlock,name:"Рен",classes:[career("warlock",n,"fiend")],hp:{...warlock.hp,current:n*7+3},
  choices:{"pact-boon":["pact-of-the-tome"],"pact-of-the-tome":["light","guidance","mage-hand"],
    [invocations]:[prefix+"agonizing-blast",secrets,mire,prefix+"repelling-blast"].slice(0,n===4?2:4),[secrets]:["alarm","identify"]},
  spells:learned("warlock",spellList.slice(0,n===4?8:12))});
const summary=c=>({classes:c.classes.map(x=>[x.classId,x.level]),choices:c.choices,
  spells:c.spells.map(s=>[s.classId,s.id]),used:c.used,pactUsed:c.pactUsed,focus:c.concentration,prices:c.resourceHistory});
const selectSpell=async({dialog:d},name)=>{
  await d.getByLabel("Поиск заклинаний").fill(name);
  await d.getByRole("button",{name:"Выбрать: "+name,exact:true}).tap();
};
const chooseGrant=async({dialog:d},name)=>{
  await d.locator('.granted-spells input[type=search]').first().fill(name);
  await d.getByRole("button",{name:"Выбрать · "+name,exact:true}).tap();
};
const chooseInvocation=async({dialog:d},name)=>{
  const input=d.locator('[data-owner="eldritch-invocations"] input[type=search]').first();
  await input.fill(name);
  await d.getByRole("checkbox",{name,exact:true}).check();
};
const open=async({tap,btn,dialog:d})=>{
  if(await btn(/^Скрыть$/).isVisible())await tap(/^Скрыть$/);
  await tap(/^Меню$/);await tap(/Повысить уровень/,d);
};
const advance=async({tap,dialog:d,reopen})=>{
  await tap(/^Повысить уровень$/,d);
  return reopen("Бой");
};
const next=({tap,dialog:d})=>tap(/^Далее$/,d);
const review=({tap,dialog:d})=>tap(/^К итогам$/,d);
try{
  await scenario("bard-05-ten",{...singer(10),spells:learned("bard",[...song,"minor-illusion","hypnotic-pattern","silence","suggestion","polymorph"]),
    choices:{"additional-magical-secrets":["counterspell","fireball"],"magical-secrets-1":["eldritch-blast","wall-of-force"]}},
    async({tab,page,shot,saved})=>{
      await tab("Магия");await expect(page.locator("body")).toContainText("Известно 14/14");
      await expect(page.locator("body")).toContainText("2 дополнительные тайны");await shot("known");
      return summary(await saved());
    });
  await scenario("bard-05",singer(5),async(ctx)=>{
    const {tab,dialog:d,shot,saved,close,btn}=ctx;
    const prepare=async(prefix="")=>{
      await open(ctx);await next(ctx);
      const filter=d.locator('.granted-spells input[type=search]').first();
      await filter.fill("Переносящая дверь");
      await expect(btn(/Выбрать · Переносящая дверь/,d)).toHaveCount(0);
      await chooseGrant(ctx,"Контрзаклинание");await chooseGrant(ctx,"Огненный шар");
      await shot(prefix+"secrets",d);await next(ctx);
      await selectSpell(ctx,"Гипнотический узор");await review(ctx);
    };
    await prepare("draft-");await shot("summary",d);await close();
    const cancelled=await saved();expect(cancelled.classes[0].level).toBe(5);expect(cancelled.spells).toHaveLength(11);
    await prepare();const c=await advance(ctx);
    expect(c.classes[0].level).toBe(6);expect(c.spells).toHaveLength(12);
    expect(c.choices["additional-magical-secrets"]).toEqual(expect.arrayContaining(["fireball","counterspell"]));
    await expect(btn(/Ячейки.*III.*3.3/)).toBeVisible();
    await shot("slots");await tab("Магия");await shot("known");
    await expect(ctx.page.locator("body")).toContainText("Известно 9/9");
    await expect(ctx.page.locator("body")).toContainText("2 дополнительные тайны");
    return {cancelled:summary(cancelled),saved:summary(c)};
  });

  await scenario("bard-06",singer(4),async(ctx)=>{
    const {tab,tap,btn,dialog:d,shot,bar,saved,close,page}=ctx;
    await open(ctx);
    await d.getByLabel("Повысить уровень класса").selectOption("warlock");
    await d.getByLabel("Подкласс",{exact:true}).selectOption("fiend");
    await next(ctx);
    await d.getByLabel("Поиск заклинаний").fill("Усыпление");
    await expect(btn(/^Убрать: Усыпление/,d)).toHaveCount(0);
    for(const name of ["Мистический заряд","Фокусы","Сглаз","Адское возмездие"])await selectSpell(ctx,name);
    await review(ctx);await shot("patron",d);
    const multi=await advance(ctx);expect(multi.classes.map(x=>x.level)).toEqual([4,1]);
    expect(multi.spells.filter(s=>s.classId==="bard")).toEqual(singer(4).spells);
    await expect(bar("bardic-inspiration")).toHaveAccessibleName(/к6/);
    await expect(btn(/^Злая насмешка/)).toContainText("2к4");await shot("fifth-level");
    const prepare=async(prefix="")=>{
      await open(ctx);
      await d.getByLabel("Повысить уровень класса").selectOption("bard");
      await next(ctx);await selectSpell(ctx,"Гипнотический узор");
      const search=d.getByLabel("Поиск заклинаний");
      await search.fill("Усыпление");await tap(/^Убрать: Усыпление/,d);await selectSpell(ctx,"Невидимость");
      await search.fill("Порча");
      const second=btn(/^Убрать: Порча/,d);
      if(await second.isEnabled()) {await second.tap();await expect(d).toContainText("За уровень доступна одна замена");}
      await shot(prefix+"second-denied",d);await review(ctx);
    };
    await prepare("draft-");await shot("confirm",d);await close();expect((await saved()).spells).toEqual(multi.spells);
    await prepare();const after=await advance(ctx);
    expect(after.classes.map(x=>x.level)).toEqual([5,1]);
    const songs=after.spells.filter(s=>s.classId==="bard").map(s=>s.id);
    expect(songs).toHaveLength(11);
    expect(songs).toEqual(expect.arrayContaining(["hypnotic-pattern","invisibility","bane"]));expect(songs).not.toContain("sleep");
    expect(after.spells.filter(s=>s.classId==="warlock")).toEqual(multi.spells.filter(s=>s.classId==="warlock"));
    await expect(bar("bardic-inspiration")).toHaveAccessibleName(/к8/);await shot("class-fifth");
    return {multi:summary(multi),after:summary(after)};
  });

  await scenario("warlock-04",character(4),async(ctx)=>{
    const {tap,dialog:d,shot,rest,reopen}=ctx;
    await open(ctx);await next(ctx);
    const input=d.locator('[data-owner="eldritch-invocations"] input[type=search]').first();
    await input.fill("Жаждущий клинок");await expect(d.getByRole("checkbox",{name:"Жаждущий клинок",exact:true})).toBeDisabled();
    await shot("blocked",d);await chooseInvocation(ctx,"Трясина разума");await shot("invocations",d);
    await next(ctx);await selectSpell(ctx,"Огненный шар");await review(ctx);await shot("summary",d);
    const c=await advance(ctx);
    expect(c.classes[0].level).toBe(5);expect(c.spells).toHaveLength(9);expect(c.choices[invocations]).toHaveLength(3);
    await tap(/^Трясина разума/);await expect(d).toContainText("Замедление");await shot("choice",d);
    await tap(/^Наложить/,d);
    const used=await reopen();
    const id="act:"+mire;
    expect(used.used[id]).toBe(1);expect(used.pactUsed).toBe(1);expect(used.concentration).toBe("slow");await shot("both");
    const short=await rest("short","short"),long=await rest("long","long");
    expect([short.pactUsed,short.used[id]]).toEqual([0,1]);
    expect([long.pactUsed,long.used[id]??0]).toEqual([0,0]);
    return {after:summary(c),used:summary(used),short:summary(short),long:summary(long)};
  });

  await scenario("warlock-16",character(8),async(ctx)=>{
    const {tap,tab,btn,dialog:d,shot}=ctx;
    await tab("Бой");await expect(btn(/Договор IV 2.2/)).toBeVisible();await shot("before");
    await open(ctx);await expect(d).toContainText("IV × 2 → V × 2");await shot("ninth",d);await next(ctx);
    await chooseInvocation(ctx,"Дьявольский взгляд");await next(ctx);
    await selectSpell(ctx,"Вещий сон");await review(ctx);
    const nine=await advance(ctx);expect(nine.classes[0].level).toBe(9);
    await expect(btn(/Договор V 2.2/)).toBeVisible();await expect(btn(/Договор IV/)).toHaveCount(0);await shot("pact-v");
    await open(ctx);await next(ctx);
    if(await d.locator('[data-step=features]').count())await next(ctx);
    await selectSpell(ctx,"Леденящее прикосновение");await review(ctx);await shot("tenth",d);
    const ten=await advance(ctx);expect(ten.classes[0].level).toBe(10);
    await open(ctx);await next(ctx);
    await chooseGrant(ctx,"Круг смерти");await shot("arcanum",d);
    await next(ctx);await selectSpell(ctx,"Удержание чудовища");await review(ctx);await shot("eleventh",d);
    const eleven=await advance(ctx);expect(eleven.classes[0].level).toBe(11);
    await expect(btn(/Договор V 3.3/)).toBeVisible();await shot("pact-three");
    await tap(/^Сглаз/);await expect(d).toContainText("Договор V");await expect(d).not.toContainText("VI");await shot("hex",d);
    await tap(/^Закрыть/,d);await tap(/^Мистический заряд/);await expect(d).toContainText("3 ×");await shot("triple",d);
    return {nine:summary(nine),ten:summary(ten),eleven:summary(eleven)};
  });
}finally{await finish();}
