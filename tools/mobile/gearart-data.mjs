import { smallest } from "./viewports.mjs";
import assert from "node:assert/strict";
import { expect } from "@playwright/test";
import { leo, mira } from "./profiles.mjs";
import { button, close, current, download, list, menu, run, setup, state, tab, upload } from "./gearart-run.mjs";


const title = (page, name) => button(page, new RegExp("^"+name+"(?:\\s|$)")).first();
const load = page => button(page,/Открыть файл/);
const backup = page => button(page,/Резервная копия всех героев/);
const dialog = page => page.getByRole("dialog").last();
const twentyFour = {...leo, hp:{...leo.hp, current:24}};

async function damage(page, n) {
  if (await button(page,"Скрыть").isVisible()) await button(page,"Скрыть").tap();
  await tab(page,"Бой");
  const amount = page.getByLabel(/Итог после защиты|Сколько хитов|Величина урона|Сумма хитов/).first();
  if (!await amount.isVisible()) await button(page,/^Хиты/).first().tap();
  await amount.fill(String(n));
  await button(page,/^Урон$|^Получить урон$/).first().tap();
}

await run({
  async "data-01"({page,capture,record}) {
    await setup(page,[leo,{...mira,created:false}],null);
    await capture("list");
    await title(page,"Мира").tap();
    const exit = button(page,"Выйти из мастера");
    await expect(exit).toBeVisible();
    await capture("draft");
    await exit.tap();
    await title(page,"Лев").tap();
    await expect(button(page, "Меню")).toBeVisible();
    assert.equal((await current(page)).id,leo.id);
    await capture("hero");
    await page.reload();
    assert.equal((await current(page)).id,leo.id);
    record("Мира → выйти из создания → Лев → перезагрузка",{hero:leo.name});
  },
  async "data-03"({page,capture,record}) {
    await page.setViewportSize(smallest);
    const hero={...leo,name:"Орион"};
    await setup(page,[hero],null);
    const old={v:1,...hero,name:"РћСЂРеРѕРЅ",player:"РћСГСЏ",story:{ideals:"РУРІРѕР±РѕРґР°"}};
    await upload(load(page),old,"старый.txt");
    const switcher=page.getByRole("checkbox",{name:/Восстановить кириллицу/});
    await expect(switcher).toBeChecked();
    await expect(dialog(page)).toContainText("Орион");
    await capture("recovered");
    await switcher.uncheck();
    await expect(dialog(page)).toContainText(old.name);
    await capture("raw");
    await button(dialog(page),"Отмена").tap();
    assert.equal(Object.keys((await state(page)).chars).length,1);
    await upload(load(page),old,"старый.txt");
    await button(dialog(page),"Добавить копией").tap();
    await page.reload();
    const chars=Object.values((await state(page)).chars);
    assert.equal(new Set(chars.map(c=>c.id)).size,2);
    assert.deepEqual(chars.map(c=>c.name).sort(),[hero.name,hero.name+" (копия)"]);
    assert.equal(chars.find(c=>c.id!==hero.id).story.ideals,"Свобода");
    await list(page); await capture("copies");
    record("Выключить исправление, отменить, загрузить тот же .txt и подтвердить",{counts:[1,1,2],names:chars.map(c=>c.name)});
  },
  async "data-04"({page,capture,record}) {
    await page.goto("/");
    const damaged={...mira,v:1,name:"Сломанный герой",inventory:7};
    const mixed={format:"dnd-sheet-backup",version:1,characters:[{...leo,v:1},damaged]};
    await upload(load(page),mixed);
    await capture("preview");
    await button(dialog(page),"Добавить героев").tap();
    await page.reload();
    await page.getByText(damaged.name,{exact:true}).tap();
    await capture("isolated");
    const source=await download(button(page,"Скачать исходник"));
    assert.deepEqual(source,damaged);
    const before=await state(page);
    assert.equal(before.quarantined.length,1);
    assert.equal(Object.keys(before.chars).length,1);
    await upload(load(page),damaged);
    await expect(page.getByRole("alert").filter({hasText:/Файл не открыт/})).toBeVisible();
    assert.deepEqual(await state(page),before);
    await capture("refused");
    record("Смешанный резерв, скачивание исходника, отдельный отказ",{heroes:1,quarantined:1,unchanged:true});
  },
  async "data-05"({page,record,capture}) {
    await setup(page,[twentyFour]);
    await tab(page,"Бой");
    await page.evaluate(()=>{
      for (const n of [65536,4096,128,1]) {
        const padding="x".repeat(n), key="quota-"+n;
        let s="";
        try { while(true) {s+=padding; localStorage.setItem(key,s)} } catch(e){ if(e.name!=="QuotaExceededError") throw e; }
      }
    });
    await damage(page,5);
    await expect(page.getByText(/не удалось сохранить|хранилищ.+заполнено/i).first()).toBeVisible();
    await capture("quota");
    assert.equal((await current(page)).hp.current,24);
    await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith("quota-")).forEach(k=>localStorage.removeItem(k)));
    await button(page,/Повторить/).first().tap();
    assert.equal((await current(page)).hp.current,19);
    await page.reload();await tab(page,"Бой");await capture("saved");
    assert.equal((await current(page)).hp.current,19);
    const other=await page.context().newPage();
    await other.addInitScript(()=>Object.defineProperty(window,"localStorage",{get(){throw new DOMException("Storage unavailable","SecurityError")}}));
    await other.goto(page.url());
    await expect(other.getByText(/запретил чтение сохранений/i).first()).toBeVisible();
    await expect(button(other,/Повторить/)).toHaveCount(0);
    await capture("read-denied",other);
    record("Урон 5, исчерпание квоты, освобождение и повтор, отказ в чтении",{savedHp:[24,24,19,19],readDeniedRetry:false});
  },
  async "data-06"({page,context,capture,record}) {
    await setup(page,[twentyFour]);
    const other=await context.newPage();
    await other.goto(page.url());
    await damage(other,2);
    assert.equal((await current(other)).hp.current,22);
    await capture("newer",other);
    await damage(page,5);
    await expect(page.getByText(/в другом окне/).first()).toBeVisible();
    await capture("blocked");
    const backup=await download(button(page,"Скачать резервную копию"));
    assert.equal(backup.characters[0].hp.current,19);
    assert.equal((await current(page)).hp.current,22);
    await page.reload();
    await tab(page,"Бой");
    await capture("reloaded");
    assert.equal((await current(page)).hp.current,22);
    record("Личные данные в двух окнах, отказ устаревшей записи, резерв и перезапуск",{
      hpStart:24,window2:22,window1Backup:19,stored:22,reloaded:22,
    });
  },
  async "data-13"({page,capture,record}) {
    await setup(page,[mira],null);
    const srd = new URL(page.url()).pathname.startsWith("/sheet/");
    // Synthetic private row with no global equivalent, never a change to the catalogue.
    const spell={id:"personal-test-light",name:"Тестовый свет",en:"Test Light",source:"phb",src:null,
      tr:true,level:0,school:"evocation",cast:"1 действие",range:"Касание",dur:"1 час",conc:false,ritual:false,
      comp:["В"],mat:null,desc:["Свет для проверки личного дополнения."],higher:null,
      classes:["wizard"],subclasses:[],attack:null,dmg:null,heal:null,save:null,aoe:null};
    const supplement={version:1,spells:{[spell.id]:spell},classes:{},subclasses:{},features:{},traits:{},feats:{},
      races:{},subraces:{},backgrounds:{},acts:{}};
    const other={...mira,v:1,id:"test-runa",name:"Руна",spells:[{id:spell.id,classId:"wizard",prepared:true}],supplement};
    await upload(load(page),other);await expect(page.getByText("Герой добавлен.")).toBeVisible();
    await page.reload();await tab(page,"Магия");
    assert.equal((await current(page)).id,other.id);
    await expect(page.getByText(spell.name,{exact:true}).first()).toBeVisible();
    await capture("private");await menu(page);
    // Решение владельца от 24 декабря, open.md «Лист за столом», Г5. Редактор доступен у обоих героев.
    const rename=async (hero,name)=>{
      const edit=button(dialog(page),/Редактировать/);
      await expect(edit).toBeVisible();await edit.tap();
      const field=page.getByLabel("Имя персонажа");
      await expect(field).toHaveValue(hero.name);await field.fill(name);
      await capture(hero.id+"-edit");
      await button(page,"Готово").first().tap();
      await expect(page.locator(".player-bar .title")).toContainText(name);
      await page.reload();await tab(page,"Магия");
      const saved=await current(page);
      assert.equal(saved.id,hero.id);assert.equal(saved.name,name);
      assert.deepEqual(saved.classes,hero.classes);
    };
    await rename(other,"Руна из Врат");
    await expect(page.getByText(spell.name,{exact:true}).first()).toBeVisible();
    await list(page);
    await title(page,mira.name).tap();await tab(page,"Магия");
    await expect(page.getByText(spell.name,{exact:true})).toHaveCount(0);
    assert.equal((await current(page)).id,mira.id);
    assert.equal((await current(page)).supplement,undefined);
    await capture("original");await menu(page);
    await rename(mira,"Мира из Врат");
    await expect(page.getByText(spell.name,{exact:true})).toHaveCount(0);
    const {chars}=await state(page);
    assert.equal(Object.keys(chars).length,2);
    assert.equal(chars[other.id].name,"Руна из Врат");
    assert.equal(chars[other.id].supplement.spells[spell.id].name,spell.name);
    assert.equal(chars[mira.id].supplement,undefined);
    if(srd){
      // Пакет стола обслуживается с /sheet/. Личная запись не должна попасть в общий каталог или кэш пакета.
      const cached=await page.evaluate(async id=>{
        const service=await Promise.race([navigator.serviceWorker.ready,
          new Promise((_,reject)=>setTimeout(()=>reject(new Error("Не установлена сборка стола")),120000))]);
        const paths=[],sources=[];
        for(const name of await caches.keys()){
          const cache=await caches.open(name);
          for(const request of await cache.keys()){
            const path=new URL(request.url).pathname;
            paths.push(path);
            if(path.endsWith(".js") || path.endsWith(".html"))sources.push(await (await cache.match(request)).text());
          }
        }
        return {scope:new URL(service.scope).pathname,entry:document.querySelector('script[type="module"][src]').getAttribute('src'),
          catalog:paths.filter(path=>path.startsWith("/sheet/assets/catalog-")),items:paths.length,
          sample:paths.some(path=>path.includes("tonight.html")||path.includes("/reference/")),
          personal:sources.some(text=>text.includes(id))};
      },spell.id);
      assert.equal(cached.scope,"/sheet/");
      assert.equal(cached.catalog.length,1);
      assert.equal(cached.sample,false);assert.equal(cached.personal,false);
      record("Каталог в кэше пакета стола",cached);
    }
    record("Импорт дополнения, редактирование и перезапуск обоих волшебников",{
      first:{personalSpell:true,editor:true},second:{personalSpell:false,editor:true},
    });
  },
  async "data-14"({page,capture,record}) {
    await setup(page,[leo],null);
    await button(page,/Оформление/).first().tap();await button(page,"Светлая").tap();
    await capture("light");
    const color=page.getByLabel("Свой цвет");
    await color.fill("#deab87");
    await expect(button(page,"Тёмная")).toHaveAttribute("aria-pressed","true");
    await capture("custom");await button(page,"Готово").tap();
    await title(page,leo.name).tap();
    const view=async step=>{
      await tab(page,"Бой");
      const actual=page.locator('[data-art="item:dagger"] img').first();
      await actual.waitFor();
      await capture(step);
      return actual.evaluate(el=>el.naturalWidth>0 && el.currentSrc);
    };
    const before=await view("custom-art");assert(before);
    await menu(page);await button(page,/Оформление/).first().tap();
    await button(page,"Классическая тёмная").tap();await button(page,"Готово").tap();
    await page.reload();assert.equal(await view("original-art"),before);
    assert.equal((await current(page)).hp.current,27);
    const other=await page.context().newPage();
    await other.addInitScript(()=>{
      const write=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v){if(k==="dnd-sheet-appearance") throw new DOMException("Storage unavailable","SecurityError");return write.call(this,k,v)};
    });
    await other.goto(page.url());await menu(other);await button(other,/Оформление/).first().tap();
    await button(other,"Светлая").tap();
    await expect(other.getByText(/до перезагрузки/)).toBeVisible();
    await capture("no-write",other);
    record("Светлая, собственный цвет, сброс и отказ записи",{artUnchanged:true,temporary:true});
  },
  async "data-15"({page,capture,record}) {
    await setup(page,[mira]);await menu(page);
    await button(page,/Создать копию/).tap();
    const copy=await current(page);
    assert.notEqual(copy.id,mira.id);
    assert.equal(copy.hp.current,mira.hp.current);
    assert.match(copy.name,/копия/);
    await menu(page);await button(page,/Удалить персонажа/).tap();
    await expect(dialog(page)).toContainText(copy.name);
    await capture("confirm");
    const cancel=button(dialog(page),"Отмена");
    if (await cancel.isVisible()) await cancel.tap(); else await close(page);
    assert.equal(Object.keys((await state(page)).chars).length,2);
    if (!await dialog(page).isVisible()) await menu(page);
    await button(page,/Удалить персонажа/).tap();await button(page,"Удалить").tap();
    await capture("single");
    await page.reload();
    assert.deepEqual(Object.keys((await state(page)).chars),[mira.id]);
    await title(page,mira.name).tap();
    assert.equal((await current(page)).hp.current,mira.hp.current);
    record("Создание копии Миры, отмена и удаление копии, открытие оригинала",{survivor:mira.name,hp:mira.hp.current});
  },
  async "data-16"({page,capture,record}) {
    const extras={
      startingGear:{uids:["psy"],gp:3},
      resourceHistory:[{at:10,label:"Оборона",changes:[{id:"ki",name:"Ци",from:4,to:3}]}],
      resourceEffects:{ally:{source:"Бард",die:8,expires:400}},
      companions:{wolf:{name:"Серый",hp:3,max:8,ac:12,phase:"done"}},
      vitals:{elapsed:4,events:[{at:4,label:"Ход",changes:["Касание"]}]},
      ready:{trigger:"Враг рядом",response:"Атака",attackId:"psy"},
    };
    await setup(page,[{...leo,...extras}]);await menu(page);
    const file=await download(button(page,/Сохранить в файл/)),own=file.character;
    const all=await download(backup(page));
    assert.equal(own.notes,leo.notes);assert.equal(all.characters[0].notes,leo.notes);
    assert.equal(own.inventory[0].notes,leo.inventory[0].notes);
    assert.equal(all.characters[0].inventory[0].notes,leo.inventory[0].notes);
    assert.deepEqual(own.inventory[0].stats.extraDamage,leo.inventory[0].stats.extraDamage);
    for (const [name,value] of Object.entries(extras)) {
      // A prepared answer belongs to the turn and stays where it is.
      if (name!=="ready") assert.deepEqual(own[name],value);
      assert.deepEqual(all.characters[0][name],value);
    }
    await close(page);await list(page);
    for (let i=0;i<2;i++) {
      await upload(load(page), "{");
      await expect(page.getByText(/Файл не открыт/).first()).toBeVisible();
      await capture("wrong-"+i);
    }
    await upload(load(page),{...leo,v:1,supplement:undefined,spells:[{id:"unknown-spell",classId:"monk",prepared:true}]});
    await expect(dialog(page)).toContainText(/нет части записей/);await capture("catalog");
    await button(dialog(page),"Отмена").tap();
    assert.equal(Object.keys((await state(page)).chars).length,1);
    await upload(load(page),file);
    await capture("preview");
    await button(dialog(page),"Добавить копией").tap();
    await page.reload();
    const copy=await current(page);
    assert.notEqual(copy.id,leo.id);
    assert.equal(copy.notes,leo.notes);
    assert.equal(copy.inventory[0].notes,leo.inventory[0].notes);
    assert.equal(copy.used.ki,leo.used.ki);
    for (const [name,value] of Object.entries(extras)) if (name!=="ready") assert.deepEqual(copy[name],value);
    await tab(page,"Бой");await capture("restored");
    record("Личный файл и резерв, неверный формат дважды, неполный каталог, повторная загрузка",{
      diary:{personal:true,backup:true},heroes:2,newId:true,kiUsed:copy.used.ki,fields:Object.keys(extras),
    });
  },
});
