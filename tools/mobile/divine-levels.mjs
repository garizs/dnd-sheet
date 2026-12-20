// Add each domain as the hero's first cleric level. For each circle raise druid 1 to druid 2.
import { browser, check, career, hero, expect, action, nav, prepared } from "./divine-browser.mjs";
const domains=["life","knowledge","light","nature","tempest","trickery","war","arcana","peace","order","twilight","forge","grave"];
const circles=["land","moon","wildfire","stars","spores","shepherd","dreams"];
const initial=hero("Света",[career("druid",1)],9,{
  base:{str:9,dex:15,con:11,int:11,wis:17,cha:9},skills:["perception","nature"],
  spells:prepared("druid","produce-flame","thorn-whip","healing-word","cure-wounds","entangle","goodberry","faerie-fire")
});
for(const sub of [...circles,...domains])await check("divine-level-"+sub,initial,async ctx=>{
  const {p,tap,btn,$,dialog,snap,reload,rest,finish}=ctx;
  const domain=domains.includes(sub);
  const target=domain?"cleric":"druid";
  const resource=domain?"channel-divinity":"wild-shape";
  const emblem=$('[data-art="badge:'+sub+'"] img');
  const supply=$('.divine-group [data-resource="'+resource+'"]').first();
  const advance=async second=>{
    await tap("Меню");await tap(/Повысить уровень/);
    await p.getByLabel("Повысить уровень класса").selectOption(target);
    if(!second) {
      const badge=dialog().locator('.game-group [data-art="badge:'+sub+'"] img');
      await expect(btn("Далее")).toBeDisabled();
      await tap(badge);
      expect(await badge.evaluate(async e=>{await e.decode();return e.naturalWidth;})).toBeGreaterThan(0);
      await snap("choice");
    }
    await tap("Далее");
    if(await $(".level-up[data-step=features]").count()) {
      await snap("features");
      for(const name of ({"order":["Запугивание"],"peace":["Убеждение"],"nature":["Выживание"],"knowledge":["Дварфийский","Эльфийский","История","Религия"]}[sub]??[]))await tap(dialog().getByText(name,{exact:true}));
      for(let i=0;i<2&&await btn("Далее").isDisabled()&&await btn(/^Выбрать ·/).count();i++)await tap(btn(/^Выбрать ·/).first());
      if(await btn("Далее").isDisabled())throw Error("Нужен выбор "+(await dialog().innerText()).slice(-390));
      await tap("Далее");
    }
    if(!await $(".level-up[data-step=review]").count()){
      for(const name of ["Погребальный звон","Священное пламя","Починка"])await tap("Выбрать: "+name);
      await snap("book");
      if(await btn("К итогам").isEnabled())await tap("К итогам");else throw Error("Открыт выбор заклинаний "+(await dialog().innerText()).slice(-380));
    }
    await snap(second?"channel":"review");await tap("Повысить уровень");
    await p.reload();await tap(nav($,"Бой"));
    const current=await snap(second?"second":"first");
    expect(current.classes.find(k=>k.classId===target)).toMatchObject({subclassId:sub,level:domain&&!second?1:2});
  };
  await expect($('[data-art="badge:druid"] img').first()).toBeVisible();
  await expect(emblem).toHaveCount(0);await expect(supply).toHaveCount(0);await snap("prior");
  await advance(false);
  if(domain){await expect(supply).toHaveCount(0);await advance(true);}
  await expect(supply).toBeVisible();
  if(domain){
    await tap(action($,"channel-divinity-turn-undead"));
    await tap("Добавить цель");await tap("Применить за 1 канал");
  }else{
    await tap($(".divine-group .game-row-main").first());
    await tap($('[data-shape="cat"]'));await tap(p.getByText("Видели зверя · согласовано с мастером"));
    await tap(/Принять облик ·/);
  }
  expect((await snap("spent")).used[resource]).toBe(1);
  if(!domain)await expect($('[data-art="beast:cat"] img').first()).toBeVisible();
  await rest();await finish();await tap("Готово");
  const final=await reload();expect(final.used[resource]??0).toBe(0);expect(final.vitals?.form).toBeUndefined();
});
await browser.close();
