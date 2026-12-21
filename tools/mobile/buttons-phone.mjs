// Real mobile sheet only. The fixture is private to each browser context.
import { chromium, webkit, expect } from "@playwright/test";
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve, relative, sep } from "node:path";
import { createHash } from "node:crypto";
import { seedCharacter } from "../../e2e/helpers.ts";
import { phoneFrame } from "./frame.mjs";
import { leo } from "./profiles.mjs";
import { smallest, largest } from "./viewports.mjs";

const baseURL = process.env.MOBILE_URL ?? "http://127.0.0.1:5174/";
const root = resolve(process.env.BUTTON_TEST_RESULTS ?? "test-results/mobile/buttons");
const engines = { chromium, webkit };
const report = { baseURL, script:"tools/mobile/buttons-phone.mjs", runs: [] };
await mkdir(root, {recursive:true});
for (const name of process.argv.length > 2 ? process.argv.slice(2) : Object.keys(engines)) for (const viewport of [smallest, largest]) {
  const engine = engines[name];
  assert(engine, "Use chromium or webkit");
  const browser = await engine.launch({ executablePath: name === "chromium" ? process.env.CHROMIUM_PATH : undefined });
  const run = { name:name+"-"+viewport.width, engine:name, version:browser.version(), ...viewport, font:100, errors:[], checks:[], frames:[], assets:[] };
  report.runs.push(run);
  const page = await browser.newPage({baseURL, viewport, isMobile:true, deviceScaleFactor:1,
    hasTouch:true, locale:"ru-RU", reducedMotion:"reduce"});
  page.setDefaultTimeout(10500);
  page.on("pageerror", e=>run.errors.push(e.message));
  page.on("response", r=>{
    const path=new URL(r.url()).pathname;
    if (r.ok() && /^\/assets\/index-[^/]+\.(css|js)$/.test(path)) run.assets.push(path);
  });
  const button=(parent,label)=>parent.getByRole("button",{name:label,exact:typeof label==="string"});
  const dialog=page.locator("dialog[open]").last();
  const tab=async name=>button(page.locator(".bottomnav"),name).tap();
  const hero=()=>page.evaluate(()=>{
    const {state:s}=JSON.parse(localStorage.getItem("dnd-sheet-v1"));
    return s.chars[s.currentId];
  });
  const capture=async id=>{
    await page.evaluate(async()=>{await document.fonts.ready;});
    await page.waitForTimeout(160);
    const data=await page.evaluate(()=>{
      const scope=[...document.querySelectorAll("dialog[open]")].at(-1) ?? document;
      const visible=[...scope.querySelectorAll("button")].filter(b=>b.getClientRects().length>0);
      return { count:visible.length, width:innerWidth, height:innerHeight, font:getComputedStyle(document.documentElement).fontSize,
        missing:visible.filter(b=>!b.dataset.button).map(b=>b.outerHTML.slice(0,150)),
        icons:visible.filter(b=>b.dataset.button==="icon"&&!b.getAttribute("aria-label")?.trim()&&!b.getAttribute("aria-labelledby")?.split(/\s+/).some(id=>document.getElementById(id)?.textContent?.trim())).map(b=>b.outerHTML.slice(0,150)),
        excess:document.documentElement.scrollWidth-innerWidth };
    });
    assert(data.count>0);assert.deepEqual(data.missing,[]);assert.deepEqual(data.icons,[]);assert(data.excess<=1);
    assert.deepEqual([data.width,data.height,data.font],[viewport.width,viewport.height,"16px"]);
    const path=resolve(root,run.name+"-"+id+".png");
    const file=relative(resolve("test-results/mobile"),path).split(sep).join("/");
    const bytes=await phoneFrame(page,{path});
    const sample=JSON.parse(await readFile(resolve("test-results/mobile/geometry/samples",file+".json"),"utf8"));
    const sha256=createHash("sha256").update(bytes).digest("hex");
    assert.equal(sample.sha256,sha256);
    assert.equal(sample.file,file);
    if (run.entry.startsWith("./assets/")) assert.equal(sample.bundle,run.entry);
    assert.deepEqual(sample.issues,[]);
    run.frames.push({file,sha256,...data,target:sample.min});
  };
  const gesture=async (target,kind)=>{
    await target.scrollIntoViewIfNeeded();
    await page.waitForTimeout(100);
    const b=await target.boundingBox(),x=b.x+b.width/2,y=b.y+b.height/2;
    if(name==="chromium"){
      const cdp=await page.context().newCDPSession(page);
      try{
        const send=(type,dy=0)=>cdp.send("Input.dispatchTouchEvent",{type,
          touchPoints:type==="touchCancel"||type==="touchEnd"?[]:[{id:1,x,y:y-dy}]});
        await send("touchStart");
        if(kind==="drag")for(const d of [21,55,105]){await send("touchMove",d);await page.waitForTimeout(65);}
        if(kind==="cancel")await send("touchCancel");
        await page.waitForTimeout(620);
        if(kind!=="cancel")await send("touchEnd");
      }finally{await cdp.detach();}
    }else{
      // Mobile WebKit supports tap but not dispatchTouchEvent. Model the
      // PointerEvent handlers, including a cancelled press followed by mouseup.
      await page.mouse.move(x,y);
      const contact=kind==="cancel" && await target.evaluateHandle(el=>{
        const init={bubbles:true};
        el.addEventListener("pointerdown",e=>Object.assign(init,{
          pointerId:e.pointerId,pointerType:e.pointerType,isPrimary:e.isPrimary,
          clientX:e.clientX,clientY:e.clientY
        }),{once:true});
        return init;
      });
      await page.mouse.down();
      try{
        assert.equal(await target.getAttribute("data-holding"),"","press did not arm the hold timer");
        if(kind==="drag"){
          // Move beyond the 10px threshold but stay inside the same button.
          // A native mouseup here also tests suppression of the trailing click.
          assert(b.width>40);
          await page.mouse.move(x+18,y,{steps:3});
        }else if(contact){
          const init=await contact.jsonValue();
          assert(init.isPrimary);
          await target.evaluate((el,init)=>el.dispatchEvent(new PointerEvent("pointercancel",init)),init);
        }
        if(kind!=="hold")assert.equal(await target.getAttribute("data-holding"),null,kind+" left the timer armed");
        await page.waitForTimeout(620);
      }finally{
        await page.mouse.up();
        if(contact)await contact.dispose();
      }
    }
    await page.waitForTimeout(160);
    if(kind==="drag"&&name==="chromium")assert(b.y-(await target.boundingBox()).y>12);
  };
  try {
    await seedCharacter(page,leo);
    run.entry=await page.locator('script[type="module"][src]:not([src*="@vite"])').first().getAttribute("src");
    run.css=await page.locator('link[rel="stylesheet"][href*="/assets/index-"]').evaluateAll(all=>all.map(el=>el.getAttribute("href")));
    report.entry??=run.entry;
    assert(run.entry);assert.equal(report.entry,run.entry);
    await tab("Бой");
    const target=page.locator('[data-act="patient-defense"] .game-row-main').first();
    await expect(target).toBeVisible();
    await capture("combat");
    const initial=await hero();
    assert.equal(initial.used.ki,2);
    const intact=async()=>{
      await expect(dialog).not.toBeVisible();
      const state=await hero();
      assert.deepEqual(state.used,initial.used);
      assert(!state.turn?.bonus);
    };
    for(const kind of ["cancel","drag"]){
      await gesture(target,kind);
      await intact();
      // An ordinary real tap on a neutral heading must not replay the gesture.
      await page.locator('#combat-bonus [data-act-group="bonus"] > h2').tap();
      await page.waitForTimeout(520);
      await intact();
      const source=name==="chromium"?"CDP touch":kind==="drag"?"pointer move model":"synthetic pointercancel model";
      run.checks.push(kind+" left the action and ki intact after a pause and next tap ("+source+")");
    }
    await gesture(target,"hold");
    await expect(dialog).toHaveAttribute("data-mode","read");
    await expect(dialog).toContainText("Терпеливая оборона");
    assert.deepEqual((await hero()).used,initial.used);
    run.checks.push(name==="chromium"?"touch hold opened the rule":"pointer hold opened the rule");
    await capture("hold");
    const close=button(dialog,"Закрыть");
    await expect(close).toHaveAttribute("data-button","icon");
    await close.tap();await expect(dialog).not.toBeVisible();
    await target.tap();
    await expect.poll(async()=>(await hero()).used.ki).toBe(3);
    assert((await hero()).turn.bonus);
    run.checks.push("tap spent one ki and one bonus");
    await capture("paid");

    await tab("Вещи");
    const add=button(page.locator(".content"),/Добавить/).first();
    await add.tap();
    const select=async (group,label)=>{
      const parent=dialog.getByRole("group",{name:group,exact:true});
      const chosen=button(parent,label);
      await expect(chosen).toHaveAttribute("type","button");
      await chosen.tap();
      await expect(chosen).toHaveAttribute("aria-pressed","true");
      await expect(parent.locator('button[aria-pressed="true"]')).toHaveCount(1);
    };
    await select("Каталог предметов","Магические");
    await select("Каталог предметов","Своё");
    const form=dialog.locator("form.item-editor");
    await select("Вид предмета","Оружие");
    await select("Вид предмета","Доспех");
    await select("Вид предмета","Вещь");
    assert.equal((await hero()).inventory.length,initial.inventory.length);
    const cancel=button(form,"Отмена");
    await expect(cancel).toHaveAttribute("type","button");
    await expect(cancel).toHaveAttribute("data-decision","cancel");
    const broken=await dialog.locator('[data-segmented="connected"] button').evaluateAll(options=>
      options.filter(el=>{
        const range=document.createRange();
        range.selectNodeContents(el);
        return range.getClientRects().length > 1;
      }).map(el=>el.innerText));
    assert.deepEqual(broken,[],"A segment label was split at "+run.name);
    await capture("segments");
    await cancel.tap();
    await expect(dialog).not.toBeVisible();
    assert.equal((await hero()).inventory.length,initial.inventory.length);
    run.checks.push("single selection, toggles and cancel do not submit the form");
    await add.tap();
    await select("Каталог предметов","Своё");
    const title=form.locator("input[name=title]");
    const submit=form.locator('button[type="submit"]');
    await expect(submit).toHaveAttribute("data-mechanic","apply");
    await expect(submit).toHaveAttribute("data-decision","confirm");
    await submit.tap();
    await expect(form).toContainText("Введите название предмета");
    await expect(title).toBeFocused();
    assert.equal((await hero()).inventory.length,initial.inventory.length);
    await capture("invalid");
    await title.fill("Тетрадь путешественника");
    await submit.tap();await expect(dialog).not.toBeVisible();
    await expect.poll(async()=>(await hero()).inventory.length).toBe(initial.inventory.length+1);
    await page.reload();await tab("Вещи");
    const saved=(await hero()).inventory.filter(i=>i.custom?.name==="Тетрадь путешественника");
    assert.equal(saved.length,1);
    await expect(page.locator(".content")).toContainText("Тетрадь путешественника");
    run.checks.push("invalid submit returned focus to title; valid submit persisted once");
    await capture("saved");
    const menu=button(page,"Меню");
    await expect(menu).toHaveAttribute("data-button","icon");
    await menu.focus();
    await menu.press("Enter");
    await expect(dialog).toHaveAttribute("data-kind","character");
    for(const token of ["game-export","game-return"])await expect(dialog.getByTestId(token)).toHaveAttribute("data-button","button");
    await expect(button(dialog,/Сохранить героя/)).toHaveAttribute("data-button","button");
    await capture("keyboard");
    await button(dialog,"Закрыть").tap();
    await expect(dialog).not.toBeVisible();
    run.checks.push("named menu button accepts keyboard activation");
    assert.equal(run.checks.length,7);
    assert.deepEqual(run.errors,[]);
    console.log("PASS",run.name,run.checks.length,run.frames.length);
  } catch(e) {
    console.error("FAIL",run.name,e.message,(await page.locator("body").innerText().catch(()=>"")).slice(-470));
    run.errors.push(String(e));process.exitCode=1;
  } finally {
    await browser.close();
    await writeFile(resolve(root,"events.json"),JSON.stringify(report,null,2)+"\n");
  }
}
