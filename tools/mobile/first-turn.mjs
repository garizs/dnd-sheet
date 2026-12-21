// Exercise the hand-picked first-turn heroes at all seven phone sizes.
// The same controls are measured again after navigating between tabs.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { chromium, webkit } from "@playwright/test";
import { seedCharacter } from "../../e2e/helpers.ts";
import { browserBuild } from "./gameplay-build.mjs";
import { referencePhone, phones } from "./viewports.mjs";
import { phoneFrame } from "./frame.mjs";
import { nika } from "./martial-rogue-hero.mjs";
import { rune } from "./gameplay-barbarian.mjs";
import { rada } from "./gameplay-fighter.mjs";
import { ranger,tinker,mark } from "./equipment-cases.mjs";
import { item } from "./equipment-guide.mjs";
import { leo,mira,bard,warlock,thea } from "./profiles.mjs";
import { routes } from "./classRouteFixtures.mjs";

const root=resolve("test-results/mobile");
const baseURL=process.env.MOBILE_URL;
assert.ok(baseURL&&process.env.MOBILE_BUILD&&process.env.MOBILE_SHA,"Укажите MOBILE_URL, MOBILE_BUILD и MOBILE_SHA");
// Exact control hero from tools/mobile/resources-arcane.mjs warlock-01.
function firstTurnRen(){
const tome="pact-of-the-tome", secrets="eldritch-invocation-book-of-ancient-secrets";
const agony="eldritch-invocation-agonizing-blast",repel="eldritch-invocation-repelling-blast";
const known=ids=>ids.map(id=>({id,classId:"warlock",prepared:true}));
const spells=known(["eldritch-blast","minor-illusion","prestidigitation","hex","armor-of-agathys","hellish-rebuke","misty-step","scorching-ray","fireball"]);
const book={"pact-boon":[tome],[tome]:["light","guidance","mage-hand"]};
const mark={concentration:"hex",concentrationSlot:3,pactUsed:1,
  vitals:{elapsed:3600,cast:1,effects:[{id:"hex",cast:1,slot:3,remaining:25200,target:"other",targetName:"Огр",concentration:true}]}};
const firstTurn={...mark,vitals:{elapsed:600,cast:1,effects:[{...mark.vitals.effects[0],remaining:28200,hexAbility:"str"}]}};
const ren={...warlock,name:"Рен",classes:[career("warlock","fiend",5)],spells,choices:{...book,"eldritch-invocations":[agony,repel,secrets],[secrets]:["alarm","identify"]},
  inventory:[item("dagger",null,1,{equipped:true}),item("leather-armor",null,1,{equipped:true})],hp:{...warlock.hp,current:38}};

return {...ren,...firstTurn,base:{...ren.base,wis:9},hp:{...ren.hp,current:28}};
}
// Same loadouts as equipment-mixed.mjs and casters.mjs.
const iva=ranger();
iva.hp.current=38;iva.inventory=iva.inventory.filter(i=>i.uid!=="dagger");
iva.inventory.find(i=>i.uid==="arrow").qty=20;iva.spells[3].id="pass-without-trace";
iva.choices["favored-enemy-1-type"]=["Драконы"];iva.choices["natural-explorer-1-terrain-type"]=["Лес"];

const career = (classId, subclassId, level) => ({classId, subclassId, level, hpRolls:[]});
const ready = (classId, ...ids) => ids.map(id=>({ id, classId, prepared:true }));
const slots = (...ns) => [...ns,...Array(9-ns.length).fill(0)];

const metamagic = (...m) => ({ "metamagic-1": m.map(t=>"metamagic-" + t + "-spell") });
const sorc = (subclassId, level, extra={}) => ({ ...mira, id:"sorc", name:"Нара", base:{str:9,dex:13,con:13,int:9,wis:11,cha:17},
  classes:[career("sorcerer",subclassId,level)], hp:{current:Math.min(37, level*6 + 2 + (subclassId==="draconic"?level:0)),temp:0,maxOverride:null},
  concentration:null, concentrationSlot:undefined, slotsUsed:slots(),
  spells:ready("sorcerer","fire-bolt","ray-of-frost","light","mage-hand","magic-missile","shield",...(level>=3?["web","misty-step"]:[]),...(level>=4?["minor-illusion"]:[]),...(level>=5?["fireball","fly"]:[])),
  choices:{ ...(subclassId==="draconic" ? {"dragon-ancestor":["dragon-ancestor-red---fire-damage"]} : {}), ...(level>=3 ? metamagic("quickened","empowered"):{}) }, ...extra });
const nara = {...sorc("draconic",5), concentration:"web", concentrationSlot:2};
  const combatNara = { ...nara, hp:{...nara.hp, current:31}, slotsUsed:slots(0,1),
    inventory:[{uid:"dagger",baseId:"dagger",magicId:null,custom:null,qty:1,equipped:true,attuned:false}] };

const fromRoutes=id=>({ ...routes.find(([actor])=>actor.classes[0].classId===id)[0], id:"first-turn-"+id });
const cases={
  nara:combatNara,artificer:tinker(),ren:firstTurnRen(),wizard:mira,marked:{...iva,...mark(),turn:{bonus:"Метка охотника"},slotsUsed:slots(1)},thea,bard,warlock,
  cleric:fromRoutes("cleric"),druid:fromRoutes("druid"),paladin:fromRoutes("paladin"),
  rogue:nika(), monk:leo, fighter:rada(undefined,5,{hp:{current:31,temp:0,maxOverride:null}}), barbarian:rune(),
  ranger:iva, empty:{...iva,inventory:iva.inventory.filter(i=>i.uid!=="arrow")},
  "arrow-plus":{...iva, inventory:iva.inventory.map(i=>i.uid==="arrow"?{...i,magicId:"ammunition-1",qty:4}:i)},
};

const classIds=[...new Set(Object.values(cases).map(c=>c.classes[0].classId))].sort();
assert.deepEqual(classIds,routes.map(([hero])=>hero.classes[0].classId).sort());
for(const browserType of [chromium,webkit]){
const engine=browserType.name(),batch="first-turn/"+engine;
const dest=resolve(root,batch),problems=[],margins=[];
function issue(...data){problems.push(data);console.error("CHECK",...data)}
await mkdir(dest,{recursive:true});
let build;
const browser=await browserType.launch();

const all=[];
try{
  for(const [name,hero] of Object.entries(cases)){

    let viewport=referencePhone; const page=await browser.newPage({baseURL,hasTouch:true,isMobile:true,deviceScaleFactor:1,viewport,locale:"ru-RU",reducedMotion:"reduce"});
    page.setDefaultTimeout(30000); const errors=[];page.on("pageerror",e=>errors.push(e.message));
    const screenshot=async id=>{
      await page.evaluate(async()=>{await document.fonts.ready; await Promise.allSettled([...document.images].map(el=>el.decode()));});await page.waitForTimeout(90);
      const file=viewport.width+"-"+name+"-"+id;
      const diag=await page.evaluate(()=>{
        const box=el=>el.getBoundingClientRect();
        const visible=e=>e.getClientRects().length&&box(e).width>0;
        const main=document.querySelector("dialog[open]")??document;
        const prices=[...main.querySelectorAll(".game-row-price")].filter(visible).flatMap(el=>{
          const parent=el.parentElement, copy=parent.querySelector(".game-row-copy");
          const row=parent.closest(".game-row");
          const spell=row.dataset.kind==="spell" && !!row.closest("#battle-spells, #combat-reactions");
          const arrow=!!el.querySelector('[data-price="next"]');
          const help=row.querySelector(".game-row-info");
          const info=!!help&&box(help).width>=44&&box(help).height>=44;

          const gap=box(parent).right-box(el).right;return [{spell,arrow,info,title:copy.innerText.split("\n")[0],gap:Math.round(gap),width:box(el).width,height:box(el).height,overlap:box(copy).right>box(el).left+1}];
        });
        const issues=[...main.querySelectorAll(".game-row-main, .game-row-copy, .game-row-price, .game-row-title, .game-row-meta, [data-fact=uses], .game-row-info")].filter(visible).filter(e=>e.scrollWidth>e.clientWidth+1||box(e).left< -1||box(e).right>innerWidth+1).map(e=>[e.className,e.innerText.slice(0,36),e.scrollWidth,e.clientWidth]);
        return {bounds:[innerWidth,innerHeight,document.documentElement.scrollWidth,getComputedStyle(document.documentElement).fontSize],prices,issues,images:[...main.querySelectorAll("[data-art-error]")].filter(visible).map(e=>e.dataset.art),nav:box(document.querySelector(".bottomnav")).y};
      });
      const invalid=diag.prices.filter(s=>s.gap>16||s.overlap||(s.spell&&(!s.arrow||!s.info)));
      const image=await phoneFrame(page,{path:dest+"/"+file+".png"});
      const geom=JSON.parse(await readFile(resolve(root,"geometry/samples",batch,file+".png.json"),"utf8"));
      diag.controls=geom.controls;
      diag.sha256=createHash("sha256").update(image).digest("hex");
      assert.equal(diag.sha256,geom.sha256);
      if(geom.issues.length||geom.wrappedWords.length)issue(file,"geometry",geom.issues,geom.wrappedWords);
      if(diag.images.length||invalid.length||diag.issues.length||errors.length)issue(file,JSON.stringify({invalid,issues:diag.issues,images:diag.images,errors}).slice(0,345));
      assert.deepEqual(diag.bounds,[viewport.width,viewport.height,viewport.width,"16px"]);
      all.push({file,classId:hero.classes[0].classId,hero:name,screen:id,...diag,errors});return diag;
    }
    const nav=async label=>page.locator(".bottomnav button",{hasText:label}).tap();
    const close=async()=>{await page.locator("dialog[open] .sheet-close").last().tap();await page.waitForTimeout(160);};
    const scan=async(id)=>{
      const viewports=[referencePhone,...phones.filter(p=>p.width!==430)];
      for(viewport of viewports){
        await page.setViewportSize(viewport);
        const diag=await screenshot(id);
        if(viewport.width===430&&id==="battle"){
          const must={wizard:["Волшебная рука","Луч холода","Огненный снаряд","Свет","Волшебная стрела"],ren:["Адское возмездие","Мистический заряд"],nara:["Полёт","Щит","Огненный шар"],artificer:["Щит","Проблеск гениальности","Приказ · Стальной защитник"],monk:["Реакции"],rogue:["Провоцированная атака"],fighter:["Провоцированная атака"],barbarian:["Провоцированная атака"],marked:["Лечение ран"]};
          for (const label of must[name]??[]){
            const el=label==="Реакции"?page.locator("#combat-reactions h2").first():page.locator(".game-row").filter({has:page.getByText(label,{exact:true})}).first();
            const b=await el.boundingBox();
            const lastText=await el.evaluate(row=>{
              const range=document.createRange();
              const cur=document.createTreeWalker(row,NodeFilter.SHOW_TEXT);
              let last=0;
              while(cur.nextNode())if(cur.currentNode.textContent.trim()){
                range.selectNodeContents(cur.currentNode);
                last=Math.max(last,range.getBoundingClientRect().bottom);
              }
              return last;
            });
            const margin=diag.nav-b.height-b.y,textMargin=diag.nav-lastText;
            const optional=name==="wizard" && label==="Волшебная стрела";
            margins.push({name,label,margin,textMargin,optional});
            console.log("margin",name,label,margin,"text",textMargin);
            if(!optional && (margin<0||b.y<0))issue(name,label,"not fully visible",margin,textMargin);
          }
        }
        if(id==="battle"&&["ranger","empty","arrow-plus","marked"].includes(name)){
          const bow=page.locator('[data-attack="longbow"] .game-row').first();
          const ammo=bow.locator('[data-fact="uses"]');
          const image=await ammo.locator('[data-art]').getAttribute('data-art'),qty=await ammo.innerText();
          assert.match(qty,name==="empty"?/× 0/:name==="arrow-plus"?/× 4/:/× 20/);
          assert.equal(image,name==="arrow-plus"?"item:ammunition-1":"item:arrow");
          assert.equal((await bow.getAttribute("data-muted"))==="true",name==="empty");
        }
      }
      viewport=referencePhone;await page.setViewportSize(viewport);
    }
    try{
      assert.ok(hero.id, "Missing fixture ID for "+name);
      await seedCharacter(page,hero);await nav("Бой");
      const active=await browserBuild(page);
      build??=active;
      assert.deepEqual(active,build);
      await page.locator(".vital-health").waitFor();
      if(name==="nara")await page.getByRole('button',{name:'III',exact:true}).first().tap();
      await scan("battle");
      if(name==="empty"){
        await page.locator('[data-attack="longbow"] .game-row-main').first().tap();
        await page.locator("dialog[open]").last().waitFor();await scan("blocked");await close();
      }
      if(name==="wizard"||name==="thea"){await nav("Магия");await scan("book");}
      if(["ranger","monk","artificer"].includes(name)){await nav("Вещи");await scan("items");}
      if(["monk","rogue","fighter","warlock","thea"].includes(name)){await nav("Умения");await scan("skills");}
    }catch(e){issue(viewport.width,name,String(e).slice(0,245),errors);await page.screenshot({path:dest+"/"+viewport.width+"-"+name+"-error.png"});}
    await page.close();
    console.log("done",name,all.length);await writeFile(dest+"/inspect.json",JSON.stringify(all));
  }
}finally{await browser.close();}
const controls=all.reduce((n,r)=>n+r.controls,0);
const prices=all.flatMap(r=>r.prices);
const summary={build,classIds,
  engine,version:browser.version(),frames:all.length,
  perWidth:Object.fromEntries(phones.map(p=>[p.width,all.filter(r=>r.bounds[0]===p.width).length])),
  controls, prices:prices.length, spellRows:prices.filter(p=>p.spell).length,
  wrappedPrices:prices.filter(p=>p.height>30),margins,problems
};
if(all.length!==29*phones.length)issue("frame count",all.length);
if(summary.wrappedPrices.length)issue("price wraps",summary.wrappedPrices);
await writeFile(dest+"/summary.json",JSON.stringify(summary,null,2));
console.log("RESULT",engine,all.length,"PNG",controls,"controls",prices.length,"prices",summary.wrappedPrices.length,"tall price rows",problems.length,"issues");
if(problems.length)process.exitCode=1;
}
