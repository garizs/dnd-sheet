// Consolidate completed phone runs. Requires featureart, featureart-ui,
// featureart-scenes, featureart-pwa, featureart-extra and equipment-art.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { phones, smallest, referencePhone } from "./viewports.mjs";
const label = ({width,height}) => width + "×" + height;
const profiles = phones.map(label).join(", ");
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
  if (process.env.MOBILE_BATCH) assert.equal(data.batch, process.env.MOBILE_BATCH, journal);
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
    viewport: label(referencePhone), engine: "Chromium", ...extra, evidence,
  });
}

const offline = load("featureart/offline/availability.json");
const checks = load("featureart/checks.json");
if (checks.entry) assert.equal(offline.entry, checks.entry);
assert.equal(checks.batch, process.env.MOBILE_BATCH);
assert.equal(offline.batch, checks.batch);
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
], "Четыре разных флакона, формулы от 2к4 + 2 до 10к4 + 20, знак действия и количества ×2–×5 видны. У колец различаются огонь и холод.", { viewport: profiles });
entry("GEARART-04", ["GEARART-04", "cloak"], monk, [
  "Снять и надеть настроенный плащ, открыть расчёт и перезапустить. После заполнения кэша установленной сборки повторно открыть без сети.",
], "Один рисунок плаща в обычном запуске и сборке. КД 17 → 16 → 17. Без сети в расчёте КД один вклад +1, КД 17.",
{ scripts: ["tools/mobile/equipment-art.mjs", "tools/mobile/featureart-ui.mjs"] });
const history = load("featureart/history/matches.json");
const evidenceChecks = run("GEARART-05").art;
assert.deepEqual(evidenceChecks.custom, { uid:"free", matched:false });
for (const key of ["item:abacus","item:portable-hole"]) {
  const target = checks.filledMatches[key];
  const approved = evidenceChecks.approved[key];
  const control = evidenceChecks.controls[key];
  assert.deepEqual([approved.file, approved.kind, approved.source, approved.hash, approved.expected],
    [target.file, target.status, target.source, target.hash, target.sha256], key);
  assert.equal(control.accepted, false);
  assert.equal(control.previous, target.previousStatus);
  assert.equal(control.candidate, target.previous);
  assert.equal(control.expected, target.sha256);
  for (const bad of [control.list, control.card]) {
    assert.equal(bad.path, "/" + target.path);
    if (key === "item:abacus") {
      assert.equal(bad.status, 404);
      assert.equal(bad.visible, false);
    } else {
      assert.equal(bad.status, 200);
      assert.equal(bad.pixels, false);
      assert.notEqual(bad.sha256, target.sha256);
      assert.equal(bad.sha256, history.images[control.candidate].hash);
    }
  }
  for (const shown of [approved.list, approved.card, approved.reopened]) {
    assert.equal(shown.path, "/" + target.path);
    assert.equal(shown.status, 200);
    assert.equal(shown.sha256, target.sha256);
    assert(shown.visible && shown.pixels && shown.nonblank, key);
  }
}

const commands = run("commands");
const profilesNames = phones.map(v => "phone-" + v.width);
const portraits = profilesNames.map(run);
assert.equal(commands.observations.length, 14);
for (const [i, record] of portraits.entries()) {
  assert.deepEqual(record.viewport, phones[i]);
  assert.equal(record.scale, 100);
  assert.equal(record.observations.length, 14);
  assert.equal(Object.keys(record.shapes).length, 6);
  const compact = record.viewport.width === smallest.width;
  for (const [id, {list, card, sizes}] of Object.entries(record.shapes)) {
    assert.equal(list.source, record.shapes[id.replace("dark", "light")].list.source);
    assert.equal(list.source, portraits[0].shapes[id].list.source);
    assert.equal(card.source, list.source);
    assert.equal(sizes.scale, 16);
    assert.equal(sizes.overlap, false);
    assert.deepEqual(sizes.bodyX, compact ? ["11px","11px"] : ["17px","17px"]);
    for (const field of ["width","height","imageWidth","imageHeight"]) {
      assert.equal(list[field], 40);
      assert.equal(card[field], compact ? 64 : 72);
    }
  }
}
const commandProof = hole => commands.evidence.filter(path => path.endsWith(".json") || path.endsWith("/portable-hole.png") === hole);
assert.equal(commands.observations.find(r => r.tag === "portable-hole").hash42, checks.filledMatches["item:portable-hole"].hash42);
entry("GEARART-05", ["GEARART-05"], monk, [
  "Открыть личный «Кинжал» без основы. Для абака смоделировать ответ 404, для переносной дыры вернуть отклонённый рисунок по правильному адресу.",
  "Убрать подмены, проверить оба изображения в списке, в карточке и после перезапуска. Отдельно проверить команды переносной дыры.",
], "Имя личной вещи сохранилось без присвоения изображения кинжала. Проверка отклонила отсутствие файла и чужое изображение с ответом HTTP 200. В обычном запуске у абака и переносной дыры разные утверждённые изображения. Пиксели и SHA-256 совпали в списке, в карточках и после перезапуска. У переносной дыры нет команды «Надеть». Сохранены три записи.",
{ scripts: ["tools/mobile/equipment-art.mjs", "tools/mobile/featureart-extra.mjs"], evidence:commandProof(true) });

const inventory = run("catalog");
const gear = Object.values(inventory.rows);
const shared = Object.values(inventory.shared);
const offlineProof = Object.keys(offline.filled).sort();
assert.deepEqual(checks.failedMatches, {});
assert.deepEqual(Object.keys(checks.filledMatches).sort(), Object.keys(history.matches).sort());
assert.deepEqual(offlineProof, Object.keys(history.matches).sort());
assert.equal(offlineProof.length, 81);
assert.equal(gear.length, 578);
assert.equal(inventory.excluded.length, 21);
assert.deepEqual(inventory.gaps, []);
assert(shared.every(group => !group.needsReview));
for (const row of gear) {
  assert(row.file && row.screenshot && row.source, row.id);
  assert.equal(row.hash42, offline.downloads[row.src].hash42, row.id);
  assert.equal(row.sha256, offline.downloads[row.src].sha256, row.id);
}
for (const key of offlineProof) {
  const proof = checks.filledMatches[key];
  const row = key.startsWith("item:") ? inventory.rows[key.slice(5)] : checks.shapes[key];
  assert.deepEqual([row.file, row.status, row.source], [proof.file, proof.status, proof.source], key);
  assert.equal(row.origin, "mobile-art.json", key);
  assert.equal(offline.filled[key].sha256, proof.sha256, key);
  for (const size of [40, 42, 44, 90]) assert.match(proof["hash" + size], /^[0-9a-f]{64}$/, key);
}
const recheck = existsSync(resolve(dest, "recheck/views.json")) ? load("featureart/recheck/views.json") : null;
const related = recheck ? ["views.json", recheck.flyingSnake.image, recheck.flyingSnake.details]
  .map(path => "featureart/recheck/" + path) : [];
const archived = [checks.history, ...Object.keys(history.views).map(id => id + ".png")].map(file => "featureart/" + file);
entry("GEARART-06", ["catalog", ...profilesNames], monk, [
  "Открыть снаряжение и все редкости магических вещей. Прокрутить весь каталог. Сверить ID, подписи, источник и пиксели в 42 px.",
  "Проверить каждый общий рисунок. Открыть увеличенный кинжал и перезапустить. Сверить новые привязки предметов и обликов с автономной сборкой.",
  "Прочитать команды обычной свечи, свечи мольбы, 10 свитков и настроенного камня Йоун. Закрыть карточки и проверить сохранность героя.",
  "Открыть свечу, свиток заклинания 2-го уровня и камень Йоун в двух темах на всех семи портретных профилях при 100%.",
], "Проверены все 578 доступных предметов, исключена 21 группа. Для 60 добавленных предметов и 21 облика подтверждены источник, масштаб, содержимое и автономная загрузка. Проверены группы повторов (" + shared.length + "). У свечей и свитков нет команды «Надеть». Цена обычной свечи 1 мм. У свечи мольбы доступна настройка, у камня действие «Выпустить на орбиту». В двух темах при 100% проверены семь размеров экрана. Рисунок занимает 40 × 40 в строке и 64 × 64 в заголовке при ширине 360, 72 × 72 на остальных телефонах. Заголовок и кнопка закрытия не пересекаются.",
{ viewport:profiles,
  scripts:["featureart-ui", "featureart", "featureart-pwa", "featureart-extra", "featureart-ledger"].map(n => "tools/mobile/" + n + ".mjs"),
  evidence:["featureart/checks.json", "featureart/filled.png", "featureart/replacements.png", "featureart/motif.png", "featureart/shapes.png",
    ...archived, ...related, ...commandProof(false)] });
ledger.at(-1).evidence.push("featureart/review.md");

function review(geo, sha) {
  const forms = Object.entries(checks.shapes).filter(([key]) => key.startsWith("beast:"));
  assert.equal(forms.length, 89);
  assert.equal(Object.keys(checks.shapes).length, 114);
  assert(forms.every(([, b]) => b.file));
  const whip = inventory.rows.whip;
  assert.equal(whip.previous, "Thorn_Whip_Icon.webp");
  assert.equal(whip.file, "Broken_Cane_Faded.png");
  assert.equal(whip.hash42, offline.downloads[whip.src].hash42);
  const lines = [
    "# Сверка изображений личного листа",
    "",
    ...(checks.entry ? [
      "Проверена сборка " + (process.env.MOBILE_BATCH ? process.env.MOBILE_BATCH + ", " : "") + "`" + checks.entry +
        "`. Каждый сценарий ART-02, FIG и GEARART-06 сверяет точку входа. Набор рисунков совпал со сборкой побайтно.",
      "",
    ] : []),
    "В [каталоге](catalog/observations.json) записаны все реальные строки, видимый текст, имя изображения, контроль пикселей и снимок каждой строки. " +
    "Сводные листы при 42 px показывают рисунки отдельно. Для сопоставления с приложением используйте ссылки на отдельные экраны.",
    "",
    "## Проверка файлов и кадров",
    "",
    "Сервер передал файлы сборки без изменений. [Проверены суммы SHA-256](rc-sha256.json) для " + sha.matched + " файлов, включая стили `" + sha.css + "` и весь набор рисунков.",
    "",
    "В [журнале замеров](geometry.json) зафиксировано " + geo.frames + " снимков. Число замеров элементов управления составило " + geo.controls.toLocaleString("ru-RU") + ". Один элемент может присутствовать на нескольких снимках. Минимальная зона касания составила " + geo.minWidth + " × " + geo.minHeight + " CSS-пикселя. Переполнения и обрезанные подписи при автоматической проверке не выявлены. У каждого кадра проверена сумма SHA-256.",
    "",
    "## Портретные экраны при 100%",
    "",
    "На семи профилях телефона проверены свеча, свиток заклинания 2-го уровня и камень Йоун. В светлой и тёмной темах подтверждены размеры, отсутствие перекрытий и совпадение рисунков в рюкзаке и заголовке карточки. Отдельно проверены цена и доступность кнопки выпуска камня.",
    "",
    "| Профиль | Рюкзак | Карточка | Светлая тема | Тёмная тема | Команда |",
    "|---|---|---|---|---|---|",
    ...phones.map(p => {
      const dir = "phone-" + p.width + "/";
      const size = p.width === smallest.width ? "64 × 64" : "72 × 72";
      return "| [" + label(p) + "](" + dir + "observations.json) | 40 × 40 | " + size +
        " | [Свиток](" + dir + "light-spell-scroll-2nd-header.png) | [Свеча](" + dir + "dark-candle-header.png)" +
        " | [Выпустить на орбиту](" + dir + "light-ioun-stone-of-protection-button.png) |";
    }),
    "",
    "## Ручная сверка изображений и подписей",
    "",
    "- У [возврата снаряда](deflect/returned.png) оранжевый рисунок отличается от голубой руки в заголовке. Рядом с возвратом видны расход одной единицы ци и дальность.",
    "- У [трёх техник Открытой ладони](palm/select-2.png) видны отдельные рисунки и названия. Золотая рамка выделяет «Лишить реакций».",
    "- [Приказ фамильяру](chain/row-1.png) расположен в группе бонусных действий. Рядом видны название и действие фамильяра.",
    "- После отключения сети [линия](brass-offline/denied.png) и [конус](red-offline/damage.png) различаются изображениями и описанием области. У линии видна причина блокировки, у конуса — результат броска.",
    "- В [снаряжении](catalog/" + inventory.rows["rope-hempen-50-feet"].screenshot + ") видны подписи пеньковой и шёлковой верёвок. Полная сверка предметов приведена в каталоге.",
    "",
    "## Проверенные команды предметов",
    "" ,
    "В [отдельном проходе по 14 карточкам](commands/observations.json) проверены кнопки, цена и сохранность состояния героя после закрытия.",
    "",
    "- У [переносной дыры](commands/portable-hole.png) нет команды «Надеть». В заголовке показан согласованный аналог BG3.",
    "- Для [обычной свечи](commands/candle.png) указана цена 1 мм. У [свечи мольбы](commands/candle-of-invocation.png) доступна настройка. У обеих свечей нет команды «Надеть».",
    "- Проверены 10 видов свитков от заговора до 9-го уровня. У них нет команды «Надеть». [Свиток заклинания 2-го уровня](commands/spell-scroll-2nd.png).",
    "- У настроенного предмета [«Камень Йоун (защита)»](commands/ioun-stone-of-protection.png) кнопка «Выпустить на орбиту» показывает одну цену «Действие · Вручную».",
    "",
    "## Автономный запуск",
    "",
    "В [обычной мобильной сборке](offline/availability.json) проверены девять списков заклинаний. Для всех 477 заклинаний совпали название, ID, путь, размер 42 × 42 px и пиксели в окне выбора. Примеры из списков [волшебника](offline/" +
      offline.rows.fireball.shot + "), [жреца](offline/" + offline.rows["healing-word"].shot + ") и [колдуна](offline/" + offline.rows["eldritch-blast"].shot + ").",
    "",
    "При отключённой сети service worker вернул полный набор рисунков (" + offline.serviceWorkerResponses + " шт.). Сверены регистр путей в кэше и сборке, суммы SHA-256 ответов, тип содержимого и [пиксели декодированных изображений](images.json). " +
      "Для знаков и остальных объектов это проверка доступности файлов. Само по себе наличие изображения в кэше не подтверждает, что оно выбрано верно на каждом экране.",
    "",
    "[Знаки цены и эффекта](symbols.png) · [Классы и подклассы](badges.png) · [13 пар умений без подписей](pairs.png). Порядок пар и имена файлов хранятся в [checks.json](checks.json) в поле controlPairs.",
    "",
    "Из " + checks.delivery.sources + " исходных файлов без перекодирования сохранены " + checks.delivery.originals +
      ", включая весь комплект эталонов (" + checks.references.length + " шт.). У двух пар исходников одинаковое содержимое при разных именах.",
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
      "Исходный " + whip.previous + " изображает шипастый круг. Оба варианта можно [сравнить рядом](history/replacements.png). " +
      "Контрольные суммы пикселей в каталоге и автономном кэше совпали.",
    "",
    "## Предметы и облики, получившие изображения",
    "",
    "Все " + gear.length + " предметов в каталоге имеют проверенные изображения. [На отдельном листе](filled.png) собраны 60 предметов и 21 облик, для которых исходный каталог не давал подходящего рисунка.",
    "",
    "В этой группе " + checks.delivery.kinds.analogue + " привязок к смысловым аналогам BG3, один внешний файл и " +
      checks.delivery.kinds.generated + " созданных рисунков. За каждым ID закреплён конкретный файл. В [реестре](checks.json) поле filledMatches содержит происхождение, контрольные суммы исходного и поставляемого файлов, контрольные суммы пикселей при 40, 42, 44 и 90 px и список повторов.",
    "",
    "Внешний рисунок телеги — [Medieval Cart](https://remos.itch.io/medieval-cart-isometric-top-down), Remos. Указание автора по лицензии [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) — Bleed's Game Art - patreon.com/bleed. При подготовке удалены прозрачные поля, миниатюра сохранена в WebP.",
    "",
    "## Текущее решение по каждому ID",
    "",
    "| № | ID и экран | Файл | Происхождение | Основание | Другие ID с тем же рисунком |",
    "|---:|---|---|---|---|---|",
  ];
  for (const [key, proof] of Object.entries(checks.filledMatches)) {
    const link = key.startsWith("item:") ? "catalog/" + inventory.rows[key.slice(5)].screenshot : "shapes.png";
    const origin = proof.status === "generated" ? "Создан для листа" : proof.status === "external"
      ? "[Remos](" + proof.url + ")" : "[Аналог BG3](" + proof.source + ")";
    lines.push("| " + history.matches[key].number + " | [" + key + "](" + link + ") | " + proof.file +
      " | " + origin + " | " + proof.motif.replaceAll("|", "\\|") + " | " + (proof.alsoUsedBy.join(", ") || "—") + " |");
  }
  lines.push("", "В меню отсутствует 21 служебная группа. Два заголовка без рисунка — item:carpet-of-flying и item:figurine-of-wondrous-power. Для каждого варианта внутри обеих групп изображение проверено в каталоге.",
    "", "## Одна иллюстрация у нескольких предметов", "",
    "| Файл | ID и снимки | Решение | Общая основа или расхождение |", "|---|---|---|---|");
  for (const [file, row] of Object.entries(inventory.shared)) {
    const links = row.ids.map(id => "[" + id + "](catalog/" + inventory.rows[id].screenshot + ")");
    lines.push("| " + file + " | " + links.join(", ") + " | " + (row.needsReview ? "Уточнить" : "Общая основа") + " | " + row.reason + " |");
  }
  lines.push("", "## Проверенные замены", "", "[Рисунки в листе](replacements.png) · [Сравнение прежних вариантов](history/replacements.png) · [Все мотивы](motif.png)", "",
    "| ID | Статус | Исходный вариант | Файл в приложении | Основание |", "|---|---|---|---|---|");
  for (const [key, b] of Object.entries(checks.itemReview)) {
    if (checks.filledMatches[key] || (!b.review && !b.previousStatus)) continue;
    lines.push("| " + key + " | " + b.status + " | " + (b.previousStatus ? b.previous || "—" : b.file) + " | " +
      (b.status === "rejected" ? "—" : b.file) + " | " + (b.review || b.motif || b.reason) + " |");
  }
  const quipper = checks.shapes["beast:quipper"];
  lines.push("", "## Дикий облик", "", "На [листе форм и действий](shapes.png) представлены " + forms.length + " форм и 25 действий. " +
    "У всех 89 форм проверено наличие файла, включая beast:quipper. Файл " + quipper.file + ". " + quipper.motif +
    " Привязки форм и их действий собраны в поле shapes файла [checks.json](checks.json).",
    "", "## Архив исходной проверки", "",
    "Для сравнения сохранены [81 исходная отрицательная проба](history/trials.png) и [причины прежних отказов](history/matches.json). Нумерация совпадает с таблицей выше. Эти пробы не участвуют в подсчёте подтверждённых файлов.",
    "",
    "После повторного просмотра приняты четыре прежних кандидата. Для каждого нужен собственный утверждённый источник и обоснование.",
    "",
    "| ID | Прежнее ограничение | Обоснование текущего выбора |", "|---|---|---|");
  for (const [key, proof] of Object.entries(checks.filledMatches)) {
    if (proof.reconsidered) lines.push("| " + key + " | " + history.matches[key].reason + " | " + proof.motif + " |");
  }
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
  ].filter(([id, file]) => history.matches[id] && checks.filledMatches[id].file !== file);
  if (reconsidered.length) {
    lines.push("", "## Другие исходные кандидаты из архива", "",
      "В ходе исходной сверки просмотрены названия 27 931 файла [BG3 Wiki](https://bg3.wiki/wiki/Special:ListFiles) и 4 362 перенаправления. Изображения проверялись при 42 и 90 px. " +
      "Эти варианты не выбраны для указанных ID.",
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

const save = (name, data) => writeFileSync(resolve(dest, name), JSON.stringify(data, null, 2) + "\n");
const hash = file => createHash("sha256").update(readFileSync(resolve(root, file))).digest("hex");
const evidence = new Set(ledger.flatMap(row => row.evidence));
const sources = load("featureart/rc-sha256.json");
assert.equal(sources.entry, checks.entry);
assert.equal(sources.batch, process.env.MOBILE_BATCH);
assert.equal(sources.drawings, checks.delivery.verifiedCachePaths);
assert.equal(sources.matched, sources.files);
assert.equal(sources.files, Object.keys(sources.hashes).length);
assert.deepEqual(Object.keys(offline.downloads).sort(),
  Object.keys(sources.hashes).filter(k => k.startsWith("assets/bg3-")).map(k => k.slice(7)).sort());
for (const [name, image] of Object.entries(offline.downloads)) {
  assert.equal(image.sha256, sources.hashes["assets/" + name], name);
  if (process.env.MOBILE_BUILD) assert.equal(statSync(resolve(process.env.MOBILE_BUILD, "assets", name)).size, image.size, name);
}
for (const row of ledger) {
  assert.equal(row.entry, sources.entry, row.id);
  assert.equal(row.batch, sources.batch, row.id);
  assert.equal(row.status, "подтверждено", row.id);
}
assert.equal(commands.status, "passed");
const geometry = [];
const groups = {};
const records = [];
for (const file of evidence) {
  const live = file.startsWith("featureart/") && file.split("/").length === 3 &&
    !file.startsWith("featureart/recheck/") && !file.startsWith("featureart/history/");
  if (!file.endsWith(".png") || !(live || file.startsWith("equipment/"))) continue;
  const name = "geometry/samples/" + file + ".json";
  const sample = load(name);
  assert.equal(sample.file, file);
  assert.equal(sample.bundle, checks.entry, file);
  assert.equal(sample.sha256, hash(file), file);
  assert.deepEqual(sample.issues, [], file);
  if (!live) continue;
  geometry.push(name);
  records.push(sample);
  const group = groups[file.split("/")[1]] ??= { frames:0, controls:0, disabled:0, issues:0 };
  group.frames++;
  group.controls += sample.controls;
  group.disabled += sample.disabled;
}
assert(records.length && groups.commands.frames === 14 && profilesNames.every(id => groups[id].frames === 14));
const min = dimension => Math.min(...records.map(record => record.min[dimension] || Infinity));
const summary = {
  batch:sources.batch, entry:checks.entry,
  scope:"Снимки личного мобильного листа, включая каталог и заклинания без сети. Элементы на разных кадрах учтены отдельно.",
  frames:records.length, controls:records.reduce((n,r) => n + r.controls, 0), disabled:records.reduce((n,r) => n + r.disabled, 0),
  minWidth:min("width"), minHeight:min("height"), issues:[], stale:0, groups,
};
save("geometry.json", summary);
review(summary, sources);
save("ledger.json", ledger);
const own = [...new Set([
  ...[...evidence].filter(f => f.startsWith("featureart/")),
  ...Object.keys(checks.views).map(id => "featureart/" + id + ".png"),
  "featureart/ledger.json", "featureart/geometry.json", "featureart/rc-sha256.json",
])].sort();
const equipment = [...evidence].filter(f => f.startsWith("equipment/")).sort();
const members = new Set([...own, ...equipment]);
for (const file of members) assert(existsSync(resolve(root, file)), file);
const content = readFileSync(resolve(dest, "review.md"), "utf8");
for (const [, link] of content.matchAll(/\]\(([^)]+)\)/g)) {
  if (!link.startsWith("https://")) assert(members.has("featureart/" + link), "Missing reference " + link);
}
save("archive.json", {
  batch:sources.batch, entry:checks.entry, css:sources.css, relativeTo:"test-results/mobile/",
  featureart:own, equipment, geometry:geometry.sort(),
});
for (const row of ledger) console.log(row.id, row.status);
console.log({ frames:records.length, controls:summary.controls, drawings:sources.drawings, catalog:gear.length,
  fills:offlineProof.length, commands:commands.observations.length, issues:summary.issues.length, archive:members.size });
