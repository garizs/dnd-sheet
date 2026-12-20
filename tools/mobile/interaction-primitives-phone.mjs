// Exercise mounted personal screens. The browser retains its default text size.
// MOBILE_URL=http://127.0.0.1:5174 node tools/mobile/interaction-primitives-phone.mjs
import { chromium, webkit, expect } from "@playwright/test";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { seedCharacter, expectNoOverflow, watchErrors } from "../../e2e/helpers.ts";
import { phoneFrame } from "./frame.mjs";
import { smallest,largest,phone,referencePhone } from "./viewports.mjs";
import { leo, mira } from "./profiles.mjs";

const baseURL=process.env.MOBILE_URL || "http://127.0.0.1:5174";
const root=resolve("test-results/mobile/interaction-primitives");
const gravity=resolve(root,"../geometry/samples/interaction-primitives");
const fighter={
  ...leo,id:"test-fighter",name:"Антон из Сторожевой Башни",
  classes:[{classId:"fighter",subclassId:"champion",level:4,hpRolls:[]}],
  base:{str:15,dex:15,con:15,int:8,wis:8,cha:8},asi:{"fighter:4":{kind:"asi",abilities:{str:2}}},
  choices:{},inventory:[],used:{},hp:{...leo.hp,current:35},
};
const bio={...mira,name:"Мира из Серебряного Предела",story:{
  history:"Каждую осень я возвращалась в Серебряный Предел, чтобы проводить караван к источнику. ".repeat(9),
  allies:"Орден хранителей",personality:"Составляю карты и храню копии."}};

const cases={
  help:[leo,smallest.width,100,async({p,loc,button,hold,close,dialogs,shot,state,nav,log})=>{
    await expect(nav.locator("button")).toHaveText(["Лист","Бой","Вещи","Умения","Лор","Заметки"]);
    for(const phrase of ["Касание бросает","Режим к20"]){
      const hint=loc('[data-help="hint"]');
      await expect(hint).toContainText(phrase);
      await button("Понятно",hint).tap();
    }
    await p.reload();
    await nav.waitFor();
    await expect(loc('[data-help="hint"]')).toHaveCount(0);
    await button("Навыки",loc(".main-jump")).tap();
    await expect(p.getByRole("heading",{name:"Навыки",exact:true})).toBeFocused();
    const info=button("Разбор · Акробатика");
    await info.tap();
    await expect(dialogs).toHaveCount(1);
    await expect(dialogs.last()).toContainText("Акробатика");
    await shot("explanation","Тап по справке открыл разбор навыка. Подсказки не вернулись после перезагрузки.");
    await close();
    await expect(info).toBeFocused();
    await info.press("Enter");
    await expect(dialogs).toHaveCount(1);
    await p.keyboard.press("Escape");
    await expect(dialogs).toHaveCount(0);
    await expect(info).toBeFocused();
    await p.waitForTimeout(300);
    if(hold){
      const row=loc(".main-skill-group .main-check").first();
      await hold(row,true);
      await expect(dialogs).toHaveCount(0);
      await hold(row);
      await expect(dialogs).toHaveCount(1);
      await expect(dialogs.last()).toContainText("Акробатика");
      await close();
      await expect(row).toBeFocused();
      await hold(info);
      await expect(dialogs).toHaveCount(1);
      await close();
      await expect(info).toBeFocused();
      log.notes.push("Удержание строки и значка по одному разу, прокрутка отменяет жест.");
    }
    expect((await state()).history).toHaveLength(0);
    await shot("return","После закрытия фокус остался на справке. Журнал бросков пуст.");
  }],
  navigation:[bio,smallest.width,100,async({p,loc,button,tab,nav,shot,dialogs,close,menu,state})=>{
    await expect(nav.locator("button")).toHaveText(["Лист","Бой","Магия","Вещи","Умения","Лор","Заметки"]);
    const first=button("Лист",nav),last=button("Заметки",nav);
    await first.focus();
    await p.keyboard.press("ArrowLeft");
    await expect(last).toBeFocused();
    await expect(first).toHaveAttribute("aria-current","page");
    await p.keyboard.press("Enter");
    await expect(last).toHaveAttribute("aria-current","page");
    await shot("last","Крайняя вкладка видна при обычном размере текста, стрелка не меняет выбор до Enter.");
    await p.keyboard.press("Home");
    await expect(first).toBeFocused();
    await p.keyboard.press("Space");
    await expect(first).toHaveAttribute("aria-current","page");
    await button("Владения и языки",loc(".main-jump")).tap();
    expect(await p.evaluate(()=>scrollY)).toBeGreaterThan(40);
    await tab("Лист");
    await expect.poll(()=>p.evaluate(()=>scrollY)).toBe(0);
    await tab("Бой");
    await menu();
    await button("Атаки",loc(".combat-links")).tap();
    await expect(dialogs).toHaveCount(0);
    await expect(loc("#combat-attacks")).toBeFocused();
    await shot("combat","Из меню к разделу атак с возвратом фокуса в бой.");
    await tab("Магия");
    const stats=button("Показатели магии");
    await stats.tap();
    await expect(dialogs.last()).toContainText("Кто бросает к20?");
    await close();
    await expect(stats).toBeFocused();
    await tab("Вещи");
    const bond=loc(".gear-summary [data-help=text]");
    await bond.tap();
    await expect(dialogs.last()).toContainText("Настройка");
    await close();
    await expect(bond).toBeFocused();
    await tab("Умения");
    await tab("Лор");
    await button("История",loc(".lore-links")).tap();
    await expect(loc("#lore-history")).toBeFocused();
    await shot("lore","Длинный рассказ не мешает переходу и выбору вкладки.");
    await tab("Заметки");
    await p.setViewportSize(largest);
    await expect(last).toBeInViewport({ratio:0.99});
    await p.setViewportSize(smallest);
    await expect(last).toBeInViewport({ratio:0.99});
    expect((await state()).history).toHaveLength(0);
  }],
  nested:[leo,referencePhone.width,100,async({p,loc,tab,dialogs,close,shot,state,hold})=>{
    await tab("Бой");
    const before=await state();
    const info=loc(".game-row-info[data-help=icon]:visible").first();
    await info.tap();
    await expect(dialogs).toHaveCount(1);
    await shot("row","Справка справа от боевого действия открывает его описание, запас не списан.");
    await close();
    await expect(info).toBeFocused();
    if(hold){
      await hold(info);
      await expect(dialogs).toHaveCount(1);
      await close();
      await expect(info).toBeFocused();
    }
    const after=await state();
    expect(after.chars[after.currentId].used).toEqual(before.chars[before.currentId].used);
    expect(after.history).toHaveLength(0);
    await tab("Лист");
    await loc(".main-abilities button").nth(1).tap();
    const roll=loc("dialog[open].roll");
    await roll.waitFor();
    await p.waitForTimeout(960);
    const icon=roll.locator(".roll-info");
    await icon.tap();
    await expect(dialogs).toHaveCount(2);
    await expect(dialogs.last()).toContainText("Ловкость");
    await shot("nested","Справка над результатом броска. Нижняя карточка остаётся на месте.");
    await close();
    await expect(icon).toBeFocused();
    await expect(roll).toBeVisible();
    await close();
    expect((await state()).history).toHaveLength(1);
  }],
  spell:[mira,smallest.width,100,async({loc,tab,dialogs,close,shot,state})=>{
    await tab("Бой");
    const prev=await state();
    const spell=loc('#battle-spells [data-kind="spell"]').filter({has:loc('[data-art="spell:magic-missile"]')}).first();
    await spell.locator(".game-row-main").tap();
    const heading=dialogs.last().locator("summary").filter({hasText:"Правила и компоненты"}).first();
    const marker=()=>heading.evaluate(e=>getComputedStyle(e,"::after").transform);
    await expect(heading).toBeVisible();
    const collapsed=await marker();
    expect(collapsed).not.toBe("none");
    await heading.tap();
    await expect(heading.locator("..")).toHaveJSProperty("open",true);
    expect(await marker()).not.toBe(collapsed);
    await heading.evaluate(e=>e.scrollIntoView({block:"start"}));
    await shot("rules","Указатель сменил направление, раскрыты правила Волшебной стрелы.");
    await heading.press("Enter");
    await expect(heading.locator("..")).toHaveJSProperty("open",false);
    expect(await marker()).toBe(collapsed);
    await close();
    const next=await state();
    expect(next.chars[next.currentId].slotsUsed).toEqual(prev.chars[prev.currentId].slotsUsed);
    expect(next.history).toHaveLength(0);
  }],
  editor:[fighter,referencePhone.width,100,async({loc,button,p,menu,shot,state})=>{
    await menu(/Редактировать/);
    const details=loc(".editor-jump"),summary=details.locator(":scope > summary");
    await expect(details).toHaveJSProperty("open",false);
    await summary.tap();
    await expect(details).toHaveJSProperty("open",true);
    const choice=button("Классы",details);
    await choice.focus();
    await details.evaluate(node=>{node.open=false;});
    await expect(summary).toBeFocused();
    await summary.press("Space");
    await expect(details).toHaveJSProperty("open",true);
    await choice.tap();
    await expect(loc("#edit-classes")).toBeFocused();
    await button("Характеристики",details).tap();
    await expect(loc("#edit-abilities")).toBeFocused();
    await button("Вручную").tap();
    const base=p.getByLabel("База · Сила",{exact:true});
    await base.fill("31");
    const alert=loc('p[data-message="alert"]').filter({hasText:"от 1 до 30"});
    await expect(alert).toHaveAttribute("role","alert");
    await alert.evaluate(e=>e.scrollIntoView({block:"center"}));
    await shot("alert","Недопустимая база 31 вызывает сообщение об ошибке.");
    await base.fill("15");
    await expect(alert).toHaveCount(0);
    await button("Покупка").tap();
    const plus=button("Увеличить: Интеллект"),budget=loc(".pb-budget");
    await expect(plus).toBeDisabled();
    await expect(plus).toHaveAccessibleDescription(/Недостаточно очков/);
    await expect(budget).toHaveAttribute("role","status");
    await expect(budget).toHaveAttribute("aria-live","polite");
    await expect(budget).toContainText("Осталось: 0 из 27");
    await button("Уменьшить: Сила").tap();
    await expect(plus).toBeEnabled();
    await expect(budget).toContainText("Осталось: 2 из 27");
    const prices=loc(".pb-costs");
    await prices.locator("summary").press("Enter");
    await expect(prices).toHaveJSProperty("open",true);
    await budget.evaluate(e=>e.scrollIntoView({block:"start"}));
    await shot("status","При снижении Силы появилось 2 очка. Enter открывает таблицу стоимости.");
    await button("Отмена").tap();
    const s=await state();
    expect(s.chars[s.currentId].base).toEqual(fighter.base);
  }],
  notice:[fighter,smallest.width,100,async({loc,button,menu,shot,dialogs,nav,state,p})=>{
    await menu(/Повысить уровень/);
    await button("Далее",dialogs.last()).tap();
    await button("Повысить уровень",dialogs.last()).tap();
    await expect(dialogs).toHaveCount(0);
    const message=loc(".notice");
    await expect(message).toHaveAttribute("role","status");
    await expect(message).toContainText("Воин · уровень 5");
    const action=button("Умение",message);
    await action.focus();
    await expect.poll(()=>message.evaluate(el=>el.offsetHeight===parseFloat(document.documentElement.style.getPropertyValue("--notice-offset")))).toBeTruthy();
    const inside=await message.locator(".grow").evaluate(el=>{
      const t=el.getBoundingClientRect(), r=el.parentElement.getBoundingClientRect();
      return t.top>=r.top-1 && t.bottom<=r.bottom+1 && el.scrollWidth<=el.clientWidth+1;
    });
    expect(inside,"Обе границы уведомления о повышении видны без прокрутки").toBe(true);
    await shot("notification","Уведомление реального повышения резервирует свою высоту.");
    await p.waitForTimeout(10200);
    await expect(action).toBeFocused();
    await action.tap();
    await expect(message).toHaveCount(0);
    await expect(button("Умения",nav)).toHaveAttribute("aria-current","page");
    await expect.poll(()=>p.evaluate(()=>document.documentElement.style.getPropertyValue("--notice-offset"))).toBe("");
    const s=await state();
    expect(s.chars[s.currentId].classes[0].level).toBe(5);
    await shot("ability","После десяти секунд в фокусе действие ещё доступно. Оно ведёт к новому умению.");
  }],
};

const result={baseURL,cases:[]};
const args=process.argv.slice(2);
// Development-only producer test. Use the actual page's module instance and queue.
// The sticky payload has no updater, so no service-worker update can be applied.
if(args.includes("--queue")){
  if(!["localhost","127.0.0.1"].includes(new URL(baseURL).hostname))throw Error("Локальный Vite обязателен");
  cases.queue=[leo,smallest.width,100,async({p,loc,button,shot,nav,storeURL})=>{
    const origin=button("Лист",nav),message=loc(".notice");
    await origin.focus();
    const enqueue=async(text,sticky=false)=>p.evaluate(async({text,sticky,url})=>{
      if(!url||new URL(url).origin!==location.origin)throw Error("Требуется dev с локальным store");
      const {useStore}=await import(url);
      useStore.getState().notify({text,sticky});
    },{text,sticky,url:storeURL});
    await p.clock.install();
    await enqueue("Значение изменено");
    await expect(message).toContainText("Значение изменено");
    await p.clock.fastForward(7500);
    await enqueue("Кость возвращена");
    await enqueue("Доступна новая версия приложения",true);
    await p.clock.fastForward(3000);
    await expect(message).toContainText("Кость возвращена");
    await p.clock.fastForward(8000);
    await expect(message).toContainText("Доступна новая версия приложения");
    await p.clock.fastForward(12000);
    await expect(message).toContainText("Доступна новая версия приложения");
    await expect(origin).toBeFocused();
    await shot("sticky","Очередь Vite через store.notify. Таймер заменённого уведомления не закрыл новое. Долгое сообщение дождалось истечения короткого.");
    await enqueue("Бонусное действие потрачено");
    await expect(message).toContainText("Бонусное действие потрачено");
    await button("Скрыть",message).tap();
    await expect(message).toContainText("Доступна новая версия приложения");
    await button("Скрыть",message).press("Enter");
    await expect(message).toHaveCount(0);
    await expect(origin).toBeFocused();
    await shot("hidden","Ручное скрытие вернуло закреплённое сообщение. Enter закрыл его и восстановил фокус.");
  }];
}

const selected=args.filter(a=>!a.startsWith("--"));
await mkdir(root,{recursive:true});
for(const engine of [chromium,webkit]){
  const name=engine.name();
  if(args.includes("--chromium")&&name!=="chromium"||args.includes("--webkit")&&name!=="webkit")continue;
  const browser=await engine.launch();
  try{
    for(const [id,[hero,width,zoom,run]] of Object.entries(cases)){
      if(selected.length&&!selected.includes(id))continue;
      const dir=name+"-"+id;
      await mkdir(resolve(root,dir),{recursive:true});
      const log={name,engine:browser.version(),id,width,height:phone(width).height,zoom,hero:hero.name,notes:[],frames:[]};
      result.cases.push(log);
      const context=await browser.newContext({baseURL,locale:"ru-RU",isMobile:true,hasTouch:true,
        viewport:phone(width),reducedMotion:"reduce"});
      await context.routeWebSocket(/^ws:\/\/(?:127\.0\.0\.1|localhost):\d+\/\?token=/,()=>{});
      const p=await context.newPage();
      log.errors=watchErrors(p);
      let storeURL;
      p.on("response",response=>{
        if(id==="queue"&&new URL(response.url()).pathname.endsWith("/src/state/store.ts"))storeURL=response.url();
      });
      p.setDefaultTimeout(6000);
      p.setDefaultNavigationTimeout(25000);
      const loc=s=>p.locator(s);
      const button=(label,scope=p)=>scope.getByRole("button",{name:label,exact:typeof label==="string"});
      const nav=loc(".bottomnav");
      const tab=async label=>{
        const dest=button(label,nav);
        await dest.tap();
        await expect(dest).toHaveAttribute("aria-current","page");
        await expect(nav.locator("[aria-current=page]")).toHaveCount(1);
        await expect(dest).toBeInViewport({ratio:.99});
      };
      const dialogs=loc("dialog[open]");
      const close=async()=>{
        const count=await dialogs.count();
        await dialogs.last().locator(".sheet-close").tap();
        await expect(dialogs).toHaveCount(count-1);
        await p.waitForTimeout(310);
      };
      const menu=async label=>{
        await button("Меню").tap();
        if(label)await button(label,dialogs.last()).tap();
      };
      const hold=name==="chromium"?async(target,move=false)=>{
        await target.evaluate(e=>e.scrollIntoView({block:"center"}));
        await p.waitForTimeout(150);
        const box=await target.boundingBox();
        const x=box.x+box.width/2,y=box.y+box.height/2;
        const session=await context.newCDPSession(p);
        try{
          const touch=(type,offset=0)=>session.send("Input.dispatchTouchEvent",{type,touchPoints:type==="touchEnd"?[]:[{x,y:y-offset}]});
          await touch("touchStart");
          if(move){await touch("touchMove",34);await p.waitForTimeout(80);await touch("touchMove",82);}
          await p.waitForTimeout(550);
          await touch("touchEnd");
        }finally{await session.detach();}
      }:null;
      const state=()=>p.evaluate(()=>JSON.parse(localStorage.getItem("dnd-sheet-v1")).state);
      const shot=async (tag,note)=>{
        const file=dir+"/"+tag+".png";
        await p.evaluate(async()=>{
          await document.fonts.ready;
          await Promise.allSettled([...document.images].filter(i=>i.getBoundingClientRect().y<innerHeight).map(i=>i.decode()));
        });
        const bytes=await phoneFrame(p,{path:resolve(root,file)});
        const frame=JSON.parse(await readFile(resolve(gravity,file+".json"),"utf8"));
        const sha256=createHash("sha256").update(bytes).digest("hex");
        expect(frame.sha256).toBe(sha256);
        log.frames.push({file,sha256,note,issues:frame.issues,focus:await p.evaluate(()=>document.activeElement?.getAttribute("aria-label")||document.activeElement?.tagName)});
        await expectNoOverflow(p,file);
      };
      try{
        await seedCharacter(p,hero);
        await nav.waitFor();
        expect(await p.evaluate(()=>getComputedStyle(document.documentElement).fontSize)).toBe("16px");
        await p.evaluate(()=>document.fonts.ready);
        log.assets=await p.evaluate(()=>[document.querySelector("script[src*='assets/index-']"),document.querySelector("link[href*='assets/index-']")].map(n=>n?.getAttribute("src")??n?.getAttribute("href")));
        await run({p,loc,button,nav,tab,shot,dialogs,close,menu,state,hold,log,storeURL});
        expect(log.errors).toEqual([]);
        expect(log.frames.flatMap(f=>f.issues)).toEqual([]);
        log.result="passed";
        console.log(dir,"passed",log.frames.length);
      }catch(e){
        log.result="failed";
        log.reason=String(e.stack??e);
        console.error(dir,log.errors,log.reason.slice(0,1350));
        await shot("failure","Место сбоя").catch(()=>{});
        process.exitCode=1;
      }finally{
        await context.close();
        await writeFile(resolve(root,dir,"observations.json"),JSON.stringify(log,null,2)+"\n");
      }
    }
  }finally{await browser.close();}
}
if(!args.length||args.includes("--queue"))await writeFile(resolve(root,args.includes("--queue")?"queue.json":"phone.json"),JSON.stringify(result,null,2)+"\n");
