// One real mobile route per tab. Seven portrait viewports at the default text size.
// npm run dev -- --port 5174, then node tools/mobile/phone.mjs
import { phones,smallest,largest } from "./viewports.mjs";
import { keyboardFrame,showKeyboard,framedPage,insets } from "./keyboard-frame.mjs";
import { phoneFrame } from "./frame.mjs";
import { chromium, webkit, expect } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { seedCharacter, expectNoGarbage } from "../../e2e/helpers.ts";
import { leo, mira } from "./profiles.mjs";
import assert from "node:assert/strict";

const baseURL=process.env.MOBILE_URL ?? "http://localhost:5174";
const destinations = [
  ["Лист",/^КД /],["Бой",/^Состояния$/],["Магия",/^Огненный шар\s/],
  ["Вещи",/^Психический кинжал\s/],["Умения",/^Мастер воплощения/],
  ["Лор",/^Изменить$/],["Заметки",/^Психический кинжал\s/],
];
const root=resolve(process.env.MOBILE_TEST_ROOT||"test-results/mobile","phone");
const results=[], args=process.argv.slice(2);
const hero={...mira,inventory:leo.inventory,notes:leo.notes,conditions:["deafened"]};
const fontReady = () => document.fonts.ready.then(() => Promise.allSettled([...document.images].map(i=>i.decode()))).then(()=>true);
async function sample(engine,driver,width,height,scale) {
  const key=[engine,width,scale].join("-");
  if (args.length && !args.some(part=>key.includes(part))) return;
  const target=resolve(root,key);
  await mkdir(target,{recursive:true});
  const context=await driver.newContext({baseURL,serviceWorkers:"block",isMobile:true,hasTouch:true,locale:"ru-RU",reducedMotion:"reduce",
    viewport:{width,height}, screen:{width,height},deviceScaleFactor:1});
  await context.routeWebSocket(/^ws:\/\/(?:127\.0\.0\.1|localhost):\d+\/\?token=/,()=>{});
  const surface=await context.newPage();
  surface.setDefaultTimeout(6500);
  surface.setDefaultNavigationTimeout(25000);
  const report={key,engine:engine+" "+driver.version(),width,height,scale,steps:[],errors:[],shots:[]};
  results.push(report);
  surface.on("pageerror",e=>report.errors.push(e.message));
  await seedCharacter(surface,hero);
  const page=await keyboardFrame(surface);
  const dialog=page.locator("dialog[open]");
  const nav=page.locator(".bottomnav");
  const check = async (tag,save=true) => {
    await page.evaluate(fontReady);
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
    const result=await page.evaluate(()=>{
      const d=document.querySelector("dialog[open]"), body=d?.querySelector(".sheet-body");
      const box=node=>{const {x,y,width,height}=node.getBoundingClientRect();return [x,y,width,height].map(Math.round)};
      const [head,foot]=[".player-bar",".bottomnav"].map(s=>document.querySelector(s));
      const active=document.activeElement;
      const rootFont=parseFloat(getComputedStyle(document.documentElement).fontSize);
      const scope=d??document.querySelector(".app");
      const small=[];
      for(const el of scope.querySelectorAll("label,.info-box,.info-box button,.vital-beast small,.vital-beast strong,.chip,.tip,.divine-report")){
        if(!el.getClientRects().length||!el.innerText.trim()||el.closest("[inert]"))continue;
        const size=parseFloat(getComputedStyle(el).fontSize);
        if(size+0.05<rootFont*.75)small.push([el.className,el.innerText.slice(0,28),size]);
      }
      return {small,width:document.documentElement.clientWidth,extent:document.documentElement.scrollWidth,
        height:innerHeight,scrollY:Math.round(scrollY),dialog:d?.querySelector("h2")?.textContent,
        focus:active?.getAttribute("aria-label")||active?.className?.toString().slice(0,75),
        panel:body && [body.clientWidth,body.scrollWidth,body.clientHeight,body.scrollHeight],
        header:box(head),tabs:box(foot),title:head.querySelector("em")?.clientWidth,layer:d&&box(d),
        current:document.querySelector(".bottomnav [aria-current]")?.innerText,
        modalFocus:d?d.contains(active):undefined,scale:getComputedStyle(document.documentElement).fontSize};
    });
    report.steps.push({tag,...result});
    assert.equal(result.scale,"16px");
    assert.equal(result.width,tag==="resized"?(width===largest.width?smallest.width:largest.width):width);
    if(tag==="keyboard")assert.equal(result.height,height-insets.top-insets.bottom-insets.keys);
    if(save){
      const file=key+"/"+tag+".png";
      await phoneFrame(framedPage(surface,page),{path:resolve(root,file)});
      report.shots.push("phone/"+file);
    }
    assert.ok(result.extent<=result.width+1,tag+" горизонтальное переполнение "+result.extent);
    assert.ok(!result.small.length,tag+" мелкий текст "+JSON.stringify(result.small));
    assert.ok(result.title>=42,tag+" нет места для имени");
    if(result.panel) {
      assert.ok(result.panel[1]<=result.panel[0]+2,tag+" переполнение карточки "+result.panel);
      assert.ok(result.panel[2]>=32,tag+" тело карточки перекрыто");
      assert.ok(result.layer[1]>=-1 && result.layer[1]+result.layer[3]<=result.height+1,tag+" окно обрезано");
    }
    assert.ok(result.tabs[1]+result.tabs[3]<=result.height+1,tag+" навигация ушла за экран");
    await expectNoGarbage(page,tag);
    return result;
  };
  try {
    await nav.waitFor();
    assert.equal(scale,100);
    const current=()=>page.evaluate(()=>JSON.parse(localStorage.getItem("dnd-sheet-v1")).state);
    const original=await current();
    for(const [index,[tab,action]] of destinations.entries()){
      const name="tab-"+(index+1);
      try {
        const next=nav.getByRole("button",{name:tab,exact:true});
        await next.tap();
        await expect(next).toHaveAttribute("aria-current","page");
        await check(name);
        const children=page.locator(".content");
        const node=children.getByRole("button",{name:action}).first();
        await node.evaluate(n=>n.scrollIntoView({block:"center",behavior:"instant"}));
        await node.focus();
        await node.press("Enter");
        await expect(dialog).toHaveCount(1);
        const first=await check(name+"-panel");
        assert.ok(first.modalFocus,"фокус ушёл за окно");
        await surface.keyboard.press("Escape");
        await expect(dialog).toHaveCount(0);
        await expect(node).toBeFocused({timeout:1100});
        await node.tap();
        await expect(dialog).toHaveCount(1);
        const title=await dialog.locator("h2").first().textContent();
        assert.equal(first.dialog,title);
        const close=dialog.locator(".sheet-close");
        await close.tap();
        await expect(dialog).toHaveCount(0);
        await expect(next).toHaveAttribute("aria-current","page");
        if (tab==="Заметки") {
          const editor=page.getByLabel("Заметки персонажа");
          await editor.tap();
          await showKeyboard(surface,true);
          await editor.fill("Проверка заметок на телефоне");
          await expect(editor).toBeFocused();
          const line=await editor.evaluate(el=>{
            const r=el.getBoundingClientRect(),s=getComputedStyle(el);
            const start=r.top+el.clientTop+parseFloat(s.paddingTop)-el.scrollTop;
            return {top:start,end:start+parseFloat(s.lineHeight),head:document.querySelector(".player-bar").getBoundingClientRect().bottom,foot:document.querySelector(".bottomnav").getBoundingClientRect().top};
          });
          assert.ok(line.top>=line.head-1 && line.end<=line.foot+1,JSON.stringify(line));
          report.input={line,insets};
          await check("keyboard");
          await editor.fill(hero.notes);
          await editor.blur();
          await showKeyboard(surface,false);
        }
        const end=children.locator("button:visible, input:visible, summary:visible, textarea:visible").last();
        await end.evaluate(n=>n.scrollIntoView({block:"center",behavior:"instant"}));
        await end.focus();
        const usable=await end.evaluate(n=>{
          const b=n.getBoundingClientRect(), top=document.querySelector(".player-bar").getBoundingClientRect().bottom;
          const bottom=document.querySelector(".bottomnav").getBoundingClientRect().top;
          return {bottom,top,x:b.x,y:b.y,end:b.bottom,hit:document.elementFromPoint(b.left+b.width/2,Math.min(b.y+16,b.y+b.height/2))?.closest(".bottomnav,.player-bar")==null};
        });
        assert.ok(usable.hit && usable.end>usable.top && usable.y<usable.bottom,tab+" низ перекрыт "+JSON.stringify(usable));
        await check(name+"-end",index===destinations.length-1);
      } catch(e) {
        report.errors.push(tab+" · "+e.message.slice(0,750));
        await surface.screenshot({path:resolve(target,name+"-failure.png")}).catch(()=>{});
        await surface.keyboard.press("Escape").catch(()=>{});
        await showKeyboard(surface,false);
      }
    }
    await nav.getByRole("button",{name:"Бой",exact:true}).tap();
    await page.getByRole("button",{name:"Состояния",exact:true}).tap();
    const selected=dialog.locator('[data-kind=effect] .game-row-main[aria-pressed="true"]').first();
    await expect(selected).toBeVisible();
    const label=await selected.getAttribute("aria-label");
    assert.ok(label);
    await selected.focus();
    await surface.setViewportSize(width===largest.width?smallest:largest);
    const resized=await check("resized");
    assert.equal(resized.current,"Бой");
    await expect(selected).toHaveAttribute("aria-label",label);
    await expect(selected).toBeFocused();
    await surface.setViewportSize({width,height});
    await expect(selected).toHaveAttribute("aria-label",label);
    await expect(selected).toBeFocused();
    report.retained=label;
    await dialog.locator(".sheet-close").tap();
    await expect(dialog).toHaveCount(0);
    const restored=await check("portrait");
    assert.equal(restored.current,"Бой");
    const final = await current();
    assert.equal(final.currentId,original.currentId);
    assert.deepEqual(final.history,original.history);
    for(const field of ["notes","used","hp","slotsUsed","inventory","turn","conditions","concentration"])
      assert.deepEqual(final.chars[hero.id][field],original.chars[hero.id][field],field);
    report.resources={before:original.chars[hero.id].slotsUsed,after:final.chars[hero.id].slotsUsed,rolls:final.history.length};
  } catch(e) {report.errors.push(e.stack.slice(0,800));}
  finally {
    await writeFile(resolve(target,"steps.json"),JSON.stringify(report,null,2)+"\n");
    await context.close();
    console.log(key,report.steps.length,report.errors.length ? report.errors.map(x=>x.slice(0,110)).join(" | ") : "OK");
  }
}
for(const [engine,launcher] of [["chromium",chromium],["webkit",webkit]]) {
  const driver=await launcher.launch(engine==="chromium" ? {executablePath:process.env.CHROMIUM_PATH||undefined} : {});
  try{for(const {width,height} of phones)await sample(engine,driver,width,height,100)}
  finally{await driver.close()}
}
if(!args.length) {
  const good=results.length===2*phones.length && results.every(r=>!r.errors.length && r.steps.length===24 && r.shots.length===18 && r.input && r.retained);
  const ledger=[{id:"screen-06",status:good?"подтверждено":"ошибка",hero:"Мира, Воплощение 5 с предметами и заметками Льва",
    steps:["7 вкладок по порядку. Для каждой открыть деталь с Enter, закрыть Escape, проверить фокус, открыть касанием, закрыть и добраться до последнего действия.",
      "Сократить доступную высоту при вводе заметки, восстановить текст. Сохранить отмеченное состояние и фокус при переходе между портретными профилями и возврате."],
    result:good?"14 сочетаний. 98 проходов вкладок, выход к исходной кнопке и последний элемент доступны. Нет расхода или лишних бросков. Ввод проверен в мобильном браузере с резервом высоты под клавиатуру и обе панели.":"Обнаружены отклонения в steps.json.",
    evidence:results.flatMap(r=>["phone/"+r.key+"/steps.json",...r.shots]), checks:["ui","action","rules"],
    script:"tools/mobile/phone.mjs",engine:[...new Set(results.map(r=>r.engine))].join(" / "),viewport:phones.map(p=>p.width+"×"+p.height).join(", ")+", 100%"}];
  await writeFile(resolve(root,"ledger.json"),JSON.stringify(ledger,null,2)+"\n");
}
if(results.some(r=>r.errors.length))process.exitCode=1;
