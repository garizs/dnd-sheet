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

try {
  await import("./progressionCatalog.mjs");
  execFileSync(process.execPath, [
    join(root, "node_modules/vitest/vitest.mjs"), "run", "src/rules/progressionAudit", "--maxWorkers=2",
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
