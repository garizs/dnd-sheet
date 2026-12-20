// node tools/mobile/progressionAudit.mjs
// Write reproducible rules evidence without building an app or driving a browser.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "../..");
const dir = join(root, "test-results/mobile/spellart");
mkdirSync(dir, { recursive: true });
const summary = join(dir, "summary.json");
const save = object => writeFileSync(summary, JSON.stringify(object, null, 2) + "\n");
const output = join(dir, "rules.json");
const list = values => values.join(", ");
function row(hero, level) {
  const { casting, pact } = level;
  const decisions = level.decisions.map(d => [d.id, d.picks || "", ...d.grants.map(g => g.key + " ×" + g.count),
    ...d.effects].filter(Boolean).join(" "));
  const resources = level.resources.map(r => [
    r.id, r.unlimited ? "∞" : (r.max - r.used) + "/" + r.max, r.die, r.reset,
  ].filter(Boolean).join(" "));
  const ordinary = level.slots.map((n, i) => n ? (i + 1) + "×" + n : "").filter(Boolean);
  return [
    hero.classId, hero.subclassId, level.level, level.subclassId, level.pb, level.current + "/" + level.hp,
    level.hitDice.map(h => h.total + "к" + h.die).join(", "), level.attacks, list(level.additions),
    level.asi && JSON.stringify(level.asi.abilities), list(decisions), casting?.cantrips.limit,
    casting?.known?.limit, casting?.prepared?.limit, casting?.book?.limit, list(ordinary),
    pact && (pact.level + "×" + pact.count), list(resources), list(level.paid),
  ].join("\t");
}

// Record parentage from the class/subclass level tables. A feature's optional
// raw subclass field cannot establish it (e.g. Life's Supreme Healing).
function sourceReport(branches, cases) {
  const load = name => JSON.parse(readFileSync(join(root, "src/data/gen", name + ".json"), "utf8"));
  const features = load("features");
  const owners = new Map(), menus = new Map(), seen = new Set();
  for (const [kind, rows] of [["class", load("classes")], ["subclass", load("subclasses")]]) {
    for (const entry of rows) for (const level of entry.levels) for (const key of level.features) {
      assert(!owners.has(key), "Multiple mandatory routes for " + key);
      owners.set(key, { kind, owner: entry.id, level: level.level });
    }
  }
  for (const f of features) for (const id of f.invocations ?? (f.choice?.kind === "feature" ? f.choice.options : [])) {
    if (!menus.has(id)) menus.set(id, []);
    menus.get(id).push(f.id);
  }
  for (const branch of branches) for (const state of branch.levels) for (const id of state.additions) {
    const path = owners.get(id);
    assert(path && path.level === state.level &&
      path.owner === (path.kind === "class" ? branch.classId : state.subclassId), id);
    seen.add(id);
  }
  assert.equal(seen.size, owners.size);
  const records = cases.flatMap(c => c.meta.tce ? [c.meta.tce] : []);
  const experiments = new Map(records.map(record => [record.id, record]));
  assert.equal(experiments.size, 59);
  const all = features.map(f => {
    const path = owners.get(f.id), options = menus.get(f.id);
    const row = { id: f.id, name: f.name, classId: f.class, subclassId: f.subclass, level: f.level,
      source: f.source, src: f.src ?? null, path, options, optional: Boolean(f.optional) };
    assert.equal(row.optional, experiments.has(f.id), f.id);
    if (path) {
      assert.equal(path.level, f.level);
      assert.equal(path.owner, path.kind === "class" ? f.class : f.subclass ?? (f.id === "supreme-healing" ? "life" : null), f.id);
    }
    if (row.optional) {
      const entry = experiments.get(f.id);
      assert.equal(entry.source, row.source);
      assert.equal(entry.src, row.src);
      assert.equal(entry.level, row.level);
      assert.equal(entry.observed.length, 20);
      assert(entry.observed.every((s, n) => s.level === n + 1 && !s.off && s.on === (s.level >= entry.gate)));
    }
    return row;
  });
  const source = {
    source: ["src/data/gen/classes.json", "src/data/gen/subclasses.json", "src/data/gen/features.json", "rules.json"],
    scope: "Принадлежность обязательных умений определяется таблицей уровней. Пустая страница источника сохраняется как null. Для вариантов указан список допустимых родительских умений. Само наличие варианта в меню не подтверждает его применение.",
    mandatory: seen.size, optional: records.length,
    otherChoices: all.filter(r => !r.path && !r.optional && r.options).length,
    descriptionOnly: all.filter(r => !r.path && !r.options && !r.optional).map(r => r.id), all,
  };
  assert.deepEqual(source.descriptionOnly.sort(), ["circle-spells-1", "circle-spells-2", "circle-spells-3", "circle-spells-4"]);
  const tce = {
    source: "src/rules/progressionAuditTce.test.ts",
    scope: "Каждый вариант TCE с optional=true проверен на уровнях 1–20 при выборе и без него. Отдельно учтены повторное чтение, автоматические улучшения, замены, зависимые варианты, требования договора и альтернативные места выбора. Путь изолирует выдачу умения, остальные поля развития не заполняются.",
    records: records.length, switches: records.filter(r => !r.parent && !r.automatic).length,
    improvements: records.filter(r => r.automatic).length, nested: records.filter(r => r.parent).length,
    states: records.reduce((sum,r) => sum + r.observed.length, 0),
    additionalRoutes: records.reduce((sum,r) => sum + r.routes.length, 0), entries: records,
  };
  for (const [file, report] of [["sources", source], ["tce", tce]]) {
    writeFileSync(join(dir, file + ".json"), JSON.stringify(report, null, 2) + "\n");
  }
  return { catalog: "sources.json", mandatory: source.mandatory, tce: "tce.json", optionCount: tce.records,
    optionLevels: tce.states, additionalRoutes: tce.additionalRoutes };
}

try {
  await import("./progressionCatalog.mjs");
  execFileSync(process.execPath, [
    join(root, "node_modules/vitest/vitest.mjs"), "run", "src/rules/progressionAudit", "--maxWorkers=1",
    "--reporter=json", "--outputFile=" + output,
  ], { cwd: root, stdio: "inherit" });

  const raw = JSON.parse(readFileSync(output, "utf8"));
  assert.equal(raw.success, true);
  for (const result of raw.testResults) result.name = result.name.replaceAll("\\", "/").replace(root.replaceAll("\\", "/") + "/", "");
  writeFileSync(output, JSON.stringify(raw) + "\n");
  const cases = raw.testResults.flatMap(s => s.assertionResults);
  assert.ok(cases.every(c => c.status === "passed"));
  const mx = cases.filter(c => c.title.startsWith("MX-"));
  assert.deepEqual(mx.map(c => c.title.slice(0, 5)).sort(),
    Array.from({ length: 18 }, (_, i) => "MX-" + String(i + 1).padStart(2, "0")));
  const branches = cases.map(c => c.meta).filter(m => m.levels);
  assert.equal(new Set(branches.map(m => m.subclassId)).size, 108);
  assert.equal(branches.length, 108);
  for (const m of branches) assert.deepEqual(m.levels.map(l => l.level), Array.from({ length: 20 }, (_, i) => i + 1));
  const levels = branches.flatMap(m => m.levels);
  const rows = new Set(branches.flatMap(m => m.levels.map(l => m.classId + "/" + l.level)));
  assert.equal(rows.size, 260);
  const optional = cases.flatMap(c => c.meta.checks ?? []);
  const payments = [...levels, ...optional].flatMap(r => r.paid);
  const paid = new Set(payments);
  const registry = cases.find(c => c.meta.resourceIds).meta.resourceIds;
  assert.equal(new Set(registry).size, 165);
  assert.deepEqual(registry.filter(id => !paid.has(id)), [], "Missing resource payments");

  const table = [
    ["Класс", "Путь", "Уровень", "Активный подкласс", "БМ", "Хиты", "Кости хитов", "Атаки",
      "Новые умения", "Повышение характеристик", "Поля выбора", "Заговоры", "Известные", "Подготовка",
      "Дополнить книгу", "Общие ячейки", "Договор", "Запасы на входе", "Проверена оплата до нуля и отказ"].join("\t"),
    ...branches.flatMap(m => m.levels.map(l => row(m, l))),
  ];
  writeFileSync(join(dir, "growth-12.tsv"), "\uFEFF" + table.join("\r\n") + "\r\n");
  const result = {
    status: "passed", tests: cases.length, progressionRows: rows.size, subclasses: branches.length,
    sources: sourceReport(branches, cases),
    levelStates: levels.length, acceptedAdvances: levels.length - branches.length,
    optionalPaths: cases.filter(c => c.meta.checks).length, paidResourceIds: [...paid].sort(),
    paymentChecks: payments.length, checkedIndexEntries: registry.length,
    multiclass: Object.fromEntries(mx.map(c => [c.title.slice(0, 5), c.title.slice(8)])),
    scope: [
      "Проверены расчёты правил, переходы данных героя и повторное чтение JSON.",
      "Основные пути изолируют выдачу класса, подкласса и повышения характеристик. Поля прочих решений отражены до заполнения.",
      "Для проверки запаса расходуется весь остаток в копии героя. Это не подтверждает каждое связанное действие.",
      "MX-06 проверяет порог формы, её оплату, смену облика и спасбросок. MX-17 проверяет состояние после обновления и локальное списание.",
      "Взаимодействие с экранами проверяется отдельно.",
    ],
  };
  save(result);
  console.log(result.tests + " passed, " + levels.length + " level states, " + payments.length + " resource checks, " + mx.length + " MX");
} catch (error) {
  save({ status: "failed", error: String(error) });
  throw error;
}
