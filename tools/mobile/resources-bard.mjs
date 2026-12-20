import { scenario, expect, career, finish, expectDamagePrompt } from "./resources-mobile.mjs";
import { bard } from "./profiles.mjs";

const B="bardic-inspiration",C="college-of-creation-performance-of-creation";
const hero=(id,n,used=0,overrides={})=>({
  ...bard,name:"Тея",classes:[career("bard",n,id)],used:{[B]:used},hp:{...bard.hp,current:Math.min(38,n*7+3)},...overrides
});
const powers=c=>c.profiles?.powers;
const left=c=>c.used[B]??0;
const changes=c=>({used:c.used,powers:powers(c),turn:c.turn,history:c.resourceHistory});
const testDie=(d,value)=>d.getByLabel(/Грань к\d+/).fill(String(value));
const aim=async (d,name,range)=>{
  await d.getByLabel(/Цель|Немагический предмет/).first().fill(name);
  await d.getByLabel("Расстояние, фт").first().fill(String(range));
  await d.getByRole("checkbox").first().check();
};
async function waitForTap(btn) {await expect(btn).toBeEnabled();await btn.tap();}

try{
  await scenario("bard-10",hero("college-of-eloquence",3),async({page,tab,dialog:d,btn,tap,shot,saved,reopen,next,rest})=>{
    await tab("Бой");
    const words=/^Тревожащие слова/;
    await tap(words);
    await aim(d,"Огр",61);
    await testDie(d,4);
    const action=btn(/^Вычесть/,d);
    await expect(action).toBeDisabled();
    await d.getByLabel("Расстояние, фт").fill("60");
    await shot("cost",d);
    await action.tap();
    await expect(d).toContainText("−4");
    await shot("penalty",d);
    const pay=await reopen();
    expect(left(pay)).toBe(1);
    expect(powers(pay).unsettled).toEqual({target:"Огр",face:4});
    const clear=btn(/^Спасбросок сделан/);
    await clear.scrollIntoViewIfNeeded();
    await shot("after");
    await clear.tap();
    expect(powers(await saved()).unsettled).toBeFalsy();
    await next();
    await tap(words);
    await aim(d,"Тролль",60); await testDie(d,4);
    await action.tap();await tap(/^Готово/,d);
    await next();
    expect(powers(await saved()).unsettled).toBeFalsy();
    const short=await rest(),long=await rest("long");
    expect([left(short),left(long)]).toEqual([2,0]);
    return {pay:changes(pay),rests:[left(short),left(long)]};
  });

  await scenario("bard-11",hero("college-of-creation",3),async({tab,dialog:d,btn,tap,shot,saved,reopen,next,rest})=>{
    await tab("Бой");
    const create=/^Созидательное выступление/;
    await tap(create);
    await aim(d,"Подставка",10);
    await d.getByLabel(/Цена/).fill("61");
    await expect(btn(/^Создать/,d)).toBeDisabled();
    await shot("denied",d);
    await d.getByLabel(/Цена/).fill("60");
    await tap(/^Создать/,d);
    await expect(d).toContainText("2 ч");
    await shot("made",d);
    const first=await reopen("Вещи");
    expect(powers(first).creation).toEqual({name:"Подставка",cost:60,expires:7200});
    expect(first.used[C]).toBe(1);
    await tab("Бой");
    await next();
    await tap(create);
    await aim(d,"Ведро",5);
    await d.getByLabel(/Цена/).fill("1");
    await expect(btn(/^Создать/,d)).toBeDisabled();
    await tap(/^Обычная II/,d);
    await shot("replace",d);
    await tap(/^Создать/,d);
    await expect(d).toContainText("заменяет «Подставка»");
    await tap(/^Готово/,d);
    const second=await saved();
    expect(second.slotsUsed[1]).toBe(1);
    expect(powers(second).creation.name).toBe("Ведро");
    const short=await rest(),long=await rest("long");
    expect(short.used[C]).toBe(1);
    expect(long.used[C]??0).toBe(0);
    await reopen("Вещи");
    await expect(btn(/^Открыть предмет.*Ведро/)).toHaveCount(0);
    return {first:changes(first),second:changes(second),rests:[short.used[C],long.used[C]??0]};
  });

  await scenario("bard-13",hero("glamour",5),async({tab,dialog:d,tap,btn,shot,reopen,rest})=>{
    await tab("Бой");await tap(/^Мантия вдохновения/);
    const names=["Мира","Тея","Лев","Рен"];
    for(let i=0;i<4;i++) {
      if(i) await tap(/^Добавить цель/,d);
      await d.getByLabel("Цель "+(i+1),{exact:true}).fill(names[i]);
      await d.getByLabel("Расстояние, фт").nth(i).fill("60");
      if(i===3) await expect(btn(/^Вдохновить/,d)).toBeDisabled();
      await d.getByLabel("Мы видим друг друга").nth(i).check();
      if(i<2)await d.getByLabel(/По выбору цели/).nth(i).check();
    }
    await expect(btn(/^Добавить цель/,d)).toBeDisabled();
    await shot("limit",d);
    await tap(/^Вдохновить/,d);
    await expect(d).toContainText("8 временных");
    await shot("moved",d);
    const c=await reopen();
    expect(c.turn.reaction).toContain("Мантия");
    expect(c.hp.temp).toBe(8);
    expect(left(c)).toBe(1);
    expect(left(await rest())).toBe(0);
    return changes(c);
  });

  for (const [id,n,face,used] of [["bard-12",6,4,3],["bard-16",14,3,4]]) {
    await scenario(id,hero("swords",n,used),async({page,tab,dialog:d,tap,btn,bar,physical,submit,shot,saved,reopen,next,rest})=>{
      await tab("Бой");
      await expect(btn(/^КД 13/)).toBeVisible();
      await physical();
      await tap(/^Атака Рапира/);
      await submit(12);
      await tap(/^Цветение клинков/,d);
      await testDie(d,face);
      if (n===14) {
        await expect(d.locator('[data-effect="damage"][data-formula="1к6"]')).toBeVisible();
        await expect(d.locator('[data-effect="damage"][data-formula="1к10"]')).toHaveCount(0);
      }
      await shot("selection",d);
      await waitForTap(btn(/^Попал/,d));
      await expectDamagePrompt(d,[["piercing","1к8 + 2"],["piercing",String(face)]],face+3,face+10);
      const hit=await saved();
      expect(hit.pendingAttack.damage.extra.at(-1)).toMatchObject({label:"Оборонительное цветение",expr:{flat:face}});
      await submit(11);
      await waitForTap(btn(/^Готово/,d));
      const c=await reopen();
      await expect(btn(new RegExp("^КД "+(face+13)))).toBeVisible();
      expect(left(c)).toBe(4);
      expect(powers(c).flourish).toBe(face);
      await shot("armor");
      if(n===14) {
        await bar(B).tap();
        await tap(/^Исправить остаток вручную/,d);
        await shot("manual",d);
        await tap(/^Увеличить остаток/,d);
        await tap(/^Сохранить/,d);
        expect(left(await saved())).toBe(3);
        if (await d.isVisible()) await tap(/^Закрыть/,d);
      }
      await physical();
      await tap(/^Атака Рапира/);await submit(13);
      await expect(d).toContainText("Уже в этот ход");
      await shot("no-repeat",d);
      await tap(/^Промах/,d);
      await next();
      await expect(btn(/^КД 13/)).toBeVisible();
      await shot("expired");
      expect(powers(await saved()).flourish).toBeFalsy();
      expect(left(await rest())).toBe(0);
      return {hit:hit.pendingAttack.damage,paid:changes(c)};
    });
  }

  await scenario("bard-14",hero("whispers",5,1),async({tab,dialog:d,tap,btn,physical,submit,shot,saved,reopen,next,rest})=>{
    await tab("Бой");await physical();
    await tap(/^Атака Рапира/);await submit(11);await tap(/^Промах/,d);
    expect(left(await saved())).toBe(1);
    await next();
    await tap(/^Атака Рапира/);await submit(13);
    await tap(/^Психические клинки/,d);
    await shot("selected",d);
    await waitForTap(btn(/^Попал/,d));
    await expectDamagePrompt(d,[["piercing","1к8 + 2"],["psychic","3к6"]],6,28);
    const hit=await saved();
    expect(hit.pendingAttack.damage.extra).toHaveLength(1);
    expect(hit.pendingAttack.damage.extra[0]).toMatchObject({type:"psychic",expr:{dice:[{n:3,d:6}]}});
    await shot("added",d);
    await submit(15);await tap(/^Готово/,d);
    const c=await reopen();
    expect(left(c)).toBe(2);
    expect(left(await rest())).toBe(0);
    return {hit:hit.pendingAttack.damage,paid:changes(c)};
  });

  await scenario("bard-09",hero("valor",14),async({page,tab,dialog:d,tap,btn,physical,submit,shot,saved,reopen,rest})=>{
    await tab("Бой");await physical();
    await tap(/^Злая насмешка/);await tap(/^Наложить/,d);
    await submit(7);
    const magic=btn(/Боевая магия · Рапира/,d);
    await expect(magic).toBeVisible();await shot("spell",d);
    await magic.tap();await submit(12);
    await expect(d).toContainText("Боевая магия");
    await shot("weapon",d);
    await tap(/^Попал/,d);
    await expectDamagePrompt(d,[["piercing","1к8 + 2"]],3,10);
    await shot("damage",d);
    // The new confirmation is under the same finger as the closed hit
    // action. Enter this distinct roll after Sheet's double-tap guard.
    await page.waitForTimeout(300);
    await submit(8);await tap(/^Готово/,d);
    const c=await reopen();
    expect(c.turn.bonus).toBe("Боевая магия");
    expect(powers(c).battleMagic).toBeFalsy();
    await expect(btn(/Боевая магия · Рапира/)).toHaveCount(0);
    await shot("after");
    const reset=await rest();
    expect(reset.turn?.bonus).toBeFalsy();
    return changes(c);
  });
}finally{await finish();}
