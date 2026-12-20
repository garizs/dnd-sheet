// Consolidate completed Playwright runs. Requires featureart.mjs, featureart-ui.mjs,
// featureart-scenes.mjs, featureart-pwa.mjs and the flows from equipment-art.mjs.
import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
const root = resolve("test-results/mobile");
const dest = resolve(root, "featureart");
const load = file => JSON.parse(readFileSync(resolve(root, file), "utf8"));
const expected = { passed: "подтверждено", blocked: "заблокировано", "missing-art": "заблокировано", failed: "ошибка" };
const seen = new Map();
function run(name) {
  if (seen.has(name)) return seen.get(name);
  const gear = name.startsWith("GEARART-");
  const dir = (gear ? "equipment/" : "featureart/") + name + "/";
  const journal = dir + (gear ? "result.json" : "observations.json");
  const data = load(journal);
  assert(Object.hasOwn(expected, data.status), journal);
  if (gear && process.env.MOBILE_BATCH) assert.equal(data.batch, process.env.MOBILE_BATCH, journal);
  if (!gear && checks.entry) assert.equal(data.entry, checks.entry, journal);
  const evidence = [journal, ...(data.observations || data.shots).map(shot => dir + shot.file)];
  if (data.video) evidence.push(dir + data.video);
  const result = { ...data, evidence };
  seen.set(name, result);
  return result;
}

const ledger = [];
const monk = "Лев, монах Открытой ладони 5";
function entry(id, names, hero, steps, result, extra = {}) {
  const records = names.map(run);
  const status = records.map(record => expected[record.status]);
  const evidence = [...new Set([...records.flatMap(r => r.evidence), ...(extra.evidence || [])])];
  for (const file of evidence) assert(existsSync(resolve(root, file)), "Пропал файл " + file);
  const failed = records.find(r => r.status === "failed");
  const script = id.startsWith("FIG-") ? "featureart-scenes" : names[0].startsWith("GEAR") ? "equipment-art" : "featureart-ui";
  ledger.push({
    batch: process.env.MOBILE_BATCH, entry: checks.entry,
    id, status: failed ? "ошибка" : status.includes("заблокировано") ? "заблокировано" : "подтверждено",
    hero, steps, result: failed ? "Не завершили проверку " + failed.name : result,
    checks: failed ? [] : ["ui", "action", "rules"], script: "tools/mobile/" + script + ".mjs",
    viewport: "430×932", engine: "Chromium", ...extra, evidence,
  });
}

const offline = load("featureart/offline/availability.json");
const checks = load("featureart/checks.json");
if (checks.entry) assert.equal(offline.entry, checks.entry);
if (process.env.MOBILE_BUILD) {
  const html = readFileSync(resolve(process.env.MOBILE_BUILD, "index.html"), "utf8");
  assert(checks.entry && html.includes('src="' + checks.entry + '"'));
}
assert.equal(offline.status, "passed");
assert.equal(offline.serviceWorkerResponses, checks.delivery.verifiedCachePaths);
assert.equal(Object.keys(offline.rows).length, 477);
const screenshots = Object.values(offline.rows).map(row => {
  assert(row.shot && row.hash42 === offline.downloads[row.src].hash42, row.key);
  return "featureart/offline/" + row.shot;
});
entry("ART-02", ["dagger", "magic"], monk + ". Мира, волшебник Воплощения 5", [
  "Вещи → кинжал → Бой → удержание и возврат. Бросок к20, грань 11, попадание, урон и перезапуск.",
  "Огненный шар и Огненный снаряд в бою → книга → подготовка → наложить Шар → перезапуск → III.",
  "Дополнительно открыть без сети выбор заклинаний у девяти классов в PWA. Сверить видимые строки по ID и пикселям, отдельно декодировать все пути рисунков через service worker.",
], "В семи контекстах кинжала совпали пиксели Dagger_Icon.png, в частности при результате 17. У Шара шесть совпадений Fireball_Icon.webp, у Снаряда отдельный Fire_Bolt_Icon.webp. После траты последней ячейки III круга рисунок Шара сохранился приглушённым. Без сети совпали все 477 рисунков заклинаний в 42 px.",
{ scripts: ["tools/mobile/featureart-ui.mjs", "tools/mobile/featureart-pwa.mjs", "tools/mobile/featureart.mjs"],
  evidence: ["featureart/offline/availability.json", "featureart/images.json", "featureart/control-40.png", "featureart/pairs.png", "featureart/symbols.png", "featureart/badges.png", ...screenshots] });

entry("FIG-01", ["deflect"], monk, [
  "Вне хода ввести 8 урона. Снизить до нуля и подтвердить поимку.",
  "Удержать возврат снаряда, прочесть, закрыть и отказаться. Перезапустить и повторить попытку.",
], "У реакции и возврата разные изображения с индексами 0 и 1. После справки вернулся тот же результат 0. После перезапуска повторная реакция недоступна, осталось 3 из 5 ци.");
entry("FIG-02", ["palm"], monk, [
  "После Атаки провести Шквал. Выбрать поочерёдно каждую из трёх техник и прочесть её описание.",
  "Подтвердить попадание. Перезапустить и выполнить второй удар с гранью 1.",
], "Сбить с ног, оттолкнуть и лишить реакций показывают три разных рисунка 0–2. В каждый момент выбран один. На первой атаке итог 17, запрет реакций отражён в результате. При естественной единице техника недоступна. Остаток ци 3 → 2 → 2, одна запись расхода.");
entry("FIG-03", ["chain"], "Рей, колдун Исчадия 3 с Договором цепи", [
  "Умения → фильтр Пассивные, Бонусные, Реакции. В каждой группе открыть свой вариант и вернуться.",
  "Перезапустить и проверить приказ и реакцию в бою.",
], "Сл фамильяра 14, приказ и сопротивление имеют разные рисунки и сохраняют индексы 0, 1 и 2. Выбор фильтра и справки не занимает ход и не расходует запас.");
entry("FIG-04", ["brass-dev", "red-dev", "brass-offline", "red-offline"], "Латунь и Пламя, два драконорождённых монаха 5", [
  "В бою открыть правило дыхания и вернуться. Применить дыхание, открыть умения. Перезапустить и повторить без заряда.",
  "Повторить на обоих героях после установки стандартной PWA и отключения сети. Проверить ответ service worker при каждом повторном открытии.",
], "У латунного героя огненная линия 5 × 30 фт, у красного конус 15 фт. У каждого во всех контекстах собственное изображение. После применения остаток 1/1 → 0/1 → 0/1 в бою, умениях и после перезапуска. Второго броска нет.");

entry("GEARART-01", ["GEARART-01"], monk, [
  "Сравнить оба кинжала в вещах. Переименовать психический в «Шёпот снов». В бою бросить атаку и подтвердить промах.",
], "Один рисунок Dagger_Icon.png во всех контекстах. Второй кинжал сохранил имя, магическое свойство без добавочного +1. Бросок 11 + 6 = 17.");
entry("GEARART-02", ["GEARART-02"], monk, [
  "В каталоге открыть Оружие +1. Выбрать кинжал, отменить. Повторить, добавить и перезапустить.",
], "Меч изменился на кинжал в черновике. Отмена сохранила пустой рюкзак. После добавления один предмет weapon-1 на основе dagger с рисунком кинжала.");
entry("GEARART-03", ["GEARART-03"], monk, [
  "Сравнить четыре зелья и два кольца в вещах. Открыть зелье и кольцо при каждой ширине.",
], "Четыре разных флакона, формулы от 2к4 + 2 до 10к4 + 20, знак действия и количества ×2–×5 видны. У колец различаются огонь и холод.", { viewport: "320×932, 430×932" });
entry("GEARART-04", ["GEARART-04", "cloak"], monk, [
  "Снять и надеть настроенный плащ, открыть расчёт и перезапустить. После заполнения кэша установленной сборки повторно открыть без сети.",
], "Один рисунок плаща в обычном запуске и сборке. КД 17 → 16 → 17. Без сети в расчёте КД один вклад +1, КД 17.",
{ scripts: ["tools/mobile/equipment-art.mjs", "tools/mobile/featureart-ui.mjs"] });
entry("GEARART-05", ["GEARART-05"], monk, [
  "Открыть самодельный «Кинжал» без основы, абак и переносную дыру. Перезапустить и пересчитать вещи.",
], "Три записи сохранены. Имя самодельной вещи не привело к чужой картинке. У абака нет источника, для переносной дыры отклонён вихрь без ткани. Оба официальных изображения остаются открыты.");

const inventory = run("catalog");
const gear = Object.values(inventory.rows ?? {});
const shared = Object.values(inventory.shared ?? {});
const pending = gear.filter(x => x.status === "pending");
const rejected = gear.filter(x => x.status === "rejected");
const candidates = gear.filter(x => x.file);
const disputed = shared.filter(x => x.needsReview);
const recheck = existsSync(resolve(dest, "recheck/views.json")) ? load("featureart/recheck/views.json") : null;
const related = recheck ? ["views.json", recheck.flyingSnake.image, recheck.flyingSnake.details]
  .map(path => "featureart/recheck/" + path) : [];
if (inventory.rows) review();
entry("GEARART-06", ["catalog"], monk, [
  "Открыть снаряжение и все редкости магических вещей. Прокрутить весь каталог. Сопоставить ID, подпись эффекта, источник и декодированные пиксели в 42 px.",
  "Сопоставить каждую группу общих рисунков. Открыть увеличенный кинжал и перезапустить.",
], "В каталоге " + gear.length + " конкретных вещей, исключена 21 группа. Для " + candidates.length
  + " вещей пиксели совпали с выбранным источником, включая Broken_Cane_Faded.png у кнута. Без источника остались "
  + pending.length + " вещей. Ещё для " + rejected.length + " вещей рисунки отклонены. "
  + (disputed.length ? "Требуют проверки " + disputed.length + " повторов." : "Проверены все " + shared.length + " повторов рисунков."),
{ scripts: ["tools/mobile/featureart-ui.mjs", "tools/mobile/featureart.mjs", "tools/mobile/featureart-ledger.mjs"],
  evidence: ["featureart/review.md", "featureart/checks.json", "featureart/rejected.png", "featureart/replacements.png", "featureart/trials.png", "featureart/motif.png", "featureart/shapes.png", ...related] });

function review() {
  function trial(key) {
    const { number, file, reason } = checks.failedMatches[key];
    return "[" + number + "](trials.png) | [" + file + "](https://bg3.wiki/wiki/File:" + encodeURIComponent(file) + ") | " + reason;
  }
  const forms = Object.entries(checks.shapes).filter(([key]) => key.startsWith("beast:"));
  const openForms = forms.filter(([, b]) => !b.file);
  assert.equal(Object.keys(checks.failedMatches).length, pending.length + rejected.length + openForms.length);
  const whip = inventory.rows.whip;
  assert.equal(whip.previous, "Thorn_Whip_Icon.webp");
  assert.equal(whip.file, "Broken_Cane_Faded.png");
  assert.equal(whip.hash42, offline.downloads[whip.src].hash42);
  const lines = [
    "# Сверка BG3 для личного листа",
    "",
    ...(checks.entry ? [
      "Проверена сборка " + (process.env.MOBILE_BATCH ? process.env.MOBILE_BATCH + ", " : "") + "`" + checks.entry +
        "`. Каждый сценарий ART-02, FIG и GEARART-06 сверяет точку входа. Набор рисунков совпал со сборкой побайтно.",
      "",
    ] : []),
    "В [каталоге](catalog/observations.json) записаны все реальные строки, видимый текст, имя изображения, контроль пикселей и снимок каждой строки. " +
    "Сводные листы при 42 px показывают рисунки отдельно. Для сопоставления с приложением используйте ссылки на отдельные экраны.",
    "",
    "## Автономный запуск",
    "",
    "В [обычной мобильной сборке](offline/availability.json) проверены девять списков заклинаний. Для всех 477 заклинаний совпали название, ID, путь, размер 42 × 42 px и пиксели в окне выбора. Примеры из списков [волшебника](offline/" +
      offline.rows.fireball.shot + "), [жреца](offline/" + offline.rows["healing-word"].shot + ") и [колдуна](offline/" + offline.rows["eldritch-blast"].shot + ").",
    "",
    "При отключённой сети service worker вернул полный набор рисунков (" + offline.serviceWorkerResponses + " файл). Сверены регистр путей в кэше и сборке, тип содержимого и [пиксели декодированных изображений](images.json). " +
      "Для знаков и остальных объектов это проверка доступности файлов. Само по себе наличие изображения в кэше не подтверждает, что оно выбрано верно на каждом экране.",
    "",
    "[Знаки цены и эффекта](symbols.png) · [Классы и подклассы](badges.png) · [13 пар умений без подписей](pairs.png). Порядок пар и имена файлов хранятся в [checks.json](checks.json) в поле controlPairs.",
    "",
    "Из " + checks.delivery.sources + " исходных файлов без перекодирования сохранены " + checks.delivery.originals +
      ", включая весь комплект эталонов (" + checks.references.length + " файл). У двух пар исходников одинаковое содержимое при разных именах.",
    "",
    ...checks.duplicates.map(files => "- " + files.join(" и ")),
    "",
    ...(checks.small.length ? ["Меньше 42 px в исходнике — " + checks.small.join(", ") + ". Размер и пиксели исходника приведены в [реестре изображений](images.json).", ""] : []),
    "| Тип ключа | Рисунок декодирован | Нет рисунка |",
    "|---|---:|---:|",
    ...Object.entries(offline.byCategory).map(([key, r]) => "| " + key + " | " + r.decoded + " | " + r.unmapped + " |"),
    "",
    "Количество ключей включает варианты и общие записи групп. Ниже предметы подсчитаны только по строкам, доступным игроку.",
    "",
    "На [снимке при 40 px без названий](control-40.png) строки 1–7 повторяют порядок проверок из icons.md, строка 8 повторяет два огненных заклинания без цвета, строки 9–21 содержат пары из feature-icons.md. Порядок файлов записан в поле control40.",
    "",
    "На строке 8 и без цвета различаются спираль Шара и направленный Снаряд. На строке 6 у кинжала широкое лезвие, у посоха утолщение на конце, у дротика узкий наконечник. Ближе всего по силуэту пара следопыта в строке 20. У Залпа видны отдельные наконечники стрел, у Вихревой атаки сплошная дуга. Сравнение выполнено по снимку, это не исследование узнаваемости среди игроков.",
    "",
    "## Что изменилось после повторной сверки",
    "",
    "Для [обычного кнута](catalog/" + whip.screenshot + ") выбран аналог BG3 " + whip.file +
      ". При 42 px слева видна обмотанная рукоять, справа тонкая дуга. Под названием видны кость 1к4 и рубящий тип урона. " +
      "Исходный " + whip.previous + " изображает шипастый круг. Оба варианта можно [сравнить рядом](replacements.png). " +
      "Контрольные суммы пикселей в каталоге и автономном кэше совпали.",
    "",
    "## Без источника или с отклонённым изображением",
    "",
    "Из " + gear.length + " доступных для выбора предметов у " + candidates.length + " загружен рисунок из реестра или подобранный аналог BG3. У " + pending.length + " записей нет источника, ещё " + rejected.length + " кандидата из реестра отклонены. " +
      "В этих строках нет изображения. Цифры ссылаются на [контрольный лист](trials.png). В нём показаны только примеры, объясняющие отказ. Иногда это ближайший по теме файл без сходства с нужным предметом.",
    "",
    "| ID и экран | Название | Состояние | № | Проверенный файл BG3 | Ограничение |",
    "|---|---|---|---|---|---|",
  ];
  for (const row of [...pending, ...rejected]) {
    lines.push("| [" + row.id + "](catalog/" + row.screenshot + ") | " + row.title + " | " +
      (row.status === "pending" ? "Нет источника" : "Отклонено") + " | " + trial("item:" + row.id) + " |");
  }
  lines.push("", "Дополнительно исключены из выбора все объединяющие записи. Среди них не имеют иллюстрации группы " +
    Object.keys(checks.itemReview).filter(k => checks.itemReview[k].groupOnly && !checks.itemReview[k].file).join(", ") + ".",
    "", "## Одна иллюстрация у нескольких предметов", "",
    "| Файл | ID и снимки | Решение | Общая основа или расхождение |", "|---|---|---|---|");
  for (const [file, row] of Object.entries(inventory.shared)) {
    const links = row.ids.map(id => "[" + id + "](catalog/" + inventory.rows[id].screenshot + ")");
    lines.push("| " + file + " | " + links.join(", ") + " | " + (row.needsReview ? "Уточнить" : "Общая основа") + " | " + row.reason + " |");
  }
  lines.push("", "## Пересмотренные кандидаты", "", "[Отклонённые рисунки](rejected.png) · [Замены до и после](replacements.png) · [Все мотивы](motif.png)", "",
    "| ID | Статус | Исходный вариант | Файл в приложении | Основание |", "|---|---|---|---|---|");
  for (const [key, b] of Object.entries(checks.itemReview)) {
    if (!b.review && !b.previousStatus) continue;
    lines.push("| " + key + " | " + b.status + " | " + (b.previousStatus ? b.previous || "—" : b.file) + " | " +
      (b.status === "rejected" ? "—" : b.file) + " | " + (b.review || b.motif || b.reason) + " |");
  }
  const quipper = checks.shapes["beast:quipper"];
  lines.push("", "## Дикий облик", "", "На [листе форм и действий](shapes.png) представлены " + forms.length + " форм и 25 действий. " +
    "Из 22 пересмотренных форм найден аналог для beast:quipper. Файл " + quipper.file + ". " + quipper.motif +
    " Для " + openForms.length + " форм пока нет подходящего рисунка. Все решения записаны по ID в поле shapes файла [checks.json](checks.json).", "",
    "| ID | № | Проверенный файл BG3 | Ограничение |", "|---|---|---|---|");
  for (const [key] of openForms) lines.push("| " + key + " | " + trial(key) + " |");
  const reconsidered = [
    ["beast:flying-snake", "Black_Fist_Enforcers_Icon.webp", "На эмблеме Жентарима изображён [крылатый змей](https://bg3.wiki/wiki/Parchment_%28Serpent%29). При 42 px выделяются крылья и нижнее остриё, голова и тело теряются. Сама [способность](https://bg3.wiki/wiki/Black_Fist_Enforcers) призывает наёмников."],
    ["beast:elephant", "Portrait_Valeria.png", "Видны хобот, шляпа, трубка и крылья холлифанта. По ним узнаётся конкретный персонаж."],
    ["beast:giant-centipede", "Anomalous_Coral_Faded.png", "Силуэт сегментирован, по сторонам торчат шипы. У коралла отсутствуют лапки и голова многоножки."],
    ["beast:giant-fire-beetle", "Scarab_of_Protection_Faded.png", "На подвеске различим скарабей. Цепочка и медальон определяют предмет, нет светящихся желёз жука."],
    ["beast:vulture", "Portrait_Hook_Horror_(creature).png", "Присутствует загнутый клюв, но заметны усики и панцирь крюкастого ужаса. Нет характерной шеи грифа."],
    ["item:case-map-or-scroll", "Book_Parchment_F_Unfaded.png", "Видна бумага, свёрнутая на стержне с черепами по торцам. Нет крышки футляра."],
    ["item:deck-of-many-things", "Book_Pile_B_Item_Icon.png", "Стопка книг с корешками. У единственной [игральной карты](https://bg3.wiki/wiki/File:Book_Note_U_Item_Icon.png) нет остальных карт колоды."],
    ["item:chain-10-feet", "Restrained_Condition_Icon.webp", "Звенья скреплены с манжетой на ноге. В листе этот рисунок уже используется для состояния condition:restrained."],
    ["item:dimensional-shackles", "Unshackling_Strike_Icon.webp", "Две части разорванной скобы со звёздами показывают снятие оков. Не различить пару целых манжет."],
    ["item:wind-fan", "Item_TOOL_GTY_Control_Panel_B_Faded.png", "Металлический пульт расходится вверх как перья. У основания две ножки, ручки веера нет."],
    ["item:sailing-ship", "Sticker_Banner_Baldurs_Gate.webp", "В 42 px различимо вертикальное полотнище. Узнать корпус корабля с парусами внутри его герба невозможно."],
  ].filter(([id]) => checks.failedMatches[id]);
  if (reconsidered.length) {
    lines.push("", "## Дополнительная проверка спорных рисунков", "",
      "Поиск охватил названия 27 931 файла [BG3 Wiki](https://bg3.wiki/wiki/Special:ListFiles) и 4 362 перенаправления в пространстве файлов. " +
      "Отдельно проверены описания предметов и названия игровых действий. При повторном просмотре сравнивались размеры 42 и 90 px. " +
      "Ниже перечислены дополнительные отклонённые варианты. Решение касается только указанного ID.",
      ...(recheck ? ["",
        "В [перечне повторной проверки](recheck/views.json) зафиксировано " + recheck.instances +
        " просмотров изображений. Уникальных файлов — " + recheck.unique + ". Эмблема Жентарима встретилась в двух группах. " +
        "[Снимок с исходными цветами](recheck/inspection.png) и [метаданные BG3 Wiki](recheck/source.json) сохранены для сравнения.",
      ] : []),
      "", "| ID | Проверенный файл | Причина отказа |", "|---|---|---|");
    for (const [id, file, reason] of reconsidered) {
      lines.push("| " + id + " | [" + file + "](https://bg3.wiki/wiki/File:" + encodeURIComponent(file).replaceAll("(", "%28").replaceAll(")", "%29") + ") | " + reason + " |");
    }
  }
  writeFileSync(resolve(dest, "review.md"), lines.join("\n") + "\n");
}

writeFileSync(resolve(dest, "ledger.json"), JSON.stringify(ledger, null, 2) + "\n");
for (const row of ledger) console.log(row.id, row.status);
