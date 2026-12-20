// Consolidate completed Playwright runs. Requires featureart.mjs, featureart-ui.mjs,
// featureart-scenes.mjs and the inventory flows from equipment-art.mjs.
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
    id, status: failed ? "ошибка" : status.includes("заблокировано") ? "заблокировано" : "подтверждено",
    hero, steps, result: failed ? "Не завершили проверку " + failed.name : result,
    checks: failed ? [] : ["ui", "action", "rules"], script: "tools/mobile/" + script + ".mjs",
    viewport: "430×932", engine: "Chromium", ...extra, evidence,
  });
}

entry("ART-02", ["dagger", "magic"], monk + ". Мира, волшебник Воплощения 5", [
  "Вещи → кинжал → Бой → удержание и возврат. Бросок к20, грань 11, попадание, урон и перезапуск.",
  "Огненный шар и Огненный снаряд в бою → книга → подготовка → наложить Шар → перезапуск → III.",
], "В семи контекстах кинжала совпали пиксели Dagger_Icon.png, в частности при результате 17. У Шара шесть совпадений Fireball_Icon.webp, у Снаряда отдельный Fire_Bolt_Icon.webp. После траты последней ячейки III круга рисунок Шара сохранился приглушённым.");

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
  "Открыть оба кинжала в вещах. Переименовать психический в «Шёпот снов». В бою бросить атаку и подтвердить промах.",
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
const checks = load("featureart/checks.json");
if (inventory.rows) review();
entry("GEARART-06", ["catalog"], monk, [
  "Открыть снаряжение и все редкости магических вещей. Прокрутить весь каталог. Сопоставить ID, правило, источник и декодированные пиксели в 42 px.",
  "Сопоставить каждую группу общих рисунков. Открыть увеличенный кинжал и перезапустить.",
], "В каталоге " + gear.length + " конкретных вещей, исключена 21 группа. Совпали " + candidates.length
  + " изображений. Без источника " + pending.length + ", отклонено " + rejected.length
  + ". Из " + shared.length + " общих изображений требуют дополнительной проверки " + disputed.length + ".",
{ evidence: ["featureart/review.md", "featureart/checks.json", "featureart/rejected.png", "featureart/replacements.png"] });

function review() {
  const lines = [
    "# Сверка BG3 для личного листа",
    "",
    "В [каталоге](catalog/observations.json) записаны все реальные строки, видимый текст, имя изображения, контроль пикселей и снимок каждой строки. " +
    "Сводные листы при 42 px показывают рисунки отдельно. Для сопоставления с приложением используйте ссылки на отдельные экраны.",
    "",
    "## Без источника или с отклонённым изображением",
    "",
    "| ID | Название | Состояние | Причина |",
    "|---|---|---|---|",
  ];
  for (const row of [...pending, ...rejected]) {
    lines.push("| [" + row.id + "](catalog/" + row.screenshot + ") | " + row.title + " | " +
      (row.status === "pending" ? "Нет источника" : "Отклонено") + " | " + row.reason + " |");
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
  lines.push("", "## Дикий облик", "", "[89 форм и 25 действий](shapes.png). Пробелы в формах перечислены ниже.", "",
    "| ID | Причина |", "|---|---|");
  for (const [key, b] of Object.entries(checks.shapes)) if (!b.file) lines.push("| " + key + " | " + b.reason + " |");
  writeFileSync(resolve(dest, "review.md"), lines.join("\n") + "\n");
}

writeFileSync(resolve(dest, "ledger.json"), JSON.stringify(ledger, null, 2) + "\n");
for (const row of ledger) console.log(row.id, row.status);
