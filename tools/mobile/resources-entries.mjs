import { scenario, career, expect, finish } from "./resources-mobile.mjs";
import { bard, warlock } from "./profiles.mjs";

const classes = [
  ["bard",bard,3,{
    lore:"Острое словцо",valor:"Боевое вдохновение","college-of-creation":"Созидательное выступление",
    "college-of-eloquence":"Тревожащие слова",swords:"Цветение клинков",glamour:"Мантия вдохновения",whispers:"Психические клинки",
  }],
  ["warlock",warlock,1,{
    fiend:"Благословение Темнейшего",archfey:"Фейская внешность","great-old-one":"Пробуждённый разум",
    undying:"Среди мёртвых",fathomless:"Щупальце из глубин",genie:"Сосуд гения",hexblade:"Проклятие Ведьмовского клинка",
    celestial:"Лечащий свет",
  }]
];
try {
  for(const [classId,base,level,options] of classes) {
    // The first level of warlock is itself the choice. There is no playable level zero.
    const before={...base,classes:level===1?[career("bard",2)]:[career(classId,level-1)],used:{},spells:[],hp:{...base.hp,current:8}};
    await scenario("before-"+classId,before,async({page,tab,shot,saved})=>{
      await tab("Умения");
      for (const [id,feature] of Object.entries(options)) {
        expect(await page.locator('[data-art="badge:'+id+'"]').count()).toBe(0);
        expect(await page.locator("body").innerText()).not.toContain(feature);
      }
      await shot("features");
      return {classes:(await saved()).classes,noFeatures:Object.values(options)};
    });
    for(const [id,feature] of Object.entries(options)) {
      const c={...base,classes:[career(classId,level,id)],used:{},hp:{...base.hp,current:8},spells:base.spells.slice(0,2)};
      await scenario("entry-"+id,c,async({page,tab,shot,badge,reopen})=>{
        await tab("Умения");
        const emblem = await badge(id);
        await shot("header");
        const title = page.getByText(feature,{exact:true}).filter({visible:true}).first();
        await expect(title).toBeVisible();
        await title.scrollIntoViewIfNeeded();
        await shot("feature");
        const after=await reopen("Умения");
        expect(after.classes[0]).toMatchObject({classId,level,subclassId:id});
        await expect(title).toBeVisible();
        await badge(id);
        return {feature,emblem,after:after.classes};
      });
    }
  }
} finally { await finish(); }
