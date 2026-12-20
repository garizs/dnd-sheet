import {strict as assert} from "node:assert";
import {suite} from "./martial-ui.mjs";
import {leo} from "./profiles.mjs";
import {nika} from "./martial-rogue-hero.mjs";

const paths={
  monk:{
    "open-hand":"open-hand-technique",shadow:"shadow-shadow-arts","four-elements":"four-elements-disciplines",
    "long-death":"long-death-touch-of-death","astral-self":"astral-self-arms-of-the-astral-self",
    mercy:"mercy-hand-of-healing",kensei:"kensei-path-of-the-kensei",
    "drunken-master":"drunken-master-drunken-technique","sun-soul":"sun-soul-radiant-sun-bolt",
  },
  rogue:{
    thief:"fast-hands",assassin:"assassin-assassinate","arcane-trickster":"arcane-trickster-mage-hand-legerdemain",
    phantom:"phantom-wails-from-the-grave",soulknife:"soulknife-psychic-blades",swashbuckler:"swashbuckler-rakish-audacity",
    mastermind:"mastermind-master-of-tactics",scout:"scout-skirmisher",inquisitive:"inquisitive-insightful-fighting",
  },
};

const cases={};
for (const [classId,variants] of Object.entries(paths)) for (const [subclassId,key] of Object.entries(variants)) {
  cases["level-"+subclassId]=async t=>{
    const badge=t.page.locator('[data-art="badge:'+subclassId+'"] img').first();
    const row=t.ability(key);
    for (const level of [2,3]){
      const career={classId,level,subclassId:level===3?subclassId:null,hpRolls:[]};
      const c=classId==="monk"?{...leo,used:{},hp:{...leo.hp,current:level*7+3},classes:[career],asi:{}}:
        nika(subclassId,level,{classes:[career]});
      await t.seed(c);
      await t.nav("Бой");
      if (level===3) {
        await badge.waitFor();
        assert(await badge.evaluate(async img=>{await img.decode();return img.naturalWidth>0}));
      } else assert.equal(await badge.count(),0);
      await t.shot("combat-"+level);
      await t.nav("Умения");
      if (level===2) {
        assert.equal(await row.count(),0);
        await t.shot("before");
        t.note("До 3-го уровня нет ни эмблемы архетипа, ни его особенности.",{career,key});
        continue;
      }
      await row.waitFor();
      await row.scrollIntoViewIfNeeded();
      const title=await row.innerText();
      await t.shot("new-ability");
      if (await row.locator(".game-row-main").count()) await row.locator(".game-row-main").tap();
      else await row.tap();
      await t.dialog.waitFor();
      await t.shot("rule");
      const shown=await t.dialog.innerText();
      assert(shown.trim().length>20);
      await t.close();
      await t.page.reload();
      await t.nav("Умения");
      assert.equal((await t.hero()).classes[0].subclassId,subclassId);
      await badge.waitFor();
      await row.waitFor();
      assert.equal(await row.innerText(),title);
      t.note("С 3-го уровня в шапке эмблема архетипа, умение доступно и сохраняется после перезапуска.",{career,key,title,shown});
    }
  };
}
await suite(cases);
