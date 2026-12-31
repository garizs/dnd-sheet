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
const {documents, definitions} = await import("./catalog.mjs");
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
check(mapped.length === spellIds.size, "Для каждого заклинания нужен отдельный рисунок");
const mark = s => s.normalize("NFC").replaceAll(" ", "_");
const artFile = url => /^https:\/\/bg3\.wiki\/wiki\/File:/.test(url || "") ? mark(decodeURIComponent(url.split("File:")[1])) : "";
const idMap = name => new Map(catalog(name).map(r=>[r.id,r]));
const spellNames = idMap("spells");
const spellFiles = new Set();
const reference = new Map(json("reference/icons.json").map(x=>[x.sampleKey, x.file]));
const sourceFiles = new Set(reference.values());
const known = new Map(Object.entries({
  "spell:fireball":"fire", "spell:fly":"fly", "spell:fire-bolt":"Fire_Bolt", "spell:shield":"Shield_spell",
  "flurry-of-blows":"blows", "stunning-strike":"Stunning_Strike_Unarmed", "deflect-missiles":"Deflect_Missiles",
  "deflect-missiles#1":"Deflect_Missiles_Redirect", "arcane-recovery":"Arcane_Recovery", "ki":"Monk_Ki",
  "equipment:dagger":"blade","equipment:quarterstaff":"Quarterstaff_Faded","equipment:dart":"Dart",
  "magicItems:cloak-of-protection":"Cloak_Of_Protection_Faded"
}));
function identity(id,file) {
  if(!known.has(id))return;
  check(file===reference.get(known.get(id)),"Подмена согласованного изображения → "+id);
  known.delete(id);
}
for (const line of docs.get("spell-icons.md").split("\n").filter(r=>r.startsWith("| `"))) {
  const [,k,title,image,status,meaning] = line.split("|").map(t=>t.trim());
  const id=k.slice(1,-1);
  const file=artFile(image.match(/\]\(([^)]+)\)/)?.[1]);
  check(file && !spellFiles.has(file) && status && meaning && spellNames.get(id)?.name === title, "Магия → " + id);
  if(status==="Образец")check(sourceFiles.has(file),"Нет образца → "+id);
  identity("spell:"+id,file);
  spellFiles.add(file);
}
for (const [name,body] of Object.entries(documents())) {
  check(docs.get(name)?.replaceAll("\r\n","\n") === body, "Перепроверить изменения каталога → " + name);
}
const featureNames = idMap("features");
const other = new Map([...definitions].filter(([key])=>!featureNames.has(key)));
const checkKeys = (want,got,name) => {
  const set = new Set(got);
  check(got.length===set.size && got.length===want.size,name+" → повтор или пропуск ключей");
  for (const id of want.keys()) check(set.has(id), name+" → "+id);
};
const problems=[];
function graphic(item,id) {
  identity(id,item.file);
  if(item.status==="reference")check(sourceFiles.has(item.file),"Нет образца → "+id);
  if(item.status==="analogue")check(item.motif || item.rationale,"Аналог без основания → "+id);
  if(item.status === "pending") {
    check(!item.source && !item.file && item.rationale?.length>5, "Не указан пробел "+id);
    problems.push(id);
  } else {
    check(item.status && item.file && artFile(item.source)===mark(item.file), "Не совпало изображение "+id);
  }
}
const registries = {};
for (const [name, entries] of [["features",featureNames],["other-actions",other]]) {
  const reg=json("registry/"+name+".json");
  checkKeys(entries,reg.map(r=>r.id),name);
  registries[name]=reg.length;
  for (const item of reg) {
    const id=item.id;
    graphic(item,id);
    for (const [context,art] of Object.entries(item.contexts || {})) graphic(art,id+"/"+context);
    check(item.role && item.name && (!featureNames.has(id) || featureNames.get(id).name === item.name),name+" → имя "+id);
    const defs=definitions.get(id) || [];
    check((item.variants?.length || 0)===(defs.length>1 ? defs.length : 0), "Неполный набор вариантов "+id);
    for (const [i,part] of (item.variants || []).entries()){
      graphic(part,id+"#"+i);
      check(i===part.index && part.economy===defs[i]?.economy,"Порядок и право варианта "+id+"#"+i);
    }
  }
}
const keys = new Set(["equipment","magicItems"].flatMap(t=>catalog(t).map(e=>t+":"+e.id)));
const gear=json("registry/gear.json");
checkKeys(keys,gear.map(item=>item.catalog+":"+item.id),"Предметы");
for(const item of gear)graphic(item,item.catalog+":"+item.id);
registries.gear=gear.length;
check(!known.size,"Не найдены объекты эталона → "+[...known.keys()].join(", "));
for (const name of ["equipment","magicItems"]) {
  const byId = idMap(name);
  for(const item of gear.filter(r=>r.catalog===name)) {
    check(item.name===byId.get(item.id)?.name && item.rationale,"Сверить вещь "+item.id);
  }
}
for (const name of ["conditions","damageTypes"]) {
  for (const {id} of catalog("ref")[name]) {
    check(docs.get("damage.md").split("\n").filter(l=>l.startsWith("| `"+id+"` |")).length===1,"Знак "+id);
  }
}
for(const c of classes){
  check((docs.get("resources.md")+docs.get("resource-sources.md")).includes("classes/"+c.id+".md"),"Ресурсы "+c.id);
}
for (const name of ["contract.md","core.md","components.md","screens.md","resource-index.md","resources.md","progression.md","damage.md","acceptance.md","icons.md","decisions.md","review.md"]) {
  check(docs.get("README.md").includes("]("+name+")"),"Потерян маршрут "+name);
}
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
for(const id of ["UI-01","UI-10","DMG-05","RES-18","MX-18","screen-06","GEARART-06"]) {
  check(scenarios.has(id),"Пропуск общего критерия "+id);
}
// Preserve the original registry questions. For delivery, a heading can
// omit its own file only if every selectable child resolves to a locked file.
const originalPendingArt=problems.slice();
const artwork=json("../../node_modules/@garizs/dnd-ui/dist/registry/art-index.json"), locked=json("../../node_modules/@garizs/dnd-ui/dist/registry/bg3-lock.json");
const additions=json("../../src/data/mobile-art.json");
const magic=idMap("magicItems");
const inDelivery=key=>typeof artwork[key]==="string" && /^[a-f0-9]{64}$/.test(locked[artwork[key]]);
const groupsWithoutImage=[],pendingArt=[];
for(const entry of gear) {
  const key="item:"+entry.id;
  if(inDelivery(key))continue;
  const children=magic.get(entry.id)?.variants;
  if(entry.groupOnly && children?.length && children.every(child=>inDelivery("item:"+child))) {
    groupsWithoutImage.push(key);
    continue;
  }
  pendingArt.push(entry.catalog+":"+entry.id);
}
for(const id of originalPendingArt)if(!gear.some(item=>item.catalog+":"+item.id===id))pendingArt.push(id);
for(const [key,addition] of Object.entries(additions)) {
  check(inDelivery(key) && artwork[key]===addition.file && addition.source && addition.reason,"Несогласованная привязка → "+key);
}
check(Object.keys(additions).filter(k=>k.startsWith("item:")).length===60,"Неполная проверка 60 предметов");
check(Object.keys(additions).filter(k=>k.startsWith("beast:")).length===21,"Неполная проверка 21 облика");
const summary = { classes: classes.length, subclasses: subclasses.length, documents: docs.size, links, captures: captures.length, icons: icons.length, badges: files.length, spells: mapped.length, scenarios: scenarios.size, registries, originalPendingArt:originalPendingArt.length, headingsWithoutArt:groupsWithoutImage.length, pendingArt:pendingArt.length };
const matrix = process.argv.includes("--matrix");
if (!matrix) console.log(summary);
if (issues.length) console.error(issues.join("\n"));
assert.equal(issues.length, 0, "Есть ошибки в комплекте документации");
if (matrix) {
  const rows = [...scenarios].map(([id,{name,n,line}])=>({
    id,source:name+"#L"+n,requirement:line.slice(1,-1).split("|").slice(1).map(t=>t.trim()),
    status:"открыто", observations:[]
  }));
  console.log(JSON.stringify({summary, originalPendingArt, groupsWithoutImage, unresolved:pendingArt, rows}, null, 2));
} else if (process.argv.includes("--list")) {
  for (const [id, {name, n}] of scenarios) console.log(id, name + "#L" + n);
}
if (!matrix) console.log("Проверены структура и связи документации. Приложение проверяется отдельно.");
