// Usage: node tools/mobile/control.mjs [case...], on a running local mobile build.
import { smallest, referencePhone } from "./viewports.mjs";
import { phoneFrame } from "./frame.mjs";
import { chromium, expect } from "@playwright/test";
import { writeFile, mkdir } from "node:fs/promises";
import { narrate } from "./narrate.mjs";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import { seedCharacter, waitRoll, expectNoGarbage } from "../../e2e/helpers.ts";
import { leo, bard, mira } from "./profiles.mjs";

const baseURL = process.env.MOBILE_URL || "http://localhost:5174";
const output = resolve("test-results/mobile/control");
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined});
const only = process.argv.slice(2);
const ledger = [];
async function exercise(key, ids, hero, title, steps, test, reducedMotion = "reduce", width = referencePhone.width, height = referencePhone.height) {
  if (only.length && !only.includes(key)) return;
  const path = resolve(output, key);
  await mkdir(path, {recursive:true});
  const viewport = {width,height};
  const context = await browser.newContext({baseURL, viewport, screen:viewport, locale:"ru-RU",
    hasTouch:true, isMobile:true, reducedMotion, recordVideo:{dir:path, size:viewport}});
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  page.setDefaultTimeout(12500);
  page.setDefaultNavigationTimeout(60000);
  const engine = "Chromium " + browser.version();
  const record = {key, ids, hero:title, steps, engine, viewport, reducedMotion, states:[], errors:[]};
  const evidence = ["timeline.json","phone.webm"];
  page.on("pageerror", err=>record.errors.push(err.message));
  page.on("console", msg=>{ if(msg.type()==="error") record.errors.push(msg.text().slice(0,400)); });
  const loc = s=>page.locator(s), btn = name=>page.getByRole("button",{name, exact:typeof name==="string"});
  const tab = name=>loc(".bottomnav").getByRole("button",{name,exact:true}).tap();
  const dialog = loc("dialog[open]"), roll = loc("dialog.roll[open]");
  const blade = loc('[data-attack="psy"] .game-row-main');
  const stun = roll.locator(".roll-rider .game-row-main");
  const info = roll.locator(".roll-rider .game-row-info");
  const state = ()=>page.evaluate(()=>{
    const { state:s }=JSON.parse(localStorage.getItem("dnd-sheet-v1"));
    const c=s.chars[s.currentId];
    const active = document.activeElement;
    return {id:s.currentId, name:c?.name, inventory:c?.inventory?.map(i=>({id:i.uid,note:i.notes})),
      notes:c?.notes, used:c?.used, turn:c?.turn, slots:c?.slotsUsed, concentration:c?.concentration,
      history:s.history, pending:c?.pendingAttack, y:scrollY, time:Math.round(performance.now()),
      active:active.getAttribute("aria-label") || active.innerText?.slice(0,90),
      dialogs:Array.from(document.querySelectorAll("dialog[open] h2"),n=>n.innerText),
      events:window.inputLog, transitions:window.diceLog};
  });
  async function capture(tag) {
    await page.evaluate(async()=>{
      await document.fonts.ready;
      await Promise.allSettled([...document.images].map(im=>im.decode()));
      await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
    });
    const sample=await state();
    record.states.push({tag,...sample});
    evidence.push(tag+".png");
    await phoneFrame(page,{path:resolve(path,tag+".png")});
    await expectNoGarbage(page,tag);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    return sample;
  }
  async function touch(target, kind) {
    await target.evaluate(n=>n.scrollIntoView({behavior:"instant",block:"center"}));
    const b=await target.boundingBox(), x=b.x+b.width/2, y=b.y+b.height/2;
    const send=(type,dy=0)=>cdp.send("Input.dispatchTouchEvent",{type,
      touchPoints:["touchEnd","touchCancel"].includes(type) ? [] : [{x,y:y-dy,id:4}]});
    await send("touchStart");
    if (kind==="drag") {
      await send("touchMove",15);
      await page.waitForTimeout(60);
      await send("touchMove",74);
      await send("touchMove",100);
    }
    if (kind==="cancel") await send("touchCancel");
    await page.waitForTimeout(560);
    if(kind!=="cancel") await send("touchEnd");
    await page.waitForTimeout(80);
  }
  async function rapid(target) {
    await target.scrollIntoViewIfNeeded();
    const b=await target.boundingBox(), x=b.x+b.width/2, y=b.y+b.height/2;
    // Queue both taps on the same CDP session. Waiting for the first render here
    // can turn the second tap into a separate dismissal of the roll under load.
    const from=await page.evaluate(()=>window.inputLog.length);
    await Promise.all(["touchStart","touchEnd","touchStart","touchEnd"].map(type=>
      cdp.send("Input.dispatchTouchEvent",{type,touchPoints:type==="touchStart"?[{x,y,id:4}]:[]})));
    const downs=await page.evaluate(from=>window.inputLog.slice(from).filter(e=>e.event==="pointerdown"),from);
    assert.equal(downs.length,2);
    for(const down of downs){
      assert.ok(down.trusted&&down.pointer==="touch");
      assert.ok(Math.abs(down.x-x)<1&&Math.abs(down.y-y)<1);
    }
  }
  const escape=()=>page.keyboard.press("Escape");
  const wait=()=>waitRoll(page);
  try {
    await page.addInitScript(()=>{
      // Fixed legal test faces only. Preserve all other calls, including ID creation.
      const original=crypto.getRandomValues.bind(crypto);
      crypto.getRandomValues=a=>{
        if(a instanceof Uint32Array && a.length===1){a[0]=Math.floor(.51*2**32);return a;}
        return original(a);
      };
      window.inputLog=[]; window.diceLog=[];
      for(const name of ["pointerdown","pointerup","pointercancel","click","focusin","popstate"]) {
        window.addEventListener(name,e=>window.inputLog.push({ms:Math.round(performance.now()),event:name,
          target:e.target?.closest?.("button,input,dialog")?.className?.toString().slice(0,80),
          x:e.clientX,y:e.clientY,trusted:e.isTrusted,detail:e.detail,pointer:e.pointerType}),true);
      }
      let last="";
      new MutationObserver(()=>{
        const roll=document.querySelector("dialog.roll[open]");
        const value=roll ? [roll.querySelector("h2")?.innerText,roll.querySelector(".total")?.textContent,
          roll.querySelectorAll(".die.rolling").length,roll.querySelector('[role="status"]')?.textContent] : [];
        const key=JSON.stringify(value);
        if(last!==key){window.diceLog.push({ms:Math.round(performance.now()),value});last=key;}
      }).observe(document,{childList:true,attributes:true,characterData:true,subtree:true});
    });
    await seedCharacter(page,hero);
    await loc(".bottomnav").waitFor();
    record.result=await test({page,cdp,loc,btn,tab,dialog,roll,blade,stun,info,state,capture,touch,rapid,escape,wait,record});
    assert.equal(record.errors.length,0,"Ошибка страницы "+record.errors[0]);
    console.log(key,"OK",record.result);
  } catch (error) {
    record.errors.push(error.stack.slice(0,2000));
    record.result="Ошибка. "+error.message.slice(0,500);
    console.error(key,record.errors.at(-1));
    await capture("failure").catch(()=>{});
    process.exitCode=1;
  } finally {
    const video=page.video();
    await context.close();
    await video.saveAs(resolve(path,"phone.webm"));
    await video.delete();
    await writeFile(resolve(path,"timeline.json"),JSON.stringify(record,null,2)+"\n");
    for(const id of ids) ledger.push({id, status:record.errors.length?"ошибка":"подтверждено",hero:title,steps,
      result:record.result, evidence:evidence.map(n=>"control/"+key+"/"+n), checks:["ui","action","rules"],
      script:"tools/mobile/control.mjs", engine, viewport:width+"×"+height, motion:reducedMotion});
  }
}
const monk="Лев, монах Открытой ладони 5";
const check17=s=>{
  assert.equal(s.history.length,1); assert.equal(s.history[0].total,17);
  assert.equal(s.history[0].face,11); assert.equal(s.turn.attacks,1);
  assert.equal(s.used.ki,2); assert.equal(s.pending.last.id,s.history[0].id);
};
await exercise("gesture",["UI-03"],leo,monk,
  ["Прижать кинжал, сместить палец на 15, 74 и 100 px. Не отпускать до конца задержки.",
    "Повторить с отменой касания. Проверить журнал до первого обычного тапа."],
  async ({tab,capture,blade,dialog,touch,wait})=>{
    await tab("Бой");
    const initial=await capture("start");
    for(const method of ["drag","cancel"]){
      await touch(blade,method);
      await expect(dialog).toHaveCount(0);
      const s=await capture(method);
      assert.equal(s.history.length,0); assert.deepEqual(s.turn,initial.turn);
      assert.deepEqual(s.used,initial.used);
      if(method==="drag") assert.ok(s.y>0);
      assert.ok(s.events.some(e=>e.event==="pointercancel"));
    }
    await blade.tap();
    await wait();
    check17(await capture("tap"));
    return "Прокрутка и прерванный контакт не открыли справку и не создали броска. Первый тап дал единственную атаку 11 + 6 = 17.";
  });
for(const motion of ["reduce","no-preference"]){
  await exercise("rider-"+motion,["UI-02","UI-07","REF-03"],leo,monk,
    ["Удержать кинжал. Прочитать диапазон, вернуться. Коснуться кинжала, выбрать оглушение, удержать и закрыть системной кнопкой назад.",
      "Уменьшить высоту экрана, прокрутить результат. Открыть то же описание отдельной кнопкой и закрыть. Подтвердить попадание."],
    async ({page,tab,blade,stun,info,touch,capture,dialog,roll,wait,escape})=>{
      await tab("Бой");
      await touch(blade,"hold");
      await expect(dialog).toContainText(/7\s*[–—-]\s*27/);
      const start=await capture("blade");
      assert.equal(start.history.length,0); assert.equal(start.used.ki,2);
      await escape();
      await expect(blade).toBeFocused();
      await blade.tap(); await wait();
      check17(await capture("attack"));
      await stun.tap();
      await expect(stun).toHaveAttribute("aria-pressed","true");
      await touch(stun,"hold");
      await expect(dialog).toHaveCount(2);
      check17(await capture("explain"));
      await page.goBack();
      await expect(dialog).toHaveCount(1);
      await expect(stun).toBeFocused();
      await expect(stun).toHaveAttribute("aria-pressed","true");
      check17(await capture("back"));
      // Keep screen.width/height and change only the visible part, as when
      // the browser raises its keyboard over a fixed portrait page.
      await page.evaluate(()=>{
        Object.defineProperty(visualViewport,"height",{value:390,configurable:true});
        visualViewport.dispatchEvent(new Event("resize"));
      });
      await expect(roll).toHaveAttribute("data-short","");
      const distance=await roll.locator(".sheet").evaluate(n=>{n.scrollTo(0,n.scrollHeight);return n.scrollTop;});
      assert.ok(distance>0);
      await info.tap(); await expect(dialog).toHaveCount(2);
      await capture("info");
      await escape();
      await expect(info).toBeFocused();
      await expect(stun).toHaveAttribute("aria-pressed","true");
      check17(await capture("scroll"));
      await page.evaluate(()=>{
        delete visualViewport.height;
        visualViewport.dispatchEvent(new Event("resize"));
      });
      await expect(roll).not.toHaveAttribute("data-short","");
      await roll.locator(".hit").tap();
      await expect(roll.locator(".die")).toHaveCount(4);
      await wait();
      const end=await capture("damage");
      assert.equal(end.history.length,2);
      assert.deepEqual(end.history[0].groups.map(g=>g.total),[7,12]);
      assert.deepEqual(end.history[0].faces.map(f=>f.v),[4,4,4,4]);
      assert.equal(end.history[0].total,19);assert.equal(end.used.ki,3);
      await expect(roll.locator('[role="status"]')).toHaveText("Итог 19. колющий 7. психическая энергия 12");
      const colors=await roll.locator(".die").evaluateAll(nodes=>nodes.map(n=>getComputedStyle(n).color));
      assert.equal(new Set(colors).size,2); assert.equal(new Set(colors.slice(1)).size,1);
      const active=end.transitions.filter(t=>t.value[2]>0);
      if(motion==="reduce") {
        assert.equal(active.length,0);
        assert.ok(!end.transitions.some(t=>t.value[1]==="…"));
      } else {
        assert.ok(active.some(t=>t.value[2]===1) && active.some(t=>t.value[2]===4));
      }
      return "Диапазон 7–27. Два возврата к исходной кнопке, 17 и выбор сохранены при 3/5 ци. Попадание списало одну ци. Грани 4, 4, 4, 4 дали 7 колющего и 12 психической энергии, диктору доступен итог 19. "+(active.length?"Записана анимация обеих серий.":"Результат сразу, без промежуточного состояния.");
    },motion);
}


for(const simulated of [false,true]) {
  await exercise(simulated?"reader":"keyboard",["UI-09"],leo,monk,
    [simulated?"Пройти активную карточку виртуальным диктором Guidepup и нажать закрытие в каждой.":"Открыть справку клавишей Enter. Два раза выйти через Escape.",
      "Проверить доступное имя и активный элемент, изоляцию заднего плана, число бросков."],
    async ({page,cdp,tab,blade,info,dialog,capture,wait,escape,record})=>{
      async function inspect(name) {
        const {nodes}=await cdp.send("Accessibility.getFullAXTree");
        const rows=nodes.filter(n=>!n.ignored && ["button","dialog","status"].includes(n.role.value));
        const tree=rows.map(n=>[n.role.value,n.name?.value]);
        (record.accessibility??=[]).push({name,tree});
        assert.equal(tree.filter(r=>r[0]==="dialog" && r[1]===name).length,1);
        assert.ok(!tree.some(r=>["Меню","Состояния","Кубы","Отдых","Завершить ход"].includes(r[1])));
        for(const key of ["Tab","Shift+Tab"]) {
          await page.keyboard.press(key);
          assert.ok(await dialog.last().evaluate(n=>n.contains(document.activeElement)));
        }
      }
      await tab("Бой");
      await blade.focus();
      await page.keyboard.press("Enter");
      await wait();
      await inspect("Психический кинжал");
      if(simulated) {
        record.attack=await narrate(page);
        assert.equal(record.attack.filter(x=>x.includes("Психический кинжал")).length,1);
        assert.equal(record.attack.filter(x=>x.includes("Итог 17")).length,1);
      }
      check17(await capture("result"));
      await info.focus();
      if(simulated)record.operate=await narrate(page,"button, Описание. Ошеломляющий удар, has popup dialog");
      else await page.keyboard.press("Enter");
      await expect(dialog).toHaveCount(2);
      await inspect("Ошеломляющий удар");
      const inner=await capture("inner");
      check17(inner);
      if(simulated){
        const events=inner.events.filter(e=>e.target==="game-row-info");
        assert.ok(events.some(e=>e.event==="pointerdown"&&!e.trusted&&e.x===0&&e.y===0));
        assert.equal(events.filter(e=>e.event==="click").length,1);
      }
      if(simulated) {
        record.help=await narrate(page);
        record.exitHelp=await narrate(page,"button, Закрыть");
      } else await escape();
      await expect(dialog).toHaveCount(1);
      await expect(info).toBeFocused();
      check17(await capture("returned"));
      if(simulated) record.exitAttack=await narrate(page,"button, Закрыть");
      else await escape();
      await expect(dialog).toHaveCount(0);
      await expect(blade).toBeFocused();
      check17(await capture("closed"));
      return (simulated?"Виртуальный диктор Guidepup прочитал заголовок и итог 17 по одному разу. Обе кнопки закрытия активированы диктором. ":"Клавиши Enter и Escape работают по одному уровню. ")+
        "Фокус вернулся к описанию оглушения, затем к кинжалу. Навигации листа в доступных действиях диалога нет. Одна незавершённая попытка.";
    });
}
const notesHero={...leo,inventory:[...leo.inventory,...Array.from({length:14},(_,i)=>({
  ...leo.inventory[6],uid:"dagger-"+i,stats:{name:"Кинжал №"+(i+1)},notes:"Кинжал из партии кузнеца. Бирка №"+(i+1),
}))]};
await exercise("notes",["UI-10","REF-13"],notesHero,"Лев, личный текст и 15 заметок на вещах",
  ["Искать «нетсовпадений», затем очистить запрос. Искать «кинжал». Прокрутить до последней записи, открыть и вернуться.",
    "Сверить ввод, положение последнего результата, личные записи и заметки предметов."],
  async({page,loc,btn,tab,dialog,capture,escape})=>{
    await tab("Заметки");
    await btn("Искать в заметках").tap();
    const query=page.getByLabel("Текст или предмет");
    await query.fill("нетсовпадений");
    await expect(loc(".notes-status")).toContainText("Совпадений нет");
    const before=await capture("empty");
    await btn("Очистить запрос").tap();
    await expect(query).toHaveValue("");
    await expect(page.getByLabel("Заметки персонажа")).toHaveValue(leo.notes);
    await query.fill("кинжал");
    await expect(loc(".notes-hit")).toHaveCount(1);
    const hits=loc(".item-note");
    await expect(hits).toHaveCount(15);
    await capture("matches");
    const bottom=hits.last();
    await bottom.evaluate(n=>n.scrollIntoView({block:"center",behavior:"instant"}));
    await expect(bottom).toContainText("Бирка №14");
    assert.ok(await bottom.evaluate(n=>n.getBoundingClientRect().bottom<=document.querySelector(".bottomnav").getBoundingClientRect().top));
    const opened=await capture("bottom");
    assert.ok(opened.y>0);
    await bottom.tap();
    await expect(dialog).toHaveCount(1);
    await expect(dialog).toContainText("Кинжал №14");
    await capture("detail");
    await escape();
    await expect(bottom).toBeFocused();
    await expect(query).toHaveValue("кинжал");
    const back=await capture("back");
    assert.ok(Math.abs(back.y-opened.y)<2);
    await btn("Очистить запрос").tap();
    const end=await capture("cleared");
    assert.deepEqual(end.inventory,before.inventory);
    assert.equal(end.notes,before.notes);
    return "Пустая выдача очищается. По запросу одна личная запись и 15 предметов. Кинжал №14 над навигацией, возврат к той же кнопке и позиции "+back.y+" px. Все тексты остались на месте.";
  },"reduce",smallest.width,smallest.height);
await exercise("dice",["combat-13"],leo,monk,
  ["Выбрать преимущество. В Кубах ввести 101к6 и исправить на 13к6. Раскрыть разбор.",
    "Проверить выбранный режим, перезагрузить и открыть историю."],
  async({page,loc,btn,roll,capture,escape,wait})=>{
    await loc(".mode-btn").tap(); await btn("С преимуществом").tap();
    await btn("Кубы").tap();
    const field=page.getByLabel("Формула броска");
    await field.fill("101к6"); await field.press("Enter");
    await expect(field).toHaveValue("101к6");
    await expect(field).toHaveAttribute("aria-invalid","true");
    await expect(loc(".dice-tray .bad-box")).toContainText("100");
    assert.equal((await capture("invalid")).history.length,0);
    await field.fill("13к6");await field.press("Enter");await wait();
    await expect(roll.locator(".die")).toHaveCount(12);
    await expect(roll.locator(".dice-row .faint")).toHaveText("+1");
    await roll.locator("summary").tap();
    const saved=await capture("details");
    assert.equal(saved.history[0].total,52);
    assert.deepEqual(saved.history[0].faces.map(f=>f.v),Array(13).fill(4));
    await expect(roll.locator(".result-details")).toContainText(Array(13).fill(4).join(", "));
    await escape(); await escape();
    await expect(loc(".mode-btn")).toHaveClass(/advantage/);
    await capture("retained");
    await page.reload();
    await btn("Кубы").tap();
    await expect(loc(".dice-history .val")).toHaveText("52");
    const after=await capture("reopened");
    assert.deepEqual(after.history,saved.history);
    assert.ok(!after.turn?.action);
    return "101к6 сохранено при ошибке. После исправления видны 12 костей и +1, разбор 13 × 4 = 52. Преимущество на следующий к20 осталось. После перезапуска запись та же, действие свободно.";
  });
await exercise("hero",["screen-01"],bard,"Лира, бард 5 и Лев, монах 5",
  ["Записать бросок Лиры и включить преимущество. Открыть меню и вернуться. Через имя выбрать Льва.",
    "Проверить обычный режим и первый бросок Силы. Открыть общую историю."],
  async({page,loc,btn,dialog,wait,escape,capture})=>{
    await page.evaluate(leo=>{
      const raw=JSON.parse(localStorage.getItem("dnd-sheet-v1"));
      raw.state.chars[leo.id]={...raw.state.chars[raw.state.currentId],spells:[],...leo};
      localStorage.setItem("dnd-sheet-v1",JSON.stringify(raw));
    },leo);
    await page.reload();
    await btn(/^ХАР /).tap(); await wait(); await escape();
    await loc(".mode-btn").tap(); await btn("С преимуществом").tap();
    await btn("Меню").tap();
    const first=await capture("menu");
    assert.equal(first.history.length,1);
    await escape(); await expect(loc(".mode-btn")).toHaveClass(/advantage/);
    await capture("retained");
    await btn("Сменить героя · Лира").tap();
    await capture("heroes");
    await loc("button.card").filter({hasText:"Лев"}).tap();
    await expect(btn("к20 обычно")).toBeVisible();
    await expect(dialog).toHaveCount(0);
    const leoStart=await capture("monk");
    assert.equal(leoStart.id,leo.id);assert.equal(leoStart.used.ki,2);
    await btn(/^СИЛ /).tap(); await wait();
    const next=await capture("first-roll");
    assert.equal(next.history[0].total,12);
    assert.equal(next.history[0].faces.length,1);
    assert.deepEqual(next.history[1],first.history[0]);
    assert.ok(!next.turn?.action);assert.equal(next.used.ki,2);
    await escape();await btn("Кубы").tap();
    await expect(loc(".dice-history .li")).toHaveCount(2);
    await capture("shared");
    return "Закрытие меню сохранило преимущество Лиры. У Льва свой запас 3/5 ци и обычная проверка 11 + 1 = 12. В истории обе записи без повтора.";
  });

await exercise("unavailable",["UI-06"],{...leo,classes:[{...leo.classes[0],level:1,subclassId:null}],asi:{},used:{},hp:{...leo.hp,current:10}},
  "Лев, монах 1, до получения Ци",["Открыть Бой и просмотреть весь список действий до уровня получения Шквала."],
  async({loc,tab,btn,capture})=>{
    await tab("Бой");
    await expect(loc('[data-art^="feature:flurry-of-blows"]')).toHaveCount(0);
    await expect(btn(/^Шквал ударов/)).toHaveCount(0);
    const s=await capture("no-right");assert.equal(s.history.length,0);
    return "На первом уровне в бою нет строки Шквала ударов и недоступного для героя запаса ци.";
  });
await exercise("exhausted",["UI-06"],{...leo,used:{ki:5},turn:{action:"Атака",attacks:2,once:{"attack:attempt":2,"attack:monk":2}}},monk+" без ци",
  ["После Атаки проверить объяснение при 0/5. Завершить короткий отдых с медитацией 30 минут.",
    "Сделать обе атаки, закрыть их как промахи. Использовать Шквал один раз."],
  async({loc,dialog,tab,btn,escape,blade,wait,capture})=>{
    await tab("Бой");
    const row=loc('.game-row:has([data-art^="feature:flurry-of-blows"])').first();
    await expect(row).toHaveAttribute("data-muted","true");
    await capture("empty");await row.locator(".game-row-main").tap();
    await expect(dialog).toContainText("Нет ци");
    const refused=await capture("reason");
    assert.equal(refused.used.ki,5);assert.equal(refused.history.length,0);
    await escape();
    await btn("Отдых").tap();
    await expect(dialog).toContainText("0/5 → 5/5");
    await capture("forecast");
    await btn("Завершить короткий отдых").tap();await btn("Готово").tap();
    const fresh=await capture("rest");assert.equal(fresh.used.ki??0,0);
    for(let i=0;i<2;i++){await blade.tap();await wait();await btn("Промах").tap();}
    await expect(row).not.toHaveAttribute("data-muted","true");
    await capture("possible");
    await row.locator(".game-row-main").tap();await wait();
    const active=await capture("paid");
    assert.equal(active.used.ki,1); assert.equal(active.turn.pool.left,1);
    assert.equal(active.turn.bonus,"Шквал ударов");assert.equal(active.history.length,3);
    return "При 0/5 строка показывает «Нет ци» без списания. Отдых с медитацией вернул 5/5. После двух атак Шквал дал первый бросок, 4/5 ци и ещё одну попытку за тот же бонус.";
  });
await exercise("fire",["UI-01","UI-04"],mira,"Мира, волшебница Воплощения 5",
  ["Открыть Огненный шар в книге, подготовке и бою. Сверить файл и назначение правой части строки. Открыть и закрыть без оплаты.",
    "Дважды коснуться одной точки главной кнопки при последней ячейке III. Проверить результат, Бой и Магию."],
  async({loc,dialog,tab,btn,roll,capture,rapid,wait,escape,record})=>{
    const fire=loc('.game-row-main:has([data-art="spell:fireball"])');
    const slots=[];
    await tab("Магия");
    async function look(tag) {
      const target=fire.last();
      await target.evaluate(n=>n.scrollIntoView({behavior:"instant",block:"center"}));
      const observed=await target.evaluate(n=>{
        const row=n.parentElement, img=n.querySelector('[data-art="spell:fireball"] img');
        return {src:img?.getAttribute("src"), controls:[...row.querySelectorAll("button,input,[role=checkbox]")].map(b=>
          ({name:b.getAttribute("aria-label") || b.innerText,role:b.getAttribute("role")||b.type}))};
      });
      assert.ok(observed.src);
      (record.forms??=[]).push({tag,...observed});
      const before=await capture(tag);
      slots.push(before.slots[2]);
      await target.tap();
      await expect(dialog.last()).toContainText("Огненный шар");
      const card=await capture(tag+"-card");
      slots.push(card.slots[2]);
      assert.equal(card.history.length,0);
      await escape();
    }
    await look("book");
    await btn("Подготовка").tap();
    const expand=loc(".rest-book .rest-die[aria-expanded=false]");
    if(await expand.count()) await expand.tap();
    await look("preparing");await escape();
    await tab("Бой");await look("battle");
    assert.equal(new Set(record.forms.map(r=>r.src)).size,1);
    assert.equal(new Set(record.forms.map(r=>JSON.stringify(r.controls))).size,3);
    assert.deepEqual(slots,Array(6).fill(1));
    await fire.first().tap();
    await rapid(btn("Наложить и бросить 8к6"));
    await wait();
    const cast=await capture("spent");
    assert.equal(cast.history.length,1); assert.equal(cast.history[0].total,32);
    assert.equal(cast.turn.action,"Огненный шар"); assert.equal(cast.slots[2],2);
    assert.equal(cast.concentration,"web"); await expect(roll.locator(".die")).toHaveCount(8);
    await escape();
    if(await btn("III").count()) await btn("III").first().tap();
    await expect(loc('[data-spell-level="3"] .game-row[data-muted]')).toHaveCount(2);
    await capture("combat-spent");
    await tab("Магия");
    await fire.last().evaluate(n=>n.scrollIntoView({block:"center",behavior:"instant"}));
    await fire.last().tap();
    await expect(dialog.last()).toContainText("Огненный шар");
    const after=await capture("book-spent");
    assert.equal(after.slots[2],2);assert.deepEqual(after.history,cast.history);
    return "Файл Шара одинаков в трёх строках. Чтение не списало ячейку. Два касания дали одно действие, один результат 32 и 8 граней. III 1/2 → 0/2, Паутина сохранилась. Проверены Бой и Магия.";
  });
await browser.close();
if(!only.length) await writeFile(resolve(output,"ledger.json"),JSON.stringify(ledger,null,2)+"\n");
