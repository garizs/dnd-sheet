import { expect } from "@playwright/test";
import { rune } from "./gameplay-barbarian.mjs";
import { rada } from "./gameplay-fighter.mjs";
const paths = {
  barbarian: [
    ["berserker","frenzy"],["totem-warrior","totem-warrior-totem-spirit"],
    ["battlerager","battlerager-armor"],["path-of-wild-magic","path-of-wild-magic-wild-surge"],
    ["path-of-the-beast","path-of-the-beast-form-of-the-beast"],["storm-herald","storm-herald-storm-aura"],
    ["ancestral-guardian","ancestral-guardian-ancestral-protectors"],["zealot","zealot-divine-fury"],
  ],
  fighter: [
    ["champion","improved-critical"],["battle-master","battle-master-combat-superiority"],
    ["eldritch-knight","eldritch-knight-weapon-bond"],["purple-dragon-knight","purple-dragon-knight-rallying-cry"],
    ["psi-warrior","psi-warrior-psionic-power"],["rune-knight","rune-knight-giants-might"],
    ["cavalier","cavalier-unwavering-mark"],["arcane-archer","arcane-archer-arcane-shot"],["samurai","samurai-fighting-spirit"],
  ],
};

// Raise the same hero from level 2 through every required choice and recovery.
export async function pathChecks(run){
  for(const [classId,list] of Object.entries(paths))for(const [i,[subclassId,key]] of list.entries()){
    const hero=classId==="fighter"?rada:rune;
    const id=classId+"-"+String(i+9).padStart(2,"0");
    const race=subclassId==="battlerager"?{raceId:"dwarf",subraceId:"mountain-dwarf"}:{};
    const initial=hero(subclassId,2,{...race,classes:[{classId,level:2,subclassId:null,hpRolls:[]}],
      choices:classId==="fighter"?{"fighter-fighting-style":["fighter-fighting-style-dueling"]}:{}});
    const extra=subclassId==="totem-warrior"?{choices:{"totem-warrior-totem-spirit":["totem-warrior-totem-spirit-bear"]}}:
      subclassId==="eldritch-knight"?{spells:["mage-hand","fire-bolt","shield","magic-missile","burning-hands"].map(id=>({id,classId,prepared:true}))}:{};
    const full=hero(subclassId,3,{...race,...extra});
    await run("path-"+subclassId,[id],initial,async({page,tap,btn,loc,snap,reload,close,face})=>{
      const badge=loc('[data-art="badge:'+subclassId+'"] img').first();
      const row=loc('[data-ability="'+key+'"]').first();
      await expect(badge).toHaveCount(0);await snap("combat-2");
      await tap(btn("Умения"));await expect(row).toHaveCount(0);await snap("before");
      await tap(btn("Меню"));await tap(btn(/Повысить уровень/));
      await page.getByLabel("Подкласс",{exact:true}).selectOption(subclassId);
      await snap("preview");
      await tap(btn("Далее"));
      const features=loc('.level-up[data-step="features"]');
      if(await features.count()){
        for(const [feature,values] of Object.entries(full.choices)){
          if(feature==="fighter-fighting-style")continue;
          for(const id of values)await tap(features.locator('.game-row:has([data-art="feature:'+id+'"]) .pick-toggle input'),id);
        }
        for(const row of await features.locator(".chips").all())await tap(row.locator("button:enabled").first());
        if(subclassId==="arcane-archer")await tap(btn("Выбрать · Фокусы"));
        await snap("choices");
        await tap(btn("Далее"));
      }
      if(subclassId==="eldritch-knight"){
        for(const name of ["Волшебная рука","Огненный снаряд","Щит","Волшебная стрела","Огненные ладони"]){
          await page.getByLabel("Поиск заклинаний").fill(name);
          await tap(btn("Выбрать: "+name));
        }
        await snap("spells");await tap(btn("К итогам"));
      }
      await snap("review");
      await tap(btn("Повысить уровень"));
      await tap(btn("Бой"));await badge.waitFor();
      expect(await badge.evaluate(async img=>{await img.decode();return img.naturalWidth>0;})).toBe(true);
      const v=await snap("combat-3");expect(v.classes[0].subclassId).toBe(subclassId);
      await tap(btn("Умения"));await row.waitFor();await row.scrollIntoViewIfNeeded();await snap("new");
      const title=await row.innerText();
      await tap(await row.locator(".game-row-main").count()?row.locator(".game-row-main"):row);
      await expect(loc("dialog[open]").last()).toBeVisible();await snap("rule");
      await close();await reload();await tap(btn("Умения"));
      await expect(row).toHaveText(title,{useInnerText:true});await row.scrollIntoViewIfNeeded();await snap("restored");
      // Verify payment, expiry, and both recovery schedules on this very build.
      await tap(btn("Бой"));
      const fighter=classId==="fighter";
      const id=fighter?"action-surge":"rage";
      const trigger=fighter?'[data-act^="action-surge-"] .game-row-main':'[data-act="rage"] .game-row-main';
      await face(.69);
      await tap(trigger);
      if(fighter||["berserker","path-of-the-beast","storm-herald","zealot"].includes(subclassId)){
        const option={"path-of-the-beast":"Когти","storm-herald":"Море","zealot":"Излучение"}[subclassId];
        if(option)await tap(btn(option));
        await tap("dialog[open] .sheet-footer button.primary");
      }
      if(subclassId==="path-of-wild-magic")await close();
      expect((await snap("paid")).used[id]).toBe(1);
      await reload();
      expect((await snap("saved")).used[id]).toBe(1);
      for(const long of [false,true]){
        await tap(btn("Отдых"));
        if(long)await tap(btn("Продолжительный"));
        await tap(".rest-modal .sheet-footer button.primary");
        await reload();
        const resting=await snap(long?"long":"short");
        expect(resting.used[id]||0).toBe(fighter||long?0:1);
        expect(resting.classes[0].subclassId).toBe(subclassId);
        expect(resting.toggles.rage).toBeFalsy();
      }
    });
  }
}
