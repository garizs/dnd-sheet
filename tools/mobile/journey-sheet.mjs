import { readFile } from "node:fs/promises";
import {expect} from "@playwright/test";
import {runCases} from "./journey-ui.mjs";
import {leo,bard} from "./profiles.mjs";

const hybrid = {...bard,base:{...bard.base,int:13}, classes:["bard","wizard"].map(classId=>({classId,subclassId:null,level:1,hpRolls:[]})),
  skills:["acrobatics","insight","history"],choices:{"bard-starting-tools#0":["lute","drum"]},
  spells:[
    ...["vicious-mockery","mage-hand","dissonant-whispers","healing-word","sleep","thunderwave"].map(id=>({id,classId:"bard",prepared:true})),
    ...["light","fire-bolt","ray-of-frost","magic-missile","shield","mage-armor","detect-magic","alarm","identify"].map((id,i)=>({id,classId:"wizard",prepared:i<6}))
  ]};
const skilled = {...bard,base:{...bard.base,str:7}, skills:["performance","persuasion","history"],expertise:["persuasion"]};
const story = {personality:"Перед поединком улыбаюсь. Даже если страшно.",ideals:"Сила нужна, чтобы заступаться за тех, кто слабее.",
  bonds:"Храню деревянный знак моего наставника.",flaws:"Слишком легко соглашаюсь на пари.",
  allies:"Брат Северин, смотритель перевала. За ним долг.",history:"Я вырос у каменной лестницы."};
const lore = {...leo, story, alignment:"lawful-good",backgroundId:"acolyte",
  appearance:{age:"27 лет",height:"189 см",weight:"92 кг",eyes:"Карие",hair:"Тёмные",skin:"Смуглая"}};

async function roll(ui,target,values,total,tag,dismiss=true) {
  const {p,tap,button,loc,faces,state,shot}=ui;
  const count=(await state()).history.length;
  await faces(20,...values);
  await tap(target);
  await expect.poll(async()=>(await state()).history.length).toBe(count+1);
  const r=(await state()).history[0];
  expect(r.total).toBe(total);
  expect(r.faces.map(x=>x.v)).toEqual(values);
  await p.waitForTimeout(840);
  await shot(tag,r.label+" · "+r.dice+" → "+r.total);
  if(dismiss) await tap(button("Закрыть",loc(".roll,dialog[open]").last()));
  return r;
}

await runCases({
  "checks":[["REF-01","sheet-01"],leo,async ui=>{
    const {loc,dismiss,shot,tap}=ui;
    await dismiss();
    const dex=loc(".main-abilities button").nth(1);
    await expect(dex).toContainText("ЛОВ+316");
    const saves=loc(".main-panel").filter({hasText:"Спасброски от смерти"}).locator(".main-check");
    await expect(saves).toHaveCount(6);
    await expect(saves.nth(1)).toContainText("+7");
    const acro=loc(".main-skill-group .main-check").first();
    await expect(acro).toContainText("Акробатика");
    const row=await acro.boundingBox(), nav=await loc(".bottomnav").boundingBox();
    expect(row.y+row.height).toBeLessThanOrEqual(nav.y);
    await shot("leo","ЛОВ +3 над 16, спасбросок +7, первая Акробатика доступна полностью",{row,nav});
    await roll(ui,dex,[11],14,"ability");
    const save=await roll(ui,saves.nth(1),[11],18,"save");
    expect(save.parts.map(p=>p.value)).toEqual([11,3,3,1]);
    await roll(ui,acro,[11],17,"skill");
    await tap("Владения и языки");
    await expect(loc(".main-proficiencies")).toHaveCount(4);
    await shot("end","Языки, оружие, доспехи и инструменты раздельно");
  }],
  "cloak":[["sheet-02"],leo,async({p,loc,dismiss,shot,nav,tap,close,state})=>{
    await dismiss();
    const armor=loc(".main-overview > button").first();
    for(const [idx,amount,bonus] of [[0,17,7],[1,16,6],[2,17,7]]){
      await expect(armor).toContainText(String(amount));
      await expect(loc(".main-check").nth(1)).toContainText("+"+bonus);
      await tap(armor);
      await shot("armor-"+idx+"-"+amount+"-"+bonus,"КД "+amount+" и ЛОВ +"+bonus);
      await close();
      await nav("Бой");
      await expect(p.locator("body")).toContainText(String(amount));
      if(idx===2) break;
      await nav("Вещи");
      const cloak=loc(".game-row").filter({hasText:"Плащ защиты"}).first();
      await cloak.scrollIntoViewIfNeeded();
      await cloak.locator("input[type=checkbox]").first().click();
      await nav("Лист");
    }
    expect((await state()).history.length).toBe(0);
  }],
  "initiative":[["sheet-03"],{...leo,exhaustion:1},async ui=>{
    const {loc,tap,dismiss}=ui;
    await dismiss();
    const start=loc(".main-initiative button").first();
    const first=await roll(ui,start,[14,6],9,"exhaustion");
    expect(first.note).toContain("Истощение");
    await tap(loc(".mode-btn").first());
    await tap("С преимуществом");
    const second=await roll(ui,start,[11],14,"cancelled");
    expect(second.note).toMatch(/отменяют/);
  }],
  "expertise":[["sheet-04","sheet-12"],skilled,async ui=>{
    const {p,loc,tap,dismiss,shot}=ui;
    await dismiss();
    const groups=loc(".main-skill-group h3");
    const skill=name=>loc(".main-skill-group .main-check").filter({hasText:name});
    const verify=async()=>{
      await expect(loc(".main-skill-group .main-check")).toHaveCount(18);
      await expect(groups).toHaveCount(5);
      await expect(skill("Обман")).toContainText("+5");
      await expect(skill("Выступление")).toContainText("+7");
      await expect(skill("Убеждение")).toContainText("+10");
      await expect(skill("Атлетика")).toContainText("+0");
    };
    await tap("Навыки");
    await verify();
    await expect(groups.first()).toHaveText("Харизма");
    await shot("top","Бард · три степени мастерства");
    await p.getByLabel("Порядок навыков").selectOption("sheet");
    await verify();
    await expect(groups.last()).toHaveText("Харизма");
    await shot("classic","Обычный порядок, те же числа");
    const r=await roll(ui,skill("Атлетика"),[11],11,"athletics");
    expect(r.parts.map(p=>p.value)).toEqual([11,-1,1]);
    const cha=loc(".main-abilities button").last();
    await expect(cha).toContainText("+4");
    await roll(ui,cha,[11],16,"charisma");
  }],
  "hold":[["sheet-05"],leo,async ui=>{
    const {loc,dismiss,shot,hold,dialog,close,tap,state}=ui;
    await dismiss();
    const acro=loc(".main-skill-group .main-check").first();
    await hold(acro);
    await expect(dialog).toContainText("+6");
    await shot("reading","Удержание Акробатики даёт разбор без к20");
    await close();
    await hold(acro,true);
    await expect(dialog).toHaveCount(0);
    expect((await state()).history).toHaveLength(0);
    const r=await roll(ui,acro,[11],17,"roll",false);
    await tap(loc(".roll button[aria-label*='Разбор'],.roll button[aria-label*='Описание']").first());
    await expect(dialog).toContainText("+6");
    await shot("detail","ⓘ поверх граней");
    await close();
    expect((await state()).history).toEqual([r]);
    await shot("return","Возврат к 17 без второго к20");
  }],
  "passive":[["sheet-06","sheet-13"],leo,async({p,loc,dismiss,tap,dialog,close,state,shot})=>{
    await dismiss();
    await tap("Пассивные");
    await tap(loc(".main-passive").filter({hasText:"Проницательность"}));
    await expect(dialog.locator(".sum")).toContainText("16");
    await shot("insight","10 + 6 = 16");
    await close();
    await tap(loc(".mode-btn").first());
    await tap("С преимуществом");
    await tap(loc(".main-passive").filter({hasText:"Внимательность"}));
    for(const [adv,dis,value,tag] of [[false,false,13,"base"],[true,false,18,"advantage"],[false,true,8,"penalty"],[true,true,13,"both"]]){
      const checks=dialog.getByRole("checkbox");
      await checks.nth(0).setChecked(adv);
      await checks.nth(1).setChecked(dis);
      await expect(dialog.locator(".sum")).toContainText(String(value));
      await shot(tag,"Внимательность "+value+" без к20",{adv,dis});
    }
    await close();
    await p.setViewportSize({width:320,height:680});
    await p.evaluate(()=>document.documentElement.style.fontSize="200%");
    await tap("Владения и языки");
    const groups=loc(".main-proficiencies");
    await expect(groups.nth(2)).toContainText("Нет");
    await groups.last().scrollIntoViewIfNeeded();
    await p.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));
    const end=await groups.last().boundingBox(),nav=await loc(".bottomnav").boundingBox();
    expect(end.y+end.height).toBeLessThanOrEqual(nav.y);
    await shot("large","320, 200%, последняя метка над навигацией",{end,nav});
    expect((await state()).history).toHaveLength(0);
  }],
  "story":[["sheet-07"],lore,async({p,loc,nav,dialog,close,tap,shot,hero,reload})=>{
    await nav("Лор");
    await expect(loc(".lore-labels")).toContainText("Мировоззрение");
    await expect(loc(".lore-labels")).toContainText("Предыстория");
    await shot("lore","Личные поля и четыре подсказки перед союзником");
    await tap("Изменить");
    const upload=dialog.locator('input[type=file]');
    await upload.setInputFiles("docs/mobile/reference/lore.png");
    await expect(dialog.locator("img.avatar")).toBeVisible();
    const portrait=(await hero()).portrait;
    expect(portrait).toMatch(/^data:image\/jpeg/);
    await dialog.getByLabel("Слабости").fill("Не умею хранить тайны");
    await upload.setInputFiles({name:"corrupted.png",mimeType:"image/png",buffer:Buffer.from([0,1])});
    await expect(dialog.getByRole("alert")).toContainText("другой файл");
    expect((await hero()).portrait).toBe(portrait);
    await shot("invalid","Ошибка оставляет прежний портрет");
    await close();
    await reload();
    await nav("Лор");
    expect((await hero()).story).toEqual({...story,flaws:"Не умею хранить тайны"});
    await shot("saved","Портрет и правка слабости сохранены");
    await tap("Изменить");
    await tap("Убрать");
    await close();
    await expect(p.locator(".lore-avatar [data-art='badge:open-hand']")).toBeVisible();
    await shot("emblem","После удаления портрета осталась эмблема Открытой ладони.");
  }],
  "background":[["sheet-08","sheet-15"],leo,async({p,loc,nav,dialog,close,tap,shot,hero,button})=>{
    await nav("Лор");
    await expect(loc(".lore-labels dd").first()).toHaveText("Не указано");
    await tap(p.getByText("Добавить предысторию"));
    const before=await hero();
    for(const save of [false,true]){
      await tap("+ Своя предыстория");
      const name=dialog.getByLabel("Название предыстории");
      await name.fill("");
      await expect(button("Сохранить",dialog)).toBeDisabled();
      await name.fill("Скиталец гор");
      await dialog.getByLabel("Добавить навык").selectOption("acrobatics");
      await expect(dialog).toContainText("освободится");
      const both=dialog.getByLabel("Добавить язык или инструмент");
      await both.selectOption({index:1});
      await both.selectOption("tools:lute");
      await expect(both).toBeDisabled();
      await shot(save?"save":"cancel","Предупреждение о совпадении и лимит 2/2");
      await tap(save?"Сохранить":"Отмена");
      if(!save)expect(await hero()).toEqual(before);
    }
    expect((await hero()).skills).not.toContain("acrobatics");
    expect((await hero()).inventory).toEqual(before.inventory);
    await tap("Изменить");
    await dialog.getByLabel("История",{exact:true}).fill("В горах.");
    await close();
    expect((await hero()).customBackground.skills).toEqual(["acrobatics"]);
    expect((await hero()).inventory).toEqual(before.inventory);
    await shot("history","У героя разные поля предыстории и мировоззрения. История не изменила инвентарь.");
    await nav("Лист");
    await expect(loc(".main-skill-group .main-check").first()).toContainText("+6");
    await shot("skill","Навык остался у предыстории, место в классе освободилось");
  }],
  "notes-many":[["REF-13","sheet-09","sheet-16"],{...leo,notes:"Найти ёжика у кузнеца",inventory:
    Array.from({length:15},(_,i)=>({...leo.inventory[6],uid:"lot-"+i,
      stats:{name:i===0?"Ёж из меди":i===1?"Кинжал без имени":"Ёж №"+(i+1)},
      notes:i===0?"Только название":"🗝️ Еж на клинке\nБирка №"+(i+1)}))},
  async({p,loc,tap,nav,dialog,hero,shot})=>{
    await p.setViewportSize({width:320,height:640});
    await nav("Заметки");
    await tap("Искать в заметках");
    const query=p.getByLabel("Текст или предмет");
    const rows=loc('.notes-tab [data-mechanic="row"] .item-note');
    const before=await hero();
    for(const term of ["ёж"," ЕЖ "]) {
      await query.fill(term);
      await expect(rows).toHaveCount(15);
      await expect(loc(".notes-hit mark")).toHaveText("ёж");
      await expect(rows.first().locator(".game-row-title mark")).toHaveText("Ёж");
      await expect(rows.first().locator('[data-fact="match"] mark')).toHaveCount(0);
      await expect(rows.nth(1).locator(".game-row-title mark")).toHaveCount(0);
      await expect(rows.nth(1).locator('[data-fact="match"] mark')).toHaveText("Еж");
      await expect(rows.last().locator("mark")).toHaveText(["Ёж","Еж"]);
    }
    await shot("two-fields","Поиск ЕЖ выделяет исходные буквы заголовка, личного текста и записи на вещи.");
    const last=rows.last();
    await last.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
    const offset=await last.evaluate(n=>({scroll:scrollY,top:n.getBoundingClientRect().top,
      clear:n.getBoundingClientRect().bottom<=document.querySelector(".bottomnav").getBoundingClientRect().top}));
    expect(offset.scroll).toBeGreaterThan(0);
    expect(offset.clear).toBe(true);
    await shot("fifteen","Пятнадцатый результат над навигацией.",offset);
    await tap(last);
    await expect(dialog).toContainText("Ёж №15");
    await expect(dialog.getByLabel("Личная заметка")).toHaveValue("🗝️ Еж на клинке\nБирка №15");
    await shot("entry","Открыта только вещь с биркой №15.");
    await tap(dialog.getByRole("button",{name:"Вернуться к заметкам"}));
    await expect(last).toBeFocused();
    await expect(query).toHaveValue(" ЕЖ ");
    const back=await last.evaluate(n=>({scroll:scrollY,top:n.getBoundingClientRect().top}));
    expect(back).toEqual({scroll:offset.scroll,top:offset.top});
    await shot("returned","После закрытия фокус, запрос и прокрутка прежние.",back);
    await tap("Очистить запрос");
    await expect(rows.locator("mark")).toHaveCount(0);
    await expect(p.getByLabel("Заметки персонажа")).toHaveValue(before.notes);
    expect((await hero()).inventory).toEqual(before.inventory);
  }],
  "notes":[["REF-13","sheet-09","sheet-16"],leo,async({p,loc,tap,nav,dialog,close,hero,shot})=>{
    await nav("Заметки");
    const field=p.getByLabel("Заметки персонажа");
    const search=p.getByLabel("Текст или предмет");
    await tap("Искать в заметках");
    await search.fill(" КИНЖАЛ ");
    await expect(loc(".notes-hit")).toHaveCount(1);
    await expect(loc(".item-note")).toHaveCount(1);
    await shot("match","Одно вхождение в дневнике, одна вещь");
    const top=await p.evaluate(()=>scrollY);
    await tap(loc(".item-note").first());
    await expect(dialog).toContainText("Психический кинжал");
    await shot("item","Открыт нужный экземпляр по uid");
    await close();
    await expect(search).toHaveValue(" КИНЖАЛ ");
    expect(await p.evaluate(()=>scrollY)).toBe(top);
    await tap("Очистить запрос");
    await expect(field).toHaveValue(leo.notes);
    expect((await hero()).inventory[0].notes).toEqual(leo.inventory[0].notes);
    await field.fill(leo.notes+"\nВернуть кинжал");
    await search.fill("кинжал");
    await expect(loc(".notes-hit")).toHaveCount(2);
    await expect(loc(".item-note")).toHaveCount(1);
    await tap(loc(".notes-hit").last());
    expect(await field.evaluate(t=>t.selectionStart===t.value.lastIndexOf("кинжал")&&t.selectionEnd===t.value.length)).toBe(true);
    await shot("selection","Второе вхождение выделено в редакторе");
    await tap("Искать в заметках");
    await search.fill("кинжал");
    await tap(loc(".item-note").first());
    await dialog.getByLabel("Личная заметка").fill("");
    await close();
    await expect(loc(".item-note")).toHaveCount(0);
    await expect(loc(".notes-hit")).toHaveCount(2);
    await search.fill("Несуществующее");
    await expect(loc(".notes-status")).toContainText("Совпадений нет");
    await tap("Очистить запрос");
    await expect(field).toHaveValue(leo.notes+"\nВернуть кинжал");
    await shot("cleared","Дневник остался после очистки запроса");
  }],
  "notes-back":[["sheet-16"],leo,async({p,loc,nav,shot,dialog,tap,hero,reload,log})=>{
    await p.setViewportSize({width:360,height:740});
    await nav("Заметки");
    const field=p.getByLabel("Заметки персонажа"), search=p.getByLabel("Текст или предмет");
    const contents=Array.from({length:55},(_,i)=>i===3?"Кинжал найден.":i===35?"Северный кинжал у ворот.":"Путь через лес, день "+(i+1)+".").join("\n");
    const remember=()=>field.evaluate(t=>({start:t.selectionStart,end:t.selectionEnd,scroll:t.scrollTop}));
    await field.fill(contents);
    await tap("Искать в заметках");
    await search.fill("кинжал");
    await tap(loc(".notes-hit").last());
    const place=await remember();
    expect(place.start).toBe(contents.lastIndexOf("кинжал"));
    expect(place.end-place.start).toBe(6);
    expect(place.scroll).toBeGreaterThan(0);
    await shot("place","Выделено второе совпадение в длинной записи, строка 36.",place);
    await tap(loc(".item-note").first());
    const value="Кинжал для дозорного";
    await dialog.getByLabel("Личная заметка").fill(value);
    await shot("edited","Изменена личная заметка о вещи.");
    log.actions.push("Системная кнопка назад");
    await p.goBack();
    await expect(dialog).toHaveCount(0);
    await expect(loc(".item-note").first()).toContainText(value);
    await expect(field).toHaveValue(contents);
    expect(await remember()).toEqual(place);
    await shot("back","Возврат назад сохранил текст, выделение и прокрутку внутри записи.",await remember());
    await tap("Искать в заметках");
    await search.fill(" КИНЖАЛ ");
    await tap(loc(".item-note").first());
    await expect(dialog.getByLabel("Личная заметка")).toHaveValue(value);
    await tap("Вернуться к заметкам");
    await expect(search).toHaveValue(" КИНЖАЛ ");
    await expect(loc(".notes-hit")).toHaveCount(2);
    await tap("Очистить запрос");
    await expect(search).toHaveValue("");
    await expect(field).toHaveValue(contents);
    expect(await remember()).toEqual(place);
    await shot("reset","Очистка запроса после возврата из вещи оставила строку 36 на месте.",await remember());
    await reload();
    await nav("Заметки");
    await expect(field).toHaveValue(contents);
    expect((await hero()).inventory[0].notes).toBe(value);
    await expect(loc(".item-note").first()).toContainText(value);
    await loc(".item-note").first().evaluate(row=>row.scrollIntoView({block:"center"}));
    await shot("reopened","После перезапуска обе записи сохранены.");
  }],
  "choices":[["sheet-14"],hybrid,async({p,loc,nav,dismiss,shot,hold,dialog,close,tap,reload})=>{
    await dismiss();
    const magic=loc(".main-abilities .caster");
    await expect(magic).toHaveCount(2);
    for(const [i,title] of [[0,"Волшебник"],[1,"Бард"]]){
      await tap("Разбор · Характеристики");
      await tap(dialog.locator(".main-passive").filter({hasText:i?"Харизма":"Интеллект"}));
      await expect(dialog).toContainText(title);
      await shot("caster-"+i,"Характеристика магии · "+title);
      await close();
      await close();
    }
    const todo=loc(".main-questions");
    for(const choose of [false,true]){
      await expect(todo.locator("summary")).toContainText("1");
      await tap(todo.locator("summary"));
      await tap(todo.locator("button").first());
      await expect(dialog).toContainText("Музыкальные инструменты");
      if(choose) await tap(dialog.getByText("Флейта",{exact:true}));
      await shot(choose?"picked":"cancelled",choose?"Выбрана Флейта":"Чтение не закрывает вопрос");
      await close();
      await nav("Лист");
    }
    await expect(todo).toHaveCount(0);
    await reload();
    await expect(p.locator(".main-tab").getByText("Понятно",{exact:true})).toHaveCount(0);
    await shot("resolved","Счётчик исчез, подсказки не вернулись");
  }],
  "personal":[["sheet-10"],{...leo,inventory:[leo.inventory[0],{...leo.inventory[0],uid:"second",notes:"Второй экземпляр"}]},async({p,nav,loc,dialog,tap,close,hero,reload,shot})=>{
    await p.evaluate(()=>{
      const backup=JSON.parse(localStorage.getItem("dnd-sheet-v1"));
      const s=backup.state;
      s.chars["extra"]={...s.chars[s.currentId],id:"extra",name:"Другая запись",notes:"Другой дневник",inventory:[]};
      localStorage.setItem("dnd-sheet-v1",JSON.stringify(backup));
    });
    await reload();
    await nav("Заметки");
    await p.getByLabel("Заметки персонажа").fill("План похода");
    await tap(loc(".item-note").nth(1));
    await dialog.getByLabel("Личная заметка").fill("Только второй");
    await close();
    await shot("duplicate","Запись того же имени выбирается по uid");
    expect((await hero()).inventory[0].notes).toBe(leo.inventory[0].notes);
    expect((await hero()).inventory[1].notes).toBe("Только второй");
    await tap("Меню");
    const downloaded=p.waitForEvent("download");
    await tap(/Сохранить героя/);
    const personal=JSON.parse(await readFile(await (await downloaded).path(),"utf8"));
    expect(personal).toMatchObject({notes:"План похода",inventory:[{uid:"psy",notes:leo.inventory[0].notes},{uid:"second",notes:"Только второй"}]});
    if(await dialog.count()) await close();
    await tap("Искать в заметках");
    await p.getByLabel("Текст или предмет").fill("Второй");
    await tap("К списку");
    await tap(/Другая запись/);
    await nav("Заметки");
    await expect(p.getByLabel("Заметки персонажа")).toHaveValue("Другой дневник");
    await expect(p.getByLabel("Текст или предмет")).toHaveCount(0);
    await shot("other","Другой герой, свой дневник без запроса");
  }],
  "save-retry":[["sheet-11"],leo,async({p,nav,tap,button,shot,reload})=>{
    await nav("Заметки");
    const field=p.getByLabel("Заметки персонажа");
    await p.evaluate(()=>{
      const set=Storage.prototype.setItem;
      window.restoreWrites=()=>{Storage.prototype.setItem=set;};
      Storage.prototype.setItem=function(k,v){if(k==="dnd-sheet-v1")throw new DOMException("Нет места","QuotaExceededError");return set.call(this,k,v);};
    });
    await field.fill("Личная запись при ошибке");
    await expect(button("Скачать резервную копию")).toBeVisible();
    await expect(field).toHaveValue("Личная запись при ошибке");
    await shot("blocked","Предупреждение с копией, текст остаётся в памяти");
    await p.evaluate(()=>window.restoreWrites());
    await tap("Повторить сохранение");
    await reload();
    await nav("Заметки");
    await expect(field).toHaveValue("Личная запись при ошибке");
    await shot("retry","После повтора и перезапуска запись цела");
    await p.addInitScript(()=>{
      const get=Storage.prototype.getItem;
      window.restoreReads=()=>{Storage.prototype.getItem=get;};
      Storage.prototype.getItem=function(k){if(k==="dnd-sheet-v1")throw new DOMException("Чтение закрыто","SecurityError");return get.call(this,k);};
    });
    await p.reload();
    await expect(button("Скачать резервную копию")).toBeVisible();
    await expect(button("Повторить сохранение")).toHaveCount(0);
    await p.evaluate(()=>window.restoreReads());
    await shot("read-blocked","После отказа чтения нельзя повторно записать пустое состояние.");
  }],
});
