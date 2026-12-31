import { resourcePrice } from "../rules/resourceView";
// UI examples use fixed values from the mobile acceptance runs. They never
// edit a hero. Cost, art, choice, focus and outcome components are the app's.
import classes from "../data/gen/classes.json";
import subclasses from "../data/gen/subclasses.json";
import features from "../data/gen/features.json";
import type { RollResult } from "../state/store";
import type { EffectPart, Price } from "@garizs/dnd-ui/model";
import { blankCharacter } from "../rules/character";
import { derive } from "../rules/derive";

export const sections = {
  path:"Ход героя", row:"Строки и выбор", effect:"Эффекты", source:"Запасы и цена",
  check:"Показатели", card:"Карточки", result:"Результаты", identity:"Классы",
} as const;
export type Section = keyof typeof sections;
export interface Example {id:string;section:Section;title:string;summary:string}
const stories:Example[]=[];
function group(section: Section, entries: readonly [string,string,string][]) {
  for (const [id,title,summary] of entries) stories.push({id,section,title,summary});
}
group("path",[
  ["blade","Кинжал Льва","В рюкзаке видна основа оружия. В атаке учтены Боевые искусства и Ловкость. Удерживайте строку для чтения, коснитесь атаки для броска."],
  ["cast","Заклинание Миры","Имя, рисунок, тип урона и область остаются при переходе из книги в подготовку и бой. Тратится только подтверждённая ячейка."],
  ["payment","Бард и колдун","Три способа оплатить одно заклинание II уровня. Выберите источник и проверьте остатки после лечения."],
  ["feature","Шквал ударов","До действия «Атака» можно прочитать причину. После действия одна ци даёт два удара."],
  ["equipment","Снаряжение и настройка","Коснитесь вещи, чтобы увидеть её команду. Галочка и связь работают раздельно. Сравните новый свиток и старую отметку у свитка I уровня."],
  ["illustrations","Рисунки вещей и обликов","Откройте рисунок, чтобы сверить его в строке и карточке. Поиск работает по всем 60 вещам и 21 облику друида."],
  ["offhand","Оружие второй руки","Сравните кинжал в вещах и во второй атаке. Закрепите его во второй руке, вернитесь в вещи и проверьте урон."],
]);
group("row",[
  ["benefits","Постоянные умения","Плитка открывает описание. Временное ограничение и незавершённый выбор отмечены отдельно."],
  ["learn","Изучение заклинания","Касание названия показывает заклинание. Кнопка справа отмечает выбор или снимает его."],
  ["select","Выбор и отмена","Соседняя кнопка справки читает описание. Выбор и удержание не мешают друг другу."],
  ["isolated","Отдельное управление","Отметка оружия в руке и завершение концентрации выполняются независимо от чтения."],
  ["denied","Нет права или не хватает запаса","Неизученное действие отсутствует. Изученное можно прочитать при нуле ресурса."],
  ["pending","Неизвестный предмет","Для личной вещи можно назначить основу. У неопознанной вещи без основы нет чужой иллюстрации."],
  ["search","Поиск по заметкам","Совпадения выделены в исходном тексте. Ссылка ведёт к той же вещи после переименования."],
  ["long","Длинное имя и пять добавок","Текст и урон переходят на следующие строки. Цена, управление и справка остаются доступны."],
  ["technique","Техника открытой ладони","Выбор не требует второй оплаты Шквала. Для каждого приёма есть своя справка."],
]);
group("effect",[
  ["geometry","Форма и расстояние","У сферы и круга отмечен радиус, у куба и квадрата сторона. Стрелка показывает измеряемый отрезок."],
  ["types","Тринадцать типов урона","У каждой части есть формула, кость, знак и текст. Цвет дополняет обозначение."],
  ["comparison","Один урон в четырёх источниках","Четыре отдельных примера попадания. Нажмите на строку, чтобы увидеть источник, результат и запись в истории. Слагаемые из разных примеров не складываются."],
  ["added","Обязательные и условные части","Скрытая атака получает тип оружия при попадании. До выбора цели она остаётся условной."],
  ["series","Несколько целей и несколько лучей","Число лучей отделено от формулы попадания. Урон по разным целям не складывается автоматически."],
  ["vital","Лечение и временные хиты","Одинаковая кость может восстанавливать хиты или давать временный запас. Это разные результаты."],
  ["ongoing","Действующие эффекты","Срок, цель и условие окончания доступны отдельно от кнопки завершения."],
  ["auras","Одновременные ауры","У каждой ауры свой знак. Сверьте радиусы двух состояний и причину остановки."],
]);
group("source",[
  ["economy","Действие, бонус и реакция","Три формы обозначают три независимые части хода. Потраченная часть сохраняет подпись."],
  ["ki","Ци и большие запасы","У монаха 20-го уровня четыре группы по пять. Одна и та же капля видна в запасе и в цене."],
  ["stocks","Пустой, полный и бесконечный запас","Малые запасы показаны делениями. Безлимитный ресурс обходится без фиктивного знаменателя."],
  ["pools","Лечение и ограждение","У большой шкалы рядом с полосой всегда видно точное число."],
  ["inspiration","Вдохновение и кость союзника","Размер кости принадлежит источнику. Полученная кость не меняет остаток дарителя."],
  ["slots","Обычные, созданные и Договор","На одном уровне видны разные контуры и подписи. У каждого источника свой остаток."],
  ["gifts","Особые источники волшебника","Мастерство и фирменное применение существуют независимо от обычных ячеек."],
  ["classes","Запасы разных классов","Канал, облик, ярость и единицы чародейства сохраняют собственные знаки."],
  ["prices","Одна цена и совместная оплата","Совместные затраты показаны вместе. Взаимоисключающие способы остаются отдельными кнопками."],
  ["reset","Предпросмотр восстановления","Короткий отдых восстанавливает Договор. Обычные ячейки и исчерпанный долгий запас не меняются."],
]);
group("check",[
  ["scores","Характеристики и модификаторы","Верхнее число используется для броска. Полное значение и разбор видны отдельно."],
  ["checks","Навыки и спасброски","Сравните отсутствие владения, половину, владение и компетентность. Касание бросает, значок открывает расчёт."],
  ["passive","Пассивные показатели","Раскрытие пассивного итога объясняет сумму без броска кости."],
  ["casters","Кто бросает к20","Цель сверяет спасбросок со сложностью. Заклинатель использует свой бонус атаки и соответствующий источник."],
]);
group("card",[
  ["read","Только чтение","У предмета видны обе части урона. Доступен возврат, без применения."],
  ["choose","Черновик и уровень","Смените уровень до подтверждения. Количество стрел и цена меняются вместе."],
  ["apply","Применение","Одна основная кнопка называет действие и формулу. Спасбросок цели не требует броска за неё."],
  ["blocked","Блокировка","Недоступность не скрывает подробности. Подтверждение невозможно, причина видна в тексте."],
  ["stale","Остаток изменился","При исчезновении выбранной ячейки новый способ оплаты требует явного выбора."],
  ["edit","Ввод физической суммы","При 1к6 + 3 и 3к6 допустим итог от 7 до 27. Попробуйте ввести 28, затем 19."],
  ["nested","Справка поверх результата","Откройте оглушение поверх попадания. Закройте только верхнее окно и проверьте выбранный приём."],
  ["confirm","Отмена и подтверждение","Закрытие оставляет прежнее состояние. После подтверждения доступен только следующий шаг."],
]);
group("result",[
  ["rolling","Бросок ещё идёт","До остановки костей итог скрыт, а следующий приём недоступен. Переключатель позволяет рассмотреть обе стадии."],
  ["hit","Попадание и промах","После 11 + 6 выберите исход. При промахе отдельного броска урона нет."],
  ["critical","Критическое попадание","Удваиваются кости обеих частей. Постоянный модификатор остаётся один."],
  ["fumble","Естественная единица","Промах не открывает урон и дополнительные приёмы попадания."],
  ["advantage","Преимущество и помеха","Обе грани сохраняются. Отброшенная кость не участвует в сумме."],
  ["mixed","Составной урон","Видны грани, +3 и итог 19. В подробностях сохраняется разделение 7 и 12."],
  ["area","Общий бросок по области","Восемь костей дают 32. При успешном спасброске цель получает 16."],
  ["manual","Физические кости","Введённый итог известен. Грани и доли урона игрок не вводил."],
  ["healing","Фактическое лечение","Кость, модификатор и итог той же формы сохраняются в истории."],
  ["temporary","Временные хиты","Источник и вид эффекта остаются у результата. Второй временный запас не прибавляется автоматически."],
  ["history","История после применения","Одинаковый итог лечения с разной оплатой. История читает источник, записанный в момент применения."],
]);
// The progression table owns its grants (a subclass can grant a class feature).
// The remaining entries are references and options, never automatic grants.
const byId = new Map(features.map(f=>[f.id,f]));
const awarded = new Set([...classes,...subclasses].flatMap(c=>c.levels.flatMap(l=>l.features)));
const extra = features.filter(f=>!awarded.has(f.id)).map(f=>{
  const parent=f.parent?byId.get(f.parent):features.find(p=>p.invocations?.includes(f.id) ||
    (p.choice?.kind==="feature" && p.choice.options?.some(id=>id===f.id)));
  return {...f,parentName:parent?.name};
});
function awards(entry:{id:string;name:string;levels:{level:number;features:string[]}[]}) {
  const variants=extra.filter(f=>(f.subclass??f.class)===entry.id);
  const levels=new Set([...entry.levels.filter(l=>l.features.length).map(l=>l.level), ...variants.map(f=>f.level)]);
  return {id:entry.id,name:entry.name,levels:[...levels].sort((a,b)=>a-b).map(level=>({
    level,features:entry.levels.find(l=>l.level===level)?.features.map(id=>byId.get(id)!)??[],
    variants:variants.filter(f=>f.level===level),
  }))};
}
export type Awards = ReturnType<typeof awards>;
export const family = classes.map(c=>({
  ...awards(c),children:subclasses.filter(s=>s.class === c.id).map(awards),
}));
for(const c of family) group("identity",[[c.id,c.name,"Откройте класс или подкласс и выберите уровень. Основная таблица, варианты выбора и дополнительные правила разделены. Изучение текста не выдаёт умение герою."]]);
export const examples=stories;

export const weapons:EffectPart[] = [{formula:"1к6 + 3",type:"piercing"},{formula:"3к6",type:"psychic"}];
export const item:EffectPart[] = [{formula:"1к4",type:"piercing"},weapons[1]];
export const fire:EffectPart[]=[{formula:"8к6",type:"fire"}];
function owner(classId:string,level:number) {
  const c=blankCharacter();
  c.classes=[{classId,level,subclassId:null,hpRolls:[]}];
  return {c,sheet:derive(c)};
}
export const monk=owner("monk",5);
export const elder=owner("monk",20);
export const sorcerer=owner("sorcerer",6);
export const point:Price=resourcePrice({id:"ki",...monk});
export const third:Price={kind:"slot",level:3,source:"ordinary"};
export const damageKinds = ["acid","bludgeoning","cold","fire","force","lightning","necrotic","piercing","poison","psychic","radiant","slashing","thunder"];
const attack = (face:number):RollResult => ({
  id:"hit-"+face,at:0,label:"Психический кинжал",art:"item:dagger",dice:"к20 · "+face,contextKind:"attack",face,
  faces:[{d:20,v:face}],parts:[{label:"к20",value:face},{label:"Ловкость",value:3},{label:"Бонус мастерства",value:3}],
  total:face+6,crit:face===20,fumble:face===1,subtitle:"На попадание",
});
export const rolls: Record<string,RollResult> = {
  hit:attack(11), critical:attack(20), fumble:attack(1),
  mixed:{id:"mixed",at:0,label:"Психический кинжал",art:"item:dagger",total:19,
    dice:"1к6 + 3 [4] · 3к6 [4, 4, 4]",faces:[4,4,4,4].map(v=>({d:6,v})),
    parts:[{label:"Колющий · 1к6 + 3",value:7},{label:"Психический · 3к6",value:12}],
    groups:[{label:"Колющий",type:"piercing",formula:"1к6 + 3",flat:3,total:7,count:1},
      {label:"Психический",type:"psychic",formula:"3к6",flat:0,total:12,count:3}]},
  area:{id:"area",at:0,label:"Огненный шар",art:"spell:fireball",subtitle:"Волшебник · III",total:32,
    dice:"8к6 · 4, 4, 4, 4, 4, 4, 4, 4",formula:"8к6",damageType:"fire",faces:Array.from({length:8},()=>({d:6,v:4})),
    parts:[{label:"8к6",value:32}],verdict:"ЛОВ · Сл 15 · При успехе 16"},
  manual:{id:"manual",at:0,label:"Психический кинжал",art:"item:dagger",total:19,parts:[],
    dice:"Физический бросок · 1к6 + 3 + 3к6",
    declared:[{formula:"1к6 + 3",type:"piercing",label:"Колющий"},{formula:"3к6",type:"psychic",label:"Психический"}]},
  healing:{id:"healing",at:0,label:"Лечащее слово",art:"spell:healing-word",total:9,subtitle:"Бард · II",
    dice:"2к4 · 2, 3",effectKind:"heal",formula:"2к4 + 4",faces:[{d:4,v:2},{d:4,v:3}],
    parts:[{label:"2к4",value:5},{label:"Харизма",value:4}]},
  temporary:{id:"temporary",at:0,label:"Неутомимый",art:"feature:deft-explorer-tireless",total:8,subtitle:"Следопыт",
    dice:"1к8 · 5",effectKind:"temp",formula:"1к8 + 3",faces:[{d:8,v:5}],parts:[{label:"1к8",value:5},{label:"Мудрость",value:3}]},
};
rolls.doubled={...rolls.mixed,id:"critical-damage",total:35,crit:true,dice:"2к6 + 3 [4, 4] · 6к6 [4, 4, 4, 4, 4, 4]",
  groups:[{...rolls.mixed.groups![0],formula:"2к6 + 3",total:11,count:2},{...rolls.mixed.groups![1],formula:"6к6",total:24,count:6}],
  faces:Array.from({length:8},()=>({d:6,v:4})),parts:[{label:"Колющий · 2к6 + 3",value:11},{label:"Психический · 6к6",value:24}]};
for(const higher of [true,false]) {
  const key=higher?"advantage":"disadvantage",face=higher?17:6;
  rolls[key]={...attack(face),id:key,subtitle:higher?"С преимуществом":"С помехой",
    faces:[{d:20,v:6,dropped:higher},{d:20,v:17,dropped:!higher}],dice:"к20 · 6, 17"};
}
