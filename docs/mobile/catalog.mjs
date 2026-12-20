// Проверяемые приложения спецификации. Используют только данные клона и чистые определения действий.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, resolve } from "node:path";
import assert from "node:assert/strict";
import { usesResourceId } from "@garizs/dnd-core/acts";
const dir = dirname(fileURLToPath(import.meta.url));
const load = name => readFileSync(resolve(dir, name), "utf8");
const catalog = type => JSON.parse(load("../../src/data/gen/" + type + ".json"));
const classes = catalog("classes"), subs = catalog("subclasses"), features = catalog("features");
const code = id => "`" + id + "`";
const clean = text => String(text).replaceAll("|", "∣").replaceAll(";", ",").replace(/\s+/g, " ").trim();
const table = (...cols) => "| " + cols.map(c => clean(c ?? "—")).join(" | ") + " |";
const heading = (...cols) => [table(...cols), table(...cols.map(() => "---"))];
const owner = new Map(), spells = new Map(catalog("spells").map(s => [s.id,s]));
const kind = new Map();
for (const [key, prefix, fallback] of [["features","","Умение"], ["traits","trait:","Раса"], ["feats","feat:","Черта"], ["backgrounds","background:","Предыстория"]]) {
  for (const v of catalog(key)) {
    const id = prefix + v.id;
    owner.set(id,v);
    kind.set(id, v.class || fallback);
  }
}
const className = k => classes.find(c => c.id === k)?.name ?? k;
const label = k => owner.get(k)?.name || k;
const profile = k => classes.some(c=>c.id === k) ? "[" + className(k) + "](classes/" + k + ".md)" : k;
const source = k => {
  const item = owner.get(k);
  const sub = subs.find(s=>s.id===item?.subclass);
  return [profile(kind.get(k) || "Общее"), sub?.name].filter(Boolean).join(" · ");
};
const dice = f => f ? f.dice_count + "к" + f.dice_value : "—";
const roman = ["—","I","II","III","IV","V","VI","VII","VIII","IX"];
const featuresOf = l => l.features.map(k => {
  assert(owner.has(k), "Нет умения " + k);
  return label(k);
}).join(", ") || "—";
const magic = (l,k) => {
  if (!l.spell) return "—";
  const s=l.spell, slots=s.slots.map((n,i)=>n ? roman[i+1]+"×"+n : "").filter(Boolean);
  return [s.cantrips ? "З "+s.cantrips : "", s.known != null ? "И "+s.known : "", k==="warlock"?"Договор":"", ...slots].filter(Boolean).join(" ") || "—";
};
const stats = (l,k) => {
  const c=l.cs;
  switch(k){
    case "barbarian": return "Ярость "+(c.rage_count>=9999?"∞":c.rage_count)+" · +"+c.rage_damage_bonus+" · крит +"+c.brutal_critical_dice+" кост.";
    case "bard": return "Вдохновение к"+c.bardic_inspiration_die+(c.song_of_rest_die?" · Песнь к"+c.song_of_rest_die:"");
    case "cleric": return "Канал "+c.channel_divinity_charges+(c.destroy_undead_cr?" · уничтожение ПО "+c.destroy_undead_cr:"");
    case "druid": return l.level<2 ? "—" : "Облик "+(l.level===20?"∞":"2")+" · ПО "+c.wild_shape_max_cr+(c.wild_shape_swim?" · плавание":"")+(c.wild_shape_fly?" · полёт":"");
    case "fighter": return "Атак "+(1+c.extra_attacks)+" · Всплеск "+c.action_surges+" · Упорный "+c.indomitable_uses;
    case "monk": return "Ци "+c.ki_points+" · "+dice(c.martial_arts)+" · +"+c.unarmored_movement+" фт";
    case "paladin": return "Руки "+5*l.level+" хитов"+(l.level>=3?" · Канал 1":"")+(c.aura_range?" · аура "+c.aura_range+" фт":"");
    case "ranger": return "Враги "+c.favored_enemies+" · местности "+c.favored_terrain;
    case "rogue": return "Скрытая "+dice(c.sneak_attack);
    case "sorcerer": return "Единицы "+c.sorcery_points+" · метамагия "+c.metamagic_known;
    case "warlock": return "Воззвания "+c.invocations_known+ [6,7,8,9].filter(n=>c["mystic_arcanum_level_"+n]).map(n=>" · арк. "+roman[n]).join("");
    case "wizard": return "Восстановление на "+c.arcane_recovery_levels+" ур.";
    case "artificer": return "Инфузии "+c.infusions_known+" · предметы "+c.infused_items;
    default: throw Error(k);
  }
};
function progression() {
  const text = ["# Развитие по уровням", "",
    "Сверять предварительный экран, подтверждённый лист и повторный вход. Это контрольные данные основной версии для героя **одного** класса. [Выбор и отмена](flows/growth.md) · [Мультикласс](multiclass.md) · [Ресурсы](resources.md).", "",
    "Слева уровень класса и бонус мастерства. З — число заговоров, И — известных заклинаний по основной таблице. I×4 означает четыре ячейки I. У колдуна это ячейки договора. Подготовку, дополнительные возможности расы, подкласса и отдельных источников применять отдельно. Прибавка к криту варвара дана в дополнительных костях оружия. Показатели следопыта относятся к базовому пути. Нули и прочерки нужны для сверки, пустые блоки в интерфейсе не выводятся.", "",
    "На каждой границе проверить предыдущее значение → предпросмотр → отмену → повторный выбор → подтверждение. До подтверждения прежние параметры доступны в игре. При сохранении меняются только перечисленные и зависящие от выбора значения. Не восполнять запас без основания, не оставлять прежнюю кость вторым самостоятельным действием. При открытии нового права пройти хотя бы один успешный и один недоступный сценарий из профиля. На 20 уровне не предлагать 21-й.", "",
    "Столбец умений воспроизводит выдачу каталога, включая источники выбора. Если каталог перечисляет взаимоисключающие опции, герой получает только выбранные. Строки подклассов описывают пороги каталога, дополнительные списки заклинаний и динамические изменения между ними проверяются в профиле.", "",
    classes.map(c=>"["+c.name+"](#"+c.id+")").join(" · "),""
  ];
  for(const c of classes) {
    assert.deepEqual(c.levels.map(l=>l.level),Array.from({length:20},(_,i)=>i+1),c.id);
    text.push('<a id="'+c.id+'"></a>',"", "## "+c.name,"", "Открыть профиль и критерии для подклассов — "+profile(c.id)+".","",
      ...heading("Ур.","БМ","Показатели","Магия","Умения уровня"));
    for(const l of c.levels) text.push(table(l.level,"+"+l.prof,stats(l,c.id),magic(l,c.id),featuresOf(l)));
    text.push("",...heading("Специализация","Уровень и появившиеся умения"));
    for(const sub of subs.filter(s=>s.class===c.id)) {
      const changes=sub.levels.filter(l=>l.features.length).map(l=>"**"+l.level+"** "+featuresOf(l)).join(" · ");
      text.push(table(sub.name+" "+code(sub.id),changes || "Проверить выбор в профиле"));
    }
    text.push("");
  }
  return text.join("\n");
}
const actionIndex=load("../../src/data/acts/index.ts");
const acts = new Map();
for (const [,symbol,mod] of actionIndex.matchAll(/import \{ (\w+) \} from "(\.\/[\w-]+)"/g)){
  const batch = (await import(new URL("../../src/data/acts/"+mod+".ts",import.meta.url)))[symbol];
  for (const [key,v] of Object.entries(batch)) {
    assert(!acts.has(key),key);
    acts.set(key,[v].flat());
  }
}
assert(acts.size>0);
export const definitions = acts;
const cards = [...acts].flatMap(([key,arr])=>arr.map((d,i)=>({key,i,d,variant:key+(i?"#"+i:"")})));
const expression = v => typeof v==="number"?String(v):String(v).replaceAll("mod.cha","ХАР").replaceAll("mod.wis","МДР").replaceAll("mod.con","ТЕЛ").replaceAll("mod.dex","ЛОВ").replaceAll("mod.int","ИНТ").replaceAll("mod.str","СИЛ").replaceAll("prof","БМ").replaceAll("clevel","ур. класса").replaceAll("level","ур. героя");
const die = d => !d?"":typeof d==="string"?d.replace("d","к"):Object.entries(d).map(([l,v])=>l+" ур. "+v.replace("d","к")).join(", ");
const base=[
  ["rage","barbarian","Ярость","по уровню, с 20 ∞","долгий"],
  ["bardic-inspiration","bard","Вдохновение барда","max(1, ХАР) · к6/8/10/12","долгий, с 5 также короткий"],
  ["channel-divinity","cleric","Божественный канал","1/2/3 с 2/6/18 ур.","короткий"],
  ["channel-divinity-paladin","paladin","Божественный канал","1 с 3 ур. Общий с жрецом, см. MX-03","короткий"],
  ["wild-shape","druid","Дикий облик","2 с 2 ур., с 20 ∞","короткий"],
  ["second-wind","fighter","Второе дыхание","1","короткий"],
  ["action-surge","fighter","Всплеск действий","1 с 2, 2 с 17, раз в ход","короткий"],
  ["indomitable","fighter","Упорный","1/2/3 с 9/13/17 ур.","долгий"],
  ["ki","monk","Ци","ур. монаха, начиная со 2","короткий с медитацией 30 мин"],
  ["divine-sense","paladin","Божественное чувство","1 + ХАР, при −1 доступно 0, см. paladin-25","долгий"],
  ["lay-on-hands","paladin","Наложение рук","5 × ур. паладина, хиты","долгий"],
  ["sorcery-points","sorcerer","Единицы чародейства","ур. чародея со 2","долгий"],
  ["arcane-recovery","wizard","Магическое восстановление","1 в день, сумма до округлённой вверх половины уровня, не выше V","применение в конце короткого отдыха"],
  ["breath-weapon","Раса","Оружие дыхания","1 у базового драконорождённого","короткий"],
  ["relentless-endurance","Раса","Непоколебимая стойкость","1 при падении до 0 без мгновенной смерти","долгий"],
  ["infernal-hellish-rebuke","Раса","Адское возмездие","1 с 3 ур. как II","долгий"],
  ["infernal-darkness","Раса","Тьма","1 с 5 ур.","долгий"],
  ["signature-spell:<id>","wizard","Фирменное заклинание","1 на каждое выбранное на 20 ур.","короткий"],
];
const corrections={
  "act:psi-warrior-bulwark-of-force":"долгий, вопреки short в карточке. Далее за кость",
  "act:psi-warrior-telekinetic-master":"долгий, вопреки short в карточке. Далее за кость",
  "monster-slayer-hunters-sense":"долгий, вопреки short в каталоге",
  "spell-storing-item":"до исчерпания или замены записи, отдых не заряжает",
  "war-magic-power-surge":"долгий → 1, короткий при нуле → 1",
  "abjuration-arcane-ward":"создание и подпитка по Ограждению, см. волшебника",
  "psi-warrior-psionic-dice":"долгий, одно особое восстановление между отдыхами",
  "soulknife-psionic-dice":"долгий, одно особое восстановление между отдыхами",
  "act:natural-recovery":"раз в день на коротком отдыхе",
  "act:divine-intervention":"после успеха 7 дней, иначе долгий",
};
const refresh = (id,reset)=>corrections[id] || ({short:"короткий",long:"долгий"})[reset] || reset;
function resources(){
  const used = new Map();
  for (const {variant,d} of cards){
    if(!d.cost?.res) continue;
    const list = used.get(d.cost.res) || [];
    list.push([variant,d.cost.n ?? 1]);
    used.set(d.cost.res,list);
  }
  const limited=[],magic=[],privateUses=[];
  for(const [key,v] of owner) {
    for(const e of v.effects??[]){
      if(e.k==="resource") limited.push({key,name:e.name,...e});
      if(e.k==="spells" && (e.uses??"longRest")==="longRest"){
        for(const s of e.spells) if(spells.get(s.spell)?.level>0) {
          const id=(key.startsWith("feat:")?key:v.id)+":"+s.spell;
          magic.push([id, key, s.level??1,s.spell]);
        }
      }
    }
  }
  for(const {key,i,d} of cards){
    if(!d.uses)continue;
    const id=usesResourceId(key,i);
    privateUses.push({id,key,name:d.name || label(key),...d.uses});
  }
  const pools = new Set([...base.map(b=>b[0]),...limited.map(e=>e.id),...privateUses.map(e=>e.id),...magic.map(a=>a[0])]);
  const missing = [...used.keys()].filter(k=>!pools.has(k));
  assert.deepEqual(missing,[],"Расход без источника "+missing);
  const use = id => {
    const list=used.get(id)??[];
    return list.length>4?list.length+" вариантов, см. [связи](#shared)":list.map(([v,n])=>code(v)+" ×"+n).join(", ")||"—";
  };
  const perTurn=cards.filter(a=>a.d.perTurn);
  const text=["# Запасы, цены и ограничения по ID","",
    "[Знаки и единицы](resources.md) · [Умения](flows/abilities.md) · [Отдых](flows/rest.md) · [Уровни](progression.md)","",
    "Это указатель для реализации. Технические ключи, коды возврата и формулы в таблицах не выводить игроку. Сначала найти владельца, затем его конкретный запас. Цена ссылается на остаток этого же источника. Нельзя завести отдельный счётчик на каждый тратящий приём или вычислить ресурс по русскому названию.","",
    "Короткий означает, что подходит и продолжительный отдых. В графе возврата показан базовый механизм каталога с явными исключениями. Условия профиля, эффекта и источника важнее кода reset. БМ — бонус мастерства персонажа, сокращения характеристик в формулах означают модификаторы. Условие в скобках добавляет единицу при выполнении. Уровень относится к классу владельца, если такой указан.","",
    "Изображение в строке действия берётся из [реестра умений](feature-icons.md). Значок **цены** задаёт [словарь](resources.md). Для собственного ограничения без специальной единицы уменьшенный рисунок владельца и число применений. В шапке запаса тот же знак, имя и остаток. Для отдельного права на магию — рисунок заклинания, источник и число применений. У ограничения по ходу — подпись момента и состояние, без выдуманных делений.","",
    "Прочерк в столбце расхода означает отсутствие явной ссылки cost.res в карточках. Проверить профиль, ручной учёт, собственные применения и особый переход. Число после # — индекс ненулевого варианта карточки в ACTS. Запись ×N обозначает цену одного применения. Ограничение в карточке и цена действуют совместно, если правило требует обоих.","",
    "## Базовые счётчики и особые права","",...heading("Ключ","Источник","Запас","Размер","Возврат","Расход в карточках")];
  for(const [id,k,n,m,r] of base) text.push(table(code(id),profile(k),n,m,r,use(id)));
  text.push("","Обычные ячейки и ячейки договора хранятся отдельно от этих счётчиков. Сумма уровней восстановления не является ячейкой. Арканум привязан к конкретному выбору и уровню. Вдохновение мастера, если оно есть у героя, не тратит кость барда. Заряды вещи учитываются по экземпляру. [Раздельная оплата и пересечения](multiclass.md).","");
  for(const [title,all] of [["Особые запасы",limited],["Личные применения приёма",privateUses]]){
    text.push("## "+title,"");
    for(const k of [...classes.map(c=>c.id),"Раса","Черта","Предыстория","Умение"]){
      const rows=all.filter(r=>kind.get(r.key)===k);
      if(!rows.length)continue;
      text.push("### "+className(k)+" · "+rows.length,"",...heading("Запас и ключ","Источник","Максимум и кость","Возврат и уточнения","Расход в карточках"));
      for(const r of rows)text.push(table(r.name+" "+code(r.id),source(r.key)+" "+code(r.key),[expression(r.max),die(r.die)].filter(Boolean).join(" · "),[refresh(r.id,r.reset),r.note].filter(Boolean).join(" · "),use(r.id)));
      text.push("");
    }
    for(const row of all) assert(kind.has(row.key),row.key);
  }
  text.push("## Встроенная магия с отдельным расходом","","Открывается при наличии источника и достижении порога. Для черты или расового свойства брать уровень героя, для классового источника — уровень класса. Указано минимальное условие самой записи магии. Источник тоже должен быть получен. У каждого указанного права одна бесплатная активация до продолжительного отдыха. Ячейка при этом остаётся целой. Ритуалы, заговоры и источники с платой ячейками сюда не входят.","",
    ...heading("Ключ","Источник","Ур. от","Заклинание"));
  for(const [id,key,level,spell] of magic)text.push(table(code(id),source(key)+" · "+label(key),level,spells.get(spell).name));
  text.push("","## Ограничения по ходу","","Сначала установить, чей это ход. Метка perTurn в данных сама по себе не определяет, допустимо ли событие на чужом ходу. До подтверждения связанного события отметка не расходуется. Цена ресурса, если есть, проверяется одновременно.","",...heading("Событие","Владелец","Предел","Условие в карточке"));
  for(const {d,key,variant} of perTurn)text.push(table((d.name||label(key))+" "+code(variant),source(key),d.perTurn,d.when||d.on||"Условие профиля"));
  text.push("","## Применения за ячейку","","Сначала выбрать допустимый источник и уровень. Указана нижняя граница записи, дополнительные ограничения и повышение эффекта описаны в профиле. Оплата исключает автоматическое второе списание в общем окне магии.","",...heading("Действие","Владелец","Минимум","Уточнение"));
  for(const {d,key,variant} of cards.filter(a=>a.d.cost?.slot))text.push(table((d.name||label(key))+" "+code(variant),source(key),roman[d.cost.slot],d.cost.label||d.when||"См. профиль"));
  text.push("",'<a id="shared"></a>',"","## Несколько потребителей одного запаса","","Для двух разных строк из одной группы оставить минимум на один платёж, применить первую, сразу проверить доступность второй и историю. Если остатка не хватает, отказ сохраняет всё, включая действие хода. Проверить обратный порядок.","",...heading("Запас","Варианты и стоимость"));
  for(const [id,list] of used)if(list.length>4)text.push(table(code(id),list.map(([v,n])=>code(v)+" ×"+n).join(", ")));
  return text.join("\n")+"\n";
}
export const documents = () => ({"resource-index.md":resources(),"progression.md":progression()});
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  for (const [file,body] of Object.entries(documents())) {
    if(process.argv.includes("--write"))writeFileSync(resolve(dir,file),body);
    else assert(load(file).replaceAll("\r\n","\n")===body,"Устарел "+file);
    console.log(file,body.split("\n").length,"строк");
  }
}
