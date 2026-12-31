// Use normal player controls in Chromium against a running development or preview server.
import { expect } from "@playwright/test";
import { runCases } from "./journey-ui.mjs";
import { leo, mira, bard, warlock } from "./profiles.mjs";

const career = (classId,level,subclassId=null) => ({classId,level,subclassId,hpRolls:[]});
const spells = (classId,ids) => ids.map(id=>({id,classId,prepared:true}));
const fighter = (level=3) => ({
  ...leo, id:"test-fighter", name:"Артём", classes:[career("fighter",level,level<3?null:"champion")],
  base:{str:14,dex:12,con:14,int:12,wis:11,cha:9},asi:{},inventory:[],choices:{},used:{},hp:{...leo.hp,current:4+8*level},
});
const ASI = {"fighter:4":{kind:"asi",abilities:{str:2}}};
const multiclass = (dex,wis) => ({...fighter(),base:{...fighter().base,str:9,dex,wis}});
const search = (p,name) => p.getByLabel("Поиск заклинаний").fill(name);
const add = async ({p,tap},name) => { await search(p,name); await tap("Выбрать: "+name); };
const goWizard = async ({loc,tap},target) => {
  for(let i=0;i<14;i++) {
    const title=await loc(".wiz-step-title").innerText();
    if(title === target) return;
    await tap("Далее");
  }
  throw Error("Не достигнут шаг "+target);
};
const choirs = level=>({...bard,classes:[career("bard",level,"lore")],
  hp:{...bard.hp,current:3+7*level},used:{"bardic-inspiration":2},
  spells:spells("bard",["mage-hand","vicious-mockery","light","sleep","healing-word","thunderwave","charm-person","bane",
    "dissonant-whispers","shatter","invisibility"].slice(0,6+level))});
const vows = (level,blast=true)=>({...warlock,classes:[career("warlock",level,"fiend")],
  hp:{...warlock.hp,current:3+7*level},pactUsed:level===2?1:0,
  choices:level===1?{}:{"eldritch-invocations":["eldritch-invocation-agonizing-blast","eldritch-invocation-armor-of-shadows"]},
  spells:spells("warlock",[blast?"eldritch-blast":"minor-illusion","mage-hand","hex","hellish-rebuke","armor-of-agathys"].slice(0,3+level))});
const cases = {
  "mage-start": [["growth-01","growth-16"], null, async u => {
    const {p,tap,button,hero,shot,loc,reload}=u;
    await tap(/Новый персонаж/);
    await tap("Волшебник");
    await shot("class","Волшебник 1. Ученик увидит школу на втором уровне.");
    await tap("Далее");
    await expect(loc(".wiz-step-title")).toHaveText("Раса");
    await tap("Человек");
    await goWizard(u,"Характеристики");
    await p.getByLabel("Телосложение",{exact:true}).selectOption("12");
    await shot("abilities","Телосложение 12 до прибавки от человека.");
    await goWizard(u,"Заклинания");
    await tap(/Взять стартовый набор/);
    await shot("suggested","Стартовая рекомендация для волшебника.");
    await tap("Далее");
    const before=await hero();
    await shot("gear","Варианты снаряжения и баланс до получения.");
    await tap("Взять и дальше");
    const equipped=await hero();
    expect(equipped.startingGear.gp).toBeGreaterThan(0);
    expect(equipped.inventory.length).toBeGreaterThan(0);
    await shot("issued","Герой получил монеты и комплект.");
    await reload();
    await goWizard(u,"Снаряжение");
    expect((await hero()).id).toBe(before.id);
    await shot("resume","У того же черновика один комплект.");
    await tap("Выбрать заново");
    expect((await hero()).money).toEqual(before.money);
    expect((await hero()).inventory).toEqual(before.inventory);
    await shot("reset","Возвращён исходный баланс и состав инвентаря.");
    await tap("Без вещей");
    expect((await hero()).inventory).toEqual(before.inventory);
    await tap("Назад");
    await tap("Взять и дальше");
    await p.getByLabel("Имя",{exact:true}).fill("Вера");
    await tap("Далее");
    await shot("summary","Проверка хитов, магии и комплекта перед входом.");
    await tap("Начать играть");
    await reload();
    const fresh=await hero();
    expect(fresh.name).toBe("Вера");
    expect(fresh.hp.current).toBe(7);
    expect(fresh.spells).toHaveLength(9);
    expect(fresh.inventory).toHaveLength(equipped.inventory.length);
    expect(fresh.money).toEqual(equipped.money);
    await shot("final","Герой создан один раз, 7/7 хитов, три заговора, шесть заклинаний I.");
  }],
  "points": [["growth-02"], {...fighter(),base:{str:15,dex:15,con:15,int:8,wis:8,cha:8}},async ({tap,edit,button,loc,shot,hero})=>{
    const before = await hero();
    await edit(); await tap("Покупка");
    await expect(button("Увеличить: Интеллект")).toBeDisabled();
    await shot("zero","Покупка исчерпала бюджет, повысить 8 нельзя.");
    await tap("Уменьшить: Сила");
    await expect(button("Увеличить: Интеллект")).toBeEnabled();
    const text = await loc(".pointbuy").innerText();
    await shot("two","15 → 14 возвращает 2 очка.",text);
    await tap("Вручную"); await tap("Покупка");
    expect(await loc(".pointbuy").innerText()).toEqual(text);
    await tap("Отмена"); expect((await hero()).base).toEqual(before.base);
  }],
  "asi-zero": [["growth-04"], {...fighter(),hp:{...leo.hp,current:0}},async ({up,tap,button,dialog,shot,hero,reload})=>{
    await up();
    await shot("before","Воин 3, ТЕЛ 15, 0 хитов. Применено среднее на к10.");
    await tap("Далее"); await tap("ТЕЛ"); await tap("ЛОВ");
    await expect(button("СИЛ",dialog)).toBeDisabled();
    await shot("chosen","Распределено два очка, третье недоступно.");
    await tap("Далее");
    await expect(dialog).toContainText("0/28 → 0/40");
    await shot("after","ТЕЛ 16 влияет на все четыре уровня.");
    await tap("Повысить уровень"); await reload();
    expect((await hero()).hp.current).toBe(0);
    expect((await hero()).asi["fighter:4"].abilities).toEqual({con:1,dex:1});
    await shot("saved","После перезапуска 0/40.");
  }],
  "multiclass": [["growth-05"],multiclass(12,11),async ({p,tap,up,loc,dialog,close,seed,shot})=>{
    const select=p.getByLabel("Повысить уровень класса",{exact:true});
    const cleric=select.locator('option[value="cleric"]');
    const reason=async (dex,wis,stat)=>{
      await up(); await expect(cleric).toBeDisabled();
      await tap(loc(".growth-classes summary"));
      const row=dialog.locator(".game-row").filter({hasText:"Жрец"}).first();
      await row.scrollIntoViewIfNeeded();
      await shot("blocked-"+stat,"При ЛОВ "+dex+" и МДР "+wis+" указан порог.",await cleric.textContent());
      await close();
    };
    await reason(13,12,"wis");
    await seed(multiclass(11,12));
    await reason(12,13,"dex");
    await seed(multiclass(12,12)); await up();
    await expect(cleric).toBeEnabled();
    await select.selectOption("cleric");
    await expect(p.getByLabel("Подкласс",{exact:true})).toBeVisible();
    await shot("allowed","Можно выбрать домен, у героя 4 уровня, у воина только 3.");
  }],
  "lower": [["growth-13","growth-14"],{...fighter(4),asi:ASI},async ({p,tap,edit,loc,shot,hero,reload})=>{
    const ch=await hero();
    const lower=async()=>{
      await edit(); await tap("Меньше");
      await expect(loc(".editor-loss")).toContainText("Улучшение");
      await loc(".editor-loss").scrollIntoViewIfNeeded();
    };
    await lower(); await shot("warning","Видна потеря улучшения четвёртого уровня.");
    await tap("Отмена"); expect((await hero()).asi).toEqual(ASI);
    expect((await hero()).classes[0].level).toBe(4);
    await shot("cancel","После отмены сохранены 4 уровня и +2 СИЛ.");
    await lower();
    await p.getByLabel("Имя персонажа").fill("Артём из Врат");
    await tap("Готово"); await reload();
    const result=await hero(); expect(result.classes[0].level).toBe(3);
    expect(result.notes).toEqual(ch.notes); expect(result.asi).toEqual({});
    expect(result.name).toBe("Артём из Врат");
    await shot("changed","Личный лист после правки имени и уровня. Улучшение снято, заметка сохранена.");
  }],
  "roll-abilities": [["growth-17"],fighter(),async ({p,tap,edit,loc,shot,hero,faces})=>{
    const ch=await hero();
    await edit(); await tap("Бросок");
    await faces(6,1,1,5,6,1,1,5,6,2,3,4,5,3,3,3,3,2,1,6,4,1,4,6,6);
    await tap("Бросить 4к6 × 6");
    const rows=loc(".editor-rolls li");
    await expect(rows).toHaveCount(6);
    for (const i of [0,1]) {
      await expect(rows.nth(i).locator("del")).toHaveText("1");
      await expect(rows.nth(i)).toContainText("12");
    }
    const str=p.getByLabel("Бросок · Сила"), dex=p.getByLabel("Бросок · Ловкость");
    await str.selectOption("0"); await dex.selectOption("1");
    const text=await rows.allTextContents();
    await shot("twins","Равные суммы назначены разным характеристикам. Убрана одна 1.",text);
    await tap("Вручную"); await tap("Бросок");
    await expect(str).toHaveValue("0"); await expect(dex).toHaveValue("1");
    expect(await rows.allTextContents()).toEqual(text);
    await shot("returned","Грани и оба назначения сохранены.");
    await tap("Отмена"); expect(await hero()).toEqual(ch);
  }],
  "switch-sub": [["growth-03"],fighter(2), async u=>{
    const {p,dialog,tap,up,shot,hero,button}=u;
    const before=await hero();
    const sub=p.getByLabel("Подкласс",{exact:true});
    await up(); await expect(button("Далее",dialog)).toBeDisabled();
    await sub.selectOption("eldritch-knight");
    await shot("knight","Мистический рыцарь открывает магию.");
    await tap("Далее");
    if(!await p.getByLabel("Поиск заклинаний").count()) await tap("Далее");
    await add(u,"Волшебная стрела");
    await shot("spell","Выбранное заклинание в черновике.");
    await tap("Назад");
    if(!await sub.count()) await tap("Назад");
    await sub.selectOption("champion");
    await expect(dialog).toContainText("Волшебная стрела");
    await shot("loss","Смена специализации предупреждает о потере магии.");
    await tap("Изменить"); await tap("Далее");
    await expect(dialog).toContainText("Сейчас → После");
    await expect(dialog).not.toContainText("Волшебная стрела");
    await shot("champion","У Чемпиона нет шага магии и ранее выбранного заклинания.");
    await tap("Назад"); await tap("Отмена"); expect(await hero()).toEqual(before);
  }],
  "mixed-book": [["growth-06"], {...mira,classes:[career("cleric",2,"life"),career("wizard",2,"evocation")],
    spells:[...spells("cleric",["guidance","resistance","spare-the-dying"]),
      ...spells("wizard",["fire-bolt","mage-hand","light","mage-armor","detect-magic","shield","magic-missile","alarm","sleep","identify","find-familiar"]).map((s,i)=>({...s,prepared:i<9}))],
    concentration:null,concentrationSlot:undefined,slotsUsed:Array(9).fill(0)}, async u=>{
    const {p,dialog,tap,up,shot,hero,button}=u;
    await up(); await p.getByLabel("Повысить уровень класса").selectOption("wizard");
    await shot("initial","У жреца 2 / волшебника 3 общий пятый уровень.");
    await tap("Далее");
    await search(p,"Молния");
    await expect(button(/Ничего не найдено/)).toBeVisible();
    await expect(button("III",dialog)).toHaveCount(0);
    await shot("third","III круг недоступен для пополнения книги.");
    await add(u,"Отражения"); await add(u,"Паутина"); await tap("К итогам");
    await expect(dialog).toContainText("+2 → +3"); await expect(dialog).toContainText("0 → 2");
    await shot("after","Мастерство +2 → +3, ячейки III 0 → 2. Обе новых записи II.");
    await tap("Повысить уровень"); expect((await hero()).classes.map(x=>x.level)).toEqual([2,3]);
  }],
  "evocation": [["growth-07","growth-08"],mira,async u=>{
    const {p,tap,up,nav,shot,loc,dialog,hero,hold,button,close,reload,dismiss}=u;
    const before=await hero();
    const both=async()=>{ await add(u,"Отражения"); await add(u,"Контрзаклинание"); };
    await up(); await shot("before","Воплощение 5 → 6. Лимит подготовки и изменение общих ячеек.");
    await tap("Далее"); await expect(dialog).toContainText("Выбрано 0 из 2");
    await tap(button("III",dialog));
    await shot("catalog","Счётчик, поиск и список для книги.");
    await search(p,"Молния");
    await hold(dialog.locator(".game-row-main").filter({hasText:"Молния"}).first());
    await shot("read","Удержание по Молнии показывает карточку.");
    await close(); await expect(dialog).toContainText("Выбрано 0 из 2");
    await search(p,"Щит"); await tap(button("Все",dialog));
    await expect(dialog).toContainText("Ничего не найдено");
    await shot("shield","Щит уже в книге.");
    await both(); await expect(dialog).toContainText("Выбрано 2 из 2");
    await shot("chosen","Две новые записи выбраны.");
    await tap("Убрать: Контрзаклинание");
    await expect(dialog).toContainText("Выбрано 1 из 2");
    await expect(button("К итогам",dialog)).toBeDisabled();
    await shot("one","Одной записи недостаточно.");
    await tap("Назад"); await tap("Отмена");
    expect(await hero()).toEqual(before);
    await shot("cancel","Мира 5, 14 записей и 4 заговора, 21/27 и прежние расходы.");
    await up(); await tap("Далее"); await both(); await tap("К итогам");
    await expect(dialog).toContainText("21/27 → 26/32");
    await shot("confirm","Итоги перед однократным сохранением.");
    await tap(dialog.locator('[data-feature="potent-cantrip"] .game-row-main'));
    await expect(dialog).toContainText("цель получает 4");
    await shot("feature","Мощный заговор, успешный спасбросок и промах.");
    await close();
    const done=button("Повысить уровень",dialog);
    const rect=await done.boundingBox();
    for(let i=0;i<2;i++) await p.touchscreen.tap(rect.x+rect.width/2,rect.y+rect.height/2);
    await shot("applied","Два нажатия подряд, одно повышение.");
    await reload();
    const fresh=await hero();
    expect(fresh.classes[0].level).toBe(6); expect(fresh.hp.current).toBe(26);
    expect(fresh.spells).toHaveLength(20);
    expect(fresh.spells.filter(s=>s.prepared)).toEqual(before.spells.filter(s=>s.prepared));
    expect(fresh.spells.filter(s=>["mirror-image","counterspell"].includes(s.id)).every(s=>!s.prepared)).toBe(true);
    expect(fresh.slotsUsed).toEqual(before.slotsUsed); expect(fresh.concentration).toBe("web");
    await dismiss(); await nav("Бой");
    await expect(loc("body")).not.toContainText("Контрзаклинание");
    await shot("combat","26/32, III 2/3, Паутина. Две записи в книге не добавились в подготовленные.");
  }],
  "paths": [["growth-15"],null,async ({p,tap,dialog,hero,state,shot,loc,close})=>{
    await tap(/Новый персонаж/); const initial=await state();
    for (const [name,level,choose] of [["Жрец",1,true],["Друид",1,false],["Друид",2,true],["Воин",2,false],["Воин",3,true]]) {
      await tap("Подробнее: "+name);
      await expect(dialog.locator(".timeline .lvl")).toHaveCount(20);
      if(level===1||name==="Воин"&&level===2) await shot("path-"+name,"Путь класса 1–20.");
      await close();
      await tap(name);
      for(let i=(await hero()).classes[0].level;i<level;i++) await tap("Больше");
      const before=await hero(); await tap("Словарь");
      if(name==="Жрец") await shot("glossary","Словарь во время выбора.");
      await close(); expect(await hero()).toEqual(before);
      await tap("Далее");
      await expect(loc(".wiz-step-title")).toHaveText(choose?"Специализация":"Раса");
      await shot(before.classes[0].classId+"-"+level,"Шаг "+(choose?"специализации":"расы")+" при старте на уровне "+level+".");
      await tap("Назад");
    }
    await tap(/открыть обычный редактор/); await tap("Отмена");
    expect((await state()).currentId).toBe(initial.currentId);
    expect(Object.keys((await state()).chars)).toEqual(Object.keys(initial.chars));
    await expect(loc(".wiz-step-title")).toBeVisible();
    await shot("draft","После отмены редактора остаётся прежний черновик.");
  }],
  "limit": [["growth-12"], fighter(20),async ({tap,button,dialog,shot})=>{
    await tap("Меню");
    await expect(button(/Повысить уровень/,dialog)).toHaveCount(0);
    await expect(button(/Редактировать/,dialog)).toBeVisible();
    await shot("limit","Предел 20. Редактор доступен, повышение отсутствует.");
  }],
  "secrets": [["growth-10"],choirs(5),async u=>{
    const {tap,p,loc,shot,hero,dialog,reload,up,button}=u;
    await up(); await tap("Далее");
    const filter=loc('.granted-spells input[type=search]').first();
    for (const name of ["Контрзаклинание","Огненный шар"]) {
      await filter.fill(name);
      await tap("Выбрать · "+name);
    }
    await shot("bonus","Тайны знаний · два заклинания помимо обычного списка.");
    await tap("Далее");
    await add(u,"Гипнотический узор");
    const replace=async()=>{await search(p,"Усыпление"); await tap("Убрать: Усыпление"); await add(u,"Тишина");};
    await replace();
    await shot("replaced","Добавлен Гипнотический узор. Усыпление → Тишина.");
    await search(p,"Порча");
    const second=button("Убрать: Порча");
    if (await second.isEnabled()) {
      await tap(second); await expect(dialog).toContainText("За уровень доступна одна замена");
    }
    await shot("blocked","Вторая замена недоступна.");
    await tap("Отменить замену"); await search(p,"Усыпление");
    await expect(button("Убрать: Усыпление")).toHaveCount(1);
    await search(p,"Гипнотический узор"); await expect(button("Убрать: Гипнотический узор")).toHaveCount(1);
    await shot("undo","Отмена вернула Усыпление, добавление сохранено.");
    await replace();
    await tap("К итогам");
    await shot("final","Итоги класса и отдельно выбранные тайны.");
    await tap("Назад"); await expect(button("Отменить замену")).toBeVisible(); await tap("К итогам");
    // The sheet ignores a second tap on the same spot for a moment after a window has closed.
    await p.waitForTimeout(300);
    await tap("Повысить уровень"); await reload();
    const after=await hero();
    expect(after.spells).toHaveLength(12);
    expect(after.spells.map(s=>s.id)).toEqual(expect.arrayContaining(["silence","hypnotic-pattern","bane"]));
    expect(after.spells.map(s=>s.id)).not.toContain("sleep");
    expect(Object.values(after.choices).flat()).toEqual(expect.arrayContaining(["fireball","counterspell"]));
    await shot("saved","9 известных + 3 заговора, две отдельные тайны сохранены.");
  }],
  "invocations": [["growth-11"],vows(1,false),async u=>{
    const {tap,p,dialog,close,shot,seed,hero,up,button}=u;
    const pick = name=>p.getByRole("checkbox",{name,exact:true});
    const blast = pick("Мучительный взрыв");
    await up(); await tap("Далее");
    const filter=dialog.locator("input[type=search]").first();
    await filter.fill("Мучительный взрыв");
    await expect(blast).toBeDisabled();
    await shot("unavailable","Нет Мистического заряда, воззвание недоступно.");
    await tap("Правила · Мучительный взрыв");
    await shot("read","Описание при недоступном выборе.");
    await close(); await expect(dialog).toContainText("0/2");
    await close();
    await seed(vows(1));
    await up(); await tap("Далее");
    await tap(blast); await tap(pick("Доспех теней"));
    await shot("selected","С Мистическим зарядом доступны оба воззвания.");
    await tap("Далее"); await add(u,"Доспех Агатиса");
    await tap("К итогам"); await tap("Повысить уровень");
    const before=await hero();
    expect(before.classes[0].level).toBe(2);
    await up(); await tap("Далее");
    await tap(pick("Доспех теней")); await tap(pick("Животная речь"));
    await expect(blast).toBeDisabled();
    await shot("once","Заменено одно прежнее воззвание, вторая замена недоступна.");
    await close(); expect(await hero()).toEqual(before);
  }],
  "inspiration": [["growth-19"],choirs(4),async u=>{
    const {tap,dialog,close,shot,hero,up,reload}=u;
    const before=await hero();
    const prepare=async()=>{
      await up(); await expect(dialog).toContainText("к6 → к8");
      await tap("Далее"); await add(u,"Невидимость"); await tap("К итогам");
      await expect(dialog).toContainText("Осталось 2/4");
    };
    await prepare();
    await shot("preview","к6 → к8. 2/4 и возврат после короткого отдыха.");
    await close(); expect(await hero()).toEqual(before);
    await shot("cancel","Отмена сохраняет к6 и расход двух костей.");
    await prepare(); await tap("Повысить уровень"); await reload();
    expect((await hero()).classes[0].level).toBe(5);
    expect((await hero()).used["bardic-inspiration"]).toBe(2);
    await u.nav("Бой"); await shot("saved","Бард 5, к8, две кости потрачены.");
  }],
  "pact": [["growth-19"],vows(2),async u=>{
    const {tap,p,dialog,close,shot,hero,up,reload}=u;
    const before=await hero();
    const prepare=async()=>{
      await up(); await expect(dialog).toContainText("I × 2 → II × 2");
      await tap("Далее"); await tap(p.getByRole("radio",{name:"Договор клинка"}));
      await tap("Далее"); await add(u,"Туманный шаг");
      await tap("К итогам"); await expect(dialog).toContainText("Доступно 1/2");
    };
    await prepare(); await shot("preview","Круг договора I → II, прежнее 1/2.");
    await close(); expect(await hero()).toEqual(before);
    await shot("cancel","Отмена оставляет договор I и не даёт дара.");
    await prepare(); await tap("Повысить уровень"); await reload();
    expect((await hero()).classes[0].level).toBe(3); expect((await hero()).pactUsed).toBe(1);
    await u.nav("Бой"); await shot("saved","Договор II 1/2, новое заклинание и дар клинка.");
  }],
  "mix": [["MX-18"],{...choirs(4),name:"Тея", classes:[career("bard",4,"lore"),career("warlock",1,"fiend")],
    hp:{...bard.hp,current:38},spells:[...choirs(4).spells,...vows(1).spells]},async u=>{
    const {tap,p,dialog,close,shot,hero,up,reload}=u;
    const before=await hero();
    await up(); await expect(dialog).toContainText("к6 → к8");
    await tap("Далее"); await add(u,"Невидимость"); await tap("К итогам");
    await expect(dialog).toContainText("Осталось 2/4"); await expect(dialog).toContainText("Ячейки III");
    await shot("bard","Ветка барда 5. Обычные ячейки III и к8.");
    await close(); expect(await hero()).toEqual(before);
    await up(); await p.getByLabel("Повысить уровень класса").selectOption("warlock");
    await expect(dialog).toContainText("I × 1 → I × 2");
    await expect(dialog).not.toContainText("к6 → к8");
    await shot("warlock","Ветка колдуна 2. Вторая ячейка договора I, прежние к6.");
    await tap("Далее");
    await tap(p.getByRole("checkbox",{name:"Мучительный взрыв"}));
    await tap(p.getByRole("checkbox",{name:"Доспех теней"})); await tap("Далее");
    await add(u,"Доспех Агатиса"); await tap("К итогам");
    await expect(dialog).not.toContainText("Ячейки III");
    await shot("final","Итог без новых ячеек III, с двумя воззваниями.");
    await tap("Повысить уровень"); await reload();
    const after=await hero();
    expect(after.classes.map(x=>x.level)).toEqual([4,2]);
    expect(after.spells.filter(s=>s.classId==="bard")).toEqual(before.spells.filter(s=>s.classId==="bard"));
    expect(after.choices["eldritch-invocations"]).toHaveLength(2);
    await u.nav("Бой"); await shot("saved","После перезапуска бард 4 / колдун 2.");
  }],
  "aasimar": [["growth-18"],fighter(2),async u=>{
    const {edit,p,tap,up,dialog,loc,shot,hero,seed,button,reload,nav}=u;
    await edit(); await p.getByLabel("Раса",{exact:true}).selectOption("aasimar-mpmm");
    await p.getByRole("combobox",{name:"Размер"}).selectOption("small");
    await tap("Три по +1");
    await shot("bonus","Маленький аасимар и три разные прибавки.");
    await tap("Готово"); await reload();
    const selected=await hero();
    expect(new Set(selected.raceBonusChoice).size).toBe(3);
    expect(selected.choices["aasimar-mpmm"]).toEqual(["small"]);
    await shot("sheet","Проверены три разные прибавки по +1.");
    await up(); await p.getByLabel("Подкласс",{exact:true}).selectOption("champion");
    await tap("Далее"); await expect(button("Далее",dialog)).toBeDisabled();
    await shot("required","Итог недоступен до выбора небесного откровения.");
    await tap(p.getByRole("radio",{name:/Сияющая душа/}));
    await tap("Далее"); await expect(dialog).toContainText("Сияющая душа");
    await shot("selected","В итогах одно откровение, применение не потрачено.");
    await tap("Повысить уровень"); await reload();
    const result=await hero();
    expect(result.choices["mpmm-celestial-revelation"]).toEqual(["mpmm-radiant-soul"]);
    expect(result.used["mpmm-celestial-revelation"]??0).toBe(0);
    await nav("Бой"); await tap(loc(".game-row-main").filter({hasText:"Сияющая душа"}).first());
    if(await dialog.count()) await tap(button(/Использовать|Принять|Применить/,dialog));
    expect((await hero()).turn.revelation.form).toBe("mpmm-radiant-soul");
    await shot("activated","После добровольного применения доступен полёт.");
    await edit();
    const active=p.getByRole("radio",{name:/Сияющая душа/});
    await expect(active).toBeDisabled(); await active.scrollIntoViewIfNeeded();
    await shot("locked","Активное откровение нельзя сменить.");
    await tap("Отмена");
    await seed({...fighter(2),raceId:"aasimar",name:"Заря"});
    await up(); await p.getByLabel("Подкласс",{exact:true}).selectOption("champion"); await tap("Далее");
    await expect(dialog).not.toContainText("откровение");
    await expect(dialog).toContainText("Сейчас → После");
    await shot("legacy","У прежней расы нового выбора нет.");
  }],
  "magic-tab": [["screen-03"],{...fighter(1),classes:[career("paladin",1)]},async u=>{
    const {tap,p,up,loc,nav,shot,hero,seed,edit}=u;
    const tabs=loc(".bottomnav button");
    const plain=["Лист","Бой","Вещи","Умения","Лор","Заметки"];
    const extended=[...plain]; extended.splice(2,0,"Магия");
    await expect(tabs).toHaveText(plain);
    await shot("six","Паладин 1 без иных источников, шесть вкладок.",await tabs.allInnerTexts());
    await up(); await tap("Далее");
    await tap(p.getByRole("radio",{name:"Оборона"})); await tap("Далее");
    await shot("preview","На 2-м открываются ячейки и подготовка.");
    await tap("Повысить уровень"); await expect(tabs).toHaveText(extended);
    await nav("Магия");
    await shot("seven","Магия доступна с пустой подготовкой.",await tabs.allInnerTexts());
    const fresh=await hero();
    expect(fresh.spells.length).toBe(0);
    await seed({...fresh,slotsUsed:[2,...Array(8).fill(0)]});
    await nav("Магия"); await expect(tabs).toHaveText(extended);
    await shot("empty","Все ячейки потрачены, вкладка осталась.");
    await seed({...fighter(1),raceId:"tiefling"});
    await nav("Магия"); await expect(tabs).toHaveText(extended);
    await expect(loc("body")).toContainText("Чудотворство");
    await shot("racial","Тифлинг-воин. Видна врождённая магия без класса заклинателя.");
    await edit(); await p.getByLabel("Раса",{exact:true}).selectOption("human");
    await tap("Готово"); await expect(tabs).toHaveText(plain);
    await expect(tabs.first()).toHaveAttribute("aria-current","page");
    await shot("return","После удаления последнего источника открывается Лист.");
  }],
  "acid": [["growth-09"],mira, async ({tap,state,shot,seed,dialog,nav,loc,faces,close,reload,p})=>{
    const wizard = level=>({...mira,classes:[career("wizard",level,"evocation")],
      hp:{...mira.hp,current:level===5?21:26},
      spells:[...mira.spells,...(level===5?[]:[{id:"mirror-image",classId:"wizard",prepared:false},{id:"counterspell",classId:"wizard",prepared:false}])]});
    const row = id => loc('.game-row-main:has([data-art="spell:'+id+'"])').first();
    for (const level of [5,6]) {
      const profile=wizard(level);
      await seed({...profile,spells:profile.spells.map(s=>s.id==="light"?{...s,id:"acid-splash"}:s)});
      await nav("Бой");
      await tap(row("acid-splash"));
      await faces(6,4,5);
      await tap("Наложить и бросить 2к6");
      await p.waitForTimeout(860);
      await expect(loc(".roll-verdict")).toContainText(level===5?"без эффекта":"4");
      expect((await state()).history[0].total).toBe(9);
      await shot("acid-"+level,"При провале 9. Успех даёт "+(level===5?0:4)+".");
      await tap(loc(".roll-info"));
      await shot("info-"+level,"Вложенная карточка заговора.");
      await close(); expect((await state()).history).toHaveLength(1);
      await shot("return-"+level,"Разбор сохранил грани 4 и 5.");
    }
    await seed(wizard(6)); await nav("Бой"); await tap(row("fire-bolt"));
    await faces(20,5); await tap("Наложить и бросить к20");
    await p.waitForTimeout(860); await shot("attack","Огненный снаряд требует попадания.");
    await tap("Промах");
    await reload(); await nav("Бой");
    expect((await state()).history).toHaveLength(1);
    await shot("miss","Промах не даёт броска урона даже после получения Мощного заговора.");
  }],
};
await runCases(cases);
