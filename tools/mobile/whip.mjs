// The analogue is an object from BG3. Its gameplay properties come from the sheet.
import { phoneFrame } from "./frame.mjs";
import { chromium, expect } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import { seedCharacter, waitRoll, expectNoOverflow } from "../../e2e/helpers.ts";
import { packedName } from "@garizs/dnd-ui/drawings";
import lock from "@garizs/dnd-ui/registry/bg3-lock.json" with {type:"json"};

const root=resolve("test-results/mobile/whip");
await mkdir(root,{recursive:true});
const fixture={name:'Яр',id:'whip-test',created:true,raceId:'human',classes:[{classId:'fighter',subclassId:'champion',level:5,hpRolls:[]}],base:{str:15,dex:13,con:15,int:9,wis:9,cha:9},hp:{current:44,temp:0,maxOverride:null},inventory:[{uid:'main',baseId:'whip',magicId:null,custom:null,qty:1,equipped:true,attuned:false}]};
const viewport={width:430,height:932};
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
const ctx=await browser.newContext({baseURL:process.env.MOBILE_URL||"http://localhost:5174",viewport,
  screen:viewport,isMobile:true,hasTouch:true,deviceScaleFactor:1,locale:"ru-RU",reducedMotion:"reduce"});
const p=await ctx.newPage();
const report={engine:"Chromium "+browser.version(),viewport,source:"https://bg3.wiki/wiki/File:Broken_Cane_Faded.png",steps:[],errors:[]};
const file="Broken_Cane_Faded.png",asset=packedName(file,lock[file]);
const nav=t=>p.locator(".bottomnav").getByRole("button",{name:t,exact:true}).tap();
const art='[data-art="item:whip"] img';
const dialog=p.locator("dialog[open]").last();
p.setDefaultTimeout(9000);
p.on("pageerror",e=>report.errors.push(e.message));
async function check(name,section=p) {
  const image=section.locator(art).first();
  await expect(image).toBeInViewport();
  const size=await image.evaluate(async n=>{
    await document.fonts.ready;
    await n.decode();
    return {file:n.src.split("/").pop(),width:n.getBoundingClientRect().width,natural:n.naturalWidth};
  });
  assert.equal(size.file,asset);
  assert.ok(size.natural>0);
  await expectNoOverflow(p,name);
  const state=await p.evaluate(()=>{
    const s=JSON.parse(localStorage.getItem("dnd-sheet-v1")).state;
    return {inventory:s.chars[s.currentId].inventory,turn:s.chars[s.currentId].turn,history:s.history};
  });
  await phoneFrame(p,{path:resolve(root,name+".png")});
  report.steps.push({name,...state,...size});
  return report.steps.at(-1);
}
try{
  await p.addInitScript(()=>{
    const real=crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues=a=>a instanceof Uint32Array && a.length===1 ? a.fill(Math.floor(.51*2**32)):real(a);
  });
  await seedCharacter(p,fixture);
  await nav("Вещи");
  const before=await check("items");
  assert.ok(before.width>=40 && before.width<=44);
  await p.locator('.game-row-main:has('+art+')').tap();
  const detail=await check("detail",dialog);
  assert.ok(detail.width>=64 && detail.width<=78);
  await expect(dialog).toContainText("10 фт");
  await expect(dialog).toContainText("1к4 + 3");
  await dialog.locator(".sheet-close").tap();
  await nav("Бой");
  const weapon=p.locator('[data-attack="main"]');
  await check("attack",weapon);
  await weapon.locator(".game-row-main").tap();
  await waitRoll(p);
  const attack=await check("roll",dialog);
  assert.equal(attack.turn.attacks,1);
  assert.equal(attack.history[0].total,17);
  await dialog.locator(".hit").tap();await waitRoll(p);
  const damage=await check("damage",dialog);
  assert.equal(damage.history[0].total,6);
  assert.equal(damage.history[0].damageType,"slashing");
  assert.equal(damage.history[0].formula,"1к4 + 3");
  await p.reload();await nav("Вещи");
  const after=await check("reopened");
  assert.deepEqual(after.history,damage.history);
  assert.deepEqual(before.inventory,after.inventory);
  assert.equal(report.errors.length,0);
  const ledger=[{id:"GEARART-06",status:"подтверждено",hero:"Яр, чемпион 5",viewport:"430×932",engine:report.engine,
    scope:"Только проверка дополнительно подобранного образа кнута. Статус всего каталога учитывает остальные расхождения.",
    steps:["Открыть вещь и описание, затем применить оружие в бою. Подтвердить попадание и заново открыть лист."],
    result:"Во всех шести состояниях один файл Broken_Cane_Faded.png. Аналог с рукоятью и изогнутым концом. Кнут имеет досягаемость 10 фт, попадание 11 + 6 и рубящий урон 3 + 3. Предмет и оба результата сохранены.",
    checks:["ui","action","rules"],script:"tools/mobile/whip.mjs",evidence:["whip/steps.json",...report.steps.map(t=>"whip/"+t.name+".png")]}];
  await writeFile(resolve(root,"ledger.json"),JSON.stringify(ledger,null,2)+"\n");
  console.log(asset,report.steps.map(t=>t.name+" "+t.width));
} catch(e) {
  report.errors.push(e.message.slice(0,240));
  await p.screenshot({path:resolve(root,"failure.png")});
  throw e;
} finally {
  await writeFile(resolve(root,"steps.json"),JSON.stringify(report,null,2)+"\n");
  await browser.close();
}
