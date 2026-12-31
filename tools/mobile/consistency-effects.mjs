// MOBILE_URL=http://localhost:5174 node tools/mobile/consistency-effects.mjs [tail palm twilight peace chalice unicorn] [360 430 440]
// The application owns the ability, result, payment and persistence. Only the
// die faces and the initial hero are supplied by the test.
import { phone, phones } from "./viewports.mjs";
import { chromium, expect } from "@playwright/test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { seedCharacter, watchErrors, expectNoGarbage } from "../../e2e/helpers.ts";
import { packedName } from "@garizs/dnd-ui/drawings";
import { rune, gear } from "./gameplay-barbarian.mjs";
import { sequence, state } from "./martial-rogue-hero.mjs";
import { leo } from "./profiles.mjs";
import { phoneFrame } from "./frame.mjs";
import { sheetEntry, commonEntry } from "./multiclassEntry.mjs";

const baseURL = process.env.MOBILE_URL || "http://localhost:5174";
const dir = resolve("test-results/mobile/consistency-effects");
const totemKey="feature:shepherd-spirit-totem/unicorn";
const totemFile=JSON.parse(readFileSync("node_modules/@garizs/dnd-ui/dist/registry/art-index.json","utf8"))[totemKey];
const totemDigest=JSON.parse(readFileSync("node_modules/@garizs/dnd-ui/dist/registry/bg3-lock.json","utf8"))[totemFile];
const write = (path, obj) => writeFile(path, JSON.stringify(obj,null,2)+"\n");
const compact = value => value.replaceAll(/\s/g,"");
const divine = (subclassId,level) => {
  const druid = ["shepherd","stars"].includes(subclassId);
  const classId = druid ? "druid" : "cleric";
  const book = druid ? ["produce-flame","guidance","thorn-whip","healing-word","cure-wounds","entangle","goodberry",
    "faerie-fire","barkskin","moonbeam","call-lightning"] : ["sacred-flame","light","guidance","healing-word","sanctuary","command","guiding-bolt"];
  return {id:subclassId,created:true,name:druid ? "Веда" : "Лада",raceId:"human",
    base:druid ? {str:9,dex:15,con:11,int:11,wis:17,cha:9} : {str:13,dex:9,con:13,int:11,wis:17,cha:13},
    skills:druid ? ["perception","nature"] : ["medicine","insight"],
    hp:{current:druid ? 23 : 17,temp:subclassId==="twilight"?8:0,maxOverride:null},
    inventory:[gear(druid?"leather-armor":subclassId==="peace"?"scale-mail":"chain-mail"),gear("shield")],
    classes:[{classId,level,subclassId,hpRolls:[]}],spells:book.map(id=>({classId,id,prepared:true}))};
};
const routes = {
  tail:["barbarian-13",rune("path-of-the-beast"),tail],
  palm:["monk-21",{...leo,classes:[{...leo.classes[0],level:17}],used:{ki:14}},palm],
  peace:["cleric-17",divine("peace",2),peace],
  twilight:["cleric-19",divine("twilight",2),twilight],
  chalice:["druid-13",divine("stars",10),t=>druid(t,true)],
  unicorn:["druid-15",divine("shepherd",5),t=>druid(t,false)],
};
const read = async page => {
  const {chars,currentId,history} = await state(page);
  const {hp,turn,used,slotsUsed,vitals,profiles} = chars[currentId];
  return {hp,turn,used,slotsUsed,vitals,profiles,history};
};
async function run(browser, name, width) {
  const [rule,hero,test] = routes[name];
  const viewport=phone(width);
  const theme=phones.findIndex(p=>p.width===width)%2?"dark":"light";
  const page=await browser.newPage({baseURL,viewport,isMobile:true,hasTouch:true,locale:"ru-RU",
    serviceWorkers:"block",reducedMotion:"reduce",colorScheme:theme});
  page.setDefaultTimeout(5000);
  page.setDefaultNavigationTimeout(35000);
  const errors=watchErrors(page);
  const id=name+"-"+width;
  const folder=resolve(dir,id);
  await mkdir(folder,{recursive:true});
  const steps=[],frames=[];
  const record={id,rule,hero:hero.name,classes:hero.classes,viewport,theme,steps,frames,errors,status:"ошибка",
    observations:"consistency-effects/"+id+"/result.json"};
  const modal=page.getByRole("dialog").last();
  const btn=(name,scope=page)=>scope.getByRole("button",{name,exact:typeof name==="string"});
  const tap=async target=>{
    const el=typeof target==="string" || target instanceof RegExp ? btn(target) : target;
    steps.push(await el.getAttribute("aria-label") || (await el.innerText()).trim().replaceAll(/\s+/g," "));
    await el.tap();
  };
  const action=id=>page.locator('[data-act="'+id+'"] .game-row-main').first();
  const row=text=>page.locator(".game-row-main").filter({hasText:text}).first();
  const unicornArt=async (tag,root)=>{
    const img=root.locator('[data-art="'+totemKey+'"] img');
    await expect(img).toBeVisible();
    const icon=await img.evaluate(async el=>{
      await el.decode();
      return {key:el.parentElement.dataset.art,file:el.currentSrc.split("/").at(-1),
        width:el.getBoundingClientRect().width,height:el.getBoundingClientRect().height};
    });
    assert.equal(icon.key,totemKey);assert(totemDigest);
    assert.equal(icon.file,packedName(totemFile,totemDigest));
    assert(icon.width>=24 && icon.height>=24);
    (record.unicorn??=[]).push({tag,...icon});
  };
  let expectedFaces;
  const roll=async faces=>{
    expectedFaces=faces;
    steps.push("Грани "+faces.map(([v,d])=>"к"+d+" = "+v).join(", "));
    await sequence({page},faces);
  };
  const finish=async()=>{
    await page.waitForTimeout(300);
    await tap(btn("Готово",modal));
    await page.waitForTimeout(300);
  };
  const capture=async(tag,root,mode,expected)=>{
    const el=root.locator('[data-mechanic="effects"][data-mode="'+mode+'"] [data-effect="'+expected.kind+'"]');
    await expect(el).toHaveCount(1);
    await el.scrollIntoViewIfNeeded();
    await expect(el).toBeInViewport();
    await page.evaluate(async()=>{
      await document.fonts.ready;
      await Promise.allSettled([...document.images].map(img=>img.decode()));
    });
    const shown=await el.evaluate(e=>({
      ...e.dataset, text:e.innerText.replace(/\s+/g," ").trim(), color:getComputedStyle(e).color,
      art:[...e.querySelectorAll("[data-art]")].map(a=>[a.dataset.art,a.querySelector("img")?.currentSrc?.split("/").at(-1),!!a.querySelector("img")?.naturalWidth]),
      labels:[...e.querySelectorAll("[aria-label]")].map(a=>a.getAttribute("aria-label")),
      width:e.getBoundingClientRect().width,overflow:e.scrollWidth-e.clientWidth,
    }));
    const stored=await read(page);
    const {hp,turn,used,slotsUsed,history} = stored;
    const file=tag+".png";
    await phoneFrame(page,{path:resolve(folder,file),animations:"disabled"});
    frames.push({file:"consistency-effects/"+id+"/"+file,mode,after:steps.length,expected,shown,hp,turn,used,slotsUsed,
      count:history.length,roll:history[0],text:(await root.innerText()).slice(0,700)});
    await expectNoGarbage(page,id);
    assert(shown.width>0 && shown.overflow<=1);
    assert.equal(shown.formula,expected.formula);
    assert.equal(shown.damageType,expected.type);
    assert(compact(shown.text).includes(compact(expected.formula)));
    const earlier=frames.find(f=>f.expected.kind===expected.kind && f.expected.formula===expected.formula);
    assert.equal(shown.color,earlier.shown.color);
    // Rows lead with dice. Result and history lead with the damage type.
    assert.deepEqual(shown.art.toSorted(),earlier.shown.art.toSorted());
    if(expected.type) assert.deepEqual(shown.art.map(a=>a[0]),mode==="result"||mode==="history"
      ? ["damage:"+expected.type,expected.art] : [expected.art,"damage:"+expected.type]);
    if(expected.label)assert(shown.labels.some(label=>label.includes(expected.label)),JSON.stringify(shown.labels));
    if(expected.art)assert(shown.art.some(([key,,loaded])=>key===expected.art&&loaded),JSON.stringify(shown.art));
    if(expected.type)assert(shown.art.some(([key,,loaded])=>key==="damage:"+expected.type&&loaded));
    if(expected.conditional!==undefined)assert.equal(shown.conditional==="true",expected.conditional);
    return stored;
  };
  let last;
  const result=async(before,expected,amount)=>{
    await expect(modal.locator(".result-sum .total")).toHaveText(String(amount));
    const data=await capture(last ? "additional-result" : "result",modal,"result",expected);
    assert.equal(data.history.length,before.history.length+1);
    const first=data.history[0];
    assert.equal(first.total,amount);
    assert.equal(first.formula,expected.formula);
    assert.deepEqual(first.faces.map(f=>[f.v,f.d]),expectedFaces);
    if(expected.kind==="heal")assert(first.damageType===undefined || first.damageType==="healing");
    else assert.equal(first.damageType,expected.type);
    if(expected.kind!=="damage")assert.equal(first.effectKind,expected.kind);
    const {art,color,total}=frames.at(-1).shown;
    assert.equal(Number(total),amount);
    last={expected,first,art,color};
    await finish();
    return data;
  };
  try {
    await seedCharacter(page,hero);
    record.entry=await sheetEntry(page);
    await tap("Меню");await tap("Оформление");await tap("Система");await tap("Готово");
    await expect(page.locator("html")).toHaveAttribute("data-theme",theme);
    await tap(btn("Бой",page.locator(".bottomnav")));
    await test({page,tap,action,row,modal,roll,capture,result,finish,btn,unicornArt});
    assert(last);
    const paid=await read(page);
    assert.deepEqual(paid.history[0],last.first);
    steps.push("Повторно открыть героя и журнал");
    await page.reload();
    assert.equal(await sheetEntry(page),record.entry);
    await expect(page.locator("html")).toHaveAttribute("data-theme",theme);
    await tap("Кубы");
    const line=modal.locator('[data-mechanic="history"]').first();
    await expect(line.locator(".val")).toHaveText(String(last.first.total));
    const restored=await capture("history",line,"history",last.expected);
    assert.deepEqual(restored,paid);
    assert.deepEqual(frames.at(-1).shown.art,last.art);
    assert.equal(frames.at(-1).shown.color,last.color);
    assert.equal(Number(frames.at(-1).shown.total),last.first.total);
    assert.deepEqual(errors,[]);
    record.status="подтверждено";
  } catch(e) {
    record.problem=String(e.stack??e).replaceAll(process.cwd(),".").slice(0,1700);
    await writeFile(resolve(folder,"failure.aria.txt"),await page.locator("body").ariaSnapshot().catch(()=>""));
  } finally { await page.close(); }
  console.log(id,record.status,frames.length,record.problem?.slice(0,130)??"");
  await write(resolve(folder,"result.json"),record);
  return record;
}

async function tail(t) {
  const {page,tap,action,modal,row,btn,capture,roll,result}=t;
  const expected={kind:"other",formula:"1к8",art:"die:D8_Physical"};
  await tap(action("rage"));await tap("Хвост");await tap(modal.locator(".sheet-footer .primary"));
  await roll([[11,20]]);
  await tap(page.locator('[data-attack="rage:tail"] .game-row-main'));
  await tap(modal.locator(".miss"));await tap("Завершить ход");
  const defense=row("Хвост · отражение");
  await capture("row",defense,"row",expected);await tap(defense);
  const apply=btn("Прибавить 1к8 к КД");
  await expect(apply).toBeDisabled();
  await tap(page.getByText("Видимый враг в 10 фт попал по мне"));
  const before=await capture("confirm",modal,"card",expected);
  await capture("button",apply,"row",expected);
  assert(!before.turn?.reaction);
  await roll([[5,8]]);await tap(apply);
  const done=await result(before,expected,5);
  assert.equal(done.turn.reaction,"Хвост · отражение");
  assert.match(done.history[0].verdict,/КД 15 → 20/);
  assert.deepEqual(done.used,before.used);
}
async function palm(t) {
  const {page,tap,action,modal,capture,roll,result,finish}=t;
  const expected={kind:"damage",formula:"10к10",type:"necrotic",art:"die:D10_Necrotic",label:"некротическая энергия"};
  await roll([[11,20]]);
  await tap(page.locator('[data-attack="unarmed"] .game-row-main'));
  await tap(modal.locator(".roll-rider .game-row-main",{hasText:"Дрожащая ладонь"}));
  await modal.getByLabel("Цель Дрожащей ладони").fill("Орк");
  await tap(modal.locator(".hit"));await finish();
  await tap("Завершить ход");await tap("Следующий ход");
  await tap(action("quivering-palm"));
  await capture("conditional",modal,"card",{...expected,conditional:true});
  await tap(page.getByText("Цель на одном плане со мной"));await tap("Провал");
  await expect(modal.locator("[data-effect=damage]")).toHaveCount(0);
  await tap("Успех");
  const before=await capture("confirm",modal,"card",{...expected,conditional:false});
  await capture("button",modal.locator("footer .primary"),"row",{...expected,conditional:false});
  assert.equal(before.used.ki,17);
  assert(before.vitals.features.some(f=>f.id==="quivering-palm"));
  await roll(Array.from({length:10},()=>[4,10]));await tap(modal.locator("footer .primary"));
  const done=await result(before,expected,40);
  assert(done.turn.action);assert.equal(done.used.ki,17);
  assert(!done.vitals.features?.some(f=>f.id==="quivering-palm"));
}
async function peace(t) {
  const {page,tap,action,row,modal,capture,roll,result,btn}=t;
  const expected={kind:"heal",formula:"2к6 + 4",art:"die:D6_Healing",label:"Лечение"};
  await tap(action("peace-channel-divinity-balm-of-peace"));
  await tap(page.getByText(/Двигаюсь до/));await tap("Применить за 1 канал");
  const movement=row("Цель в 5 фт");
  await capture("row",movement,"row",expected);await tap(movement);
  await page.getByLabel("Цель в 5 фт",{exact:true}).fill("Глеб");
  const before=await capture("confirm",modal,"card",expected);
  assert.equal(before.used["channel-divinity"],1);
  await roll([[3,6],[5,6]]);await tap("Бросить 2к6 + МДР");
  const done=await result(before,expected,12);
  assert.deepEqual(done.hp,before.hp);
  assert.deepEqual(done.used,before.used);
  await page.getByLabel("Цель в 5 фт",{exact:true}).fill("Глеб");
  await expect(btn("Бросить 2к6 + МДР")).toBeDisabled();
  await tap("Завершить движение");
}
async function twilight(t) {
  const {page,tap,action,row,modal,capture,roll,result}=t;
  const expected={kind:"temp",formula:"1к6 + 2",art:"die:D6_Healing",label:"Временные хиты"};
  await tap(action("twilight-channel-divinity-twilight-sanctuary"));
  await tap(page.getByText("Показываю священный символ"));await tap("Применить за 1 канал");await tap("Завершить ход");
  await tap(row(/В конце хода.*30 фт/));await tap(page.getByText("Конец хода в пределах 30 фт"));
  const before=await capture("confirm",modal,"row",expected);
  assert.equal(before.used["channel-divinity"],1);assert.equal(before.hp.temp,8);
  await roll([[4,6]]);await tap("Временные хиты · 1к6 + 2");
  const done=await result(before,expected,6);
  assert.deepEqual(done.hp,before.hp);
  await tap(/Заменить на 6/);
  const accepted=await read(page);
  assert.equal(accepted.hp.temp,6);assert.deepEqual(accepted.used,before.used);
}
async function druid(t,chalice) {
  const {page,tap,action,row,modal,capture,roll,result}=t;
  const feature=chalice?"stars-starry-form":"shepherd-spirit-totem";
  await tap(action(feature));
  if(!chalice)await t.unicornArt("choice",t.btn("Единорог"));
  await tap(chalice?"Чаша":"Единорог");
  if(!chalice)await tap(page.getByText(/Видимая точка до 60/));
  await tap(chalice?"Принять форму · ▲":"Призвать тотем · ▲");
  if(!chalice)await t.unicornArt("move",row("Переместить тотем"));
  await tap("Завершить ход");await tap("Следующий ход");
  await tap(/^Лечащее слово · /);await tap("На союзника");
  const word={kind:"heal",formula:"1к4 + 4",art:"die:D4_Healing",label:"Лечение"};
  const prior=await capture("cast",modal,"card",word);
  await roll([[3,4]]);await tap(/Наложить и бросить/);
  await result(prior,word,7);
  const expected={kind:"heal",formula:chalice?"2к8 + 4":"5",art:chalice?"die:D8_Healing":undefined,label:"Лечение"};
  const link=row(chalice?"Дополнительное лечение":"Дух единорога");
  if(!chalice)await t.unicornArt("healing",link);
  await capture("row",link,"row",expected);await tap(link);
  if(!chalice)await t.unicornArt("card",modal.locator(".sheet-title"));
  await tap(page.getByText(chalice?"Цель в 30 фт":"Все выбранные в ауре духа"));
  await tap(page.getByText(chalice?"Лечить себя":"Включить себя"));
  const before=await capture("confirm",modal,"card",expected);
  assert.equal(before.slotsUsed[0],1);
  assert.equal(before.used[chalice?"wild-shape":feature],1);
  if(chalice) {
    await roll([[3,8],[4,8]]);await tap("Бросить и применить");await result(before,expected,11);
  } else {
    await capture("button",t.btn("Применить лечение · +5"),"row",expected);
    await tap("Применить лечение · +5");
  }
  const applied=await read(page);
  assert.equal(applied.hp.current,chalice?34:28);
  assert.equal(applied.history.length,chalice?2:1);
  assert.deepEqual(applied.slotsUsed,before.slotsUsed);
  assert.deepEqual(applied.used,before.used);
  assert.equal(applied.profiles.divine.healing,undefined);
}

const args=process.argv.slice(2), widths=phones.map(p=>p.width);
assert(args.every(a=>Object.hasOwn(routes,a)||widths.includes(+a)));
const selected=Object.keys(routes).filter(r=>!args.some(a=>Object.hasOwn(routes,a))||args.includes(r));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
try {
  const records=[];
  for(const name of selected) for(const width of widths) if(!args.some(a=>widths.includes(+a))||args.includes(String(width)))
    records.push(await run(browser,name,width));
  const failures=records.filter(r=>r.status!=="подтверждено").map(r=>r.id);
  if(!args.length)await write(resolve(dir,"report.json"),{
    entry:commonEntry(records),source:"tools/mobile/consistency-effects.mjs",engine:"Chromium "+browser.version(),
    phones,scope:"Личный лист в портретной ориентации при 100%. Формула, тип, бросок, списание и история после перезагрузки. У Единорога фиксированное лечение не создаёт новый бросок.",
    failures,records,
  });
  if(failures.length)process.exitCode=1;
} finally { await browser.close(); }
