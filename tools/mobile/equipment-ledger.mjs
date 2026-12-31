import { readFile, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { indexLibrary } from "./equipment-library.mjs";
import { data, dest, results, engine } from "./equipment-guide.mjs";
import lockedArt from "@garizs/dnd-ui/registry/bg3-lock.json" with { type: "json" };
import { packedName } from "@garizs/dnd-ui/drawings";

await results();
const read = async name => JSON.parse(await readFile(resolve(dest,name),"utf8"));
const files=await read("results.json");
const commands=await read("commands/result.json").catch(()=>null);
const formulas=await read("formulas.json").catch(()=>null);
const monk="Лев, монах Открытой ладони 5";
const fighter="Дан, воин Чемпион 5";
const rows={
  "gear-01":[monk,"Ввести «кинжал», открыть именной, убрать и вернуть в руку","Две строки разделены, запрос пережил смену группы. Атака исчезла и вернулась, обычный кинжал сохранил параметры."],
  "gear-02":[monk,"На основе dagger настроить 3d6 психического, в бою удержать и ударить","Сохранена основа 1к4, в руках героя 1к6 + 3 и 3к6. До броска диапазон 7–27. Грань 11 дала 17, четыре четвёрки дали 7 + 12 = 19. Промах без броска урона проверен в GEARART-01."],
  "gear-03":[monk,"Прервать, затем завершить настройку плаща, проверить вклад и снять","КД 16 → 16 → 17 → 16. Спасбросок ЛОВ +6 → +6 → +7 → +6. Настройка 0/3 → 0/3 → 1/3 → 1/3."],
  "gear-04":["Монах 5 и изобретатель 10","При трёх связях пробовать четвёртую и второе кольцо","У монаха 3/3 и отказ. У изобретателя 3/4, копия не принята. После короткого отдыха и перезапуска 4/4."],
  "gear-05":[fighter,"Надеть чешуйчатый доспех, взять посох двумя руками и щит","КД 16 → 18. Виден штраф Скрытности. При щите 1к8 → 1к6 и второй хват закрыт."],
  "gear-06":[fighter,"Меч +1, добавить 21к6, исправить, выбрать тип, обнулить бонусы, отменить повторную правку","Ввод 21к6 и пустой тип не прошли. После сохранения обе поправки 0, тип сохранён и копии нет."],
  "gear-07":["Воин 5","Зажечь меч, атаковать, бросить отдельный эффект, убрать и снова достать","Один бонус занят. Базовый урон 5 и 8 огнём от 2к6. Ручные 2к8 дали 9 отдельным броском, после снятия меч больше не пылает."],
  "gear-08":[monk,"Убавить дротики, отменить удаление последнего, увеличить вес посоха","Масса дротиков 2 → 1 → 0,25 фнт. Остался один. При 242,25 из 180 появилось предупреждение."],
  "gear-09":[monk+" · Прислужник","Взять короткий меч и набор путешественника, перезапустить, добавить ещё набор и распаковать","Выданы 10 дротиков, одежда, кошель и 15 зм. Повторной выдачи нет. У набора восемь позиций, 10 факелов, ещё один набор остался."],
  "gear-11":["Герой с 17/20 хитов","Дважды нажать подтверждение зелья. Перейти к следующему ходу и отменить второе","При результате 7 получены 3 хита, 20/20. Потрачено одно действие, одно зелье осталось."],
  "gear-12":["Волшебник 5","Выпустить снаряды уровня II из двух оставшихся зарядов. Проверить два исхода и рассвет","При к20 = 11 израсходовано 2 → 0, личные ячейки целы. Повтор закрыт до рассвета, затем +5. При к20 = 1 палочка уничтожена."],
  "gear-13":["Следопыт 5","Промахнуться, отменить физический бросок, попасть и снова нажать. Из пустого запаса открыть Вещи, отменить, закрыть и повторно добавить боеприпасы. Отдельно выбрать запас +1 и выстрелить после перезапуска","Стрелы 2 → 1 → 1 → 0. Отмена броска сохранила стрелу, попытку и запись в журнале. Выбор боеприпаса соответствует оружию. Возврат к нему после отмены, закрытия и пополнения. При добавлении 20 стрел монеты и ход сохранились, после выстрела и перезапуска осталось 19. Бонусная стрела дала 5–12 урона. После промаха осталось 3 обычные стрелы и 1 из 2 с бонусом."],
  "gear-15":["Плут 1","Отметить второй кинжал, атаковать первым и вторым, повторить за тот же бонус","До первой атаки бонусная не предложена. Затем к20 + 5 и 1к4 без бонуса урона. Повторное нажатие не даёт новой атаки."],
  "gear-16":[fighter,"Надеть амулет ×3 с +2 СИЛ и снять, перезапустить","При СИЛ 16 предел 240 → 270 → 240. Неизменная основа СИЛ 15 плюс 1 за человека."],
  "gear-17":[monk,"В каталоге нажать на имя и отменить, изменить и сохранить, затем нажать плюс","Запрос при отмене сохранён, новых предметов нет. Запись создала один изменённый кинжал, плюс добавил обычный."],
  "gear-19":["Следопыт 5","Три выстрела с одним промахом, минута поисков и перезапуск","20 → 17 → 18 стрел. Масса 1 → 0,85 → 0,9 фнт. Повторный поиск недоступен, 8 дротиков на месте."],
  "gear-20":[monk,"Распаковать один из двух наборов","Общий вес 118 фнт сохранился. Восемь отдельных позиций и один нераспакованный набор 59 фнт."],
  "gear-21":[monk,"Снять плащ, прервать прекращение связи, повторить и завершить","При КД 16 отмена оставляет 1/3. Завершение меняет на 0/3, после повторного надевания КД остаётся 16."],
  "gear-22":[monk,"Ввести 21к6 в третьей паре из пяти, исправить и удалить вторую","Поле в фокусе, ошибка у третьей пары. Шестая строка не предлагается. После исправления 20к6 сохранились четыре пары в том же порядке."],
  "REF-12":[monk,"Проверить оригиналы на экране, снять и надеть плащ","Четыре рисунка совпадают с образцом пиксельно. КД 17 → 16 → 17 и отдельное управление связью."],
  "UI-05":[monk,"Открыть предмет с длинным названием, ввести 21к6, исправить ошибку. Ввести заметку к Камню Йоун, проверить цену и выполнить действие.","При 360×800 и 100% видны подпись, ввод, ошибка, фокус и подтверждение без поперечной прокрутки. При заметке видны ручная цена действия и вся кнопка. Пять полей проверены при открытии клавиатуры и повторно.","Проверка в браузере. Из 800 пикселей высоты зарезервированы 60 и 48 под панели браузера и 302 под клавиатуру. Видимая высота 390 пикселей. Физическая клавиатура телефона не проверялась."],
};
const ledger=[];
for(const [id,[hero,step,result,scope]] of Object.entries(rows)){
  const file=files.find(f=>f.ids.includes(id));
  if (!file) continue;
  const log=await read(file.path);
  const dir=file.path.split("/")[0];
  const evidence=["equipment/"+file.path,...log.shots.map(s=>`equipment/${dir}/${s.file}`)];
  let verified=log.status==="passed";
  if(id==="UI-05"){
    const frames=["orbit","orbit-note","orbit-return","orbiting","orbit-reload"];
    evidence.push("equipment/commands/result.json","equipment/formulas.json","tools/mobile/equipment-commands.mjs",
      "tools/mobile/equipment-formulas.mjs",...frames.map(n=>"equipment/commands/"+n+".png"));
    verified=verified&&commands?.status==="passed"&&commands.batch===log.batch&&!!commands.keyboard?.price
      &&frames.every(n=>commands.shots.some(s=>s.file===n+".png"))
      &&formulas?.passed&&formulas.batch===log.batch&&formulas.results.length===5;
  }
  if(id==="gear-02") evidence.push("equipment/GEARART-01/result.json");
  const checks=["ui","action","rules"];
  const script=[7,11,12,13,15,19].includes(+id.split("-")[1])?"equipment-actions":"equipment";
  ledger.push({id,hero,steps:[step],status:verified?"подтверждено":"ошибка",
    result:verified?result:"Проверка остановилась. См. журнал.",scope,
    evidence,checks,script:"tools/mobile/"+script+".mjs",
    viewport:[...new Set(log.shots.map(s=>s.size.width+"×"+s.size.height))].join(", "),engine});
}
for (const id of ["gear-10","gear-14","gear-18"]) ledger.push({id,status:"неприменимо",hero:"—",steps:[],
  result:id==="gear-10"?"Пользователь исключил VTT. Конфликт ввода монет и изменения баланса мастером возможен только на столе.":
    "Пользователь исключил подключение к VTT и обмен с мастером. Эта строка целиком проверяет сетевой обмен.",checks:[],evidence:[]});
const coins=await read("gear-10/result.json").catch(()=>null);
if(coins) await writeFile(resolve(dest,"money-personal.json"),JSON.stringify({
  title:"Личные деньги и опыт",status:coins.status,batch:coins.batch,hero:monk,engine,
  result:coins.status==="passed"?"Золото 48 → 42, электрум ограничен миллиардом, опыт 8500. Остальные номиналы прежние.":"См. журнал.",
  evidence:["equipment/gear-10/result.json",...coins.shots.map(s=>"equipment/gear-10/"+s.file)],
  scope:"Только личный ввод. Сетевой конфликт gear-10 исключён.",
},null,2));
// Supplemental interaction checks are separate from acceptance IDs (in
// particular gear-10, which is a network scenario).
if(commands&&commands.batch===process.env.EQUIPMENT_BATCH){
  const shots=commands.shots.map(s=>"equipment/commands/"+s.file);
  const art=commands.art;
  if(commands.status==="passed"){
    assert.equal(art?.key,"item:portable-hole");
    assert.equal(art.file,data("mobile-art")[art.key].file);
    assert.equal(art.file,data("art-index")[art.key]);
    assert.notEqual(art.file,"Black_Hole_Icon.webp");
    assert.equal(art.hash,lockedArt[art.file]);
    assert.equal(art.path,"/assets/"+packedName(art.file,art.hash));
    assert.deepEqual(art.views.map(v=>v.phase),["inventory","card","dropped","picked-up"]);
    assert.ok(art.views.every(v=>v.src===art.path&&v.width>0&&v.height>0&&v.visible===true));
    assert.ok(commands.commands.some(c=>c.uid==="portable-hole"&&!c.command&&!c.checked&&!c.link));
  }
  const evidence=["equipment/commands/result.json","equipment/formulas.json",
    "tools/mobile/equipment-commands.mjs","tools/mobile/equipment-guide.mjs","src/rules/itemEquipment.test.ts",
    ...shots,...shots.map(path=>"geometry/samples/"+path+".json")];
  if(coins?.batch===commands.batch) evidence.push("equipment/money-personal.json","equipment/gear-10/result.json",
    ...coins.shots.flatMap(s=>["equipment/gear-10/"+s.file,"geometry/samples/equipment/gear-10/"+s.file+".json"]));
  await writeFile(resolve(dest,"commands.json"),JSON.stringify({
    title:commands.title,batch:commands.batch,status:commands.status,engine,
    checks:commands.commands,art,shots,evidence,keyboard:commands.keyboard,
  },null,2));
}
for(const id of ["artificer","ranger"]) {
  const other=await read(id+"-ledger.json").catch(()=>[]);
  ledger.push(...other);
}
await writeFile(resolve(dest,"ledger.json"),JSON.stringify(ledger,null,2));
console.log("Проверки в журнале",ledger.length);
await indexLibrary(dest,ledger,process.env.EQUIPMENT_BATCH,engine);
