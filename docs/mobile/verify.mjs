// Статический контроль документации. Не выставляет статус прохождения интерфейсу.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const here = dirname(fileURLToPath(import.meta.url));
const read = name => readFileSync(resolve(here, name), "utf8");
const json = name => JSON.parse(read(name));
const catalog = type => json("../../src/data/gen/" + type + ".json");
if (!existsSync(resolve(here, "../../src/data/gen/classes.json"))) {
  throw Error("Из корня клона сначала выполните npm run data");
}
const classes = catalog("classes");
const subclasses = catalog("subclasses");
const scenarios = new Map();
const issues = [];
const check = (test, error) => { if (!test) issues.push(error); };
const docs = new Map();
let links = 0;
const scan = dir => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) scan(path);
    else if (entry.name.endsWith(".md")) {
      const name = relative(here, path).replaceAll("\\", "/");
      const body = read(name);
      docs.set(name, body);
      for (const match of body.matchAll(/\]\(([^)]+)\)|<img [^>]*src="([^"]+)"/g)) {
        const href = (match[1] || match[2]).split("#")[0];
        if (!href || /^https?:/.test(href)) continue;
        links++;
        const target = resolve(dir, decodeURIComponent(href));
        check(existsSync(target) && !target.replaceAll("\\", "/").includes("src/data/gen/"), name + " → " + href);
      }
      let cells = null;
      let fenced = false;
      body.split("\n").forEach((line, index) => {
        if (line.startsWith("```")) fenced = !fenced;
        if (fenced || !line.startsWith("|")) { cells = null; return; }
        const parts = line.replaceAll("\\|", "").trim().split("|");
        cells ??= parts.length;
        check(parts.length === cells && parts.at(-1) === "", name + " таблица, строка " + (index + 1));
        const id = parts[1].replace(/[`* ]/g, "");
        if (!/^[A-Za-z]+-\d+$/.test(id)) return;
        check(!scenarios.has(id), "Повтор ID " + id);
        scenarios.set(id, { name, line, n: index + 1 });
      });
    }
  }
};
scan(here);
const badgeRows = docs.get("badges.md").split("\n").filter(row => row.startsWith("| `"));
const allBadges = [...classes, ...subclasses];
for (const entry of allBadges) {
  check(badgeRows.filter(row => row.startsWith("| `" + entry.id + "` |")).length === 1, "Проверить эмблему " + entry.id);
}
const files = badgeRows.map(row => row.match(/wiki\/File:([^)]+)/)?.[1]);
check(files.every(Boolean) && new Set(files).size === allBadges.length, "Проверить повторы и источники эмблем");
const spellIds = new Set(catalog("spells").map(s => s.id));
const mapped = Array.from(docs.get("spell-icons.md").matchAll(/^\| `([^`]+)` \|/gm), m => m[1]);
check(mapped.every(id => spellIds.has(id)) && new Set(mapped).size === mapped.length, "Проверить ID магии");
check(mapped.length === 195 && spellIds.size === 477, "Изменился объём сопоставлений. Пересмотреть список заклинаний");
const counted = prefix => Array.from(scenarios.keys()).filter(id => id.startsWith(prefix + "-")).length;
for (const item of classes) {
  const file = "classes/" + item.id + ".md";
  const own = subclasses.filter(x => x.class === item.id);
  const rows = Array.from(scenarios.entries()).filter(([id, row]) => row.name === file && id.startsWith(item.id + "-"));
  check(docs.has(file) && rows.length >= own.length + 5, "Проверить сценарии " + item.id);
  for (const sub of own) {
    const matches = rows.filter(([, row]) => row.line.includes("`" + sub.id + "`"));
    check(matches.length >= 1, file + " → нет сценария " + sub.id);
  }
}
for (const flow of ["sheet", "combat", "magic", "gear", "growth", "rest", "data", "abilities"]) {
  check(docs.has("flows/" + flow + ".md") && counted(flow) >= 5, "Проверить подсистему " + flow);
}
check(counted("REF") >= 14 && counted("MX") >= 12, "Проверить сквозные сценарии");
for (const id of ["ART-01", "ART-02", "ART-03", "ART-04"]) {
  check(scenarios.get(id)?.name === "acceptance.md", "Отсутствует проверка оформления " + id);
}
const html = read("reference/tonight.html");
const icons = json("reference/icons.json");
check(icons.length === new Set(icons.map(i => i.sampleKey)).size, "Повтор ключа изображения");
for (const i of icons) check(html.includes(i.source) && html.includes('"' + i.sampleKey + '":"data:image/'), "Изображение " + i.sampleKey);
const captures = readdirSync(join(here, "reference")).filter(s => s.endsWith(".png"));
for (const name of captures) {
  const p = readFileSync(join(here, "reference", name));
  check(p.readUInt32BE(16) === 430 && p.readUInt32BE(20) === 932, "Размер " + name);
  check(docs.get("reference/README.md").includes("](" + name + ")"), "Снимок без ссылки " + name);
}
console.log({ classes: classes.length, subclasses: subclasses.length, documents: docs.size, links, captures: captures.length, icons: icons.length, badges: files.length, spells: mapped.length, scenarios: scenarios.size });
if (issues.length) console.error(issues.join("\n"));
assert.equal(issues.length, 0, "Есть ошибки в комплекте документации");
if (process.argv.includes("--list")) {
  for (const [id, {name, n}] of scenarios) console.log(id, name + "#L" + n);
}
console.log("Проверены структура и связи документации. Приложение проверяется отдельно.");
