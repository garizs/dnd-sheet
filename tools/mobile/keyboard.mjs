// Real Playwright touch and text input. Keyboard occlusion is simulated.
// Set MOBILE_URL for a local production preview. Run the engines in series.
import { chromium, webkit, expect } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import { seedCharacter } from "../../e2e/helpers.ts";
import { keyboardFrame,showKeyboard,framedPage,insets } from "./keyboard-frame.mjs";
import { smallest } from "./viewports.mjs";
import { phoneFrame } from "./frame.mjs";
import { leo } from "./profiles.mjs";

const baseURL = process.env.MOBILE_URL || "http://localhost:5174";
assert.ok(["localhost","127.0.0.1"].includes(new URL(baseURL).hostname));
const base = resolve(process.env.MOBILE_TEST_ROOT || "test-results/mobile");
const out = resolve(base,"journey");
await mkdir(resolve(out,"keyboard"), {recursive:true});
const {width,height}=smallest;
const {top:browserTop,bottom:browserBottom,keys}=insets;
const available=height-browserTop-browserBottom-keys;
const name="Именной кинжал из обители Красного Лотоса с очень длинным названием";
const types=["fire","force","thunder","acid","psychic"];
const stats={name,extraDamage:types.map(type=>({type,dice:"1d6"}))};
const hero={...leo,inventory:[{...leo.inventory[6],stats}]};
const report={
  ids:["UI-05","gear-22"], baseURL, captured:new Date().toISOString(),
  scope:"Мобильные браузеры Playwright с сенсорным вводом. Высота клавиатуры смоделирована. Нативная клавиатура не запускалась.",
  viewport:{width,height,available,text:"100%",browserTop,browserBottom,keys},
  methods:{
    input:"Касание поля и по одному insertText на символ. Валидация выполняется касанием центра «Сохранить».",
    scroll:"Ручная прокрутка в обе стороны смоделирована через scrollBy с событием прокрутки видимой области.",
    rectangles:"visualRect, visibleDialogRect, visibleFormRect — [левая, верхняя, правая, нижняя] в px относительно окна. box — [x,y,ширина,высота]. Для поля и ошибок из доступной высоты исключены панель сохранения и скрытая область редактора.",
    resize:"Внутри полного портретного окна на высоту панелей и клавиатуры уменьшается доступная область iframe. Лист получает штатное событие resize.",
    overlay:"Исходная высота остаётся. У visualViewport меняются height и offsetTop с учётом обеих панелей, приложению передаются события resize и scroll. На снимках обрезана закрытая область.",
  },
  runs:[],
};
const saveReport=()=>writeFile(resolve(out,"keyboard.json"),JSON.stringify(report,null,2)+"\n");

async function verify(browser,engine,mode) {
  const id=engine+"-"+mode, log={id,engine,version:browser.version(),mode,frames:[],issues:[],errors:[]};
  report.runs.push(log);
  const ctx=await browser.newContext({baseURL,serviceWorkers:"block",viewport:{width,height},isMobile:true,hasTouch:true,
    locale:"ru-RU",reducedMotion:"reduce",deviceScaleFactor:1});
  await ctx.routeWebSocket(/^ws:\/\/(?:127\.0\.0\.1|localhost):\d+\/\?token=/,()=>{});
  const surface=await ctx.newPage();
  let page=surface;
  page.setDefaultTimeout(8000);
  page.on("pageerror",e=>log.errors.push(e.message));
  const issue=problem=>{if(!log.issues.includes(problem))log.issues.push(problem)};
  let row,field,editor,alert;
  const tab=()=>page.locator(".bottomnav").getByRole("button",{name:"Вещи",exact:true}).tap();
  const tabs=()=>page.locator(".bottomnav button").evaluateAll(buttons=>({
    names:buttons.map(b=>b.textContent.trim()),
    current:buttons.find(b=>b.hasAttribute("aria-current"))?.textContent.trim(),
  }));
  const state=()=>page.evaluate(()=>{
    const {state}=JSON.parse(localStorage.getItem("dnd-sheet-v1"));
    return state.chars[state.currentId].inventory;
  });
  // Only visual-viewport metrics and events are overridden. No positioning,
  // styles of the modal, scroll or focus are altered when the keyboard opens.
  async function viewport(h,offset=0) {
    if(mode==="resize") await showKeyboard(surface,h!==height);
    else await page.evaluate(({h,offset,full})=>{
      const vv=window.visualViewport;
      const oldHeight=vv.height;
      if(h===full) {delete vv.height;delete vv.offsetTop;}
      else Object.defineProperties(vv,{
        height:{configurable:true,get:()=>h},
        offsetTop:{configurable:true,get:()=>offset},
      });
      if(vv.height!==oldHeight)vv.dispatchEvent(new Event("resize"));
      vv.dispatchEvent(new Event("scroll"));
    },{h,offset:offset+browserTop,full:height});
    await surface.waitForTimeout(260);
  }
  async function frame(step,note) {
    await surface.waitForTimeout(100);
    const data=await page.evaluate(()=>{
      const doc=document.documentElement, vv=visualViewport;
      const dialog=[...document.querySelectorAll("dialog[open]")].at(-1);
      const form=document.querySelector(".item-editor");
      const sheet=dialog?.querySelector(".sheet"), body=dialog?.querySelector(".sheet-body");
      const field=form?.querySelector('[name="extra-2"]');
      const active=document.activeElement;
      const visualRect=[vv.offsetLeft,vv.offsetTop,vv.offsetLeft+vv.width,vv.offsetTop+vv.height];
      const clip=([l,t,r,b],el)=>{
        if(!el)return [l,t,r,b];
        const rect=el.getBoundingClientRect();
        const x=rect.left+el.clientLeft,y=rect.top+el.clientTop;
        return [Math.max(x,l),Math.max(y,t),Math.min(x+el.clientWidth,r),Math.min(y+el.clientHeight,b)];
      };
      const visibleDialogRect=clip(clip(visualRect,dialog),sheet);
      const bodyClip=body && getComputedStyle(body).overflowY!=="visible"?body:undefined;
      const visibleFormRect=clip(visibleDialogRect,bodyClip);
      const actions=form?.querySelector(".item-save");
      if(actions)visibleFormRect[3]=Math.min(visibleFormRect[3],actions.getBoundingClientRect().top);
      const measure=(e,[left,top,right,bottom]=visibleDialogRect)=>{

        if(!e)return null;
        const r=e.getBoundingClientRect();
        const hit=(x,y)=>e.contains(document.elementFromPoint(x,y));
        const mid=r.left+r.width/2;
        return {box:[r.x,r.y,r.width,r.height].map(Math.round),
          within:r.top>=top-1&&r.bottom<=bottom+1&&r.left>=left-1&&r.right<=right+1,
          center:hit(mid,r.top+r.height/2),
          touch:[r.top+3,r.top+r.height/2,r.bottom-3].every(y=>hit(mid,y)),
          overflow:e.scrollWidth-e.clientWidth};
      };
      const price=dialog?.querySelector('[data-price="money"]');
      return {
        price:measure(price,visibleFormRect),amount:price?.textContent,
        bundle:document.querySelector("script[src*='assets/index-']")?.getAttribute("src"),
        stylesheet:document.querySelector("link[rel=stylesheet][href*='assets/index-']")?.getAttribute("href"),
        visualRect,visibleDialogRect,visibleFormRect:form?visibleFormRect:undefined,
        layout:[innerWidth,innerHeight],visual:[vv.width,vv.height,vv.offsetTop,vv.scale],
        text:getComputedStyle(doc).fontSize,documentWidth:doc.scrollWidth,
        focus:active.name||active.getAttribute("aria-label")||active.tagName,
        short:dialog?.hasAttribute("data-short"),scroll:[sheet?.scrollTop,body?.scrollTop],
        dialog:measure(dialog,visualRect),input:measure(field,visibleFormRect),label:measure(field?.closest("label"),visibleFormRect),
        save:measure(form?.querySelector('button[type="submit"]')),
        message:form?.querySelector('[role=alert]')?.textContent,
        error:measure(form?.querySelector('[role=alert]'),visibleFormRect),value:field?.value,
      };
    });
    const [vw,vh,top]=data.visual;
    const file="journey/keyboard/"+id+"-"+step+".png";
    if (mode==="resize") await phoneFrame(framedPage(surface,page),{path:resolve(base,file)});
    else await phoneFrame(surface,{path:resolve(base,file),
      clip:{x:0,y:top,width:Math.min(width,vw),height:Math.min(vh,data.layout[1]-top)}});
    const outer=surface.viewportSize();
    assert.deepEqual(outer,smallest);
    assert.equal(data.text,"16px");
    log.frames.push({step,note,file,outer,...data});
    if(data.documentWidth>width||data.dialog?.overflow>1)issue(step+" · выход по горизонтали");
    if(data.save && !(data.save.within && data.save.touch))issue(step+" · кнопка подтверждения видна не полностью");
    return data;
  }
  async function enter(text) {
    await expect(field).toBeFocused();
    await field.selectText();
    for(const letter of text)await surface.keyboard.insertText(letter);
    await expect(field).toHaveValue(text);
  }
  async function scrollToField() {
    await field.evaluate(e=>e.scrollIntoView({block:"center",behavior:"instant"}));
    await surface.waitForTimeout(180);
  }
  const inside=data=>data.input?.within&&data.input?.touch&&data.label?.within;
  async function save(frameData) {
    assert.ok(frameData.save?.center,"Недоступно подтверждение");
    const d=frameData.save.box;
    assert.ok(d[1]+d[3]/2<frameData.visual[1]+frameData.visual[2]);
    const [x,y,w,h]=frameData.save.box;
    const offset=mode==="resize"&&frameData.layout[1]===available?browserTop:0;
    await surface.touchscreen.tap(x+w/2,y+h/2+offset);
  }
  try {
    await seedCharacter(surface,hero);
    if(mode==="resize")page=await keyboardFrame(surface);
    row=page.locator('[data-gear-uid="dagger"] .game-row-main');
    field=page.locator('input[name="extra-2"]');
    editor=page.locator(".item-editor");
    alert=editor.locator('.item-damage [role="alert"]');
    await page.locator(".bottomnav").waitFor();
    log.script=await page.locator('script[type=module][src]').evaluateAll(list=>list.map(s=>new URL(s.src).pathname));
    await page.evaluate(()=>{
      window.eventsForKeyboard=[];
      for(const type of ["focusin","beforeinput","input","focusout","submit"])document.addEventListener(type,e=>{
        if(!e.target.closest(".item-editor"))return;
        window.eventsForKeyboard.push({type,trusted:e.isTrusted,name:e.target.name||e.target.tagName,
          inputType:e.inputType,data:e.data,value:e.target.value});
      },true);
    });
    await tab();
    log.tabs={before:await tabs()};
    assert.equal(log.tabs.before.current,"Вещи");
    await row.tap();
    await expect(page.locator("dialog[open]").last()).toContainText(name);
    await frame("item","Именной кинжал с длинным названием.");
    const price=page.locator("dialog[open]").last().locator('[data-price="money"]');
    await price.evaluate(e=>e.scrollIntoView({block:"center",behavior:"instant"}));
    const cost=await frame("price","Цена основы целиком в доступной области.");
    assert.ok(cost.price?.within && cost.price?.touch && cost.price.overflow<=1,"Цена обрезана");
    assert.match(cost.amount,/2\s*зм/);
    const note=page.locator("dialog[open]").last().getByLabel("Личная заметка");
    await note.tap();
    await viewport(available);
    await price.evaluate(e=>e.scrollIntoView({block:"center",behavior:"instant"}));
    const priceOpen=await frame("price-open","При открытой клавиатуре и панелях сверху и снизу видно 2 зм.");
    await expect(note).toBeFocused();
    assert.ok(priceOpen.price?.within&&priceOpen.price?.touch&&priceOpen.price.overflow<=1,"Цена при открытой клавиатуре обрезана");
    assert.match(priceOpen.amount,/2\s*зм/);
    await viewport(height);
    await page.getByRole("button",{name:"Изменить предмет",exact:true}).tap();
    await expect(field).toBeAttached();
    await expect(editor.locator("input[name^=extra-]")).toHaveCount(5);
    await expect(editor.getByRole("button",{name:/Дополнительный урон$/})).toHaveCount(0);
    await scrollToField();await field.tap();
    const start=await frame("start","Третье поле получило фокус касанием.");
    assert.equal(start.focus,"extra-2");
    assert.equal(start.text,"16px");
    await viewport(available);
    let active=await frame("open","Первая позиция после открытия клавиатуры без дополнительной прокрутки.");
    assert.equal(active.focus,"extra-2");
    assert.deepEqual(active.layout,[width,mode==="resize"?available:height]);
    assert.deepEqual(active.visual.slice(0,2),[width,available]);
    if(!inside(active)) {
      issue("При появлении клавиатуры активное поле или подпись вне видимости");
      await scrollToField();
      active=await frame("adjusted","Пользователь прокрутил к активному полю.");
    }
    if(mode==="overlay") {
      await viewport(available,52);
      active=await frame("shift","Видимая область сдвинулась вниз на 52 px.");
      if(!inside(active))issue("При смещении видимой области поле или подпись вне видимости");
    }
    await enter("21к6");
    const invalid=await frame("invalid","Четыре символа введены через insertText, без fill.");
    await save(invalid);
    await expect(field).toHaveAttribute("aria-invalid","true");
    await expect(field).toBeFocused();
    await expect(alert).toBeVisible();
    const error=await frame("error","Подтверждение отклонено, проверены ошибка у третьей строки и фокус.");
    if(!inside(error)||!error.error?.within||!error.error?.touch)issue("После отказа не видны одновременно подпись, поле и сообщение");
    assert.equal((await state())[0].stats.extraDamage[2].dice,"1d6");
    await viewport(height);
    const dismissed=await frame("dismissed","Клавиатура убрана без снятия фокуса. Значение и ошибка сохранены.");
    assert.deepEqual(dismissed.visualRect,[0,0,width,height]);
    assert.equal(dismissed.focus,"extra-2");
    assert.equal(dismissed.value,"21к6");
    if(!inside(dismissed)||!dismissed.error?.touch||!dismissed.error?.within)issue("После закрытия клавиатуры не видны поле и ошибка");
    await viewport(available);
    const again=await frame("reopen","Повторное открытие на том же поле с ошибкой.");
    const above=mode==="overlay"?browserTop:0;
    assert.deepEqual(again.visualRect,[0,above,width,above+available]);
    assert.equal(again.focus,"extra-2");
    assert.equal(again.value,"21к6");
    if(!inside(again)||!again.error?.touch||!again.error?.within)issue("После повторного открытия не видны поле и ошибка");
    const panel=page.locator("dialog[open] .sheet").last();
    const scroll=async distance=>{
      await panel.evaluate((n,top)=>{
        n.scrollBy({top,behavior:"instant"});
        window.visualViewport.dispatchEvent(new Event("scroll"));
      },distance);
      await surface.waitForTimeout(130);
    };
    await scroll(-156);
    const scrolled=await frame("scroll","Прокрутка к предыдущей строке при активном поле. Панель сохранения остаётся видимой.");
    assert.equal(scrolled.focus,"extra-2");
    assert.equal(scrolled.scroll[0],again.scroll[0]-156);
    await scroll(156);
    const back=await frame("back","Прокрутка назад к строке с ошибкой, фокус и введённые символы сохранены.");
    assert.deepEqual(back.scroll,again.scroll);
    assert.equal(back.focus,"extra-2");
    assert.equal(back.value,"21к6");
    if(!inside(back)||!back.error?.touch||!back.error?.within)issue("После возврата к активному полю оно не видно полностью");
    if(mode==="overlay")await viewport(available,52);
    await enter("20к6");
    await expect(alert).toHaveCount(0);
    const corrected=await frame("corrected","На месте исправлено 21к6 на 20к6.");
    if(!inside(corrected))issue("После исправления ввод вне видимой области");
    const remove=editor.getByRole("button",{name:"Удалить дополнительный урон 2",exact:true});
    await remove.evaluate(e=>e.scrollIntoView({block:"center",behavior:"instant"}));
    await remove.tap();
    await expect(editor.locator("input[name^=extra-]")).toHaveCount(4);
    await expect(editor.locator('[name="extra-1"]')).toHaveValue("20к6");
    const final=await frame("four","Удалена вторая пара, подтверждение доступно в пределах видимой области.");
    await save(final);
    await expect(editor).toHaveCount(0);
    log.input=await page.evaluate(()=>window.eventsForKeyboard);
    const events=log.input.filter(e=>e.type==="input"&&e.name==="extra-2");
    assert.equal(events.length,8);
    assert.ok(events.every(e=>e.trusted));
    await viewport(height);
    log.tabs.saved=await tabs();
    assert.deepEqual(log.tabs.saved,log.tabs.before);
    if(mode==="resize")await page.goto("/");else await surface.reload();
    await expect(page.locator(".bottomnav [aria-current=page]")).toHaveText("Лист");
    log.tabs.reload=await tabs();
    assert.deepEqual(log.tabs.reload.names,log.tabs.before.names);
    await frame("reload","После перезагрузки открывается «Лист». Порядок и состав вкладок сохранены.");
    await tab();
    log.tabs.return=await tabs();
    assert.deepEqual(log.tabs.return,log.tabs.before);
    await expect(row).toContainText(name);
    await row.evaluate(e=>e.scrollIntoView({block:"center",behavior:"instant"}));
    await frame("gear","Возврат на вкладку «Вещи». Название кинжала сохранено.");
    await row.tap();
    await expect(page.locator("dialog[open]").last()).toContainText(name);
    const inventory=await state();
    assert.equal(inventory.length,1);
    assert.equal(inventory[0].uid,"dagger");
    assert.equal(inventory[0].stats.name,name);
    log.uid=inventory[0].uid;
    log.name=inventory[0].stats.name;
    const parts=log.saved=inventory[0].stats.extraDamage;
    assert.deepEqual(parts.map(p=>p.type),["fire","thunder","acid","psychic"]);
    assert.match(parts[1].dice,/^20[dк]6$/);
    await frame("saved","После перезагрузки остались четыре пары у того же предмета.");
    await page.getByRole("button",{name:"Изменить предмет",exact:true}).tap();
    await expect(editor.locator('input[name="title"]')).toHaveValue(name);
    await expect(editor.locator("input[name^=extra-]")).toHaveCount(4);
    log.reopened=await editor.locator(".item-damage").evaluateAll(rows=>rows.map(r=>({
      type:r.querySelector("select").value,dice:r.querySelector("input").value
    })));
    assert.deepEqual(log.reopened.map(p=>p.type),parts.map(p=>p.type));
    assert.deepEqual(log.reopened.map(p=>p.dice.replace("к","d")),["1d6","20d6","1d6","1d6"]);
    await editor.locator('[name="extra-1"]').evaluate(e=>e.scrollIntoView({block:"center",behavior:"instant"}));
    await frame("pairs","В повторно открытом редакторе проверены все четыре пары и длинное название.");
    assert.deepEqual(log.errors,[]);
    log.status=log.issues.length?"review":"passed";
  } catch(e) {
    log.status="failed";log.failure=String(e.message).slice(0,620);
    await frame("failure","Остановка сценария.").catch(()=>{});
  } finally {
    await ctx.close();
    console.log(id,log.status,log.issues,log.failure??"");
    await saveReport();
  }
}
for(const engine of [chromium,webkit]){
  const browser=await engine.launch();
  try {
    for(const mode of ["resize","overlay"])await verify(browser,engine.name(),mode);
  } finally {await browser.close()}
}
report.status=report.runs.every(r=>r.status==="passed")?"passed":"review";
await saveReport();
if(report.status!=="passed")process.exitCode=1;
