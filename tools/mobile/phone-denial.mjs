// Additional screen-06 coverage for a refused cast. Serve the personal build locally.
import { phones } from "./viewports.mjs";
import { phoneFrame } from "./frame.mjs";
import { chromium, webkit, expect } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { seedCharacter, expectNoGarbage } from "../../e2e/helpers.ts";
import { mira } from "./profiles.mjs";
import assert from "node:assert/strict";

const baseURL=process.env.MOBILE_URL ?? "http://127.0.0.1:5390";
const root=resolve("test-results/mobile/denial");
await mkdir(root,{recursive:true});
const hero={...mira,slotsUsed:[4,3,2,0,0,0,0,0,0]};
const reports=[];
const spell="Волшебная стрела";
const reason="Нет доступной ячейки выбранного источника. Выберите другую оплату или отдохните.";
const profiles=phones.map(p=>p.width+"×"+p.height).join(", ");
const inspect=async locator=>locator.evaluate(node=>{
  const range=document.createRange();
  range.selectNodeContents(node);
  const lines=Array.from(range.getClientRects()).filter(r=>r.width && r.height);
  const visible=lines.every(r=>{
    const at=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
    return r.left>=-1 && r.right<=innerWidth+1 && r.top>=-1 && r.bottom<=innerHeight+1 && node.contains(at);
  });
  return {text:node.innerText,visible,lines:lines.map(r=>[r.x,r.y,r.width,r.height].map(Math.round)),
    font:getComputedStyle(node).fontSize,overflow:node.scrollWidth>node.clientWidth+1};
});
const snapshot=async page=>page.evaluate(()=>{
  const s=JSON.parse(localStorage.getItem("dnd-sheet-v1")).state, c=s.chars[s.currentId];
  return {name:c.name,slots:c.slotsUsed,turn:c.turn,pending:c.pendingSpell,concentration:c.concentration,rolls:s.history.length};
});

async function exercise(engine,driver,width,height,scale) {
  const key=[engine,width,scale].join("-");
  const context=await driver.newContext({baseURL,isMobile:true,hasTouch:true,locale:"ru-RU",reducedMotion:"reduce",
    viewport:{width,height},screen:{width,height},deviceScaleFactor:1});
  const page=await context.newPage();
  page.setDefaultTimeout(6200);
  const report={key,engine:engine+" "+driver.version(),width,height,scale,errors:[],screens:[]};
  reports.push(report);
  page.on("pageerror",e=>report.errors.push(e.message));
  const capture=async label=>{
    await expectNoGarbage(page,key);
    await page.evaluate(async()=>{ await document.fonts.ready; });
    const name=key+"-"+label+".png";
    await phoneFrame(page,{path:resolve(root,name),animations:"disabled"});
    report.screens.push("denial/"+name);
  };
  try {
    await seedCharacter(page,hero);
    report.build=await page.evaluate(()=>document.querySelector("script[type=module]")?.src.split("/").at(-1));
    await page.locator(".bottomnav").waitFor();
    assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).fontSize),"16px");
    await page.getByRole("button",{name:"Бой",exact:true}).tap();
    const access=page.locator('#battle-spells .game-row-main:has([data-art="spell:magic-missile"])');
    await expect(access).toHaveAccessibleName(/Волшебная стрела.*Нет подходящей ячейки/);
    await access.evaluate(node=>node.scrollIntoView({block:"center",behavior:"instant"}));
    report.before=await snapshot(page);
    assert.deepEqual(report.before.slots,hero.slotsUsed);
    report.name=await inspect(page.locator(".player-bar .title em"));
    await capture("hero");
    assert.equal(report.name.text,hero.name);
    assert.ok(report.name.visible && report.name.lines.length && !report.name.overflow,"Имя перекрыто");
    const dialog=page.getByRole("dialog",{name:spell,exact:true});
    const status=dialog.getByText(reason,{exact:true});
    const payments=dialog.getByRole("button",{name:/^Обычная /});
    const cast=dialog.getByRole("button",{name:/^Наложить/});
    const info=page.getByRole("button",{name:"Описание. "+spell,exact:true});
    await expect(info).toHaveCount(1);
    await expect(info.locator('[data-system-symbol="system:info-circle"]')).toHaveCount(1);
    for(const keyboard of [true,false]){
      if(keyboard){await access.focus();await access.press("Enter");}
      else await access.getByText(spell,{exact:true}).tap();
      await expect(status).toHaveText(reason);
      await expect(payments).toHaveCount(3);
      for(const option of await payments.all())await expect(option).toBeDisabled();
      await expect(dialog).toHaveAttribute("data-mode","blocked");
      await expect(cast).toBeDisabled();
      await expect(dialog.getByRole("button",{name:"К применению",exact:true})).toHaveCount(0);
      report.preview={payments:await payments.count(),button:await cast.innerText(),disabled:await cast.isDisabled()};
      await status.scrollIntoViewIfNeeded();
      const check=await inspect(status);
      const kind=keyboard?"keyboard":"touch";
      report[kind]=check;
      if(!keyboard)await capture("reason");
      assert.ok(check.visible && check.lines.length && !check.overflow,"Причина отказа перекрыта");
      if(keyboard)await page.keyboard.press("Escape");
      else await dialog.locator(".sheet-close").tap();
      await expect(dialog).toHaveCount(0);
      if(keyboard)await expect(access).toBeFocused();
    }
    assert.deepEqual(await snapshot(page),report.before);
    // The separate help button reads the rule. It offers no casting controls.
    await info.tap();
    await expect(dialog).toHaveAttribute("data-mode","blocked");
    await expect(cast).toHaveCount(0);
    await expect(dialog.getByRole("button",{name:"К применению",exact:true})).toHaveCount(0);
    const cause=dialog.getByText("Нет подходящей ячейки.",{exact:true});
    await cause.scrollIntoViewIfNeeded();
    report.info=await inspect(cause);
    assert.ok(report.info.visible && report.info.lines.length && !report.info.overflow,"Причина в описании перекрыта");
    await dialog.locator(".sheet-close").tap();
    await expect(dialog).toHaveCount(0);
    await expect(info).toBeFocused();
    report.after=await snapshot(page);
    assert.deepEqual(report.after,report.before);
    assert.deepEqual(report.errors,[]);
    console.log("OK",key,report.touch.lines.length);
  }catch(e){
    report.errors.push(e.message.split("\n").slice(0,3).join(" ").slice(0,300));
    console.error("OPEN",key,e.message.slice(0,400));
    await capture("failure").catch(()=>{});
  }finally{
    await context.close();
    await writeFile(resolve(root,key+".json"),JSON.stringify(report,null,2)+"\n");
  }
}
const args=process.argv.slice(2);
for(const [engine,launcher] of [["chromium",chromium],["webkit",webkit]]){
  const driver=await launcher.launch(engine==="chromium"?{executablePath:process.env.CHROMIUM_PATH||undefined}:{});
  try{
    for(const {width:w,height:h} of phones){
      const scale=100;
      if(!args.length||args.includes([engine,w,scale].join("-")))await exercise(engine,driver,w,h,scale);
    }
  }finally{await driver.close();}
}
const good=reports.length>0 && reports.every(r=>!r.errors.length);
if(!args.length){
  const ok=good && reports.length===2*phones.length;
  const row={id:"screen-06",hero:"Мира, волшебник 5, израсходованы I–III",
    status:ok?"подтверждено":"ошибка",script:"tools/mobile/phone-denial.mjs",
    steps:["Открыть Бой с исчерпанными ячейками. Проверить имя героя и доступное имя Волшебной стрелы.",
      "Открыть предпросмотр с Enter и касанием имени. Проверить причину и запрет наложения. Закрыть Escape, проверить возврат фокуса. Отдельно открыть ⓘ без кнопки наложения."],
    result:ok?"Во всех "+reports.length+" сочетаниях имя Миры и все строки отказа видны. В предпросмотре исчерпаны обычные ячейки I–III, кнопка наложения недоступна. В описании видна причина без кнопки. Фокус возвращается к исходному элементу. Все ячейки по-прежнему потрачены, Паутина сохранена, бросков нет.":"Проверьте журналы отказов.",
    evidence:reports.flatMap(r=>["denial/"+r.key+".json",...r.screens]),checks:["ui","action","rules"],
    engine:[...new Set(reports.map(r=>r.engine))].join(" / "),viewport:profiles+", 100%",scale:100};
  await writeFile(resolve(root,"ledger.json"),JSON.stringify([row],null,2)+"\n");
}
if(!good)process.exitCode=1;
