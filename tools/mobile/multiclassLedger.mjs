import { phone, phones } from "./viewports.mjs";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { profiles } from "./multiclassProfiles.mjs";

const get = async path => JSON.parse(await readFile(path, "utf8"));
const classes = await get(new URL("../../src/data/gen/classes.json", import.meta.url));
const subs = await get(new URL("../../src/data/gen/subclasses.json", import.meta.url));
function describe(profile) {
  const titles = profile.classes.map(c => {
    const sub = subs.find(s => s.id === c.subclassId);
    return classes.find(k => k.id === c.classId).name + " " + c.level + (sub ? " (" + sub.name + ")" : "");
  });
  return profile.name + ", " + titles.join(" / ");
}

// Each conclusion is tied to the specific numerical and negative assertions
// of its browser script. Open and failed runs never receive a success claim.
const observations = {
  "MX-01": "Обычная II 3 → 2. Договорная II 2 → 1. Короткий отдых вернул договор до 2 и вдохновение до 4, обычные остались 2. Сглаз оплачен обычной II. После открытия остались 1 обычная, 2 договорные и концентрация на Сглазе.",
  "MX-02": "У волшебника атака +6, подготовка 6/6 до II. У жреца атака +5, подготовка 4/4 до I. Обе строки видны в Магии. Священное пламя требует ЛОВ против 13 без атаки героя. Для усиления Направленного снаряда до 6к6 доступна III. После просмотра и повторного входа ячейки 4/3/2.",
  "MX-03": "Изгнание нежити со Сл 14 и Изгнать нечистого со Сл 16 по очереди потратили один запас 2 → 1 → 0. Третье применение не списало действие ни в одном варианте. Короткий отдых восстановил ровно 2, это сохранилось.",
  "MX-04": "Ярость добавила 2 к рукопашной атаке топором, дальняя осталась 1к8 + 3. После двух атак доступно 0 из 2, Всплеск дал ещё 2. Обе попытки третьей атаки показали отказ. После открытия израсходованы 1 Ярость, 1 Всплеск и две стрелы, осталось 18.",
  "MX-05": "Первый кинжал дал 1к6 + 4 и ещё 2к6 колющего урона. Второй не позволил повторить Скрытую атаку. В безоружном ударе Шквала её нет. Хитрое действие заблокировано занятым бонусом. После входа осталось 4 ци и оплаченный Шквал.",
  "MX-06": "Предупреждение назвало прерываемое Опутывание. После отмены концентрация сохранилась. Вход в ярость прервал её, списал 1 ярость и оставил ранее потраченную ячейку I. Проверено повторное открытие.",
  "MX-06b": "Справка сохранила 2/2. Белый медведь недоступен из-за ПО. Бурый медведь за бонус оставил 1/2 и концентрацию. Урон 24 уменьшил хиты зверя с 34 до 10. Спасбросок 6 + 6 достиг Сл 12. После открытия у героя 67 хитов и действует Опутывание. Возврат и короткий отдых восстановили 2/2, ячейка I осталась потраченной.",
  "MX-07": "Введена грань к20 = 20. При закрытии выбора кары ячейки II ещё 3/3. После открытия доступно то же попадание 25. Крит добавил к 2к8 оружия ещё 6к8 излучением. В сохранённом листе ячейки II 2/3, единицы чародейства 3/3.",
  "MX-08": "Метка на Огре добавляла 1к6 только при выборе помеченной цели. Четыре выстрела в двух сериях. До подтверждения 0 хитов перенос закрыт. На новом ходу за бонус метка перешла к Орку, его имя видно при следующей атаке. После открытия одна концентрация и потрачена ровно одна I.",
  "MX-09": "Изобретатель 3 дал 2 уровня с округлением вверх. С волшебником 2 всего 4, ячейки 4/3. В обоих списках доступно изучение до I. Для Волшебной стрелы за II показано четыре снаряда. Закрытие просмотра и повторный вход сохранили все 3 ячейки II.",
  "MX-10": "Снята подготовка Усыпления только у волшебника. В Магии 4/4 → 3/4, у барда 6/6. После сохранения личного файла, импорта копии и повторного входа право барда сохранилось. При исчерпании I–III 0/4, 0/3, 0/2 карточка объяснила отказ, право волшебника не вернулось, броска нет.",
  "MX-11": "Первым получен монах. Без щита КД 14 с МДР. При щите КД 14 без МДР и ТЕЛ, действует только ЛОВ и щит. При снятии и повторном входе вернулась исходная защита монаха.",
  "MX-11b": "Первым получен варвар. Без щита КД 15 с ТЕЛ, со щитом 17 и после снятия 15. Проверены повторный вход со щитом и без него, МДР не добавлена.",
  "MX-12": "Уровень героя 8 и БМ +3. Рыцарь 4 и ловкач 4 дали по одному уровню заклинателя с двумя отдельными округлениями вниз. Доступны 3 ячейки I, ячеек II нет, просмотр не изменил запас.",
  "MX-13": "Одна строка и одно изображение Огненного снаряда. Для чародея атака +7, при выборе волшебника +5. Урон в обеих карточках 2к10. Нет броска и расхода действия или единиц чародейства после повторного входа.",
  "MX-14": "При договоре III 0/2 Трясина разума закрыта, обычные III 2/2 не заменили цену. После отдыха списались действие, одна договорная III и одно воззвание. Короткий отдых вернул договор, продолжительный — право воззвания. При повторном открытии запасы полны.",
  "MX-15": "Поле отклонило грань 9 на к8. Грань 8 с ИНТ +3 оставила 4 урона, хиты 65 → 61. У воина к8 6 → 5, у плута к6 6/6. Бонус вернул кость. После повторного расхода короткий отдых оставил 5/6 и разрешил восстановление. После входа хиты 61 и оба запаса 6/6.",
  "MX-16": "Пропущенный выбор покровителя и неполный список магии блокировали продолжение. При добавлении колдуна 1 с Исчадием к рыцарю 4 хиты 36 → 43, обычные I остались 3/3, договорные I отдельно 1/1. Классы и запасы сохранились.",
  "MX-17": "При выбранном союзнике и договорной II расход исчерпал договор до 0/2. Кнопка наложения недоступна, бонус свободен, обычные II 3/3. Выбор обычной II сохранил получателя. После подтверждения и повторного открытия обычные II 2/3 и ровно один бросок лечения.",
  "MX-18": "Черновик колдуна 2 показал две договорные I и два воззвания. Одного выбора недостаточно. После отмены и входа остались бард 4 и колдун 1. Подтверждён бард 5 с одним новым заклинанием. Хиты 38 → 45, вдохновение к8 и короткий отдых, две III, одна договорная I, воззвания не перенесены.",
};

const readIfPresent = path => get(path).catch(error => {
  if (error.code === "ENOENT") return;
  throw error;
});

export async function writeLedger(dest) {
  const rows = [];
  const rules = await readIfPresent(join(dest, "rules.json"));
  for (const [key, profile] of Object.entries(profiles)) {
    const id = key.slice(0, 5);
    const file = await readIfPresent(join(dest, key, "result.json"));
    const prefix = "spellart/" + key + "/";
    const passed = file?.status === "passed" && observations[key] &&
      ["before", "after", "reopened"].every(label => file.screens.some(screen => screen.name === label));
    const checked = rules?.testResults.some(s => s.assertionResults.some(t => t.title.startsWith(id + " ") && t.status === "passed"));
    const evidence = file ? [prefix + "result.json", ...file.screens.flatMap(s => [
      prefix + s.file, prefix + s.file.replace(/\.png$/, ".json"),
    ])] : [];
    if (checked) evidence.push("src/rules/progressionAuditMx.test.ts", "spellart/rules.json");
    const checks = [];
    if (passed) {
      checks.push("ui");
      if (!["MX-02", "MX-09", "MX-12"].includes(id)) checks.push("action");
    }
    if (checked) checks.push("rules");
    rows.push({
      id, status: passed ? "подтверждено" : file?.status === "failed" ? "ошибка" : "открыто",
      hero: describe(profile), steps: file?.steps ?? [], checks, evidence,
      script: "tools/mobile/multiclass.mjs", viewport: "430×"+phone(430).height, engine: "Chromium",
      result: passed ? observations[key] : file?.error?.split("\n")[0] ?? "Проверка в интерфейсе не завершена.",
      ...(id === "MX-17" ? { scope: "Только личный лист. Для одновременной правки программно открыт редактор ячеек поверх карточки. Два расхода выполнены касаниями штатной кнопки. Затем проверены отказ и новая оплата." } : {}),
    });
    if (key === "MX-17") {
      const visible = passed && ["quote", "bank-1", "bank-2", "stale", "reselected", "confirmed"].every(name => file.screens.some(s => s.name === name));
      rows.push({ ...rows.at(-1), id: "UI-08", status: visible ? "подтверждено" : passed ? "открыто" : rows.at(-1).status,
        result: visible ? "При выборе Договора II виден прогноз 1/2 и короткий отдых. При 0/2 прогноз сменился на «Нет доступной ячейки выбранного источника. Выберите другую оплату или отдохните.» Остались 3/3 общих II, бонус свободен, броска нет. После явного выбора общей II объяснение исчезло, показаны 2/3 и долгий отдых. Подтверждение списало одну обычную II, получатель сохранён." : "Проверка причины недоступности не завершена.",
        evidence: [...evidence, ...(visible ? file.screens.filter(s => ["quote", "stale", "reselected"].includes(s.name)).map(s => prefix + s.file.replace(/\.png$/, ".aria.txt")) : [])],
      });
    }
  }
  const ranger = await readIfPresent(join(dest, "ranger-14", "result.json"));
  if (ranger) {
    const tce = await readIfPresent(join(dest, "tce.json"));
    const threshold = tce?.entries.find(r => r.id === ranger.option);
    const ok = ranger.status === "подтверждено" && !ranger.errors.length &&
      ["blocked","proposed","confirm","active","switch-off","restored","again"].every(tag => ranger.frames.some(f => f.tag === tag)) &&
      threshold?.gate === 3 && threshold.src === "tce:58" && threshold.observed.length === 20 &&
      threshold.observed.every(s => !s.off && s.on === (s.level >= 3));
    const prefix = "spellart/ranger-14/";
    rows.push({
      id:ranger.id, hero:ranger.hero, steps:ranger.steps, engine:ranger.engine, script:ranger.script,
      status:ok ? "подтверждено" : "ошибка", checks:ok ? ["ui","action","rules"] : [],
      result:ok ? "У Ивы на 2-м уровне включение недоступно. На 3-м после выбора Охотника «Разговор с животными» 1/1 сверх трёх известных. После отключения и входа вернулась «Первозданная осведомлённость». После включения и нового входа вновь доступен «Разговор с животными», «Животных чувств» ещё нет. Ячейки не потрачены."
        : ranger.problem ?? "Не подтверждена граница уровня для замены осведомлённости.",
      viewport:ranger.viewport.width + "×" + ranger.viewport.height,
      evidence:["spellart/tce.json","spellart/sources.json","src/rules/progressionAuditTce.test.ts",prefix+"result.json",
        ...ranger.frames.flatMap(f => [prefix + f.file,prefix + f.file.replace(/\.png$/, ".aria.txt")])],
    });
  }
  const order = await readIfPresent(join(dest, "order", "report.json"));
  if (order) {
    const cases = order.checks;
    const pass = order.status === "подтверждено" && cases.length === 6 &&
      new Set(cases.map(c => c.order)).size === 6 && new Set(cases.map(c => c.paid.join())).size === 6 &&
      cases.every(c => c.reopened.join() === c.paid.join() && c.catalog.after.focus &&
        Math.abs(c.catalog.after.offset - c.catalog.before.offset) <= 1 &&
        c.header.length === phones.length && !c.header.some(f => f.clipped) &&
        phones.every(p=>c.header.some(f=>f.width===p.width && f.height===p.height && f.scale===100)));
    const balance = c => [4, 3, 2].map((n, i) => n - c.reopened[i]).join("/");
    rows.push({
      id: "MX-02", status: pass ? "подтверждено" : "ошибка",
      hero: cases.map(c => c.who).join(", ") + ". Воин 2, жрец 2 и волшебник 3 во всех порядках",
      scope: order.scope,
      steps: ["Сверить хиты, эмблему, владения спасбросками и порядок всех классов на всех телефонах при 100%",
        "Потратить для каждого героя разное число общих ячеек I и II",
        "По пять раз сменить источник Света и проверить сложность до перезапуска и после",
        "Открыть Теневой клинок в фильтре урона II и Направленный снаряд через поиск, вернуться к списку",
        "Сменить героя, перезагрузить список и по очереди заново открыть каждого героя"],
      result: pass ? "Во всех шести порядках первый класс определил эмблему и спасброски. Вклад в магию 3 + 2, у Света Сл 13 от жреца и 14 от волшебника. Фокус и прокрутка после закрытия описания сохранились. Остатки I/II/III от 4/3/2 после расходов и повторного открытия совпали. " +
        cases.map(c => c.who + " " + balance(c)).join(", ") + "." : order.problem || "Неполный набор переходов.",
      checks: pass ? ["ui", "action", "rules"] : [], evidence: ["spellart/order/report.json", ...order.screens],
      script: "tools/mobile/multiclassOrder.mjs", viewport: phones.map(p=>p.width+"×"+p.height).join(", "), engine: order.engine,
    });
  }
  const dmg = await readIfPresent(join(dest, "DMG-05", "report.json"));
  if (dmg) for (const { width, height } of dmg.phones) {
    const tests = dmg.records.filter(r => r.viewport.width === width);
    const errors = tests.filter(r => r.status !== "подтверждено");
    const covered = new Set(tests.flatMap(r => r.ids));
    const pass = !errors.length && covered.size === 13 && tests.length === 10 &&
      tests.every(r => r.frames.length === 16 && r.total === r.terms.reduce((n, t) => n + t.total, 0));
    rows.push({
      id: dmg.id, status: pass ? "подтверждено" : "ошибка", hero: "Алан, воин 2",
      steps: ["Выбрать системную тему", "Сверить строку атаки и карточку оружия",
        "Бросить атаку, подтвердить попадание, пересчитать грани к6 и прибавку СИЛ",
        "Перезагрузить лист и открыть историю",
        "В каждом представлении переключить тёмную и светлую системные темы с цветом и без него"],
      result: pass ? "13 типов. Знаки, подписи, формулы и материалы к6 сохранены. Итоги проверены по граням и повторены в истории. " +
        tests.map(r => r.name + " (" + r.ids[1] + ") " + r.terms.map(t => t.total).join(" + ") + " = " + r.total).join(". ") + "." :
        errors.map(r => r.problem).join(". ") || "Набор типов неполный.",
      evidence: ["spellart/DMG-05/report.json", ...tests.flatMap(r => [r.file, ...r.frames])],
      checks: pass ? ["ui", "action", "rules"] : [], viewport: width + "×" + height, engine: dmg.engine, script: dmg.script,
    });
  }
  await writeFile(join(dest, "ledger.json"), JSON.stringify(rows, null, 2) + "\n");
}
