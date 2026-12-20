// Verify actual hit areas with touch-enabled Chromium. One browser and one tab at a time.
import { phones, phone } from "./viewports.mjs";
import { phoneFrame } from "./frame.mjs";
import { chromium, expect } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { seedCharacter, watchErrors, expectNoOverflow } from "../../e2e/helpers.ts";
import { mira, thea } from "./profiles.mjs";

const baseURL = process.env.MOBILE_URL || "http://localhost:5174";
const root = resolve("test-results/mobile/casters");
await mkdir(root,{recursive:true});
const out = process.env.TARGETS_NAME || "slots-targets";
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined});
const all = [], errors = [], entries = new Set();
const nara = {
  ...mira, id:"sorc", name:"Нара", base:thea.base,
  classes:[{classId:"sorcerer",subclassId:"draconic",level:5,hpRolls:[]}],
  hp:{current:31,temp:0,maxOverride:null},
  spells:["fire-bolt","light","mage-hand","ray-of-frost","minor-illusion","shield","magic-missile","web","scorching-ray","fireball","fly"]
    .map(id=>({id,classId:"sorcerer",prepared:true})),
  used:{"sorcery-points":1}, asi:{"sorcerer:4":{kind:"feat",featId:"metamagic-adept"}},
  choices:{"dragon-ancestor":["dragon-ancestor-red---fire-damage"],"metamagic-1":["metamagic-quickened-spell","metamagic-empowered-spell"]},
};
const art = key=>'button:has([data-art="feature:metamagic-'+key+'-spell"])';
async function probe(width, hero, run) {
  const ctx = await browser.newContext({baseURL,locale:"ru-RU",viewport:phone(width),isMobile:true,hasTouch:true,reducedMotion:"reduce"});
  const page = await ctx.newPage();
  const failures = watchErrors(page);
  page.setDefaultTimeout(6000);
  const loc = s=>page.locator(s);
  const dialog = loc("dialog[open]").last();
  const role = name=>page.getByRole("button",{name,exact:typeof name==="string"});
  const tap = async b=>(typeof b==="string"?role(b):b).tap();
  const tab = name=>tap(loc(".bottomnav").getByRole("button",{name,exact:true}));
  const spell = id=>tap(loc('[data-kind="spell"] > .game-row-main:has([data-art="spell:'+id+'"])').first());
  const close = async()=>{await tap(dialog.locator(".sheet-close")); await page.waitForTimeout(280)};
  const scan = async (tag, controls, screenshot) => {
    await controls.first().waitFor({state:"visible"});
    await page.evaluate(()=>document.fonts.ready);
    const rows = await controls.evaluateAll(buttons=>buttons.filter(b=>b.getClientRects().length).map(b=>{
      b.scrollIntoView({block:"center",inline:"center",behavior:"instant"});
      const r=b.getBoundingClientRect(), x=r.x+r.width/2, y=r.y+r.height/2;
      const disabled=b.matches(":disabled");
      // Probe interior points up to 21 px from the centre, including the outer edge of the touch target.
      const points=disabled?[]:[[0,0],[21,0],[-21,0],[0,21],[0,-21]];
      const hits=points.filter(([dx,dy])=>b.contains(document.elementFromPoint(x+dx,y+dy))).length;
      const next=b.nextElementSibling;
      const gap=b.ariaLabel?.startsWith("Потратить ·")&&next?next.getBoundingClientRect().left-r.right:undefined;
      return {label:b.ariaLabel || b.innerText.trim().replace(/\s+/g," ").slice(0,95) || b.name || b.tagName,width:r.width,height:r.height,disabled,hits,points:points.length,gap};
    }));
    expect(rows.length).toBeGreaterThan(0);
    await expectNoOverflow(page,tag);
    const filename=screenshot?out+"-"+width+"-"+tag+".png":undefined;
    if(filename){
      await screenshot.evaluate(b=>b.scrollIntoView({block:"center",behavior:"instant"}));
      await page.evaluate(()=>Promise.allSettled([...document.images].map(i=>i.decode())));
      await phoneFrame(page,{path:resolve(root,filename)});
    }
    all.push({width,height:phone(width).height,font:100,tag,filename,controls:rows});
  };
  const submit = ()=>tap(dialog.locator(".sheet-footer .primary").last());
  try {
    await seedCharacter(page,hero);
    entries.add(await page.evaluate(()=>[...document.scripts].find(s=>s.type==="module" && s.src && !s.src.includes("@vite"))?.src));
    await tab("Бой");
    await run({tap,tab,spell,role,dialog,loc,close,scan,submit,page});
    expect(failures).toEqual([]);
  } catch (e) {
    errors.push({width,hero:hero.name,message:String(e.stack||e)});
    console.error(hero.name,width,errors.at(-1).message.slice(0,480));
    await page.screenshot({path:resolve(root,out+"-"+width+"-error-"+hero.id+".png")}).catch(()=>{});
  } finally {await ctx.close()}
}
try{
  for (const {width} of phones){
    await probe(width,thea,async({tap,tab,spell,role,dialog,loc,close,scan,page})=>{
      const bank=loc("button[data-compact]:has(.slot-price)");
      for(const [tabName,mode] of [["Бой","battle"],["Магия","book"]]){
        if(tabName!=="Бой")await tab(tabName);
        await scan(mode+"-bank",bank);
        await tap(bank);
        const manual=dialog.getByRole("button",{name:/^(Потратить|Вернуть) ·/});
        await expect(manual).toHaveCount(8);
        await tap("Потратить · Договор");await tap("Потратить · II");
        await scan(mode+"-edit",manual,mode==="battle"?role("Потратить · II"):null);
        await scan(mode+"-history",dialog.locator(".res-history > button"));
        await tap("Вернуть · Договор");await tap("Вернуть · II");
        await expect(role("Вернуть · Договор")).toBeDisabled();
        await expect(role("Вернуть · II")).toBeDisabled();
        await close();
      }
      await tab("Бой");await spell("healing-word");
      await tap("Договор II 2/2");
      await scan("mixed-cost",dialog.locator(".sheet-footer button"),dialog.locator("button[aria-pressed=true]").last());
    });
    await probe(width,mira,async({tap,spell,role,dialog,loc,close,scan})=>{
      await tap("Отдых");
      await tap("III · ячейка 1");
      await scan("recovery",loc(".rest-recover button,.rest-recover summary,.rest-modal .sheet-footer button"),role("III · ячейка 1"));
      await tap("III · ячейка 1");await tap("I · ячейка 1");await tap("II · ячейка 1");
      await expect(role("III · ячейка 1")).toBeDisabled();
      await close();
      await spell("magic-missile");
      await scan("ordinary-cost",dialog.locator(".sheet-footer button"));
    });
    const archmage={...mira,classes:[{...mira.classes[0],level:20}],
      spells:[...mira.spells,{id:"counterspell",classId:"wizard",prepared:true}],
      choices:{"spell-mastery#1":["magic-missile"],"spell-mastery#2":["web"],"signature-spell":["fireball","counterspell"]}};
    await probe(width,archmage,async({tap,spell,role,dialog,loc,close,scan})=>{
      await tap(loc("button[data-compact]:has(.slot-price)"));
      const manual=dialog.getByRole("button",{name:/^(Потратить|Вернуть) ·/});
      await expect(manual).toHaveCount(18);
      await tap("Потратить · IX");await scan("ix-edit",manual);await tap("Вернуть · IX");await close();
      await spell("magic-missile");await expect(dialog).toContainText("Мастерство");
      await scan("mastery",dialog.locator(".sheet-footer button"));await close();
      await spell("fireball");await expect(role("Фирменное III 1/1")).toBeVisible();
      await scan("signature",dialog.locator(".sheet-footer button"));
    });
    await probe(width,{...nara,resourceEffects:{createdSlots:[0,0,1,0,0,0,0,0,0]}},async({tap,spell,role,dialog,loc,close,scan,submit})=>{
      await scan("exchange",role(/^(Создать ячейку|Получить единицы)$/));
      for(const [text,tag] of [["Создать ячейку","create"],["Получить единицы","convert"]]){
        await tap(text);
        await scan(tag,dialog.locator("button[aria-pressed],.sheet-footer button"));
        await close();
      }
      await spell("fireball");
      await tap("Создана III 1/1");
      await scan("created-cost",dialog.locator(".sheet-footer button"));
      const quick=loc(art("quickened")).first();
      await tap(quick);
      await scan("metamagic",dialog.locator("section:has("+art("quickened")+") button,section:has("+art("quickened")+") select,.sheet-footer button"),quick);
      await submit();await tap(loc(".roll "+art("empowered")));
      const dice=loc(".roll [data-reroll] button[aria-pressed]");
      await expect(dice).toHaveCount(8);await tap(dice.first());
      await scan("empowered",loc(".roll [data-reroll] :is(button,select),.roll .game-row:has("+art("empowered")+") button"),dice.first());
    });
    await probe(width,{...nara,id:"physical"},async({tap,spell,dialog,loc,scan,submit,page})=>{
      await tap("к20 обычно");await page.getByLabel("Физические кости").check();await tap("Готово");
      await spell("fireball");await submit();await dialog.getByRole("textbox").fill("27");await submit();
      await tap(loc(".roll "+art("empowered")));await tap("Добавить к6");
      await scan("physical-reroll",loc(".roll [data-reroll] :is(button,select,input)"),page.getByLabel("Исходная грань 1"));
    });
    for(const [a,b] of [["careful","heightened"],["distant","transmuted"],["subtle","extended"],["twinned","seeking"]]){
      const hero={...nara,id:a,choices:{...nara.choices,"metamagic-1":[a,b].map(s=>"metamagic-"+s+"-spell")}};
      await probe(width,hero,async({tap,spell,dialog,loc,scan,submit,page,close})=>{
        for(const id of [a,b]){
          const key = id==="twinned"?"fly":id==="extended"?"web":id==="seeking"?"scorching-ray":"fireball";
          await spell(key);
          if(id==="seeking"){
            await page.evaluate(()=>{
              const random=crypto.getRandomValues.bind(crypto);
              crypto.getRandomValues=a=>a instanceof Uint32Array && a.length===1?a.fill(2**28):random(a);
            });
            await submit();
            await tap(loc(".roll "+art(id)));
            await scan(id,loc(".roll .game-row:has("+art(id)+") button,.roll div:has(>label select)>button,.roll label select"));
            break;
          }
          const pick=loc(art(id)).first();
          await tap(pick);
          await scan(id,dialog.locator("section:has("+art(id)+") :is(button,select)"));
          if(id==="careful"||id==="heightened"){
            const field=page.getByPlaceholder("Имя или метка");
            await field.fill("Лев");
            await scan(id+"-add",dialog.getByRole("button",{name:"Добавить цель"}));
            await tap("Добавить цель");
            await scan(id+"-target",dialog.locator('input[placeholder="Имя или метка"],button:text-is("Добавить цель"),button:text-is("Лев ×")'),field);
          }
          if(id==="twinned")await scan(id+"-target",dialog.locator("details[open] :is(input,summary)"));
          await close();
        }
      });
    }
  }
}finally{await browser.close()}
const controls=all.flatMap(({width,tag,controls})=>controls.map(c=>({viewport:width,tag,...c})));
const bad=controls.filter(c=>c.width<44||c.height<44||c.hits!==c.points||c.gap<4);
const summary={baseURL,phones,font:100,entries:[...entries],controls:controls.length,failures:bad.length,errors:errors.length};
await writeFile(resolve(root,out+".json"),JSON.stringify({summary,bad,errors,scans:all},null,2)+"\n");
console.log(summary);
for(const r of bad)console.error(r.viewport,r.tag,r.label.slice(0,47),r.width+"×"+r.height,r.hits+"/"+r.points,"gap",r.gap);
if(errors.length || bad.length)process.exitCode=1;
