import { scenario, career, expect, finish, expectDamagePrompt } from "./resources-mobile.mjs";
import { warlock } from "./profiles.mjs";

const CURSE="hexblade-hexblades-curse",PRESENCE="archfey-fey-presence",TENTACLE="fathomless-tentacle-of-the-deeps";
const ENTROPIC="great-old-one-entropic-ward",DEFY="undying-defy-death",LIGHT="celestial-healing-light";
const MASTER="act:eldritch-master",ARC="act:mystic-arcanum-9th-level";
const agony="eldritch-invocation-agonizing-blast",repel="eldritch-invocation-repelling-blast";
const hero=(patron,n=5,changes={})=>({...warlock,name:"Рен",classes:[career("warlock",n,patron)],
  hp:{...warlock.hp,current:Math.min(n*7+3,38)},choices:{"eldritch-invocations":[agony,repel]},...changes});
const powers=c=>c.profiles?.powers;
const used=(c,id)=>c.used[id]??0;
const capture=c=>({pactUsed:c.pactUsed,turn:c.turn,used:c.used,hp:c.hp,powers:powers(c),
  elapsed:c.vitals?.elapsed,history:c.resourceHistory});
async function blast({tap,dialog:d},first="Огр",second="Тролль") {
  await tap(/^Мистический заряд/);
  await d.getByText(/Цели · 2/).first().tap();
  await d.getByLabel("Цель 1").fill(first);
  await d.getByLabel("Цель 2").fill(second);
  await tap(/^Наложить/,d);
}
async function claimVessel({tap,tab,dialog:d,shot,close}) {
  await tab("Вещи");await tap(/^Сосуд гения/);
  await d.getByLabel(/Вид гения/).selectOption("efreeti");
  await tap(/^Взять в руки/,d);await shot("vessel",d);await close();await tab("Бой");
}
const death=/^Спасбросок от смерти к20/;
async function saveForLife({btn,tap,submit},face) {
  if(!await btn(death).isVisible())await tap(/^Хиты /);
  await tap(death);await submit(face);
}
try{
  await scenario("warlock-08",hero("fiend",5,{hp:{...warlock.hp,temp:3}}),
    async ({page,tab,tap,btn,dialog:d,physical,submit,saved,shot,reopen,rest})=>{
      await tab("Бой");await physical();
      await tap(/^Атака Рапира/);await submit(15);
      await expect(btn(/^Благословение Темнейшего/,d)).toHaveCount(0);
      await tap(/^Попал/,d);await submit(7);
      await tap(/^Благословение Темнейшего/,d);
      const reward=btn(/^Временные хиты/,d);
      await expect(reward).toBeDisabled();
      expect((await saved()).hp.temp).toBe(3);
      await d.getByLabel(/От моего урона/).check();
      await shot("choice",d);
      await reward.tap();
      await expect(d).toContainText("Получено временных хитов · 9");
      await shot("blessing",d);
      const c=await reopen();
      expect(c.hp.temp).toBe(9);
      await shot("temp");
      expect((await rest()).hp.temp).toBe(9);
      expect((await rest("long")).hp.temp).toBe(0);
      return capture(c);
    });

  await scenario("warlock-09",hero("archfey"),async({tab,tap,dialog:d,saved,shot,next,reopen,rest})=>{
    await tab("Бой");await tap(/^Фейская внешность/);
    await expect(d.locator('[data-fact="save"][data-save-ability="МДР"][data-dc="15"]')).toContainText(/МДР.*15/);
    await d.getByLabel("Цель",{exact:true}).fill("Огр");
    await tap(/^Испуг/,d);await tap(/^Провал МДР/,d);
    await shot("cube",d);await tap(/^Применить/,d);
    await expect(d).toContainText("испуг");
    const paid=await reopen();expect(used(paid,PRESENCE)).toBe(1);
    expect(powers(paid).fey.fear).toBe(true);
    await next();
    expect(powers(await saved()).fey.throughOwnTurn).toBe(true);
    await tap(/^Завершить ход/);
    expect(powers(await saved()).fey).toBeFalsy();
    await tap(/^Следующий ход/);
    expect(used(await rest("short","recovered"),PRESENCE)).toBe(0);
    await tap(/^Фейская внешность/);await d.getByLabel("Цель",{exact:true}).fill("Огр");
    await tap(/^Успех МДР/,d);await tap(/^Применить/,d);
    await expect(d).toContainText("без эффекта");
    await shot("save",d);const pass=await saved();
    expect(powers(pass).fey).toBeFalsy();
    return {paid:capture(paid),pass:capture(pass)};
  });

  await scenario("warlock-10",hero("great-old-one",6),async(ctx)=>{
    const {tab,tap,dialog:d,shot,saved,reopen,next,rest}=ctx;
    await tab("Бой");await tap(/^Завершить ход/);
    const ward=async(answer)=>{
      await tap(/^Энтропическая опека/);
      await d.getByLabel("Цель",{exact:true}).fill("Огр");
      await d.getByLabel("Я вижу цель").check();await tap(answer,d);await tap(/^Применить реакцию/,d);
      await expect(d.getByRole("status")).toContainText("Огр");
      await shot(answer.source.includes("Промах")?"miss":"hit",d);
      await tap(/^Готово/,d);
    };
    await ward(/^Промах врага/);
    const c=await reopen();
    expect(used(c,ENTROPIC)).toBe(1);expect(powers(c).ward.target).toBe("Огр");
    await next();await blast(ctx,"Огр","Огр");
    await expect(d.getByRole("heading").first()).toContainText("1/2");
    await expect(d).toContainText(/преимущ|опек/i);
    await shot("first",d);
    expect(powers(await saved()).ward).toBeFalsy();
    await tap(/^Промах/,d);await expect(d.getByRole("heading").first()).toContainText("2/2");
    await expect(d).not.toContainText(/преимущ|опек/i);
    await shot("second",d);await tap(/^Промах/,d);
    expect(used(await rest(),ENTROPIC)).toBe(0);
    await ward(/^Попадание врага/);
    expect(powers(await saved()).ward).toBeFalsy();
    return {paid:capture(c),hit:capture(await saved())};
  });

  for(const [name,face] of [["warlock-11",12],["warlock-11-failure",7]])await scenario(name,hero("undying",6,{hp:{...warlock.hp,current:0}}),async(ctx)=>{
    const {tab,tap,dialog:d,btn,shot,physical,reopen,rest,saved}=ctx;
    await tab("Бой");await physical();await saveForLife(ctx,face);
    await expect(d.getByRole("heading").first()).toContainText("Спасбросок от смерти");
    await expect(d.getByRole("status").first()).toContainText("Итог "+face);
    await shot("save",d);
    if(face<10) {
      await expect(btn(/^Вернуть 1к8/,d)).toHaveCount(0);
      const c=await saved();expect(c.hp.current).toBe(0);expect(c.deathSaves.fail).toBe(1);
      return {hp:c.hp,saves:c.deathSaves,used:c.used};
    }
    await d.getByRole("textbox",{name:"Отринув смерть · своя грань к8"}).fill("4");await tap(/^Вернуть 1к8/,d);
    const c=await reopen();expect(used(c,DEFY)).toBe(1);
    expect(c.hp.current).toBe(6);expect(c.deathSaves).toEqual({ok:0,fail:0});await shot("alive");
    expect(used(await rest(),DEFY)).toBe(1);
    expect(used(await rest("long"),DEFY)).toBe(0);
    return capture(c);
  });

  await scenario("warlock-12",hero("fathomless"),async({tab,tap,btn,dialog:d,physical,submit,shot,saved,reopen,next,rest})=>{
    await tab("Бой");await physical();
    const tentacle = async(move)=>{
      await tap(/^Щупальце из глубин/);
      if(move)await tap(/^Переместить$/,d);
      await d.getByLabel("Точка на поле").fill(move?"Мост":"Колонна");
      await d.getByLabel(/^Расстояние/).fill(move?"31":"61");
      await d.getByLabel("Цель",{exact:true}).fill("Огр");
      await d.getByLabel(/^От точки/).fill("10");
      await d.getByLabel(/Я вижу точку/).check();
      const confirm=btn(/и атаковать/,d);
      await expect(confirm).toBeDisabled();
      await d.getByLabel(/^Расстояние/).fill(move?"30":"60");
      await shot(move?"move":"summon",d);
      await confirm.tap();await submit(12);
    };
    await tentacle(false);await tap(/^Попал/,d);
    await expect(d).toContainText("1к8");await submit(6);
    await expect(d).toContainText(/Скорость −10 фт/i);
    await shot("damage",d);
    const c=await reopen();
    expect(used(c,TENTACLE)).toBe(1);expect(powers(c).tentacle.slow).toBe("Огр");
    await physical();await next();expect(powers(await saved()).tentacle.slow).toBeFalsy();
    await tentacle(true);
    await tap(/^Промах/,d);
    const moved=await saved();expect(powers(moved).tentacle.point).toBe("Мост");
    expect(used(moved,TENTACLE)).toBe(1);expect(powers(moved).tentacle.slow).toBeFalsy();
    expect(used(await rest(),TENTACLE)).toBe(1);
    expect(used(await rest("long"),TENTACLE)).toBe(0);
    return {paid:capture(c),moved:capture(moved)};
  });

  await scenario("warlock-13",hero("genie"),async(ctx)=>{
    const {tab,tap,btn,dialog:d,shot,submit,physical,saved,reopen,next}=ctx;
    await tab("Бой");await physical();
    await blast(ctx);await submit(11);
    await expect(btn(/^Гнев гения/,d)).toHaveCount(0);await tap(/^Промах/,d);await submit(11);await tap(/^Промах/,d);
    await next();await claimVessel(ctx);await blast(ctx);await submit(11);
    await expect(btn(/^Гнев гения/,d).locator('[data-effect="damage"][data-damage-type="fire"][data-formula="3"]')).toBeVisible();
    await tap(/^Гнев гения/,d);await shot("selected",d);await tap(/^Попал/,d);
    await expectDamagePrompt(d,[["force","1к10 + 4"],["fire","3"]],8,17);
    await shot("first",d);await submit(12);await tap(/^Следующий луч/,d);
    await submit(12);await expect(btn(/^Гнев гения/,d)).toHaveCount(0);
    await tap(/^Попал/,d);await expect(d).toContainText("1к10 + 4");
    await shot("second",d);await submit(9);await tap(/^Готово/,d);
    const c=await reopen();
    expect(c.choices["genie-expanded-spell-list"]).toEqual(["genie-efreeti"]);
    expect(powers(c).events.filter(e=>e.title==="Гнев гения")).toHaveLength(1);
    expect(c.pactUsed).toBe(0);
    await next();expect((await saved()).turn?.once?.["genie-genies-vessel"]).toBeFalsy();
    return capture(c);
  });

  for (const hex of [false,true]) await scenario(hex?"warlock-14-hex":"warlock-14",hero("hexblade"),async(ctx)=>{
    const {tab,tap,btn,dialog:d,shot,submit,physical,reopen,next,rest}=ctx;
    await tab("Бой");await physical();await tap(/^Сглаз/);
    await d.getByLabel("Цель 1").fill("Огр");
    await tap(/^Наложить/,d);await next();
    await tap(/^Проклятие Ведьмовского клинка/i);
    await d.getByLabel("Цель",{exact:true}).fill("Огр");
    await d.getByLabel("Я вижу цель").check();
    await d.getByLabel(/^Расстояние/).fill("31");await expect(btn(/^Проклясть/,d)).toBeDisabled();
    await d.getByLabel(/^Расстояние/).fill("30");await shot("target",d);
    await tap(/^Проклясть/,d);await tap(/^Готово/,d);
    await blast(ctx);await submit(19);
    if (hex) await tap(/^Отмеченная цель · Сглаз/,d);
    await expect(btn(/^Проклятие Ведьмовского клинка/i,d)).toHaveCount(0);
    await shot("crit",d);
    await tap(/^Попал|^Крит/,d);
    const expression=hex?"2к10 + 2к6 + 7":"2к10 + 7";
    const parts=[["force","2к10 + 4"],...(hex?[["necrotic","2к6"]]:[]),["force","3"]];
    await expectDamagePrompt(d,parts,hex?11:9,hex?39:27);await shot("first",d);
    await submit(15);
    await expect(d.getByRole("status").first()).toContainText("15");await shot("entered",d);
    await tap(/^Следующий луч/,d);await submit(19);await tap(/^Попал/,d);
    await expect(d).toContainText("1к10 + 4");await shot("other",d);
    await submit(10);await tap(/^Готово/,d);
    const c=await reopen();expect(used(c,CURSE)).toBe(1);
    expect(c.concentration).toBe("hex");expect(c.pactUsed).toBe(1);
    expect(used(await rest(),CURSE)).toBe(0);
    return {paid:capture(c),concentration:c.concentration,hex,expression,parts,manual:15};
  });

  await scenario("warlock-15",hero("celestial"),async({page,tab,tap,btn,dialog:d,shot,reopen,rest})=>{
    await tab("Бой");await tap(/^Лечащий свет/);
    await d.locator("input").first().fill("30");await d.getByRole("checkbox").check();
    await expect(btn(/^5к6$/,d)).toHaveCount(0);
    await tap(/^4к6$/,d);await shot("manual",d);
    await tap(/Отметить вручную/,d);await shot("paid",d);
    expect(await page.evaluate(()=>JSON.parse(localStorage.getItem("dnd-sheet-v1")).state.history.length)).toBe(0);
    const c=await reopen();expect(used(c,LIGHT)).toBe(4);expect(c.pactUsed).toBe(0);expect(c.turn.bonus).toBeTruthy();
    expect(used(await rest(),LIGHT)).toBe(4);
    expect(used(await rest("long","long"),LIGHT)).toBe(0);
    return capture(c);
  });

  await scenario("warlock-17",hero("fiend",20,{pactUsed:4,used:{[ARC]:1},choices:{"mystic-arcanum-9th-level":["true-polymorph"]}}),
    async({tab,tap,dialog:d,shot,saved,reopen,rest})=>{
      await tab("Бой");await tap(/^Таинственный мастер/);
      await expect(d).toContainText("0 → 4");expect((await saved()).pactUsed).toBe(4);
      await shot("before",d);await tap(/^Завершить обращение/,d);
      await expect(d).toContainText("4/4");await shot("restored",d);
      const c=await reopen();expect(used(c,MASTER)).toBe(1);expect(used(c,ARC)).toBe(1);
      expect(c.vitals.elapsed).toBe(60);expect(c.pactUsed).toBe(0);
      expect(used(await rest(),MASTER)).toBe(1);expect(used(await rest("long"),MASTER)).toBe(0);
      return capture(c);
    });

  await scenario("warlock-18",hero("genie",14),async(ctx)=>{
    const {tap,dialog:d,btn,shot,reopen,rest}=ctx;
    await claimVessel(ctx);
    await tap(/^Ограниченное желание/);
    await d.getByRole("combobox").selectOption("fireball");await d.getByLabel(/^Своя грань к4/).fill("3");
    await shot("choice",d);await tap(/^Загадать желание/,d);
    await expect(d).toContainText("к4 = 3");await shot("granted",d);
    const c=await reopen();expect(powers(c).wishRests).toBe(3);
    const waits=[powers(await rest()).wishRests];
    for(let i=0;i<3;i++){
      if(i) await ctx.time(960);
      const after=await rest("long");
      waits.push(powers(after).wishRests??0);
      await btn(/^Ограниченное желание/).scrollIntoViewIfNeeded();
      await shot("long-"+(i+1));
    }
    expect(waits).toEqual([3,2,1,0]);
    const ready=await reopen();
    await tap(/^Ограниченное желание/);await expect(btn(/^Загадать желание/,d)).toBeVisible();
    return {waits,paid:capture(c),ready:capture(ready)};
  });
}finally{await finish();}
