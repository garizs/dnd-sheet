// QA only. Real touch targets in the outer page. The inner document is the
// unchanged personal sheet. Only a trusted touch of a visible key admits input.
// MOBILE_URL=http://127.0.0.1:5174 node tools/mobile/touch-keys.mjs
import { chromium, webkit, expect } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import { seedCharacter } from "../../e2e/helpers.ts";
import { leo, mira } from "./profiles.mjs";
import { insets } from "./keyboard-frame.mjs";
import { smallest, largest, phones } from "./viewports.mjs";
import { phoneFrame } from "./frame.mjs";

const baseURL=process.env.MOBILE_URL ?? "http://127.0.0.1:5174";
assert.ok(["localhost","127.0.0.1"].includes(new URL(baseURL).hostname));
const pathname="/__qa_touch_keys__";
const root=resolve(process.env.MOBILE_TEST_ROOT||"test-results/mobile");
const out=resolve(root,"journey");
const selected=process.argv.slice(2);
const {keys:keyHeight,top:browserTop,bottom:browserBottom}=insets;
const bars=browserTop+browserBottom;
const itemName="Именной кинжал из обители Красного Лотоса с очень длинным названием";
const dagger={...leo.inventory[6],stats:{name:itemName,extraDamage:
  ["fire","force","thunder","acid","psychic"].map(type=>({type,dice:"1d6"}))}};
const report={
  ids:["magic-12","UI-05","gear-22","screen-06"],baseURL,started:new Date().toISOString(),
  scope:"Мобильная симуляция. Отдельная тестовая клавиатура в Playwright. Нативная клавиатура ОС не проверялась.",
  method:"Лист в iframe локальной сборки. Касание видимой клавиши оставляет фокус внутри листа. Каждое событие pointerdown с pointerType touch и isTrusted проверяется до ввода одного символа через keyboard.insertText или удаления через Backspace. Выбор букв и цифр отдельными кнопками.",
  frame:"Полный портретный экран 100%. Зарезервированы верхняя и нижняя панели браузера по 60 и 48 px и 302 px на клавиатуру. Кнопки приложения и сборка измерены в iframe. Координаты кнопок отсчитываются от левого верхнего угла листа. Заменяемый текст выделяется через selectText, затем клавиша ⌫.",
  insets:{top:browserTop,bottom:browserBottom,keyboard:keyHeight},
  script:"tools/mobile/touch-keys.mjs",runs:[],
};
const file=resolve(out,selected.length?"keys-preview.json":"keys.json");
await mkdir(resolve(out,"keys"),{recursive:true});
const persist=()=>writeFile(file,JSON.stringify(report,null,2)+"\n");

function installKeyboard() {
  const panel=document.querySelector("aside");
  const pad=document.querySelector("#pad");
  const keyboard={
    RU:["1234567890","йцукенгшщзхъ","фывапролджэ","ячсмитьбюё"],
    EN:["1234567890","qwertyuiop","asdfghjkl","zxcvbnm"],
    "123":["123","456","789","к0d"],
  };
  let lang="RU",caps=false;
  const history=[];
  function draw() {
    pad.replaceChildren();
    for(const row of keyboard[lang]){
      const line=document.createElement("div");
      for(const letter of row){
        const k=document.createElement("button");
        k.dataset.key=letter;
        k.textContent=caps?letter.toUpperCase():letter;
        line.appendChild(k);
      }
      pad.appendChild(line);
    }
    for(const k of panel.querySelectorAll("[data-lang]"))k.setAttribute("aria-pressed",String(k.dataset.lang===lang));
    panel.querySelector("[data-key=shift]").setAttribute("aria-pressed",String(caps));
    panel.dataset.mode=lang;
  }
  window.showKeys=mode=>{lang=mode;caps=false;draw();panel.hidden=false;};
  window.lastKey=()=>history.at(-1);
  panel.addEventListener("pointerdown",ev=>{
    ev.preventDefault();
    const k=ev.target.closest("button");
    if(!k)return;
    const key=k.dataset.key;
    const token={seq:history.length+1,key,mode:lang,trusted:ev.isTrusted,pointer:ev.pointerType,
      x:Math.round(ev.clientX),y:Math.round(ev.clientY),inside:document.activeElement===document.querySelector("iframe")};
    if(k.dataset.lang){lang=k.dataset.lang;caps=false;draw();}
    else if(key==="shift"){caps=!caps;draw();}
    else if(key!=="erase"&&key!=="hide"){
      token.char=key==="space"?" ":k.textContent;
      if(caps){caps=false;draw();}
    }
    history.push(token);
  });
  panel.addEventListener("click",ev=>ev.preventDefault());
  draw();
}
const html='<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
  '<title>Мобильная симуляция · Тестовая клавиатура</title><style>'+
  '*{box-sizing:border-box}body{margin:0;height:100dvh;display:flex;flex-direction:column;background:#252439;overflow:hidden}'+
  'div.bar{flex:none;display:grid;place-items:center;color:#d4cbff;background:#18192a;font:12px/1.3 system-ui}'+
  'iframe{display:block;border:none;width:100%;flex:auto;min-height:0}aside{height:'+keyHeight+'px;flex:none;padding:0 5px 8px;font:13px/1.2 system-ui;color:white;background:#282742;border-top:2px solid #b7a9fc;touch-action:none}'+
  'header{display:flex;justify-content:space-between;align-items:center;height:37px;padding-inline:4px;letter-spacing:-.1px}header span{color:#cec5ff;font-size:11px}'+
  '#pad{height:203px;display:grid;grid-template-rows:repeat(4,1fr);gap:4px}#pad>div,footer{display:flex;gap:2px}footer{margin-top:5px;height:47px;gap:3px}'+
  'button{min-width:0;flex:1 1 0;padding:0;border:0;border-radius:5px;background:#494766;box-shadow:0 1px 0 #151427;color:white;font:550 18px/1 system-ui;touch-action:none;user-select:none}'+
  'footer button{font-size:13px;background:#383754}button[aria-pressed=true]{background:#c8bcff;color:#22203f}button[data-key=space],button[data-key=hide]{flex:1.6}button[data-key=hide]{background:#7563bb}button[data-key=erase],button[data-key=shift]{font-size:19px}'+
  '</style><body><div class="bar" style="height:'+browserTop+'px">Мобильная симуляция · панель браузера 60 px</div><iframe title="Личный лист" src="/"></iframe><aside hidden><header><b>Тестовая клавиатура</b><span>Мобильная симуляция</span></header>'+
  '<div id="pad"></div><footer><button data-key="shift">⇧</button><button data-key="RU" data-lang="RU">RU</button><button data-key="EN" data-lang="EN">EN</button>'+
  '<button data-key="123" data-lang="123">123</button><button data-key="space">Пробел</button><button data-key="erase">⌫</button><button data-key="hide">Скрыть</button></footer>'+
  '</aside><div class="bar" style="height:'+browserBottom+'px">Панель браузера 48 px</div><script>('+installKeyboard.toString()+')()</script></body></html>';

async function run(browser,scenario,hero,w,h,font,ids) {
  const engine=browser.browserType().name();
  const id=[scenario.name,engine,w,font].join("-");
  if(selected.length&&!selected.some(x=>id.includes(x)))return;
  const log={id,ids,engine,version:browser.version(),size:[w,h],font,hero:hero.name,keys:[],frames:[],errors:[]};
  report.runs.push(log);
  const context=await browser.newContext({baseURL,isMobile:true,hasTouch:true,serviceWorkers:"block",
    locale:"ru-RU",reducedMotion:"reduce",viewport:{width:w,height:h},deviceScaleFactor:1});
  await context.routeWebSocket(/^ws:\/\/(?:127\.0\.0\.1|localhost):\d+\/\?token=/,()=>{});
  const page=await context.newPage();
  page.setDefaultTimeout(5600);
  page.on("pageerror",e=>log.errors.push(e.message));
  let frame, field, last=0;
  const shell=page.locator("aside");
  const settle=()=>page.waitForTimeout(170);
  const active=async()=>{
    await expect(field).toBeFocused();
    assert.ok(await page.evaluate(()=>document.activeElement===document.querySelector("iframe")),"Фокус покинул лист");
  };
  async function snap(step,note) {
    await settle();
    const data=await frame.evaluate(async()=>{
      await document.fonts.ready;
      const doc=document.documentElement,sel=document.activeElement;
      const dialogs=[...document.querySelectorAll("dialog[open]")], top=dialogs.at(-1);
      const nav=document.querySelector(".bottomnav"),head=document.querySelector(".player-bar");
      const measure=node=>{
        if(!node)return;
        const r=node.getBoundingClientRect();
        const hit=y=>node.contains(document.elementFromPoint(r.left+r.width/2,y));
        const start=top?top.getBoundingClientRect().top:head?.getBoundingClientRect().bottom??0;
        const end=top?top.getBoundingClientRect().bottom:nav?.getBoundingClientRect().top??innerHeight;
        return {box:[r.x,r.y,r.width,r.height].map(Math.round),available:[Math.round(start),Math.round(end)],
          within:r.top>=start-1&&r.bottom<=end+1&&r.left>=-1&&r.right<=innerWidth+1,
          touch:[r.top+3,r.top+r.height/2,r.bottom-3].every(hit)};
      };
      const firstLine=()=>{
        const r=sel.getBoundingClientRect(), css=getComputedStyle(sel);
        const y=r.top+parseFloat(css.paddingTop)+sel.clientTop-sel.scrollTop;
        return [y,y+parseFloat(css.lineHeight)];
      };
      return {layout:[innerWidth,innerHeight],line:sel.tagName==="TEXTAREA"?firstLine():undefined,extent:doc.scrollWidth,rootFont:getComputedStyle(doc).fontSize,
        script:document.querySelector("script[src*='assets/index-']")?.getAttribute("src"),
        stylesheet:document.querySelector("link[rel=stylesheet][href*='assets/index-']")?.getAttribute("href"),
        focus:sel.getAttribute("aria-label")||sel.name||sel.tagName,
        modal:top?.querySelector("h2")?.innerText,depth:dialogs.length,
        active:measure(sel),value:sel.value,label:measure(sel.closest("label")),
        error:measure(top?.querySelector('.item-damage [role="alert"]')),
        save:measure(top?.querySelector('.item-editor button[type="submit"]')),
        price:measure(top?.querySelector('[data-price="money"]')),
      };
    });
    const shot="journey/keys/"+id+"-"+step+".png";
    // The image shows the entire rig. Only actual sheet controls belong in
    // the application's touch-size audit, so inspect the app's own frame.
    await phoneFrame({screenshot:options=>page.screenshot(options),evaluate:fn=>frame.evaluate(fn)},{path:resolve(root,shot)});
    const panel=await shell.boundingBox();
    const mode=panel?await shell.getAttribute("data-mode"):null;
    log.frames.push({step,note,file:shot,mode,panel,...data});
    const size=page.viewportSize();
    assert.deepEqual(data.layout,[size.width,size.height-bars-(panel?keyHeight:0)]);
    assert.ok(phones.some(profile=>profile.width===size.width&&profile.height===size.height));
    assert.equal(data.rootFont,"16px");
    assert.ok(data.extent<=size.width+1,"Горизонтальное переполнение");
    if(panel)assert.deepEqual(panel,{x:0,y:browserTop+data.layout[1],width:size.width,height:keyHeight});
    return data;
  }
  async function key(name) {
    await active();
    const k=page.locator("aside button[data-key="+JSON.stringify(name)+"]");
    await k.tap();
    const event=await page.evaluate(()=>window.lastKey());
    assert.equal(event.seq,++last);
    assert.equal(event.key,name);
    assert.equal(event.trusted,true);
    assert.equal(event.pointer,"touch");
    assert.equal(event.inside,true);
    await active();
    if(event.char)await page.keyboard.insertText(event.char);
    if(name==="erase")await page.keyboard.press("Backspace");
    await active();
    log.keys.push({...event,after:await field.inputValue()});
  }
  async function show(input,mode="RU") {
    field=input;
    await field.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
    await settle();
    await field.tap();
    await active();
    await page.evaluate(mode=>window.showKeys(mode),mode);
    await settle();
    await active();
    assert.equal(await field.evaluate(el=>el.ownerDocument.defaultView.innerHeight),h-bars-keyHeight);
  }
  async function hide(){
    await key("hide");
    // Keep the hide button in place until its pointerup has been delivered.
    await shell.evaluate(panel=>panel.hidden=true);
    await settle();
    assert.equal(await field.evaluate(el=>el.ownerDocument.defaultView.innerHeight),h-bars);
  }
  async function type(text,lang) {
    if(lang&&await shell.getAttribute("data-mode")!==lang)await key(lang);
    for(const ch of text) {
      if(ch!==ch.toLowerCase())await key("shift");
      await key(ch===" "?"space":ch.toLowerCase());
    }
  }
  async function replace(text,lang) {
    if((await field.inputValue()).length){
      await field.selectText();
      await key("erase");
      await expect(field).toHaveValue("");
    }
    await type(text,lang);
    await expect(field).toHaveValue(text);
  }
  async function reload(){
    await page.reload(); last=0;
    frame=page.frames().find(f=>f.parentFrame()===page.mainFrame());
    await frame.locator(".bottomnav").waitFor();
  }
  const state=()=>frame.evaluate(()=>{
    const {state}=JSON.parse(localStorage.getItem("dnd-sheet-v1"));
    return state.chars[state.currentId];
  });
  const loc=s=>frame.locator(s);
  const modal=()=>loc("dialog[open]").last();
  const btn=(name,where=frame)=>where.getByRole("button",{name,exact:typeof name==="string"});
  const tab=async name=>{
    const button=btn(name,loc(".bottomnav"));
    await button.tap(); await expect(button).toHaveAttribute("aria-current","page");
  };
  const tap=async name=>await btn(name,modal()).tap();
  try{
    await seedCharacter(page,hero);
    await page.locator(".bottomnav").waitFor();
    await page.route("**"+pathname,r=>r.fulfill({contentType:"text/html; charset=utf-8",body:html}));
    await page.goto(pathname);
    frame=page.frames().find(f=>f.parentFrame()===page.mainFrame());
    await frame.locator(".bottomnav").waitFor();
    await scenario({page,log,w,h,font,frame,loc,modal,btn,tab,tap,show,hide,replace,type,key,snap,active,state,reload,settle});
    assert.deepEqual(log.errors,[]);
    log.status="passed";
  }catch(e){
    log.status="failed"; log.failure=e.message.slice(0,600);
    console.error(id,e.stack.slice(0,900));
    await page.screenshot({path:resolve(out,"keys",id+"-failure.png")}).catch(()=>{});
  }finally{
    await context.close();
    await persist();
    console.log(id,log.status,log.keys.length,log.frames.length);
  }
}

async function weapon({log,frame,loc,modal,btn,tab,tap,show,hide,replace,snap,state,reload,settle}) {
  const row=loc('[data-gear-uid="dagger"] .game-row-main');
  await tab("Вещи");
  await row.tap();
  await expect(modal()).toContainText(itemName);
  const cost=modal().locator('[data-price="money"]');
  await cost.evaluate(n=>n.scrollIntoView({block:"center",behavior:"instant"}));
  await expect(cost).toHaveText(/2\s*зм/);
  const price=await snap("price","Видна цена основы 2 зм.");
  assert.ok(price.price?.within&&price.price?.touch);
  const note=modal().getByLabel("Личная заметка");
  await show(note);
  await cost.evaluate(n=>n.scrollIntoView({block:"center",behavior:"instant"}));
  const livePrice=await snap("price-open","С открытой клавиатурой над панелью видна цена 2 зм. У заметки сохранён фокус.");
  assert.ok(livePrice.price?.within&&livePrice.price.touch);
  await expect(note).toBeFocused();
  await hide();
  await tap("Изменить предмет");
  const field=loc('input[name="extra-2"]');
  await expect(loc('input[name^="extra-"]')).toHaveCount(5);
  await expect(btn(/Дополнительный урон$/,modal())).toHaveCount(0);
  await show(field,"123");
  const open=await snap("open","Ввод в третьей паре из пяти.");
  assert.ok(open.active.within&&open.active.touch&&open.label.within);
  await replace("21к6","123");
  const before=await snap("invalid","Кнопками цифровой раскладки введено 21к6.");
  assert.ok(before.save.within&&before.save.touch);
  await tap("Сохранить");
  await expect(field).toBeFocused();
  await expect(field).toHaveAttribute("aria-invalid","true");
  const error=await snap("error","Ошибка у третьего поля, видны подпись и кнопка сохранения.");
  assert.ok(error.active.within&&error.active.touch&&error.label.within&&error.error?.within&&error.error.touch);
  assert.ok(error.save.within&&error.save.touch);
  assert.equal((await state()).inventory[0].stats.extraDamage[2].dice,"1d6");
  await replace("20к6","123");
  const fixed=await snap("correct","Третья строка исправлена на 20к6.");
  assert.equal(fixed.error,undefined);
  const remove=btn("Удалить дополнительный урон 2",modal());
  await remove.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
  await settle();
  await remove.tap();
  await expect(loc('[name="extra-1"]')).toHaveValue("20к6");
  const four=await snap("four","Вторая пара удалена. Сохранение доступно над клавишами.");
  assert.ok(four.save.within&&four.save.touch);
  await tap("Сохранить");
  await expect(loc(".item-editor")).toHaveCount(0);
  await reload(); await tab("Вещи");
  const item=(await state()).inventory;
  assert.equal(item.length,1); assert.equal(item[0].uid,"dagger"); assert.equal(item[0].stats.name,itemName);
  log.saved=item[0].stats;
  assert.deepEqual(log.saved.extraDamage.map(d=>[d.dice.replace("к","d"),d.type]),
    [["1d6","fire"],["20d6","thunder"],["1d6","acid"],["1d6","psychic"]]);
  await loc('[data-gear-uid="dagger"]').evaluate(e=>e.scrollIntoView({block:"center",behavior:"instant"}));
  await snap("saved","После перезапуска у того же кинжала четыре пары, звук 20к6 теперь второй.");
}

async function book({log,btn,loc,modal,tap,tab,show,hide,replace,snap,state,reload}) {
  const prepare=async()=>{
    await btn("Меню").tap();
    await tap(/Повысить уровень/);
    await tap("Далее");
    await expect(modal()).toContainText("Выбрано 0 из 2");
  };
  const input=()=>modal().getByLabel("Поиск заклинаний");
  const count=async()=>{
    const c=await state(), cantrips=c.spells.filter(s=>["mage-hand","ray-of-frost","fire-bolt","light"].includes(s.id));
    return {level:c.classes[0].level,book:c.spells.length-cantrips.length,cantrips:cantrips.length,
      prepared:c.spells.filter(s=>s.prepared).length,ids:c.spells.map(s=>s.id)};
  };
  const old=log.start=await count();
  assert.equal(old.book,14); assert.equal(old.cantrips,4);
  await prepare();
  await snap("start","Мира повышает уровень волшебника с 5 до 6. Выбрано 0 из 2.");
  log.levels=(await modal().locator("button[aria-pressed]").allTextContents()).filter(Boolean);
  assert.deepEqual(log.levels,["Все","I","II","III"]);
  const reveal=async()=>{
    // Scroll the list to see both the input and a full result above the card footer.
    await input().evaluate(el=>el.scrollIntoView({block:"start",behavior:"instant"}));
  };
  await show(input());
  await replace("Щит","RU");
  await expect(modal()).toContainText("Ничего не найдено");
  const prior=await snap("prior","Уже известный Щит нельзя добавить повторно.");
  assert.ok(prior.active.within&&prior.active.touch);
  await replace("Lightning Bolt","EN");
  await expect(btn("Выбрать: Молния",modal())).toBeEnabled();
  await reveal();
  const en=await snap("en","Поиск Lightning Bolt по английскому названию.");
  assert.ok(en.active.within&&en.active.touch);
  await hide();
  await tap("Выбрать: Молния");
  await expect(modal()).toContainText("Выбрано 1 из 2");
  await expect(btn("К итогам",modal())).toBeDisabled();
  await snap("one","Выбрано 1 из 2. Завершить пока нельзя.");
  await tap("Назад");await tap("Отмена");
  log.cancel=await count();
  assert.deepEqual(log.cancel,old);
  await snap("cancel","Выход без сохранения оставил 14 записей.");
  await prepare();
  await show(input());
  await replace("Молния","RU");
  await expect(btn("Выбрать: Молния",modal())).toBeEnabled();
  await reveal();
  const ru=await snap("ru","Поиск Молнии на русской раскладке.");
  assert.ok(ru.active.within&&ru.active.touch);
  await hide();
  await tap("Выбрать: Молния");
  await show(input());
  await replace("Counterspell","EN");
  await expect(btn("Выбрать: Контрзаклинание",modal())).toBeEnabled();
  await reveal();
  await snap("counter","Вторая запись найдена по Counterspell.");
  await hide();
  await tap("Выбрать: Контрзаклинание");
  await expect(modal()).toContainText("Выбрано 2 из 2");
  await show(input());
  await replace("Отражения","RU");
  await expect(btn("Выбрать: Отражения",modal())).toBeDisabled();
  await snap("blocked","Добавление третьей записи недоступно.");
  await hide();
  await modal().getByText("Выбрано 2 из 2").evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
  await snap("two","Выбрано 2 из 2.");
  await tap("К итогам");
  await snap("review","Проверка двух новых записей перед применением уровня.");
  await tap("Повысить уровень");
  await expect(loc("dialog[open]")).toHaveCount(0);
  await reload();
  await tab("Магия");
  const end=log.saved=await count();
  assert.equal(end.level,6);assert.equal(end.book,16);assert.equal(end.cantrips,4);assert.equal(end.prepared,13);
  assert.deepEqual(end.ids.slice().sort(),[...old.ids,"lightning-bolt","counterspell"].sort());
  await snap("saved","После перезагрузки в книге 16 записей, 4 заговора сохранены.");
}

async function notes({page,log,loc,tab,btn,modal,show,hide,type,key,snap,state,reload,w,h,settle}) {
  await tab("Заметки");
  const link=btn(/^Психический кинжал/,loc(".content")).first();
  await link.focus();await link.press("Enter");
  await expect(modal()).toContainText("Психический кинжал");
  await page.keyboard.press("Escape");
  await expect(link).toBeFocused();
  await link.tap();
  await expect(modal()).toContainText("Психический кинжал");
  await modal().locator(".sheet-close").tap();
  await expect(loc("dialog[open]")).toHaveCount(0);
  await settle();
  const editor=loc('textarea[aria-label="Заметки персонажа"]');
  const before=await state();
  await show(editor);
  await type("Ёлка","RU");await key("EN");await type(" ABC");
  await expect(editor).toHaveValue("Ёлка ABC");
  const d=await snap("note","Касанием клавиш введена заметка с Ё, пробелом и латиницей.");
  const [top,bottom]=d.active.available;
  assert.ok(d.line[0]>=top-1&&d.line[1]<=bottom+1,"Текст заметки скрыт панелью");
  await hide();
  await editor.blur();
  await page.setViewportSize(w===largest.width?smallest:largest);
  await snap("wide","При смене портретной ширины после закрытия клавиатуры текст не пропал.");
  await expect(editor).toHaveValue("Ёлка ABC");
  await page.setViewportSize({width:w,height:h});
  await reload(); await tab("Заметки");
  const note=loc('textarea[aria-label="Заметки персонажа"]');
  await expect(note).toHaveValue("Ёлка ABC");
  await note.evaluate(n=>n.scrollIntoView({block:"center",behavior:"instant"}));
  await snap("saved","На той же вкладке после перезапуска сохранён введённый текст.");
  const after=await state();
  for(const k of ["id","inventory","slotsUsed","hp","used","concentration"])assert.deepEqual(after[k],before[k]);
  log.saved=after.notes;
}

for(const launcher of [chromium,webkit]) {
  const browser=await launcher.launch();
  try {
    await run(browser,book,mira,smallest.width,smallest.height,100,["magic-12"]);
    await run(browser,weapon,{...leo,inventory:[dagger]},smallest.width,smallest.height,100,["UI-05","gear-22"]);
    for(const {width,height} of phones){
      await run(browser,notes,{...mira,inventory:leo.inventory,notes:""},width,height,100,["screen-06"]);
    }
  }finally{await browser.close();}
}
report.status=report.runs.length&&report.runs.every(r=>r.status==="passed")?"passed":"review";
await persist();
if(report.status!=="passed")process.exitCode=1;
