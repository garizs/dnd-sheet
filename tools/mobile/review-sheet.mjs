// Independent checks for the personal phone sheet. Run after progressionAudit.mjs.
// Set GEAR_PORT to use a local preview or GEAR_BUILD to use a local build.
import { referencePhone } from "./viewports.mjs";
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { expect } from "@playwright/test";
import { leo, bard, mira } from "./profiles.mjs";

process.env.GEAR_REPORT="test-results/mobile/sheet-extra";
const { current, state, setup, run, tab, close, button, destination } = await import("./gearart-run.mjs");
await mkdir(destination,{recursive:true});
const save=(file,data)=>writeFile(resolve(destination,file),JSON.stringify(data,null,2)+"\n");

// Compare the progression matrix with the original class, path and feature
// tables, without using levelFeatures, featureCount or the running app.
async function decisions(){
  const index=async name=>Object.fromEntries(JSON.parse(await readFile(resolve("src/data/gen/"+name+".json"),"utf8")).map(r=>[r.id,r]));
  const classes=await index("classes"), paths=await index("subclasses"), features=await index("features");
  const grants={
    "spell-mastery":[1,1],"signature-spell":[2],"divine-soul-divine-magic":[1],"bonus-cantrip":[1],
    "nature-acolyte-of-nature":[1],"arcana-arcane-initiate":[2],"arcana-arcane-mastery":[1,1,1,1],
    "arcane-archer-arcane-archer-lore":[1],
  };
  const raw=await readFile(resolve(destination,"../spellart/growth-12.tsv"),"utf8");
  const actual=new Map(raw.split(/\r?\n/).slice(1).filter(Boolean).map(line=>{
    const cols=line.split("\t");
    return [cols.slice(0,3).join("/"),cols];
  }));
  const result={states:0,advances:0,withChoices:0,details:[],mismatches:[]};
  for(const c of Object.values(classes))for(const sub of c.subclasses) {
    const prior=new Set();
    for(const entry of c.levels){
      const level=entry.level;
      const key=[c.id,sub,level].join("/");
      const cols=actual.get(key);
      assert.ok(cols,key);
      result.states++;
      if(level>1)result.advances++;
      const additions=[...entry.features,...(paths[sub].levels.find(s=>s.level===level)?.features??[])];
      const expected={};
      for(const id of new Set([...prior,...additions])){
        const f=features[id];
        const counts=f.choice?.n;
        const n=f.invocations ? entry.cs?.invocations_known :
          typeof counts==="number" ? counts : counts && Object.entries(counts).filter(([l])=>+l<=level).at(-1)?.[1];
        const repeats=f.invocations || ["artificer-infuse-item","rune-knight-rune-carver"].includes(id);
        if(prior.has(id) && !repeats && !(typeof counts==="object" && counts?.[level]))continue;
        const effects=(f.effects??[]).map(e=>e.k).filter(k=>k.endsWith("Choice"));
        const spells=grants[id] ?? (id.includes("magical-secrets")?[2]:id.startsWith("mystic-arcanum-")?[1]:[]);
        if(n || effects.length || spells.length) expected[id]={n:n||0,effects,spells};
      }
      additions.forEach(id=>prior.add(id));
      const listed={};
      for(const source of cols[10].split(", ").filter(Boolean)){
        const [id,...parts]=source.split(" ");
        listed[id]={n:Number(parts[0])||0,effects:parts.filter(t=>t.endsWith("Choice")),
          spells:parts.filter(t=>t.startsWith("×")).map(t=>Number(t.slice(1)))};
      }
      if(Object.keys(expected).length){
        result.withChoices++;
        result.details.push({key,expected});
      }
      try{assert.deepEqual(listed,expected);}
      catch{result.mismatches.push({key,expected,listed});}
    }
  }
  assert.equal(result.states,2160);
  assert.equal(result.advances,2052);
  assert.equal(result.states,actual.size);
  await save("decisions.json",result);
  assert.deepEqual(result.mismatches,[]);
  return result;
}

const dialog=page=>page.getByRole("dialog").last();
const plus=async page=>{
  await button(page,"Меню").tap();
  await button(dialog(page),/Повысить уровень/).tap();
};
const data = {
  "sheet-02":["Лев, монах 5", "Снять Плащ защиты через Вещи и надеть снова, каждый раз сверяя точную кнопку КД в Бою и разбор на Листе",
    "В Бою и на Листе КД 17 → 16 → 17. ЛОВ +7 → +6 → +7, настройка сохранилась. История осталась пустой."],
  "sheet-12":["Лира, бард 5", "Сравнить названия и группы всех навыков в обоих порядках, открыть проверку и спасбросок Телосложения",
    "В обоих порядках 18 разных навыков из пяти групп. Телосложение доступно как проверка и спасбросок."],
  "growth-05":["Артём, воин 3, СИЛ 10, ЛОВ 13, МДР 13", "Выбрать жреца Жизни, заполнить три заговора, подтвердить общий четвёртый уровень и перезапустить",
    "После перезапуска воин 3 и жрец Жизни 1. Поля улучшения характеристик не возникло, характеристики прежние."],
  "growth-12":["Новый волшебник 1 и Мира, волшебник 5", "Оставить 1 из 3 заговоров, из итогов вернуться к полю и добавить ещё один. При повышении Миры вернуться из итогов в книгу, убрать выбор и дополнить. Сопоставить поля выбора в матрице с исходным каталогом.",
    "Создание вернуло к незавершённому выбору. Книга Миры не пропускает 1 из 2. При повторной записи доступно сохранение. Отдельно проверены поля решений для 2 160 состояний в матрице правил."],
  "growth-14":["Мира и её локальная копия с личным дополнением", "Открыть меню копии с дополнением, в отдельном контексте изменить имя оригинала и повторно открыть обе записи",
    "Для копии редактор закрыт с объяснением. После перезапуска оригинал называется Мира из Врат, копия осталась Мирой.", "Только личный лист. Отдельные профили хранилища эмулируют разные устройства. Сетевая игра исключена."],
};
const cases={
  async "sheet-02"({page,capture,record}){
    await setup(page,[leo]);
    for(const [i,ac,save] of [[0,17,7],[1,16,6],[2,17,7]]){
      if(i){
        await tab(page,"Вещи");
        const cloak=page.locator(".game-row").filter({hasText:"Плащ защиты"}).first();
        await cloak.locator('input[type="checkbox"]').first().tap();
        await tab(page,"Лист");
      }
      const armor=button(page,"КД "+ac);
      await expect(armor).toBeVisible();
      const dex=page.locator(".main-check").filter({hasText:"Ловкость"}).first();
      await expect(dex.locator("b")).toHaveText("+"+save);
      await armor.tap();
      await expect(dialog(page)).toContainText("Класс доспеха");
      await close(page);
      await tab(page,"Бой");
      const actual=button(page,"КД "+ac);
      await expect(actual).toBeVisible();
      const c=await current(page);
      const cloak=c.inventory.find(it=>it.uid==="cloak");
      assert.equal(cloak.equipped,i!==1);
      assert.equal(cloak.attuned,true);
      const rolls=(await state(page)).history.length;
      assert.equal(rolls,0);
      await capture("combat-"+i);
      record("Сверить после смены экипировки",{combat:await actual.innerText(),ac,save,cloak,rolls});
    }
  },
  async "sheet-12"({page,capture,record}){
    const hero={...bard,base:{...bard.base,str:7},skills:["performance","persuasion","history"],expertise:["persuasion"]};
    await setup(page,[hero]);
    const expected={
      "Сила":["Атлетика"],"Ловкость":["Акробатика","Ловкость рук","Скрытность"],
      "Интеллект":["Анализ","История","Магия","Природа","Религия"],
      "Мудрость":["Внимательность","Выживание","Медицина","Проницательность","Уход за животными"],
      "Харизма":["Выступление","Запугивание","Обман","Убеждение"],
    };
    for(const order of ["strong","sheet"]){
      await page.getByLabel("Порядок навыков").selectOption(order);
      const groups=await page.locator(".main-skill-group").evaluateAll(group=>group.map(g=>[
        g.querySelector("h3").innerText,[...g.querySelectorAll(".main-check span:nth-child(2)")].map(v=>v.innerText)]));
      assert.deepEqual(Object.fromEntries(groups),expected);
      assert.equal(groups.length,5);
      assert.equal(new Set(groups.flatMap(([,list])=>list)).size,18);
      assert.equal(groups[order==="strong"?0:4][0],"Харизма");
      await page.locator(".main-skill-group").first().evaluate(el=>el.scrollIntoView({block:"center"}));
      await capture(order);
      record("Состав в порядке "+order,{groups});
    }
    for(const [label,source] of [["Проверка: Телосложение",button(page,/^ТЕЛ /)],["Спасбросок: Телосложение",page.locator(".main-check").filter({hasText:"Телосложение"})]]){
      await source.tap();
      await expect(dialog(page)).toContainText(label);
      await expect(page.locator("dialog.roll .total")).toHaveText(/^-?\d+$/);
      const result=(await state(page)).history[0];
      assert.equal(result.label,label);
      await capture(label.startsWith("Проверка")?"check":"save");
      record(label,{dice:result.dice,total:result.total});
      await close(page);
    }
  },
  async "growth-05"({page,capture,record}){
    const hero={...leo,id:"test-review-fighter",name:"Артём",classes:[{classId:"fighter",subclassId:"champion",level:3,hpRolls:[]}],
      base:{str:9,dex:12,con:14,int:12,wis:12,cha:9},asi:{},inventory:[],
      choices:{"fighter-fighting-style":["fighter-fighting-style-defense"]},used:{},hp:{...leo.hp,current:28}};
    await setup(page,[hero]);
    await plus(page);
    await page.getByLabel("Повысить уровень класса").selectOption("cleric");
    await page.getByLabel("Подкласс",{exact:true}).selectOption("life");
    await expect(dialog(page)).toContainText("Уровень героя 3 → 4");
    await capture("domain");
    await button(dialog(page),"Далее").tap();
    await expect(dialog(page)).toContainText("Заговоры 0/3");
    for(const name of ["Свет","Священное пламя","Сопротивление"])await button(dialog(page),"Выбрать: "+name).tap();
    await button(dialog(page),"К итогам").tap();
    await expect(dialog(page)).toContainText("Домен жизни");
    await expect(dialog(page)).not.toContainText("Улучшение характеристик");
    await capture("preview");
    await button(dialog(page),"Повысить уровень").tap();
    await expect(dialog(page)).toHaveCount(0);
    await page.reload();
    await expect(page.locator(".player-bar .title")).toContainText("Воин 3 / Жрец 1");
    const c=await current(page);
    assert.deepEqual(c.classes.map(x=>[x.classId,x.level,x.subclassId]),[["fighter",3,"champion"],["cleric",1,"life"]]);
    assert.deepEqual(c.asi,{});
    assert.deepEqual(c.base,hero.base);
    assert.equal(c.spells.filter(s=>s.classId==="cleric").length,3);
    await capture("after");
    record("Принять уровень",{classes:c.classes,asi:c.asi,base:c.base,spells:c.spells});
  },
  async "growth-12"({page,capture,record}){
    const matrix=await decisions();
    record("Проверка каждого уровня каждого пути по исходному каталогу",{...matrix,details:undefined});
    await page.goto("/");
    const tap=name=>button(page,name).tap();
    await tap(/Новый персонаж/);
    await tap("Волшебник");await tap("Далее");await tap("Человек");
    const title=page.locator(".wiz-step-title");
    for(let i=0;i<9 && await title.innerText()!=="Заклинания";i++)await tap("Далее");
    await tap("Выбрать заклинания самому");await tap("Выбрать: Брызги кислоты");await tap("Готово");
    await tap("Далее");await tap("Без вещей");await tap("Далее");
    await expect(title).toHaveText("Осталось выбрать");
    await expect(page.locator(".content")).toContainText("заговоров 1 из 3");
    await capture("omitted");
    await tap("Заклинания");
    await expect(title).toHaveText("Заклинания");
    await tap("Выбрать заклинания самому");
    await expect(dialog(page)).toContainText("Заговоры 1/3");
    await tap("Выбрать: Волшебная рука");
    await expect(dialog(page)).toContainText("Заговоры 2/3");
    await capture("returned");
    await tap("Готово");
    const selected=(await current(page)).spells.map(s=>s.id);
    assert.deepEqual(selected,["acid-splash","mage-hand"]);
    record("Возврат к полю из незавершённого создания",{selected});
    await setup(page,[mira]);
    await plus(page);await tap("Далее");
    const add=async name=>{
      await page.getByLabel("Поиск заклинаний").fill(name);
      await tap("Выбрать: "+name);
    };
    await add("Отражения");
    await add("Контрзаклинание");
    await tap("К итогам");
    await dialog(page).locator(".game-row").filter({hasText:"Контрзаклинание"}).getByRole("button",{name:"Изменить"}).tap();
    await page.getByLabel("Поиск заклинаний").fill("Контрзаклинание");
    await tap("Убрать: Контрзаклинание");
    await expect(button(dialog(page),"К итогам")).toBeDisabled();
    await expect(dialog(page)).toContainText("Выбрано 1 из 2");
    await capture("incomplete");
    await add("Контрзаклинание");
    await tap("К итогам");await tap("Повысить уровень");
    await page.reload();await expect(page.locator(".player-bar .title")).toContainText("Волшебник 6");
    const saved=await current(page);
    assert.equal(saved.spells.length,20);
    assert.equal(saved.spells.filter(s=>s.id==="counterspell").length,1);
    assert.equal(saved.spells.filter(s=>s.id==="mirror-image").length,1);
    record("Возврат к новому полю из итогов повышения",{level:saved.classes[0].level,known:saved.spells.length});
    await capture("saved");
  },
  async "growth-14"({page,capture,record}) {
    const spell={id:"personal-test-light",name:"Тестовый свет",en:"Test Light",source:"phb",src:null,
      tr:true,level:0,school:"evocation",cast:"1 действие",range:"Касание",dur:"1 час",conc:false,ritual:false,
      comp:["В"],mat:null,desc:["Свет для проверки личного дополнения."],higher:null,
      classes:["wizard"],subclasses:[],attack:null,dmg:null,heal:null,save:null,aoe:null};
    const supplement={version:1,spells:{[spell.id]:spell},classes:{},subclasses:{},features:{},traits:{},feats:{},
      races:{},subraces:{},backgrounds:{},acts:{}};
    const source={...mira,spells:[...mira.spells,{id:spell.id,classId:"wizard",prepared:true}],supplement};
    await setup(page,[source]);
    await button(page,"Меню").tap();
    await expect(dialog(page)).toContainText(/Изменяйте расу/);
    await expect(button(dialog(page),/Редактировать/)).toHaveCount(0);
    await capture("readonly");
    const browser=page.context().browser();
    const other=await browser.newContext({baseURL:new URL(page.url()).origin,viewport:referencePhone,isMobile:true,hasTouch:true,locale:"ru-RU"});
    const target=await other.newPage();
    const errors=[];
    target.on("pageerror",e=>errors.push(e.message));
    await setup(target,[mira]);
    await button(target,"Меню").tap();
    await button(dialog(target),/Редактировать/).tap();
    await target.getByLabel("Имя персонажа").fill("Мира из Врат");
    await button(target,"Готово").first().tap();await target.reload();
    await expect(target.locator(".player-bar .title")).toContainText("Мира из Врат");
    await capture("edited",target);
    await page.reload();
    await expect(page.locator(".player-bar .title em")).toHaveText("Мира");
    await capture("unchanged");
    const a=await current(page),b=await current(target);
    assert.equal(a.id,b.id);
    assert.equal(a.name,"Мира");
    assert.equal(b.name,"Мира из Врат");
    assert.ok(a.supplement && !b.supplement);
    assert.deepEqual(errors,[]);
    record("Независимые перезапуски",{localCopy:a.name,original:b.name,hasSupplement:!!a.supplement});
    await other.close();
  },
};

for(const [name,exercise] of Object.entries(cases)){
  cases[name]=async tools=>{
    await exercise(tools);
    const build=await tools.page.evaluate(()=>document.querySelector("script[type=module]")?.src.split("/").at(-1));
    tools.record("Проверенная версия приложения",{build});
  };
}
await run(cases);
if(!process.argv.slice(2).length){
  const ledger=[];
  for(const [id,[hero,step,result,scope]] of Object.entries(data)){
    const log=JSON.parse(await readFile(resolve(destination,id+".json"),"utf8"));
    const ok=log.status==="checked";
    ledger.push({id,hero,steps:[step,...log.observations.map(r=>r.action)],scope,status:ok?"подтверждено":"ошибка",
      result:ok?result:log.problem,script:"tools/mobile/review-sheet.mjs",checks:["ui","action","rules"],
      evidence:["sheet-extra/"+id+".json",...log.screens.map(s=>"sheet-extra/"+s.file),
        ...(id==="growth-12"?["spellart/growth-12.tsv","sheet-extra/decisions.json"]:[])],
      engine:log.browser,viewport:referencePhone.width+"×"+referencePhone.height,scale:100});
  }
  await save("ledger.json",ledger);
}
