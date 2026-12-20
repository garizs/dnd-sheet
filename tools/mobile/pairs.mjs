// Real 430×932 frames corresponding to docs/mobile/reference. No template HTML is
// loaded by the app. Fixed faces are set before the first navigation in this fixture.
import { phoneFrame } from "./frame.mjs";
import { chromium, expect } from "@playwright/test";
import { mkdir, readdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import { seedCharacter, waitRoll, expectNoGarbage } from "../../e2e/helpers.ts";
import { leo, mira, bard, warlock } from "./profiles.mjs";

const folder=resolve("test-results/mobile/pairs");
const options=process.argv.slice(2), browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
const baseURL=process.env.MOBILE_URL||"http://localhost:5174";
const engine="Chromium "+browser.version();
const viewport={width:430,height:932};
const reference=(await readdir("docs/mobile/reference")).filter(n=>n.endsWith(".png")).map(n=>n.slice(0,-4));
const matches=new Map(), ledger=[];
const story={
  personality:"Перед поединком улыбаюсь. Даже если страшно.",ideals:"Сила нужна, чтобы заступаться за тех, кто слабее.",
  bonds:"Храню деревянный знак моего наставника.",flaws:"Слишком легко соглашаюсь на пари.",
  allies:"Брат Северин, смотритель перевала. За ним долг.",history:"Я вырос у каменной лестницы, ведущей к перевалу."
};
const bio={...leo,story,alignment:"lawful-good",backgroundId:"acolyte",
  appearance:{age:"27 лет",height:"189 см",weight:"92 кг",eyes:"Карие",hair:"Тёмные",skin:"Смуглая"},
  notes:"До следующей встречи — Показать кинжал кузнецу. — Узнать, кто снял колокол.",
  inventory:leo.inventory.map(i=>i.uid==="psy"?{...i,notes:"Знак треснувшей луны на рукояти. Показать кузнецу."}:i)};
const heading=h=>h.name+" · "+h.classes.map(c=>c.classId+" "+c.level+" ("+c.subclassId+")").join(", ");
async function route(key,hero,ids,procedure){
  if(options.length && !options.includes(key))return;
  await mkdir(folder,{recursive:true});
  const ctx=await browser.newContext({baseURL,viewport,screen:viewport,isMobile:true,hasTouch:true,
    deviceScaleFactor:1,locale:"ru-RU",reducedMotion:"reduce",recordVideo:{dir:folder,size:viewport}});
  const page=await ctx.newPage();
  page.setDefaultTimeout(8500);
  page.setDefaultNavigationTimeout(60000);
  const data={key,hero:heading(hero),engine,viewport,steps:[],frames:[],errors:[]};
  const record=n=>data.steps.push(n);
  const loc=s=>page.locator(s), btn=(name,target=page)=>target.getByRole("button",{name,exact:typeof name==="string"});
  const card=loc("dialog[open]").last(), spell=id=>loc('.game-row-main:has([data-art="spell:'+id+'"])').last();
  const tap=async target=>{
    const node=target instanceof RegExp || typeof target==="string" ? btn(target) : target;
    const label=await node.evaluate(e=>e.getAttribute("aria-label")||e.innerText.slice(0,80));
    await node.tap();
    record("Касание · "+label.replaceAll("\n"," "));
  };
  const tab=async name=>{
    const node=btn(name,loc(".bottomnav"));
    await tap(node);
    await expect(node).toHaveAttribute("aria-current","page");
  };
  const close=async ()=>{
    const depth=await loc("dialog[open]").count();
    await card.locator(".sheet-close").tap();
    await expect(loc("dialog[open]")).toHaveCount(depth-1);
    record("Закрыть верхнюю карточку");
  };
  async function hold(node){
    await node.scrollIntoViewIfNeeded();
    const rect=await node.boundingBox();
    const chan=await ctx.newCDPSession(page);
    record("Удержание · "+(await node.innerText()).replaceAll("\n"," "));
    await chan.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:rect.x+rect.width/2,y:rect.y+rect.height/2}]});
    await page.waitForTimeout(540);
    await chan.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});await chan.detach();
    await expect(card).toBeVisible();
  }
  const state=()=>page.evaluate(()=>{
    const {state:s}=JSON.parse(localStorage.getItem("dnd-sheet-v1")),h=s.chars[s.currentId];
    return {current:s.currentId,used:h.used,turn:h.turn,slots:h.slotsUsed,pact:h.pactUsed,concentration:h.concentration,
      hp:h.hp,resourceHistory:h.resourceHistory,history:s.history,active:document.activeElement?.getAttribute("aria-label"),
      tab:document.querySelector(".bottomnav [aria-current]")?.innerText,
      caption:Array.from(document.querySelectorAll("dialog[open] h2"),n=>n.innerText),
      images:[...document.querySelectorAll("[data-art]")].filter(e=>{
        const r=e.getBoundingClientRect();return r.width&&r.top<innerHeight&&r.bottom>0;
      }).map(e=>[e.dataset.art,e.querySelector("img")?.naturalWidth||0]),
      scroll:scrollY,elapsed:Math.round(performance.now())};
  });
  const shot=async name=>{
    await page.evaluate(async()=>{
      await document.fonts.ready;
      await Promise.allSettled([...document.images].map(el=>el.decode()));
      await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
    });
    await expectNoGarbage(page,key+"/"+name);
    await phoneFrame(page,{path:resolve(folder,name+".png")});
    const s=await state();
    assert.ok(!s.images.some(([id,w])=>id && !w),"Иллюстрация отсутствует "+JSON.stringify(s.images.filter(([id,w])=>id&&!w)));
    data.frames.push({name,...s});
    if(reference.includes(name)){
      assert.ok(!matches.has(name));
      matches.set(name,{key,tab:s.tab,hero:heading(hero),file:"pairs/"+name+".png",reference:"docs/mobile/reference/"+name+".png"});
    }
    return s;
  };
  const top=async()=>{await page.evaluate(()=>window.scrollTo(0,0));record("К началу списка");};
  const wait=async total=>{
    const box=await waitRoll(page);
    if(total!==undefined)await expect(box.locator(".total")).toHaveText(String(total));
  };
  const reload=async()=>{await page.reload();await loc(".bottomnav").waitFor();record("Повторный вход");};
  const initial=async()=>{
    await seedCharacter(page,hero);await loc(".bottomnav").waitFor();
    for(let i=0;i<5 && await btn("Понятно").count();i++)await tap("Понятно");
  };
  page.on("pageerror",e=>data.errors.push(e.message));
  try{
    await page.addInitScript(()=>{
      const raw=crypto.getRandomValues.bind(crypto);
      crypto.getRandomValues=a=>{
        if(a instanceof Uint32Array && a.length===1){a[0]=Math.floor(0.51*2**32);return a;}
        return raw(a);
      };
    });
    await initial();
    data.result=await procedure({page,loc,btn,tab,card,spell,tap,close,hold,state,shot,top,wait,reload,record});
    assert.equal(data.errors.length,0,data.errors[0]);
    console.log(key,"OK",data.frames.map(s=>s.name).join(" "));
  }catch(e){
    data.errors.push(e.stack.slice(0,900));
    console.error(key,e.message.slice(0,350),e.stack.split("\n").find(l=>l.includes("pairs.mjs")));
    await page.screenshot({path:resolve(folder,key+"-failure.png")}).catch(()=>{});
    process.exitCode=1;
  }finally{
    const video=page.video();
    await ctx.close(); await video.saveAs(resolve(folder,key+".webm")); await video.delete();
    await writeFile(resolve(folder,key+".json"),JSON.stringify(data,null,2)+"\n");
    if(!data.errors.length)for(const id of ids)ledger.push({id,hero:data.hero,engine,viewport:"430×932",
      status:"подтверждено",checks:["ui","action","rules"],steps:data.steps,result:data.result,
      script:"tools/mobile/pairs.mjs",evidence:["pairs/"+key+".json","pairs/"+key+".webm",...data.frames.map(s=>"pairs/"+s.name+".png")]});
  }
}

await route("profile",leo,[],async({tap,shot,btn})=>{
  await shot("sheet");
  await tap("Владения и языки");await expect(btn("Анализ 10")).toBeInViewport();
  await shot("prof");
});
await route("diary",bio,[],async({tab,tap,shot,page,btn})=>{
  await tab("Вещи");await shot("bag");await tap(/^Настройка 1\/3/);await shot("attune");
  await tap(btn("Закрыть"));
  await tab("Лор");await shot("lore");await tab("Заметки");await tap("Искать в заметках");
  await page.getByLabel("Текст или предмет").fill("кинжал");await shot("notes");
});
await route("monk",leo,["REF-05"],async({tab,loc,card,tap,hold,btn,shot,close,wait,top,reload})=>{
  await tab("Бой");
  const dagger=loc('[data-attack="psy"] .game-row-main');
  const series=loc('[data-act="flurry-of-blows"] .game-row-main');
  await shot("battle");
  const heading=loc(".game-heading").filter({hasText:"Реакции"}).first();
  const bounds=await heading.boundingBox(), nav=await loc(".bottomnav").boundingBox();
  assert.ok(bounds && nav && bounds.y>=0 && bounds.y+bounds.height<=nav.y,"Реакции должны быть видны до прокрутки");
  await expect(series.locator("[data-times='2']")).toHaveCount(1);
  await hold(series);await expect(card).toContainText(/Атак/);
  assert.equal((await shot("flurry-blocked")).used.ki,2);await close();
  await hold(dagger);await shot("blade");await close();
  await tap(dagger);await wait(17);await shot("rider");
  await hold(loc(".roll-rider .game-row-main"));await shot("hold");await close();
  await expect(loc(".roll .total")).toHaveText("17");
  await tap(loc(".roll .hit"));await wait(19);await shot("damage");await close();
  await tap(dagger);await wait(17);await tap("Промах");await top();
  const prior=await shot("bonus");
  assert.equal(prior.turn.attacks,2);assert.equal(prior.used.ki,2);
  await tap(series);await wait(17);
  await expect(loc(".roll-technique")).toHaveCount(3);
  const first=await shot("move");
  assert.equal(first.used.ki,3);assert.equal(first.turn.pool.left,1);
  assert.equal(first.turn.bonus,"Шквал ударов");
  await tap(loc(".roll-technique .rider").first());await tap("Промах");
  await tap(series);await wait(17);await expect(loc(".roll-technique .rider[aria-pressed=true]")).toHaveCount(0);
  await tap(loc(".roll-technique .rider").nth(1));await tap(loc(".roll .hit"));await wait(7);
  const end=await shot("move-second");
  assert.equal(end.used.ki,3);assert.ok(!end.turn.pool);assert.match(end.history[0].note,/СИЛ/);
  await close();await reload();await tab("Умения");
  const reopened=await shot("skills");assert.equal(reopened.used.ki,3);
  await tap("История расходов");await shot("hist");await tap("История расходов");
  await tap(/^Отражение снарядов/);await shot("deflect");await close();
  await tap(/^Техники открытой ладони/);await shot("tech");await close();
  await btn(/^Дополнительная атака/).evaluate(n=>n.scrollIntoView({block:"center"}));await shot("pass");
  return "После двух атак Шквал списал 1 ци (3/5 → 2/5) и один бонус. Промах в первом ударе снял выбор. На втором попадании применён только толчок. После перезапуска 2/5 ци и одна запись расхода.";
});


await route("defence",mira,[],async({tap,tab,spell,btn,shot,close,top})=>{
  await tab("Бой");await shot("mage");
  await tap("Показатели магии");await shot("stats");await close();
  await tap(/^Концентрация .*Паутина/);await shot("read");await close();
  await tap("II");await tap(spell("web"));await shot("web");await close();
  await tap("Все");await tap("Завершить ход");await tap(spell("shield"));await tap("Наложить «Щит»");
  await top();await expect(btn("КД 18")).toBeVisible();
  const shield=await shot("protection");
  assert.equal(shield.concentration,"web");assert.equal(shield.turn.reaction,"Щит");
  await tap("КД 18");await shot("armor");await close();
  await tap(/^Концентрация .*Паутина/);await shot("cube");await close();
  await tap("Следующий ход");await expect(btn("КД 13")).toBeVisible();await tab("Умения");await shot("wizard");
});
await route("wizard-fire",mira,[],async({tab,tap,spell,shot,close,wait})=>{
  await tab("Бой");await tap("III");
  await tap(spell("fly"));await shot("fly");await close();
  await tap(spell("fireball"));await shot("fire");await tap("Наложить и бросить 8к6");
  await wait(32);const end=await shot("fireResult");
  assert.equal(end.history.length,1);assert.equal(end.history[0].faces.length,8);
  assert.match(end.history[0].verdict,/16/);assert.equal(end.concentration,"web");assert.equal(end.slots[2],2);
});
await route("wizard-bolt",mira,[],async({tab,tap,loc,spell,shot,wait})=>{
  await tab("Бой");await tap(spell("fire-bolt"));await shot("bolt");await tap("Наложить и бросить к20");
  await wait(18);await shot("boltHit");await tap(loc(".roll .hit"));await wait(12);
  const end=await shot("boltDamage");
  assert.equal(end.history.length,2);assert.deepEqual(end.slots,mira.slotsUsed);
});
await route("wizard-darts",mira,[],async({tab,tap,spell,shot,wait,loc})=>{
  await tab("Бой");await tap(spell("magic-missile"));await shot("missile");await tap("Обычная II 2/3");
  await tap("Наложить и бросить 1к4 + 1");await wait(4);
  await expect(loc(".roll .result-bonus")).toHaveText("+1");
  const end=await shot("missileDamage");
  assert.equal(end.history.length,1);assert.equal(end.history[0].faces.length,1);
  assert.match(end.history[0].verdict,/16/);assert.equal(end.slots[1],2);
});
await route("wizard-book",mira,[],async({page,tab,tap,loc,spell,shot,close,reload,top})=>{
  await tab("Магия");await shot("book");await tap("Подготовка");
  const expand=loc(".rest-book .rest-die[aria-expanded=false]");
  if(await expand.count())await tap(expand);
  await expect(spell("fireball")).toBeInViewport({ratio:0.98});
  await expect(spell("fly")).toBeInViewport({ratio:0.98});
  await shot("prepare");
  await tap(spell("fireball"));await shot("detail");await close();
  await tap(page.getByRole("checkbox",{name:"Подготовка · Огненный шар"}));
  await tap("Завершить отдых и подготовить");await reload();await tab("Бой");await tap("III");
  await expect(spell("fireball")).toHaveCount(0);await expect(spell("fly")).toBeVisible();await top();await shot("onlyFly");
});
await route("wizard-rest",mira,[],async({tab,tap,btn,shot,top})=>{
  await tab("Бой");await tap("Отдых");await shot("rest");await tap("I · ячейка 1");
  await shot("rcost");await tap("II · ячейка 1");await expect(btn("III · ячейка 1")).toBeDisabled();
  await tap("Завершить отдых и восстановить");await tap("Готово");await top();
  const end=await shot("recovered");assert.deepEqual(end.slots.slice(0,3),[0,0,1]);assert.ok(!end.concentration);
});

for(const hero of [bard,warlock]) {
  const isBard=hero===bard, name=isBard?"bard":"warlock";
  await route("seven-"+name,hero,["REF-14"],async({tab,loc,btn,card,tap,shot,reload,record,spell,page})=>{
    const sections=["Лист","Бой","Магия","Вещи","Умения","Лор","Заметки"];
    await expect(loc(".bottomnav button")).toHaveText(sections);
    await expect(loc('.player-badge [data-art="badge:'+(isBard?"lore":"fiend")+'"] img')).toBeVisible();
    for(const [i,title] of sections.entries()){
      await tab(title);
      const s=await shot(name+"-"+(i+1));assert.equal(s.tab.trim(),title);
    }
    await tab("Бой");
    if(isBard) {
      await tap(/^Вдохновить/);
      await card.getByLabel("Союзник").fill("Лев");await card.getByLabel("Расстояние, фт").fill("30");
      await card.getByLabel("Цель меня слышит").check();
      record("Лев слышит барда в 30 футах");await shot("bard-choice");
      await tap(/Передать к8/);await shot("bard-die");await tap("Готово");
      const paid=await shot("bard-paid");
      assert.equal(paid.used["bardic-inspiration"],4);assert.match(paid.turn.bonus,/Вдохновить/);
      assert.ok(paid.slots.every(v=>!v));
    } else {
      await tap(spell("hex"));
      await card.getByLabel("Цель 1").fill("Огр");record("Сглаз на огра, Договор II");
      await shot("warlock-choice");await tap("Наложить «Сглаз»");
      await expect(btn(/Договор II 1\/2/).first()).toBeVisible();
      const paid=await shot("warlock-paid");
      assert.equal(paid.pact,1);assert.equal(paid.concentration,"hex");
      assert.equal(paid.history.length,0);assert.ok(paid.slots.every(v=>!v));
    }
    await reload();await tab("Бой");const after=await shot(name+"-reopened");
    if(isBard)assert.equal(after.used["bardic-inspiration"],4);else assert.equal(after.pact,1);
    await tap("Отдых");await shot(name+"-forecast");await tap("Завершить короткий отдых");
    await tap("Готово");await reload();await tab("Бой");
    const result=await shot(name+"-rested");
    assert.equal(result.pact,0);assert.equal(result.used["bardic-inspiration"]??0,0);
    assert.ok(result.slots.every(v=>!v));
    return isBard ? "Семь вкладок. Лира передала к8 Льву в 30 футах за бонус. Вдохновение 1/4 → 0/4. Повторный вход сохранил расход, короткий отдых вернул 4/4. Обычные ячейки целы." :
      "Семь вкладок. Рей применил Сглаз через Договор II, 2/2 → 1/2. Урон без попадания не бросался. Остаток сохранился до отдыха, после отдыха и повторного входа 2/2.";
  });
}
await browser.close();
if(!options.length) {
  const missing=reference.filter(n=>!matches.has(n));
  if(missing.length || process.exitCode) {console.error("Недостающие пары",missing);process.exitCode=1;}
  else{
    assert.equal(matches.size,41);
    await writeFile(resolve(folder,"index.json"),JSON.stringify(Object.fromEntries(matches),null,2)+"\n");
    await writeFile(resolve(folder,"ledger.json"),JSON.stringify(ledger,null,2)+"\n");
    console.log("Все 41 состояния 430 × 932 записаны");
  }
}
