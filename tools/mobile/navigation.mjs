// Native phone Back, including a reload while the second help layer is open.
import { phoneFrame } from "./frame.mjs";
import { chromium, webkit, expect } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { seedCharacter, waitRoll, expectNoGarbage } from "../../e2e/helpers.ts";
import { leo } from "./profiles.mjs";
import assert from "node:assert/strict";

const baseURL=process.env.MOBILE_URL ?? "http://localhost:5174";
const root=resolve("test-results/mobile/navigation");
const records=[], viewport={width:390,height:844};
await mkdir(root,{recursive:true});
for(const launcher of [chromium,webkit]) {
  const name=launcher.name();
  const driver=await launcher.launch(name==="chromium" ? {executablePath:process.env.CHROMIUM_PATH||undefined} : {});
  const engine=name+" "+driver.version();
  const ctx=await driver.newContext({baseURL,isMobile:true,hasTouch:true,locale:"ru-RU",reducedMotion:"reduce",
    viewport,screen:viewport,deviceScaleFactor:1,recordVideo:{dir:root,size:viewport}});
  const p=await ctx.newPage();
  p.setDefaultTimeout(9000);
  const evidence=[], data={engine,viewport,steps:[],errors:[]};
  p.on("pageerror",e=>data.errors.push(e.message));
  const dialogs=p.locator("dialog[open]");
  const nav=p.locator(".bottomnav");
  const battle=nav.getByRole("button",{name:"Бой",exact:true});
  const blade=p.locator('[data-attack="psy"] .game-row-main');
  const capture=async(tag,n)=>{
    await expect(dialogs).toHaveCount(n);
    await expect.poll(()=>p.evaluate(()=>history.state?.__sheetLayer??0)).toBe(n);
    await expectNoGarbage(p,tag);
    const state=await p.evaluate(async()=>{
      await document.fonts.ready;
      await Promise.allSettled([...document.images].map(i=>i.decode()));
      const {state}=JSON.parse(localStorage.getItem("dnd-sheet-v1"));
      const hero=state.chars[state.currentId];
      return {active:document.activeElement.getAttribute("aria-label"),tab:document.querySelector(".bottomnav [aria-current]").innerText,
        history:state.history,turn:hero.turn,ki:hero.used.ki,attack:hero.pendingAttack,
        depth:history.state?.__sheetLayer??0,dialogs:[...document.querySelectorAll("dialog[open] h2")].map(n=>n.innerText)};
    });
    const file=name+"-"+tag+".png";
    await phoneFrame(p,{path:resolve(root,file)});
    evidence.push("navigation/"+file);
    data.steps.push({tag,...state});
    return state;
  };
  try {
    await p.addInitScript(()=>{
      const real=crypto.getRandomValues.bind(crypto);
      crypto.getRandomValues=a=>{
        if(a instanceof Uint32Array && a.length===1){a[0]=Math.floor(.51*2**32);return a;}
        return real(a);
      };
    });
    await seedCharacter(p,leo);
    await battle.tap();await blade.tap();await waitRoll(p);
    const before=await capture("attack",1);
    assert.equal(before.history[0].total,17);
    await p.locator(".roll-info").tap();await capture("nested",2);
    await p.reload();await nav.waitFor();
    const renewed=await capture("reload",0);
    assert.equal(renewed.attack.last.id,before.history[0].id);
    await battle.tap();
    await p.getByRole("button",{name:"Отдых",exact:true}).tap();
    await capture("rest",1);
    await p.goBack();
    const after=await capture("back",0);
    assert.equal(after.tab,"Бой");
    await blade.tap();await waitRoll(p);
    const resumed=await capture("same",1);
    assert.deepEqual(resumed.history,before.history);
    assert.equal(resumed.ki,2);assert.equal(resumed.turn.attacks,1);
    await p.locator(".roll-info").tap();await capture("detail",2);
    await p.goBack();await capture("return",1);
    await p.getByRole("button",{name:"Промах",exact:true}).tap();
    const end=await capture("finish",0);
    assert.equal(end.attack,undefined);
    assert.equal(end.ki,2);
    assert.deepEqual(end.history,before.history);
    assert.equal(end.turn.attacks,1);
    console.log(engine,data.steps.length,"OK");
  } catch (e) {
    data.errors.push(e.message.slice(0,280));
    console.error(engine,e.message.slice(0,480),e.stack.split("\n").find(l=>l.includes("navigation.mjs")));
  } finally {
    const video=p.video();
    await ctx.close();
    await video.saveAs(resolve(root,name+".webm"));await video.delete();
    await driver.close();
    await writeFile(resolve(root,name+".json"),JSON.stringify(data,null,2)+"\n");
    if(data.errors.length)process.exitCode=1;
    records.push({id:"screen-06",hero:"Лев, Открытая ладонь 5",engine,viewport:"390×844",
      status:data.errors.length?"ошибка":"подтверждено",checks:["ui","action","rules"],
      steps:["Начать атаку кинжалом. Поверх результата открыть справку. Обновить страницу.",
        "Открыть отдых. Один раз нажать «Назад». Вернуться к оружию, проверить прежнюю грань. Открыть справку, вернуться и отметить промах."],
      result:data.errors.length?data.errors.join(" "):"Одно нажатие «Назад» закрывает одну карточку. После перезапуска сохранились результат 17, первая атака и 3/5 ци. Промах снял ожидание без повторного броска.",
      evidence:["navigation/"+name+".json","navigation/"+name+".webm",...evidence],script:"tools/mobile/navigation.mjs"});
  }
}
await writeFile(resolve(root,"ledger.json"),JSON.stringify(records,null,2)+"\n");
