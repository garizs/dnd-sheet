// Run after the latest dry observations and journey / gearart / PWA checks.
// node tools/mobile/review-sheet-proof.mjs --skills --growth  (include a fresh phone probe)
// node tools/mobile/review-sheet-proof.mjs           (recheck the matching evidence)
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { phones, referencePhone, smallest } from "./viewports.mjs";

const d="test-results/mobile/";
const file=p=>readFileSync(/^(src|tools|docs|e2e)\//.test(p)?p:d+p);
const j=p=>JSON.parse(file(p+".json"));
const digest=bytes=>createHash("sha256").update(bytes).digest("hex");
const verify=(path,hash)=>assert.equal(digest(file(path)),hash,path);
const save=(path,body)=>writeFileSync(d+path+".json",JSON.stringify(body,null,2)+"\n");
const obs=j("observations"),m=j("gearart-build"),x=j("journey/build"),build=m.build,version=m.version;
// The inspected build is immutable. A separate commit may pin the human
// readings of those exact screenshots and the evidence archive layout.
// Reject any change to the product, the measurements or their inputs.
const inspection=obs.integration.sha;
assert.match(inspection,/^[a-f0-9]{40}$/);
assert.match(version,/^[a-f0-9]{40}$/);
if(inspection!==version){
  execFileSync("git",["merge-base","--is-ancestor",version,inspection]);
  const allowed=new Set(["tools/mobile/review-class-frames.mjs","tools/mobile/review-sheet-proof.mjs","tools/mobile/pack.py"]);
  const changed=execFileSync("git",["diff","--no-renames","--name-only","-z",version,inspection,"--"],{encoding:"utf8"}).split("\0").filter(Boolean);
  for(const path of changed){
    if(path==="tools/mobile/fields-inventory.mjs"){
      // A count of error props is not an error from the runner. Only the
      // report key can differ. Even the expressions being counted must match.
      const source=ref=>execFileSync("git",["show",ref+":"+path],{encoding:"utf8"});
      assert.equal(source(inspection),source(version).replace("error:count(r=>r.attr.error)","errorProps:count(r=>r.attr.error)"));
    }else assert.ok(allowed.has(path),"Изменился проверяемый файл "+path);
  }
}
const entry="./"+Object.keys(m.assets).find(k=>k.endsWith(".js"));
const css="./"+Object.keys(m.assets).find(k=>k.endsWith(".css"));
const skillRoot="review/sheet-04/", logId=skillRoot+"details";
const samples=[["Обман","half",1],["Выступление","prof",3],["Убеждение","expert",6]];

async function detailProbe(){
  const {chromium,expect}=await import("@playwright/test");
  const {seedCharacter,watchErrors}=await import("../../e2e/helpers.ts");
  const {bard}=await import("./profiles.mjs");
  const {button,close,state}=await import("./gearart-run.mjs");
  const hero={...bard,base:{...bard.base,str:7},skills:["performance","persuasion","history"],expertise:["persuasion"]};
  const baseURL=process.env.MOBILE_URL||m.baseURL;
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
  try{
    const context=await browser.newContext({baseURL,viewport:referencePhone,isMobile:true,hasTouch:true,locale:"ru-RU",reducedMotion:"reduce"});
    const page=await context.newPage(),errors=watchErrors(page),items=[];
    page.setDefaultTimeout(6000);
    await seedCharacter(page,hero);
    await expect(page.locator("script[type=module][src]").first()).toHaveAttribute("src",entry);
    await expect(page.locator("link[rel=stylesheet]").first()).toHaveAttribute("href",css);
    const profile=await page.evaluate(()=>({width:innerWidth,height:innerHeight,font:getComputedStyle(document.documentElement).fontSize}));
    assert.deepEqual(profile,{...referencePhone,font:"16px"});
    const directory=d+skillRoot;
    mkdirSync(directory,{recursive:true});
    const before=await state(page);
    const heading=page.locator(".main-skill-group h3");
    for(const order of ["strong","sheet"]){
      await page.getByLabel("Порядок навыков").selectOption(order);
      await expect(order==="strong"?heading.first():heading.last()).toHaveText("Харизма");
      for(const [name,degree,extra] of samples){
        const row=page.locator(".main-skill-group .main-row").filter({hasText:name});
        await expect(row.locator(".main-dot")).toHaveAttribute("data-prof",degree);
        await expect(row.locator('[data-mechanic="modifier"]')).toHaveText("+"+(4+extra));
        await button(row,"Разбор · "+name).tap();
        const modal=page.getByRole("dialog").last();
        await expect(modal.locator("h2").first()).toHaveText(name);
        const text=await modal.locator(".breakdown").innerText();
        const parts=await modal.locator('.breakdown [data-mechanic="modifier"]').allTextContents();
        console.log(order,name,text.replaceAll("\n"," "));
        assert.deepEqual(parts,["+4","+"+extra,"+"+(4+extra)]);
        const path=skillRoot+order+"-"+degree+".png";
        const bytes=await page.screenshot({path:d+path,animations:"disabled"});
        items.push({order,name,degree,parts,text,path,sha256:digest(bytes)});
        await close(page);
        await expect(page.getByRole("dialog")).toHaveCount(0);
      }
    }
    const after=await state(page);
    assert.deepEqual(after.history,[]);
    assert.deepEqual(after.chars,before.chars);
    assert.deepEqual(errors,[]);
    save(logId,{version,entry,css,profile,baseURL,browser:"Chromium "+browser.version(),items,rolls:after.history.length,errors});
    await context.close();
  }finally{await browser.close();}
}
if(process.argv.includes("--skills"))await detailProbe();
if(process.argv.includes("--growth")){
  const source="src/rules/levelUpPreview.test.ts";
  const path=d+"review/growth-19.json";
  execFileSync(process.execPath,["node_modules/vitest/vitest.mjs","run",source,
    "-t","growth-19","--maxWorkers=1","--reporter=json","--outputFile="+path],{encoding:"utf8"});
  const run=JSON.parse(readFileSync(path,"utf8"));
  assert(run.success);
  const tests=run.testResults.flatMap(t=>t.assertionResults).filter(t=>t.status==="passed").map(t=>t.fullName);
  assert(tests.some(t=>t.includes("stale commits and repeat commits fail")));
  save("review/growth-19",{source,sha256:digest(file(source)),tests});
}



// Screens, source revisions and evidence mappings are verified independently of the verdicts below.
assert.equal(x.build,build);
assert.equal(x.commit,version);
for(const ref of [entry,css])assert.equal(x.sha256[build+"/"+ref.slice(2)],m.assets[ref.slice(2)]);
for(const [p,h] of Object.entries({...m.reports,...m.sha256,...m.proof,...x.sha256}))verify(p,h);
const geo=(path,asset=entry)=>{
  const measure=j("geometry/samples/"+path);
  assert.equal(measure.bundle,asset,path);
  assert.deepEqual(measure.issues,[],path);
  verify(path,measure.sha256);
  return measure;
};
const events={};
let frames=0;
for(const name of readdirSync(d+"journey")){
  const path="journey/"+name+"/observations";
  if(!existsSync(d+path+".json"))continue;
  const r=j(path);
  assert.equal(r.status,"passed",name);
  assert.equal(r.version,version.slice(0,7),name);
  assert.deepEqual(r.errors,[],name);
  assert(r.actions.length>0&&r.observations.length>0,name);
  events[name]=r.observations;
  for(const shot of r.observations){
    assert.equal(shot.bundle,entry);
    assert.equal(shot.stylesheet,css);
    assert.deepEqual(shot.missing,[]);
    assert.equal(shot.text,"16px");
    assert(phones.some(p=>p.width===shot.size.width&&p.height===shot.size.height),name);
    geo("journey/"+name+"/"+shot.file);
    frames++;
  }
}
assert.equal(Object.keys(events).length,x.journey.cases);
assert.equal(x.journey.cases,x.journey.videos);
assert.equal(frames+x.keyboard.screens+x.keys.screens,x.bundles[entry]);
assert.deepEqual(x.issues,[]);
assert.deepEqual(x.missing,[]);
const shot=(name,tag)=>events[name].find(o=>o.tag===tag);
const saved=(name,tag)=>tag?shot(name,tag).state:events[name].at(-1).state;
const extra=id=>j("sheet-extra/"+id).observations.map(r=>r.outcome);
const totals=name=>saved(name).history.map(h=>h.total);
const bonus=saved("checks").history.map(h=>h.parts.map(p=>p.value));
assert.deepEqual(bonus,[[11,3,3],[11,3,3,1],[11,3]]);
assert.equal(saved("checks").history[1].parts.at(-1).label,"Плащ защиты");
assert.deepEqual(totals("checks"),[17,18,14]);
assert.deepEqual(extra("sheet-02").slice(0,3).map(o=>[o.ac,o.save,o.cloak.attuned,o.rolls]),[[17,7,true,0],[16,6,true,0],[17,7,true,0]]);
assert.deepEqual(totals("initiative"),[14,9]);
assert.deepEqual(totals("expertise"),[16,11]);
assert.deepEqual(totals("hold"),[17]);
assert.deepEqual(saved("hold","roll").history,saved("hold","return").history);
const lastProf=shot("passive","large");
assert.deepEqual(lastProf.size,smallest);
assert(lastProf.extra.end.y+lastProf.extra.end.height<lastProf.extra.nav.y);
assert.deepEqual(totals("passive"),[]);
assert.deepEqual(events.passive.filter(o=>o.extra?.adv!==undefined).map(o=>[o.extra.adv,o.extra.dis]),
  [[false,false],[true,false],[false,true],[true,true]]);
const detail=j(logId);
assert.deepEqual(detail.profile,{...referencePhone,font:"16px"});
assert.equal(detail.entry,entry);
assert.equal(detail.css,css);
assert.equal(detail.version,version);
assert.equal(detail.items.length,6);
assert.equal(detail.rolls,0);
assert.deepEqual(detail.errors,[]);
for(const order of ["strong","sheet"]) for(const [name,degree,extra] of samples){
  const item=detail.items.find(i=>i.order===order && i.name===name);
  assert.equal(item.degree,degree);
  assert.deepEqual(item.parts,["+4","+"+extra,"+"+(extra+4)]);
  verify(item.path,item.sha256);
}
assert.deepEqual(saved("background","cancel").inventory,saved("background","history").inventory);
assert.equal(saved("personal","duplicate").inventory.find(v=>v[0]==="second")[3],"Только второй");
assert.equal(saved("personal","other").notes,"Другой дневник");
assert.deepEqual(saved("choices").choices["bard-starting-tools#0"],["lute","drum","flute"]);
const skills=extra("sheet-12");
for(const {groups} of skills.slice(0,2)){
  assert.equal(groups.length,5);
  assert(!groups.some(([name])=>name==="Телосложение"));
  const names=groups.flatMap(([,list])=>list);
  assert.equal(names.length,18);
  assert.equal(new Set(names).size,18);
}
assert.deepEqual(Object.fromEntries(skills[0].groups),Object.fromEntries(skills[1].groups));
const [check,saveRoll]=skills.slice(-3,-1).map(({dice,total})=>[Number(dice.split(" ").at(-1)),total]);
assert.equal(check[0]+3,check[1]);
assert.equal(saveRoll[0]+2,saveRoll[1]);
const wizard=saved("mage-start");
assert.equal(new Set(events["mage-start"].map(s=>s.state.id)).size,1);
for(const name of ["gear","issued","resume","reset","final"]){
  const before=["gear","reset"].includes(name);
  const hero=saved("mage-start",name);
  assert.deepEqual([hero.inventory.length,hero.gp],before?[0,0]:[14,10]);
}
assert.equal(wizard.hp.current,7);
assert.deepEqual(wizard.spells.slice(0,3).map(s=>s.id),["mage-hand","ray-of-frost","light"]);
assert.equal(wizard.spells.length,9);
assert.equal(saved("asi-zero").hp.current,0);
assert.deepEqual(saved("asi-zero").classes.map(c=>c.level),[4]);
const cleric=extra("growth-05").at(-2);
assert.deepEqual(cleric.classes.map(c=>[c.classId,c.level]),[["fighter",3],["cleric",1]]);
assert.deepEqual(cleric.asi,{});
assert.equal(cleric.spells.length,3);
const cancelled=saved("evocation","cancel"), applied=saved("evocation","combat");
assert.deepEqual([cancelled.classes[0].level,cancelled.hp.current,cancelled.spells.length],[5,21,18]);
assert.deepEqual([applied.classes[0].level,applied.hp.current,applied.spells.length],[6,26,20]);
assert.deepEqual(applied.slotsUsed,cancelled.slotsUsed);
assert.equal(applied.concentration,"web");
assert(applied.spells.some(s=>s.id==="counterspell"&&!s.prepared));
assert.equal(saved("secrets").spells.length,12);
assert.deepEqual(saved("secrets").choices["additional-magical-secrets"],["counterspell","fireball"]);
const matrix=j("sheet-extra/decisions"),rules=j("spellart/summary");
assert.deepEqual([rules.status,rules.subclasses,rules.levelStates,rules.acceptedAdvances],["passed",108,2160,2052]);
assert.deepEqual([matrix.states,matrix.advances,matrix.withChoices,matrix.mismatches],[2160,2052,447,[]]);
assert.equal(saved("lower","cancel").classes[0].level,4);
assert.equal(saved("lower").classes[0].level,3);
assert.equal(saved("lower","cancel").notes,saved("lower").notes);
assert.deepEqual(extra("growth-14").at(-2),{localCopy:"Мира",original:"Мира из Врат",hasSupplement:true});
assert.deepEqual(shot("roll-abilities","twins").extra.slice(0,2),["№11156 = 12СИЛ","№21156 = 12ЛОВ"]);
assert.deepEqual(saved("aasimar","sheet").choices["aasimar-mpmm"],["small"]);
for(const [name,first,used] of [["inspiration",4,2],["pact",2,1]]){
  for(const tag of ["preview","cancel","saved"]){
    const c=saved(name,tag);
    assert.equal(c.classes[0].level,first+Number(tag==="saved"));
    assert.equal(name==="inspiration"?c.used["bardic-inspiration"]:c.pactUsed,used);
  }
}
const stale=j("review/growth-19");
verify(stale.source,stale.sha256);
assert(stale.tests.some(t=>t.includes("stale commits and repeat commits fail")));


// Entries tied to the personal shell and its two intentionally distinct PWA builds.
const tabs=["Лист","Бой","Магия","Вещи","Умения","Лор","Заметки"];
assert.deepEqual(shot("magic-tab","six").extra,tabs.filter(s=>s!=="Магия"));
assert.deepEqual(shot("magic-tab","seven").extra,tabs);
assert.equal(saved("magic-tab","empty").slotsUsed[0],2);
const control=j("control/hero/timeline");
assert.deepEqual(control.errors,[]);
assert.deepEqual(control.states.map(s=>s.history.map(h=>h.total)),[[16],[16],[16],[16],[12,16],[12,16]]);
assert.equal(control.states[3].used.ki,2);
for(const s of control.states)geo("control/hero/"+s.tag+".png");
const pwa=j("pwa/events"),p=pwa.states.filter(t=>t.hero==="Мира");
assert.deepEqual(pwa.errors,[]);
assert.deepEqual(p.map(s=>s.name),["choice","waiting","rules","cancelled","updated"]);
assert.deepEqual(p.map(s=>s.waiting),[false,true,true,true,false]);
assert.notEqual(...pwa.bundles);
assert.deepEqual(pwa.viewport,referencePhone);
assert(pwa.actions.includes("Обновить"));
assert(p.slice(0,3).every(s=>s.active==="Правила и компоненты"&&s.dialog==="Огненный шар"));
assert.match(p[3].active,/Огненный шар/);
let pwaTargets=0;
for(const [i,t] of p.entries()){
  for(const k of ["id","slots","turn","concentration","history"])assert.deepEqual(t[k],p[0][k]);
  assert.equal(t.concentration,"web");
  assert.deepEqual(t.slots.slice(0,3),[1,1,1]);
  assert.equal(t.bundle,pwa.bundles[Number(i===4)]);
  pwaTargets+=geo("pwa/"+t.name+".png","./assets/"+t.bundle).controls;
}
const keyRuns=j("journey/keys").runs;
const engines=["chromium","webkit"],gaps=[];
let notesTaps=0;
for(const {width,height} of phones){
  const header=j("gearart/header-"+width).observations;
  assert.equal(header.length,2);
  for(const {outcome:b} of header){
    gaps.push(b.gap);
    assert(b.gap>=0);
    for(const button of [b.info,b.close])assert(button.hit&&button.width>=44&&button.height>=44);
  }
  for(const engine of engines){
    const name=engine+"-"+width+"-100";
    const route=j("phone/"+name+"/steps"),nav=j("navigation/"+name),denial=j("denial/"+name);
    assert.deepEqual([route.width,route.height,route.scale],[width,height,100]);
    assert.deepEqual(route.errors,[]);
    assert.equal(route.steps.length,24);
    assert.equal(route.resources.rolls,0);
    assert.deepEqual(route.steps.filter(s=>/^tab-[1-7]$/.test(s.tag)).map(s=>s.current),tabs);
    assert.equal(route.steps.filter(s=>s.modalFocus&&s.tag.endsWith("-panel")).length,7);
    assert.equal(route.steps.filter(s=>s.tag.endsWith("-end")).length,7);
    assert.equal(route.steps.find(s=>s.tag==="keyboard").height,height-410);
    assert.equal(route.steps.at(-1).height,height);
    assert(route.input.line.top>=route.input.line.head-1&&route.input.line.end<=route.input.line.foot+1);
    for(const s of route.shots)geo(s);
    assert.deepEqual(nav.errors,[]);
    assert.deepEqual(nav.steps.map(s=>s.depth),[1,2,0,1,0,1,2,1,0]);
    for(const s of nav.steps)assert.deepEqual(s.history.map(t=>t.total),[17]);
    assert.deepEqual(denial.before,denial.after);
    assert.equal(denial.before.rolls,0);
    for(const metric of [denial.name,denial.keyboard,denial.touch])assert(metric.visible&&!metric.overflow);
    assert.equal(denial.keyboard.text,denial.touch.text);
    assert.match(denial.touch.text,/Нет доступной ячейки/);
    const typed=keyRuns.find(t=>t.id==="notes-"+name);
    assert.equal(typed.status,"passed");
    assert.equal(typed.saved,"Ёлка ABC");
    assert.equal(typed.keys.length,14);
    assert(typed.keys.every(k=>k.inside&&k.trusted&&k.pointer==="touch"));
    notesTaps+=typed.keys.length;
    assert.deepEqual(typed.frames[0].layout,[width,height-410]);
    for(const f of typed.frames){
      assert.equal(f.script,entry);
      assert.equal(f.stylesheet,css);
      geo(f.file);
    }
  }
}


// UI-05 supplements screen-06, it does not add a 42nd verdict.
// The value on the dagger, editor save and action price are separate observations.
const ui=j("equipment/gear-22/result"),cmd=j("equipment/commands/result");
const uiEvidence=["journey/keys.json","equipment/gear-22/result.json","equipment/commands/result.json"];
for(const record of [ui,cmd]){
  assert.equal(record.batch,version.slice(0,7));
  assert.equal(record.status,"passed");
  assert.deepEqual(record.errors,[]);
  assert.deepEqual(record.keyboard.reserved,{top:60,bottom:48,keyboard:302});
}
const visible=({x,y,width,height})=>x>=0&&x+width<=360&&y>=60&&y+height<=450;
for(const rect of [cmd.keyboard.entry,cmd.keyboard.button,cmd.keyboard.price])assert(visible(rect));
assert.deepEqual(ui.keyboard.keyboardViewport,{width:360,height:390,top:60});
assert(ui.keyboard.focus);
for(const rect of [ui.keyboard.field,ui.keyboard.label,ui.keyboard.error,...ui.keyboard.buttons])
  assert(visible({...rect,x:rect.left,y:rect.top}));
for(const name of ["keyboard","input-error","saved","orbit-note","orbiting","orbit-reload"]){
  const orbit=name.startsWith("orbit"),item=(orbit?cmd:ui).shots.find(s=>s.file===name+".png");
  assert.equal(item.library.entry,entry);
  assert.equal(item.size.font,"16px");
  assert.deepEqual([item.size.width,item.size.height],[360,800]);
  if(orbit)assert.deepEqual(item.library.prices,["action"]);
  const p="equipment/"+(orbit?"commands/":"gear-22/")+item.file;
  geo(p);
  uiEvidence.push(p);
}
assert.equal(cmd.shots.find(s=>s.file==="orbit-reload.png").inventory[0].notes,"Усыпальница короля");
for(const engine of engines){
  const w=keyRuns.find(t=>t.id==="weapon-"+engine+"-360-100");
  assert.equal(w.status,"passed");
  assert.deepEqual(w.errors,[]);
  assert.deepEqual(w.size,[360,800]);
  assert.equal(w.font,100);
  assert(w.keys.every(k=>k.inside&&k.trusted&&k.pointer==="touch"));
  const get=tag=>w.frames.find(f=>f.step===tag);
  const price=get("price-open"),failure=get("error"),fixed=get("correct");
  assert.equal(price.modal,w.saved.name);
  assert.equal(price.focus,"TEXTAREA");
  assert.match(price.note,/2 зм/);
  for(const f of [price,failure,fixed,get("four")]){
    assert.equal(f.script,entry);
    assert.equal(f.stylesheet,css);
    assert.equal(f.extent,360);
    assert.deepEqual(f.layout,[360,390]);
    assert.deepEqual(f.panel,{x:0,y:450,width:360,height:302});
  }
  for(const rect of [price.price,failure.active,failure.label,failure.error,failure.save,fixed.active,fixed.label,fixed.save,get("four").save])
    assert(rect.within&&rect.touch);
  for(const f of [failure,fixed])assert.equal(f.focus,"Дополнительный урон 3");
  assert.equal(failure.value,"21к6");
  assert.equal(fixed.value,"20к6");
  assert(!fixed.error);
  assert.equal(w.saved.extraDamage.length,4);
  assert.deepEqual(w.saved.extraDamage[1],{type:"thunder",dice:"20d6"});
  for(const f of w.frames){
    geo(f.file);
    uiEvidence.push(f.file);
  }
}


// These are individual review notes for the observed cases. A new build or
// changed requirements must be reviewed before reusing them.
const reviewed=[["sheet-01","подтверждено","У Льва плитка показывает +3 над 16. Три касания при 11 дают 14, 18 и 17. На снимке спасброска плюс плаща отделён от двух троек. Остальные два итога не включают плащ.",["journey/checks/observations.json","journey/checks/ability.png","journey/checks/save.png","journey/checks/skill.png","journey/checks/leo.png"]],
["sheet-02","дополнено","В Бою КД проверена по доступному имени кнопки, на Листе по отдельному разбору. У Льва 17 и +7, без плаща 16 и +6, после повторного надевания снова 17 и +7. Настройка сохранилась. История бросков пуста.",["journey/cloak/observations.json","sheet-extra/sheet-02.json","sheet-extra/sheet-02-combat-0.png","sheet-extra/sheet-02-combat-1.png","sheet-extra/sheet-02-combat-2.png"]],
["sheet-03","подтверждено в личной части","Инициатива Льва с истощением выбрала 6 из 14 и 6 и прибавила 3. После включения преимущества один к20 дал 11, итог 14, указана взаимная отмена. Сетевой ввод за пределами проверки.",["journey/initiative/observations.json","journey/initiative/exhaustion.png","journey/initiative/cancelled.png"]],
["sheet-04","дополнено","ХАР 18 даёт на плитке +4 и в проверке итог 16 при грани 11. В обоих порядках открыты три разбора. Обман даёт +4 и +1 за половину мастерства, Выступление +4 и +3, Убеждение +4 и +6. Получены +5, +7 и +10. Харизма перешла с первого места на последнее. Шесть просмотров оставили пустую историю.",["journey/expertise/observations.json","journey/expertise/top.png","journey/expertise/classic.png","review/sheet-04/details.json","tools/mobile/review-sheet-proof.mjs"]],
["sheet-05","подтверждено","Удержание открыло описание Акробатики +6. Прокрутка отменила следующее удержание, диалога и записей не появилось. Касание дало 17. После чтения справки сохранились тот же результат и одна запись.",["journey/hold/observations.json","journey/hold/return.png","journey/hold/reading.png","journey/hold/roll.png","journey/hold/detail.png","journey/hold/run.webm"]],
["sheet-06","подтверждено","Проницательность 10 + 6 = 16, бросков нет. На экране 360×800 при 100% видны четыре группы. Для доспехов указано «Нет», Флейта целиком над навигацией. В шапке «Преимущество» помещается в одну строку под треугольником.",["journey/passive/observations.json","journey/passive/large.png","journey/checks/end.png","journey/passive/insight.png"]],
["sheet-07","подтверждено","Рабочий портрет загружен в Лоре до попытки выбрать повреждённый файл. Проверены текст ошибки, совпадение JPEG, сохранение всего объекта истории с одной заменённой слабостью. После перезапуска старый портрет на месте.",["journey/story/observations.json","journey/story/saved.png","journey/story/invalid.png","journey/story/lore.png"]],
["sheet-08","подтверждено","Пустое название блокирует сохранение, совпадение навыка показано до подтверждения. При отмене исходный герой неизменён. В новой предыстории одна Акробатика, из класса она удалена, итог +6, инвентарь прежний.",["journey/background/observations.json","journey/background/save.png","journey/background/skill.png"]],
["sheet-09","подтверждено","Выдан один фрагмент и одна вещь, после карточки вещи точная строка поиска с пробелами и прокрутка совпали. Очистка не затронула исходные записи. Повторный поиск и тап проверены по началу и концу выделения.",["journey/notes/observations.json","journey/notes/match.png","journey/notes/selection.png","journey/notes/run.webm"]],
["sheet-10","подтверждено в личной части","Два одноимённых кинжала различены по uid. В скачанном личном файле исходная запись psy, изменённая запись second и новый дневник. При переходе к другому герою его текст на месте, поиск закрыт. Сетевой обмен исключён.",["journey/personal/observations.json","journey/personal/duplicate.png","journey/personal/other.png"]],
["sheet-11","подтверждено","При имитации отказа записи поле не очистилось и предложен резерв. Восстановление записи, явный повтор и перезагрузка сохранили введённый текст. При отдельном отказе чтения кнопки повтора нет.",["journey/save-retry/observations.json","journey/save-retry/blocked.png","journey/save-retry/read-blocked.png"]],
["sheet-12","дополнено","В обеих сортировках у барда поимённо проверены 18 разных навыков в пяти группах. У Телосложения отдельные проверка (16 + 3 = 19) и спасбросок (12 + 2 = 14) без группы навыков. В разборе Атлетики на грани 11 бонусы −1 и +1 дают ноль, результат 11.",["journey/expertise/athletics.png","sheet-extra/sheet-12.json","sheet-extra/sheet-12-save.png","journey/expertise/observations.json","sheet-extra/sheet-12-strong.png","sheet-extra/sheet-12-sheet.png"]],
["sheet-13","подтверждено","В карточке Внимательности отдельно меняются две отметки. При включённом ручном преимуществе для следующего к20 исходное значение 13, затем 18, 8 и снова 13. Журнал по завершении пуст.",["journey/passive/observations.json","journey/passive/both.png"]],
["sheet-14","подтверждено","На текущей версии в разборах ИНТ и ХАР названы волшебник и бард. После чтения и отмены остался один выбор. Выбор Флейты закрыл его. После перезапуска исчезли и счётчик, и закрытые подсказки.",["journey/choices/observations.json","journey/choices/resolved.png","journey/choices/cancelled.png","journey/choices/caster-0.png","journey/choices/caster-1.png"]],
["sheet-15","подтверждено","При пустом мировоззрении предыстория заполняется отдельно. Видны язык Бездны и Лютня, после второй позиции выбор заблокирован. Правка истории сохранила владение и вещи. Снятие портрета проверено отдельным маршрутом story с тем же классом.",["journey/background/save.png","journey/background/history.png","journey/story/emblem.png"]],
["sheet-16","подтверждено","Слово есть и в названии, и в заметке кинжала. При двух совпадениях дневника вещь посчитана один раз. Второе выделено, после очистки заметки вещи остались два фрагмента и ноль вещей. Длинный пример дополнительно вернул выделение и прокрутку строки 36.",["journey/notes/observations.json","journey/notes-back/observations.json","journey/notes/selection.png","journey/notes-back/reset.png"]],
["growth-01","подтверждено","Итоговый журнал Веры содержит три заговора и шесть записей I, хиты 7. Сначала после выбора класса доступна Раса. Путь Воплощения открывается со второго уровня по матрице. После повторного входа 14 предметов и 10 зм без дубля.",["journey/mage-start/observations.json","journey/mage-start/summary.png","spellart/growth-12.tsv","journey/mage-start/final.png"]],
["growth-02","подтверждено","При базе 15/15/15/8/8/8 кнопка увеличения Интеллекта недоступна. После уменьшения Силы на экране осталось 2 из 27. После переключения метода сопоставлено содержимое всей формы.",["journey/points/observations.json","journey/points/two.png","gearart/library-points.json","gearart/library-points-blocked.png"]],
["growth-03","подтверждено","Для рыцаря выбрана Волшебная стрела, смена специализации вызывает предупреждение с именем заклинания. Чемпион сразу оказывается на итогах второго шага. После отказа герой совпал с исходным воином 2.",["journey/switch-sub/observations.json","journey/switch-sub/champion.png","journey/switch-sub/loss.png","journey/switch-sub/run.webm"]],
["growth-04","подтверждено","Присвоены по одному ЛОВ и ТЕЛ. После этого третья характеристика недоступна. В сводке отмечены 0/28 и 0/40, ТЕЛ выросло до 16. После перезапуска остались нулевые хиты и два присвоения.",["journey/asi-zero/after.png","journey/asi-zero/observations.json","src/rules/levelUpPreview.test.ts"]],
["growth-05","дополнено","При недостатке МДР указан порог жреца, при недостатке ЛОВ указано требование воина. При ЛОВ 13 и МДР 13 приняты домен Жизни и три заговора. После перезапуска у героя воин 3 и жрец 1, улучшений нет. Отдельно на 360×800 при 100% проверены 12 вариантов нового класса для паладина, добавление барда в редакторе, удаление и отмена при повышении.",["journey/multiclass/blocked-wis.png","journey/multiclass/blocked-dex.png","sheet-extra/growth-05.json","gearart/header-classes.json","gearart/header-classes-bard.png","journey/multiclass/allowed.png"]],
["growth-06","подтверждено","В поиске Молнии пусто, кнопка III для книги отсутствует. Итоги показывают мастерство +2 → +3, III 0 → 2 и две новые записи II. После подтверждения программно сверены уровни 2 и 3.",["journey/mixed-book/observations.json","journey/mixed-book/after.png","tools/mobile/journey-growth.mjs"]],
["growth-07","подтверждено","Удержание Молнии не заполнило ни одного места. Поиск Щита проверен при фильтре всех кругов. После выбора двух и снятия одной записи итог недоступен. В отменённом варианте сохранены 18 записей вместе с четырьмя заговорами и 21 хит.",["journey/evocation/observations.json","journey/evocation/cancel.png","journey/evocation/read.png","journey/evocation/one.png","journey/evocation/run.webm"]],
["growth-08","подтверждено","Дважды выполнен тап по координатам подтверждения. Один переход на 6-й. В журнале 20 заклинаний, из них 4 заговора, хиты 26. Состав подготовленных прежний. После перезапуска в бою видны Паутина и 26/32, Контрзаклинания нет.",["journey/evocation/observations.json","journey/evocation/combat.png","journey/evocation/confirm.png","journey/evocation/applied.png"]],
["growth-09","подтверждено","На отдельных героях 5-го и 6-го уровней сумма двух граней 4 и 5 одинакова. Успех меняет итог с отсутствия эффекта на 4. Проверены возвраты со справки и отдельный промах снарядом без второго броска.",["journey/acid/observations.json","journey/acid/acid-6.png","journey/acid/miss.png","journey/acid/acid-5.png"]],
["growth-10","подтверждено","Вторая попытка изменить прежнее заклинание показала ограничение одной замены. При отмене восстановлено Усыпление и сохранён Гипнотический узор. После принятия в сохранении 12 записей вместе с заговорами, ещё две тайны в отдельном выборе.",["journey/secrets/observations.json","journey/secrets/blocked.png","journey/secrets/undo.png","journey/secrets/saved.png"]],
["growth-11","подтверждено","Без Мистического заряда видны требование и 0/2, карточка читается. При наличии заговора выбраны два воззвания. На 3-м после замены на Животную речь снятие Мучительного взрыва заблокировано, закрытие сохранило прежнее состояние.",["journey/invocations/unavailable.png","journey/invocations/once.png","journey/invocations/observations.json"]],
["growth-12","дополнено","Для 108 специализаций в правилах проверены 2 160 состояний и 2 052 перехода. Поля каждого уровня независимо сверены с таблицами класса, подкласса и умений. В 447 строках есть поля решений, расхождений нет. Выборочная проверка на телефоне включает переход к пропущенному заговору при создании, исправление незавершённого выбора в книге при повышении и меню 20-го уровня.",["spellart/summary.json","sheet-extra/decisions.json","sheet-extra/growth-12.json","journey/limit/limit.png","spellart/growth-12.tsv","journey/limit/observations.json","sheet-extra/growth-12-omitted.png","sheet-extra/growth-12-incomplete.png"]],
["growth-13","подтверждено","При понижении уровня есть предупреждение об улучшении. Отмена сохранила уровень 4 и +2 СИЛ. После повторной правки и перезапуска 3-й уровень, улучшение очищено, заметка прежняя.",["journey/lower/observations.json","journey/lower/changed.png","journey/lower/cancel.png"]],
["growth-14","дополнено в личной части","В меню локальной копии с дополнением есть пояснение вместо редактора. В независимом профиле браузера одноимённый герой с тем же локальным ID переименован в Миру из Врат. В первой записи после перезапуска осталась Мира. Активная сетевая партия исключена.",["sheet-extra/growth-14.json","sheet-extra/growth-14-readonly.png","sheet-extra/growth-14-edited.png"]],
["growth-15","подтверждено","Шаг домена у жреца доступен на 1-м. Для друида переход меняется с Расы на Специализацию на 2-м, для воина на 3-м. После чтения словаря герой совпал с исходным. Отказ редактора сохранил один черновик.",["journey/paths/observations.json","journey/paths/druid-1.png","journey/paths/druid-2.png","journey/paths/draft.png","journey/paths/run.webm"]],
["growth-16","подтверждено","Исходно 0 записей и 0 зм. После выдачи и повторного входа по 14 записей и 10 зм. Выбор заново очистил стартовую выдачу. Пропуск не добавил вещей, повторное получение восстановило те же суммы.",["journey/mage-start/observations.json","journey/mage-start/resume.png","journey/mage-start/issued.png","journey/mage-start/reset.png"]],
["growth-17","подтверждено","Шесть групп по четыре грани. В первых двух перечёркнуто по одной единице и показано 12. У СИЛ и ЛОВ остались разные позиции бросков после переключения метода, затем отмена сверена с полным исходным героем.",["journey/roll-abilities/observations.json","journey/roll-abilities/returned.png","journey/roll-abilities/twins.png"]],
["growth-18","подтверждено","На снимках СИЛ 15, ТЕЛ 15 и ЛОВ 13 при базах 14, 14 и 12. Маленький размер сохранён. Продолжение недоступно без выбора откровения. После подтверждения расход нулевой, после применения смена формы закрыта. Для старой расы проверен иной маршрут.",["journey/aasimar/sheet.png","journey/aasimar/locked.png","journey/aasimar/observations.json","journey/aasimar/legacy.png"]],
["growth-19","подтверждено","До подтверждения у Лиры и Рея сопоставлены к6 и к8, I и II. После отмены у барда сохранился уровень 4, у колдуна 2. После подтверждения уровни 5 и 3, израсходованы две кости и одна ячейка. В отдельной проверке правил изменение уровня колдуна с 2 до 4 заблокировало старое подтверждение, а повтор принятого перехода на 3-й отклонён.",["journey/inspiration/observations.json","journey/pact/observations.json","src/rules/levelUpPreview.test.ts","gearart/library-growth.json","review/growth-19.json","journey/inspiration/cancel.png","journey/pact/saved.png"]],
["screen-01","подтверждено","После закрытия меню преимущество Лиры сохранилось. Выбор через имя открыл Льва с обычным к20 и 3/5 Ци. В общей истории сначала был только результат Лиры 16, после проверки Силы у Льва добавился результат 12 при грани 11. У Льва до и после проверки отмечены две потраченные Ци.",["control/hero/timeline.json","control/hero/retained.png","control/hero/heroes.png","control/hero/monk.png","control/hero/first-roll.png","control/hero/shared.png","control/hero/menu.png"]],
["screen-02","неприменимо","Условие требует двух входов в общую историю через подключённый лист и карту, а также счётчик сетевых запросов. Изолированный личный бросок эту строку не заменяет.",[]],
["screen-03","подтверждено","У паладина шесть вкладок, со второго уровня семь. Магия остаётся при пустой подготовке и исчерпанных ячейках. У тифлинга-воина видно Чудотворство. Смена расы убрала Магию и вернула Лист. У плута 1 без оружия и без классовых действий шесть вкладок, безоружный удар и десять базовых действий. При недееспособности Рывок показал причину отказа, герой и история не изменились.",["journey/magic-tab/observations.json","journey/magic-tab/empty.png","journey/magic-tab/racial.png","journey/magic-tab/return.png","gearart/header-basic.json","gearart/header-blocked.json","gearart/header-blocked-reason.png"]],
["screen-04","неприменимо","Событие начала боя мастером и возврат с карты не существуют в личной игре. Личные заметки о вещах отдельно проверены в sheet-09 и sheet-16.",[]],
["screen-05","подтверждено","Мира открыла «Огненный шар». До и после предложения обновления и во время чтения описания фокус был на «Правила и компоненты». После отмены он вернулся к строке заклинания. Обновление активировано отдельным нажатием. Совпали ID Миры, по одной потраченной ячейке I–III, концентрация на «Паутине» и пустая история бросков.",["pwa/events.json","pwa/choice.png","pwa/waiting.png","pwa/rules.png","pwa/cancelled.png","pwa/updated.png"]],
["screen-06","дополнено","На каждом из семи портретных размеров при 100% в Chromium и WebKit пройдены семь вкладок. Enter открыл карточку, Escape вернул фокус, касание открыло ту же карточку. Вложенный просмотр сохранил бросок 17 в единственном экземпляре. На всех 14 маршрутах видны имя Миры и все строки отказа, ячейки и концентрация остались прежними. В заметках 196 касаний тестовой клавиатуры дали «Ёлка ABC». Запись сохранилась после смены ширины и перезапуска. На 360×800 панели и клавиши оставили 390 пикселей. В 14 вариантах «Наложения рук» проверено 252 точки на кнопках описания и закрытия. Клавиатура ОС в проверке не участвовала.",["tools/mobile/phone.mjs","tools/mobile/touch-keys.mjs","phone/chromium-360-100/steps.json","phone/webkit-440-100/steps.json","navigation/chromium-360-100.json","navigation/webkit-440-100.json","denial/ledger.json","denial/chromium-360-100-reason.png","denial/webkit-360-100-reason.png","journey/keys.json","journey/keys/notes-chromium-360-100-note.png","journey/keys/notes-chromium-360-100-wide.png","journey/keys/notes-chromium-360-100-saved.png","journey/keys/notes-webkit-440-100-note.png","journey/keys/notes-webkit-440-100-saved.png"]]];
const rows=reviewed.map(([id,assessment,detail,evidence])=>({id,assessment,detail,evidence}));
const byId=id=>rows.find(r=>r.id===id);
byId("sheet-04").evidence.push(...detail.items.map(t=>t.path));
byId("sheet-12").detail="В обоих порядках по 18 разных навыков в пяти группах. У Телосложения отдельная проверка ("+
  check[0]+" + 3 = "+check[1]+") и спасбросок ("+saveRoll[0]+" + 2 = "+saveRoll[1]+") без группы навыков. В Атлетике итог на грани 11 остался 11 после −1 за СИЛ и +1 за половину мастерства.";
byId("screen-05").detail+=" При отмене работал "+pwa.bundles[0]+", после явного обновления "+pwa.bundles[1]+". Проверены пять кадров и "+pwaTargets+" элементов управления.";
byId("screen-06").evidence.push(...phones.map(p=>"gearart/header-"+p.width+".json"));
byId("screen-06").detail+=" Зазор между кнопками от "+Math.min(...gaps)+" до "+Math.max(...gaps)+" пикселей.";
const additional=["journey/ledger.json","journey/build.json","journey/keys.json","denial/ledger.json","sheet-extra/ledger.json","gearart-build.json"];
const references=new Set(additional);
const slice=obs.rows.filter(r=>/^(sheet|growth|screen)-/.test(r.id));
assert.equal(slice.length,41);
assert.deepEqual(slice.map(t=>t.id).sort(),rows.map(t=>t.id).sort());
for(const row of rows){
  const seen=slice.find(t=>t.id===row.id);
  assert.equal(seen.status,row.assessment==="неприменимо"?"неприменимо":"подтверждено",row.id);
  assert(seen.observations.length,row.id);
  for(const report of seen.observations){
    assert.equal(report.revision,inspection,row.id);
    for(const path of report.evidence)references.add(path);
  }
  if(row.assessment!=="неприменимо")assert(row.evidence.length,row.id);
  for(const path of row.evidence)references.add(path);
}
assert.equal(notesTaps,196);
assert.equal(gaps.length,14);
const ui05={
  id:"UI-05",viewport:smallest,scale:100,
  detail:"При 360×800 в обоих движках под панели заняты 60 и 48 пикселей, под тестовую клавиатуру 302. Над клавишами осталось 360×390. Цена основы 2 зм целиком читается при фокусе на заметке именного кинжала. В редакторе этого кинжала после 21к6 видны подпись, введённое значение, ошибка и «Сохранить». Фокус остался в третьей паре. После 20к6 ошибка исчезла. Удалили вторую пару и нажали «Сохранить» при открытой клавиатуре. После перезапуска у того же кинжала четыре пары, вторая даёт 20к6 звуком. Ширина документа не превышала 360 пикселей.",
  action:"В отдельной карточке камня под заметкой одновременно видны «Выпустить на орбиту» и цена «Действие · Вручную». Кнопка 312 × 60 целиком в диапазоне 60–450. В этом маршруте команду нажали после закрытия клавиатуры. Камень вышел на орбиту, затем его убрали, заметка сохранилась.",
  evidence:uiEvidence,
};
for(const path of uiEvidence)references.add(path);
for(const path of references)assert(file(path).length>0,path);
const proof={
  scope:"Личный мобильный лист. Сверка журналов, правил, действий и отдельных снимков. Дополнительный разбор UI-05 не включён в число 41.",
  source:"observations.json",revision:version,inspection,entry,css,
  repeat:"Проверено 41 требование, включая 39 личных и два вне личной игры. Сверены "+x.journey.cases+
    " сценария Journey, пять независимых маршрутов листа и роста, 14 вариантов отказа и шесть расчётов навыков. Проверка обновления PWA выполнена на двух отдельных сборках.",
  reproduction:"node tools/mobile/review-sheet-proof.mjs --skills --growth",
  additional,ui05,rows,
};
save("review/sheet",proof);
console.log({version,entry,css,rows:rows.length,linked:references.size,journeyFrames:frames,notesTaps,pwaTargets});
