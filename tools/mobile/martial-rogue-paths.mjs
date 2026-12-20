import {strict as assert} from "node:assert";
import {suite} from "./martial-ui.mjs";
import {
  nika, armor, dagger, history, d6, mode, total, action, attack, hit, miss, sneak, addSneak, next, reaction, start, note, verify, seen
} from "./martial-rogue-hero.mjs";

const first="soulknife-psychic-blades",second="soulknife-second-blade",psi="soulknife-psionic-dice";
const blade=(t,id)=>t.page.locator('[data-blade="'+id+'"] .game-row-main');
const control=t=>t.dialog.locator("footer .primary").first();
const text=(t,l)=>t.dialog.getByLabel(l,{exact:true});
const round=(t,n)=>t.face(n,20);
const toggle=(t,s)=>t.page.getByLabel(s).check();
const magic=(level=3,wizard=false)=>nika("arcane-trickster",level,{
  classes:[{classId:"rogue",subclassId:"arcane-trickster",hpRolls:[],level},
    ...(wizard?[{classId:"wizard",level:2,subclassId:"evocation",hpRolls:[]}]:[])],
  spells:[...["mage-hand","light","minor-illusion","sleep","disguise-self","charm-person"].map(id=>({id,classId:"rogue",prepared:true})),
    ...(wizard?["fire-bolt","message","light","magic-missile","shield","mage-armor"].map(id=>({id,classId:"wizard",prepared:true})):[])],
});
const spell=(t,id)=>t.page.locator('.game-row-main:has([data-art="spell:'+id+'"])').first();

await suite({
  "rogue-08":async t=>{
    await start(t,magic(5,true));
    const sneak=t.page.locator('[data-placement="status"].aa-sneak');
    assert.match(await sneak.innerText(),/Скрытая атака\s+\+3к6/);
    assert.equal(await sneak.locator("[data-effect][data-formula]").getAttribute("data-formula"),"3к6");
    await t.nav("Магия");await t.shot("slots");
    for (const [label,key] of [[/Добавить заклинания · Плут/,"rogue"],[/Добавить заклинания · Волшебник/,"wizard"]]) {
      await t.tap(label);
      await t.dialog.waitFor();
      assert.equal(await t.button("II",t.dialog).count(),0);
      await t.shot("levels-"+key);
      await t.dialog.getByLabel("Поиск заклинаний").fill("Паутина");
      await t.shot("web-"+key);
      assert.match(await t.dialog.innerText(),/не найдено|нет заклинаний|ничего не найдено/i);
      await t.close();
    }
    await spell(t,"magic-missile").tap();
    assert(await t.button("Обычная I 4/4",t.dialog).count());
    await t.tap("Обычная II 2/2",t.dialog);
    await t.shot("upgrade");
    await t.tap("К применению",t.dialog);
    await t.tap(/Наложить и бросить/,t.dialog);
    await t.shot("result");await t.close();
    await verify(t,"усиление",c=>assert.equal(c.slotsUsed[1],1));
  },
  "rogue-09":async t=>{
    const recovery="act:soulknife-psionic-power";
    await start(t,nika("soulknife",5,{used:{[psi]:2,[recovery]:1},inventory:[armor]}));
    await t.tap("Отдых");await t.close();
    let c=await t.hero();assert.equal(c.used[recovery],1);assert.equal(c.used[psi],2);
    await note(t,"Отмена отдыха оставила 4/6 к8 и расход восстановления.");
    for (const long of [false,true]) {
      await t.tap("Отдых");
      if(long)await t.tap("Продолжительный",t.dialog);
      await t.shot("rest-"+long);
      await control(t).tap();
      if (await t.dialog.count())await t.tap("Готово",t.dialog);
      c=await t.hero();assert(!c.used[recovery]);assert.equal(c.used[psi]||0,long?0:2);
      await t.shot("after-"+long);await note(t,long?"Полное восстановление 6/6":"Восстановилось право вернуть одну кость, пока 4/6");
      if (!long) {
        const row=t.page.locator('[data-variant="soulknife-psionic-power#0"] .game-row-main');
        await row.tap();
        await t.shot("return");
        await verify(t,"возврат",x=>{assert.equal(x.used[psi],1);assert.equal(x.used[recovery],1)});
      }
    }
    await verify(t,"полный",x=>assert(!x.used[psi]));
  },
  "rogue-11":async t=>{
    for (const surprised of [false,true]) {
      await start(t,nika("assassin",3));
      await t.page.locator(".aa-base summary",{hasText:"Ликвидация"}).tap();
      await toggle(t,"Цель ещё не ходила");
      if (surprised) await toggle(t,"Цель застигнута врасплох");
      await t.shot("conditions-"+surprised);
      await attack(t);
      assert.equal((await t.hero()).pendingAttack.mode,"advantage");
      await addSneak(t,"Разведчик");
      await t.shot("hit-"+surprised);await hit(t);
      await d6(t,surprised?6:3);
      assert.equal((await history(t.page))[0].crit,surprised);
      await t.shot("damage-"+surprised);await t.close();
      await verify(t,"внезапность-"+surprised,c=>assert(c.turn.once["sneak-attack"]));
    }
  },
  "rogue-12":async t=>{
    const hand="arcane-trickster-mage-hand-legerdemain";
    await start(t,magic());
    await t.nav("Магия");
    await t.shot("cantrips");
    if(!await spell(t,"mage-hand").count())await t.page.locator('[data-spell-level="0"] > button[aria-expanded]').tap();
    await spell(t,"mage-hand").tap();await t.shot("cast");
    await t.tap("К применению",t.dialog);
    await t.tap(/Наложить «Волшебная рука»/,t.dialog);
    if (await t.dialog.count()) await t.close();
    await t.nav("Бой");await t.shot("ongoing");
    await action(t,hand);
    await text(t,"Расстояние, фт").fill("25");
    await t.shot("range");await control(t).tap();await t.shot("lock");
    await t.close();
    await verify(t,"управление",c=>{assert(c.turn.bonus&&c.turn.action);assert(!c.slotsUsed[0]);assert(c.vitals.effects.some(f=>f.id==="mage-hand"))});
    await next(t);await action(t,hand);
    await text(t,"Расстояние, фт").fill("35");await t.shot("away");
    await control(t).tap();
    await verify(t,"исчезла",c=>{assert(!c.turn?.bonus);assert(!c.vitals.effects.some(f=>f.id==="mage-hand"))});
  },
  "rogue-14":async t=>{
    for(const occupied of [true,false]){
      await start(t,nika("soulknife",5,{inventory:occupied?[armor,dagger]:[armor]}));
      await blade(t,first).tap();await miss(t);
      await seen(blade(t,second));
      await t.shot("second-"+occupied);
      if (occupied) {
        assert.match(await blade(t,second).innerText(),/занята/);
        await verify(t,"занята",x=>assert(!x.turn.bonus));
      } else {
        await mode(t);await blade(t,second).tap();
        await addSneak(t,"Гоблин");await t.shot("hit");
        await hit(t);await d6(t,3);
        const r=(await history(t.page))[0];assert.equal(r.groups[0].type,"psychic");
        assert.equal(r.groups[0].flat,4);assert.equal(r.faces[0].d,4);
        await t.shot("damage");await t.close();
        await verify(t,"клинки",x=>{assert(x.turn.bonus);assert(!x.used[psi]);assert.equal(x.inventory.length,1)});
      }
    }
  },
  "rogue-15":async t=>{
    for(const option of ["10ft","crowd","disadvantage","alone"]){
      await start(t,nika("swashbuckler",3));
      if(option==="alone"){
        await t.tap(/Инициатива/);
        assert.equal(await total(t),17);
        await t.shot("initiative");await t.close();
      }
      await t.page.locator(".aa-base summary",{hasText:"Лихая удаль"}).tap();
      if(option!=="10ft")await toggle(t,"Цель в пределах 5 фт");
      if(option!=="crowd")await toggle(t,"Других существ рядом со мной нет");
      if(option==="disadvantage") await mode(t,"С помехой");
      await t.shot("before-"+option);
      await attack(t);await t.shot("offer-"+option);
      if (option==="alone"){
        assert.match(await sneak(t).innerText(),/Лихая удаль/);
        await addSneak(t,"Рыцарь");await hit(t);await d6(t,3);
        await t.shot("damage");await t.close();await verify(t,"дуэль",x=>assert(x.turn.once["sneak-attack"]));
      }else {
        assert.doesNotMatch(await sneak(t).innerText(),/Лихая удаль/);
        await miss(t);
        await note(t,"Лихая удаль не предложена · "+option);
      }
    }
  },
  "rogue-16":async t=>{
    await start(t,nika("mastermind",3));
    await action(t,"mastermind-master-of-tactics");
    await text(t,"Союзник").fill("Лев");await text(t,"Цель атаки").fill("Орк");
    await t.dialog.getByLabel(/видит или слышит/).check();
    const range=text(t,"Расстояние, фт");
    await range.fill("35");
    assert(await control(t).isDisabled());await t.shot("long");
    await range.fill("30");
    await t.shot("ally");await control(t).tap();
    await verify(t,"помощь",x=>{assert(x.turn.bonus);assert(x.vitals.features.some(f=>f.detail.includes("Лев против Орк")))});
    await attack(t);assert.equal((await t.hero()).pendingAttack.mode,"normal");await t.shot("own");
    await miss(t);await next(t);await note(t,"Конец Помощи в начале своего хода");
  },
  "rogue-17":async t=>{
    await start(t,nika("scout",17));
    await attack(t);await addSneak(t,"А");await hit(t);await d6(t,10);
    await t.shot("first");await t.close();
    await action(t,"scout-sudden-strike");
    await addSneak(t,"А");await hit(t);
    assert((await t.hero()).pendingAttack);
    await t.shot("same");
    await t.dialog.locator(".aa-inline input").fill("Б");
    await t.shot("other");await hit(t);await d6(t,10);await t.shot("damage");
    await t.close();
    await verify(t,"внезапный",x=>{assert(x.turn.once["sneak-target:А"]);assert(x.turn.once["scout-target:Б"]);assert(x.turn.bonus)});
    for (const scout of [true,false]) {
      await start(t,nika("scout",17));
      await attack(t);await addSneak(t,"А");await hit(t);await d6(t,10);await t.close();
      if(scout){
        await action(t,"scout-sudden-strike");
        await addSneak(t,"А");
        await hit(t);
        assert((await t.hero()).pendingAttack);
        await sneak(t).tap();
        assert.equal(await t.dialog.locator(".aa-inline input").count(),0);
      } else {
        await t.page.locator(".play-hand .game-row-main",{hasText:"Кинжал"}).tap();
        if (await sneak(t).count()) assert.match(await sneak(t).innerText(),/применено|использован/i);
        assert.equal(await t.dialog.locator(".aa-inline input").count(),0);
      }
      await t.shot(scout?"same-without-bonus":"ordinary-offhand");
      await hit(t);
      const rows=await history(t.page);
      assert.equal(rows.length,4);
      assert.equal(rows[0].faces.length,1);
      assert.equal(rows[0].faces[0].d,scout?6:4);
      assert.equal(rows[0].total,rows[0].faces[0].v+(scout?4:0));
      await t.shot(scout?"same-normal-hit":"ordinary-hit");
      await t.close();
      await verify(t,scout?"та-же-цель":"вторая-рука",x=>{
        assert(x.turn.bonus);
        assert.equal(x.turn.once["sneak-attack"],1);
        assert(!x.turn.once["scout-sudden-strike"]);
        assert(x.turn.once["sneak-target:А"]);
      });
    }
  },
  "rogue-18":async t=>{
    const key="inquisitive-insightful-fighting";
    await start(t,nika("inquisitive",3));
    for (const [name,wis,original] of [["Орк",16,"Орк"],["Рыцарь",11,"Орк"],["Рыцарь",16,"Рыцарь"]]){
      await action(t,key);
      await text(t,"Цель").fill(name);
      await t.dialog.getByLabel(/видна и дееспособна/).check();
      await text(t,"Проницательность · итог").fill(String(wis));
      await text(t,"Обман · итог").fill("12");
      await t.shot("contest-"+name+wis);
      await control(t).tap();
      await verify(t,name+wis,c=>assert.equal(c.vitals.features.find(f=>f.id===key).detail,original));
      if(wis<12)await mode(t,"С помехой");
      await attack(t);await t.shot("offer-"+name+wis);
      if(wis<12) {
        assert.match(await sneak(t).innerText(),/Помеха/);await miss(t);
      }else {
        assert.match(await sneak(t).innerText(),/Проницательный бой/);
        await addSneak(t);await hit(t);await d6(t,3);await t.close();
      }
      await next(t);
    }
    await note(t,"Успех, неудачная смена, успешный перенос");
  },
  "rogue-19":async t=>{
    for (const n of [3,4]){
      await start(t,nika("soulknife",9,{inventory:[armor],used:{[psi]:7}}));
      await round(t,6);await blade(t,first).tap();
      assert.equal(await total(t),14);
      await t.dialog.locator(".aa-follow .game-row-main",{hasText:"Самонаводящиеся удары"}).tap();
      await t.face(n,8);
      await t.tap(/Промах · бросить/,t.dialog);await t.shot("confirm-"+n);
      await t.tap(n===4?/Да ·/:/Нет ·/,t.dialog);
      assert.equal(await total(t),14+n);
      await t.shot("after-"+n);
      if(n===4){await hit(t);await t.close()}else await miss(t);
      await verify(t,"КД18-"+n,c=>assert.equal(c.used[psi],n===4?8:7));
      assert.equal((await history(t.page)).filter(r=>r.label.startsWith("Атака:")).length,1);
    }
  },
  "rogue-20":async t=>{
    for (const surprise of [false,true]){
      await start(t,nika("thief",17));
      await round(t,14);
      await t.tap(/Инициатива/);assert.equal(await total(t),18);
      if(surprise)await t.dialog.getByLabel(/застигли врасплох/).check();
      await t.shot("initiative-"+surprise);
      await t.tap(/Отметить ходы/,t.dialog);await t.close();
      if(!surprise){
        await attack(t);await addSneak(t,"Орк");await hit(t);await d6(t,10);await t.close();
        await t.shot("turn-18");
        await next(t,1);await reaction(t);await miss(t);assert((await t.hero()).turn.reaction);
        await next(t,1);
        await verify(t,"второй-ход",c=>{assert.equal(c.profiles.rogue.stage,"second");assert(!c.turn?.reaction)});
        await attack(t);await addSneak(t,"Орк");await hit(t);await d6(t,10);
        await t.shot("second-9d6");await t.close();
      }
      await next(t);
      await verify(t,"второй-раунд-"+surprise,c=>assert.equal(c.profiles.rogue.stage,"normal"));
    }
  },
});
