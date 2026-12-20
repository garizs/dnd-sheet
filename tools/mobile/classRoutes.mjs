// Run after a personal build: node tools/mobile/classRoutes.mjs
// CLASS_ROUTES_BUILD may point to an isolated build. Every route is single-class,
// uses its own mobile browser context, and installs its fixture only once.
import { phoneFrame } from "./frame.mjs";
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium, expect } from "@playwright/test";
import { preview } from "vite";
import { seedCharacter, expectNoGarbage } from "../../e2e/helpers.ts";
import { leo, bard, warlock, mira } from "./profiles.mjs";
import { hero } from "./multiclassProfiles.mjs";

const catalogue = async file => JSON.parse(await readFile(new URL("../../src/data/gen/"+file+".json", import.meta.url),"utf8"));
const classes = await catalogue("classes");
const subclasses = await catalogue("subclasses");
const out = resolve("test-results/mobile/classRoutes");
const outDir = resolve(process.env.CLASS_ROUTES_BUILD || "dist");
const build = (await readFile(resolve(outDir,"index.html"),"utf8")).match(/assets\/index-[\w-]+\.js/)?.[0];
assert.ok(build,"Build the personal app first");
const single = (name,base,id,oath,asi,items,level=5) => hero("route",name,base,[[id,level,oath,asi]],items);
const equipment = baseId => ({baseId,uid:baseId,magicId:null,custom:null,qty:1,equipped:true,attuned:false});
const druid = {name:"Тай",created:true,raceId:"human",classes:[{classId:"druid",subclassId:"moon",level:5,hpRolls:[]}],
  base:{str:9,dex:13,con:13,int:11,wis:15,cha:9},asi:{"druid:4":{kind:"asi",abilities:{wis:2}}},
  skills:["nature","perception"],inventory:[equipment("quarterstaff"),equipment("leather-armor")],
  spells:["guidance","produce-flame","druidcraft","entangle","cure-wounds","moonbeam","call-lightning"]
    .map(id=>({id,classId:"druid",prepared:true}))};
const rogue = {name:"Мэй",created:true,raceId:"human",classes:[{classId:"rogue",subclassId:"soulknife",level:5,hpRolls:[]}],
  base:{str:9,dex:15,con:13,int:11,wis:13,cha:9},asi:{"rogue:4":{kind:"asi",abilities:{dex:2}}},
  skills:["stealth","acrobatics","sleight-of-hand","perception"],expertise:["stealth","acrobatics"],
  choices:{"rogue-expertise-1":["stealth","acrobatics"]},inventory:[equipment("dagger"),equipment("leather-armor")]};

// The spent amount, maximum and reset below are expectations from the class
// rules. They are independent of the counters rendered by the application.
const routes = [
  [single("Дан",[15,13,13,8,12,9],"barbarian","berserker","str",["greataxe"]),"rage",3,1,"long"],
  [bard,"bardic-inspiration",4,3,"short"],
  [single("Света",[13,8,13,9,15,13],"cleric","life","wis",["chain-mail","mace"]),"channel-divinity",1,1,"short"],
  [druid,"wild-shape",2,1,"short"],
  [single("Борис",[15,13,13,8,12,9],"fighter","champion","str",["longsword","chain-mail"]),"second-wind",1,1,"short"],
  [leo,"ki",5,2,"short"],
  [single("Ада",[15,9,13,7,11,15],"paladin","devotion","str",["longsword","shield","chain-mail"]),"lay-on-hands",25,7,"long"],
  [single("Ива",[10,15,13,9,13,11],"ranger","hunter","dex",["longbow","+arrow","leather-armor"]),"slot-I",4,1,"long"],
  [rogue,"soulknife-psionic-dice",6,2,"long"],
  [single("Соль",[8,13,13,11,11,15],"sorcerer","draconic","cha",["dagger"]),"sorcery-points",5,2,"long"],
  [warlock,"pact-magic",2,1,"short"],
  [{...mira,inventory:[equipment("quarterstaff")],concentration:null,concentrationSlot:undefined},"slot-II",3,1,"choose"],
  [single("Искра",[8,13,13,15,13,9],"artificer","alchemist","int",["light-hammer","+alchemists-supplies"],7),"flash-of-genius",4,1,"long"],
];
assert.deepEqual(routes.map(([c])=>c.classes[0].classId).sort(),classes.map(c=>c.id).sort());
const marker = {
  "Лист":".main-stat", "Бой":"[data-attack]", "Магия":'button:has-text("Добавить заклинания")',
  "Вещи":".inventory", "Умения":"[data-ability]", "Лор":".lore-profile", "Заметки":".hero-journal"
};
const button = (loc,name) => loc.getByRole("button",{name,exact:typeof name==="string"});
const read = page => page.evaluate(()=>{
  const s=JSON.parse(localStorage.getItem("dnd-sheet-v1")).state;
  return s.chars[s.currentId];
});
const view={width:390,height:844};
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined});
const server = await preview({build:{outDir},preview:{host:"127.0.0.1",port:0,open:false}});
const baseURL = "http://127.0.0.1:"+server.httpServer.address().port;
const reports=[];
await mkdir(out,{recursive:true});

async function exercise([fixture,key,max,spent,reset]) {
  const {classId,subclassId,level} = fixture.classes[0];
  const cls=classes.find(row=>row.id===classId);
  const subclass=subclasses.find(row=>row.id===subclassId);
  const die=cls.hitDie;
  const con=Math.floor((fixture.base.con+1-10)/2);
  const hpMax=die+(die/2+1)*(level-1)+(con+Number(subclassId==="draconic"))*level;
  const start={...fixture,id:"route-"+classId,hp:{current:hpMax-17,temp:0,maxOverride:null}};
  if(key==="pact-magic") start.pactUsed=spent;
  else if(key==="slot-I") start.slotsUsed=[spent,0,0,0,0,0,0,0,0];
  else if(key!=="slot-II") start.used={[key]:spent};
  const pool=c=>max-(key==="pact-magic"?c.pactUsed:key==="slot-I"?c.slotsUsed[0]:key==="slot-II"?c.slotsUsed[1]:c.used[key]??0);
  const context=await browser.newContext({baseURL,viewport:view,isMobile:true,hasTouch:true,locale:"ru-RU",reducedMotion:"reduce"});
  const page=await context.newPage();
  page.setDefaultTimeout(6500);
  const row={classId,hero:start.name,className:cls.name,subclass:subclass.name,level,build,
    engine:"Chromium "+browser.version(),viewport:"390×844",tabs:[],hpMax,die,
    resource:{key,max,reset},states:{},screens:[],errors:[]};
  reports.push(row);
  page.on("pageerror",e=>row.errors.push(e.message));
  page.on("console",m=>{if(m.type()==="error")row.errors.push(m.text().slice(0,160));});
  const notes=[start.notes,start.name+" · привал у старой мельницы."].filter(Boolean).join("\n");
  const content=page.locator(".content");
  const nav=page.locator(".bottomnav");
  const modal=page.locator(".rest-modal");
  const check=async label=>{
    await expectNoGarbage(page,label);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"Переполнение · "+label);
  };
  const snap=async label=>{
    await check(label);
    await page.evaluate(async()=>{
      await document.fonts.ready;
      await Promise.all([...document.images].filter(i=>{
        const r=i.getBoundingClientRect();
        return r.width>0 && r.height>0 && r.bottom>0 && r.top<innerHeight;
      }).map(i=>i.decode()));
    });
    const file=classId+"-"+label+".png";
    await phoneFrame(page,{path:resolve(out,file),animations:"disabled"});
    row.screens.push(file);
  };
  const state=async (label,hp,used,left)=>{
    const c=await read(page);
    assert.equal(c.id,start.id);
    assert.deepEqual(c.classes,start.classes);
    assert.equal(c.notes,notes);
    const s={hp:c.hp.current,hitDiceLeft:level-(c.hitDiceUsed[die]??0),remaining:pool(c),elapsed:c.vitals?.elapsed??0};
    if(cls.casting) Object.assign(s,{spentSlots:c.slotsUsed.slice(0,3),pactUsed:c.pactUsed});
    row.states[label]=s;
    assert.equal(s.hp,hp,label+" HP");
    assert.equal(s.hitDiceLeft,level-used,label+" HD");
    assert.equal(s.remaining,left,label+" "+key);
    return c;
  };
  const tap=async name=>{
    const tab=button(nav,name);
    await tab.tap();
    await expect(tab).toHaveAttribute("aria-current","page");
    await expect(content.locator(marker[name]).first()).toBeVisible();
    await check(name);
  };
  const showCombat=async hp=>{
    await tap("Бой");
    await expect(button(content,"Хиты "+hp+" из "+hpMax)).toBeVisible();
  };
  const reopen=async hp=>{
    await page.reload();
    await expect(page.locator(".player-bar .title")).toContainText(start.name);
    await tap("Заметки");
    await expect(content.locator(".hero-journal")).toHaveValue(notes);
    await showCombat(hp);
  };
  const finish=async mode=>{
    const apply=modal.locator(".sheet-footer button.primary");
    await expect(apply).toBeEnabled();
    await apply.tap();
    await expect(modal.getByRole("heading",{name:"Восстановлено"})).toBeVisible();
    if(mode==="short"){
      const result=page.locator("dialog.roll[open]");
      await expect(result.locator(".total")).toHaveText(/^\d+$/);
      row.healing=Number(await result.locator(".total").innerText());
      await snap("die");
      await button(result,"Готово").tap();
      await expect(result).toHaveCount(0);
    }
    await snap(mode);
    return modal.innerText();
  };
  const dismiss=async()=>{
    await button(modal,"Готово").tap();
    await expect(modal).toHaveCount(0);
    if(await button(page,"Скрыть").isVisible())await button(page,"Скрыть").tap();
  };

  try {
    await seedCharacter(page,start);
    await expect(page.locator(".player-bar .title")).toContainText(cls.name+" "+level);
    const tabs=Object.keys(marker).filter(name=>name!=="Магия" || cls.casting);
    await expect(nav.getByRole("button")).toHaveText(tabs);
    for(const name of tabs) {
      await tap(name);
      if(name==="Лор") await expect(content.locator(".lore-profile h2")).toHaveText(start.name);
      if(name==="Заметки") {
        const field=content.locator(".hero-journal");
        await field.fill(notes);
        await field.blur();
      }
      row.tabs.push({name,detail:(await content.innerText()).replace(/\s+/g," ").slice(0,85)});
    }
    await showCombat(start.hp.current);
    await state("before",start.hp.current,0,max-spent);
    await snap("before");
    await button(content,"Отдых").tap();
    await expect(button(modal,"Короткий")).toHaveAttribute("aria-pressed","true");
    if(classId==="monk"){
      const meditation=modal.getByLabel("Медитация, мин");
      await meditation.fill("29");
      await expect(modal.locator(".rest-counter")).toContainText(["3/5 → 3/5"]);
      await meditation.fill("30");
      row.meditation="29 мин · 3/5, 30 мин · 5/5";
    }
    if(classId==="wizard") {
      for(const lvl of ["I","II"]) await button(modal,lvl+" · ячейка 1").tap();
      await expect(modal).toContainText("3 из 3");
      await expect(button(modal,"III · ячейка 1")).toBeDisabled();
      row.recovery="I + II · 3/3";
    } else {
      const counter=modal.locator(".rest-counter").first();
      await expect(counter).toBeVisible();
      row.resource.preview=(await counter.innerText()).replace(/\s+/g," ");
      const initial=max-spent;
      const expected=reset==="short"?max:initial;
      assert.ok(row.resource.preview.includes(initial+"/"+max+" → "+expected+"/"+max),row.resource.preview);
    }
    await modal.locator(".rest-healing summary").tap();
    const hd=modal.locator(".rest-healing button.rest-die");
    await expect(hd).toContainText("к"+die);
    await hd.tap();
    await expect(hd).toHaveAttribute("aria-pressed","true");
    if(classId==="bard")await modal.getByLabel("Песнь отдыха").selectOption("6");
    row.shortResult=await finish("short");
    const roll=await modal.locator(".rest-roll").innerText();
    const matches=[...roll.matchAll(/к(\d+) · (\d+)/g)];
    assert.equal(matches.length,classId==="bard"?2:1,roll);
    assert.equal(+matches[0][1],die);
    if(classId==="bard")assert.equal(+matches[1][1],6);
    for(const [,sides,value] of matches)assert.ok(+value>=1 && +value<=+sides);
    const healed=matches.reduce((sum,m)=>sum+Number(m[2]),con);
    const partial=Math.min(hpMax,start.hp.current+healed);
    assert.equal(row.healing,partial-start.hp.current);
    const afterShort=reset==="long"?max-spent:max;
    const short=await state("short",partial,1,afterShort);
    assert.equal(short.vitals.elapsed,3600);
    if(classId==="wizard"){
      assert.deepEqual(short.slotsUsed.slice(0,3),[0,0,1]);
      assert.equal(short.used["arcane-recovery"],1);
    }
    await dismiss();
    await reopen(partial);
    await state("afterShortReload",partial,1,afterShort);
    assert.deepEqual(row.states.short,row.states.afterShortReload);
    await button(content,"Отдых").tap();
    await button(modal,"Продолжительный").tap();
    await expect(modal.locator(".rest-regain")).toContainText((level-1)+"/"+level+" → "+level+"/"+level);
    row.longResult=await finish("long");
    assert.ok(row.longResult.replace(/\s+/g," ").includes("Кости Хитов к"+die+" · "+level+"/"+level),row.longResult);
    const long=await state("long",hpMax,0,max);
    assert.equal(long.vitals.elapsed,32400);
    assert.equal(long.vitals.lastLongRest,32400);
    assert.deepEqual(long.slotsUsed,Array(9).fill(0));
    if(classId==="wizard")assert.equal(long.used["arcane-recovery"],1);
    await dismiss();
    await reopen(hpMax);
    const final=await state("afterLongReload",hpMax,0,max);
    assert.deepEqual(row.states.long,row.states.afterLongReload);
    assert.deepEqual(final.used,long.used);
    assert.deepEqual(final.spells,start.spells??[]);
    await snap("reopened");
    assert.deepEqual(row.errors,[]);
    row.status="checked";
    console.log("OK",classId,row.tabs.length,roll,"HP",start.hp.current,partial,hpMax,key,max-spent,afterShort,max);
  } catch(e) {
    row.status="open";
    row.problem=e.message.split("\n").filter(Boolean).slice(0,4).join(" ").slice(0,300);
    console.error("OPEN",classId,e.message.slice(0,390),e.stack.split("\n").find(s=>s.includes("classRoutes.mjs:")));
    await page.screenshot({path:resolve(out,classId+"-diagnostic.png"),animations:"disabled"}).catch(()=>{});
    process.exitCode=1;
  } finally {
    await context.close();
    await writeFile(resolve(out,classId+".json"),JSON.stringify(row,null,2)+"\n");
  }
}

try {
  const ids=process.argv.slice(2);
  for(const id of ids)assert.ok(classes.some(c=>c.id===id),"Unknown class "+id);
  for(const route of routes) if(!ids.length || ids.includes(route[0].classes[0].classId))await exercise(route);
  if(!ids.length)await writeFile(resolve(out,"index.json"),JSON.stringify(reports,null,2)+"\n");
} finally {
  await browser.close();
  await server.close();
}
