import { scenario, career, expect, finish } from "./resources-mobile.mjs";
import { warlock } from "./profiles.mjs";
const pact=k=>({...warlock,name:"Рен",classes:[career("warlock",5,"fiend")],inventory:[],
  choices:{"pact-boon":["pact-of-the-"+k],"eldritch-invocations":["eldritch-invocation-agonizing-blast",
    ...(k==="blade"?["eldritch-invocation-thirsting-blade","eldritch-smite"]:["eldritch-invocation-repelling-blast"])]}});
const record=c=>({turn:c.turn,used:c.used,history:c.resourceHistory,inventory:c.inventory,pactUsed:c.pactUsed,
  pending:c.pendingAttack?.damage,elapsed:c.vitals?.elapsed,powers:c.profiles?.powers});
try {
  await scenario("pact-blade",pact("blade"),async({tab,tap,btn,dialog:d,saved,reopen,next,shot,physical,submit,rest})=>{
    await tab("Бой");await tap(/^Договор клинка/);
    await d.getByLabel("Оружие договора").selectOption("rapier");
    await expect(btn(/^Создать оружие/,d)).toBeDisabled();
    await d.getByLabel("Рука свободна").check();await shot("choose",d);
    await tap(/^Создать оружие/,d);await tap(/^Готово/,d);
    const before=await reopen("Вещи");
    expect(before.inventory.at(-1).uid).toBe(before.profiles.powers.blade);await shot("item");
    await tab("Бой");await next();await physical();await tap(/^Атака Рапира/);await submit(12);
    await tap(/^Мистическая кара/,d);await shot("first",d);await tap(/^Попал/,d);
    const paid=await saved();
    expect(paid.pendingAttack.damage.extra.at(-1)).toMatchObject({expr:{dice:[{n:4,d:8}]},type:"force"});
    expect(paid.pactUsed).toBe(1);await shot("damage",d);await submit(20);await tap(/^Готово/,d);
    await tap(/^Атака Рапира/);await submit(11);await expect(d).toContainText("Уже в этот ход");
    await shot("second",d);await tap(/^Промах/,d);
    const after=await reopen();
    expect(after.pactUsed).toBe(1);expect(after.turn.attacks).toBe(2);
    expect((await rest()).pactUsed).toBe(0);
    return {before:record(before),paid:record(paid),after:record(after)};
  });
  await scenario("pact-talisman",pact("talisman"),async({page,tab,tap,btn,dialog:d,saved,reopen,shot,physical,submit,rest})=>{
    await tab("Бой");await physical();await tab("Лист");
    await page.getByText("Скрытность",{exact:true}).first().tap();await submit(7);
    await d.locator("summary").filter({hasText:"Договор талисмана"}).tap();
    const n=d.getByLabel("Грань к4, если бросили сами");
    await n.fill("3");await expect(btn(/^Добавить 3/,d)).toBeDisabled();
    await d.getByLabel("Проверка провалена").check();await shot("failure",d);
    await tap(/^Добавить 3/,d);await shot("added",d);
    await tap(/^Готово/,d);
    const paid=await saved();expect(paid.used["pact-of-the-talisman"]).toBe(1);
    await page.locator(".main-panel").filter({hasText:"Спасброски от смерти"}).locator(".main-check").nth(2).tap();
    await submit(7);await expect(d).not.toContainText("Договор талисмана");await shot("save",d);
    await tap(/^Готово/,d);
    const after=await reopen();
    expect(after.used["pact-of-the-talisman"]).toBe(1);
    expect((await rest()).used["pact-of-the-talisman"]).toBe(1);
    expect((await rest("long")).used["pact-of-the-talisman"]??0).toBe(0);
    return record(after);
  });
  for(const ritual of [true,false])await scenario(ritual?"pact-chain":"pact-chain-slot",pact("chain"),
    async({page,tab,tap,btn,dialog:d,saved,reopen,next,shot})=>{
      await tab("Магия");await tap(/^Поиск фамильяра/);
      await tap(ritual?/^Ритуал/:/^К применению/,d);
      await d.getByLabel(/10 зм/).first().check();await shot("materials",d);
      await tap(/^Начать/,d);
      expect((await saved()).profiles?.powers?.familiar).toBeFalsy();
      await page.getByLabel(/Сохранялась концентрация/).check();
      await tap(/^Завершить (ритуал|наложение)/);
      const first=await reopen();
      expect(first.pactUsed).toBe(ritual?0:1);
      expect(first.vitals.elapsed).toBe(ritual?4200:3600);
      await page.getByLabel("Форма фамильяра").selectOption("Псевдодракон");
      await page.getByLabel("Форма фамильяра").scrollIntoViewIfNeeded();
      await shot("form");await tap(/^Подтвердить форму/);
      await tap(/^Уступить одну атаку/);
      await expect(btn(/^Уступить одну атаку/)).toBeDisabled();await shot("ally");
      const second=await reopen();
      expect(second.profiles.powers.familiar.reacted).toBe(true);
      expect(second.turn.attacks).toBe(1);expect(second.turn.reaction).toBeFalsy();
      await next();await expect(btn(/^Уступить одну атаку/)).toBeDisabled();
      await tap(/^Начался ход фамильяра/);
      await expect(btn(/^Уступить одну атаку/)).toBeEnabled();
      return {first:record(first),second:record(second)};
    });
} finally {await finish();}
