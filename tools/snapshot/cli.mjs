// npm run snapshot:check                      compare with the stored snapshot
// npm run snapshot:check -- wizard            only the files with this in the name
// npm run snapshot:check -- --core ../dnd-core  the same with another built copy of Core
// npm run snapshot:write -- "reason"          store the new values and the reason
// npm run snapshot:write -- "reason" --rebuild  build the heroes themselves anew
// npm run snapshot:holes                      spoil every formula in turn and list what goes unnoticed
// npm run snapshot:holes -- ranger            only the formulas of the files with this in the name
// npm run snapshot:holes -- --deep            every number of the rules too, a long one
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { freshData } from "../fresh-data.mjs";
import { pinId } from "../pins.mjs";
import { bundle, read } from "./bundle.mjs";
import { isKnown } from "./known.mjs";
import { pool } from "./pool.mjs";

// The sheet shows the hour of the device. The answer must not depend on whose computer asks.
process.env.TZ = "Etc/GMT-4";

const root = resolve(import.meta.dirname, "../..");
const store = join(root, "data/snapshot");
const [command, ...args] = process.argv.slice(2);
const flag = name => { const i = args.indexOf(name); return i >= 0 && !!args.splice(i, 1); };
const option = name => { const i = args.indexOf(name); return i >= 0 ? args.splice(i, 2)[1] : undefined; };
const fail = text => { console.error(text); process.exit(2); };
const fresh = "нет в слепке → посчитан", lost = "есть в списке, нет в слепке";
const today = new Date(), started = performance.now();

const core = option("--core"), rebuild = flag("--rebuild"), deep = flag("--deep");
if (!["check", "write", "holes"].includes(command)) fail("Команды: snapshot:check, snapshot:write -- \"причина\" и snapshot:holes");
const words = args.filter(a => !a.startsWith("--"));
if (words.length !== args.length) fail("Неизвестный ключ " + args.find(a => a.startsWith("--")));
const reason = command === "write" ? words.join(" ").trim() : "";
if (command === "write" && reason.length < 10) fail("Укажите причину: npm run snapshot:write -- \"C-13.1. Монах: ... по PHB, с. 78\"");
if (core && !existsSync(join(core, "dist/derive.js"))) fail("Нет собранного Core: " + join(core, "dist"));
freshData();

const code = await bundle({ root, core, outDir: join(root, "test-results/snapshot", String(process.pid)), numbers: deep });
let status = 2;
try {
  globalThis.$mark = (_, value) => value;
  await import(code.start);
  const program = await import(code.program);
  status = command === "holes" ? await holes(program) : await run(program);
} finally { rmSync(join(root, "test-results/snapshot", String(process.pid)), { recursive: true, force: true }); }
process.exit(status);

function stored() {
  const files = existsSync(join(store, "heroes")) ? readdirSync(join(store, "heroes"), { recursive: true })
    .map(f => f.replaceAll("\\", "/")).filter(f => f.endsWith(".json")).map(f => f.slice(0, -5)).sort() : [];
  const json = (name, empty) => existsSync(join(store, name)) ? JSON.parse(read(join(store, name))) : empty;
  return { files, heroes: Object.fromEntries(files.map(f => [f, json(`heroes/${f}.json`)])), tables: json("tables.json"), index: json("index.json", {}), sources: json("sources.json", {}) };
}

/** Every hero in three parts, so that the long ones do not hold up a thread.
 * `everyone` are all the heroes: who casts a spell must not depend on whom we ask today. */
function jobs(program, list, everyone = list) {
  const flat = heroes => Object.keys(heroes).sort().flatMap(file => Object.entries(heroes[file]).map(([level, hero]) => ({ file, level, hero })));
  const spells = program.castBy(flat(everyone));
  return flat(list).flatMap(({ file, level, hero }) => [
    // The long ones go first: nothing is left to wait for at the end.
    { file, level, part: "ui", name: "buttons", args: [file, level, hero, spells.get(file + " " + level)], weight: level === "20" ? 0 : 1 },
    ...(level === "20" && !file.startsWith("multiclass/") ? [{ file, level, part: "steps", name: "steps", args: [hero], weight: 2 }] : []),
    { file, level, part: "numbers", name: "numbers", args: [file, level, hero], weight: 3 },
  ]).sort((a, b) => a.weight - b.weight);
}

async function run(program) {
  const { files, heroes: saved, tables, index, sources: old } = stored();
  const wanted = f => command === "write" || !words.length || words.some(w => f.includes(w));
  const found = [];

  // A file or a level that somebody has lost must not pass as "no differences".
  const missing = program.lostHeroes(index, saved);
  if (missing.length && command === "write" && !rebuild)
    fail(`В слепке нет героев: ${missing.map(m => m.file + " " + m.level).join(", ")}.\nВерните файлы из Git или соберите заново: snapshot:write -- "причина" --rebuild`);
  for (const { file, level } of missing) if (wanted(file)) found.push({ file, level, path: "герой", text: lost });

  // Heroes are stored once and read back. A subclass new to the catalogue gets a hero of its own.
  const built = rebuild || !files.length || Object.values(program.catalog.subclasses).some(s => !saved[s.class + "/" + s.id] && !index[s.class + "/" + s.id]) ? program.heroes() : {};
  const everyone = {};
  for (const f of new Set([...files, ...Object.keys(built)])) if (!rebuild || built[f])
    everyone[f] = rebuild || !saved[f] ? built[f] : Object.fromEntries(Object.entries(saved[f]).map(([level, x]) => [level, x.hero]));
  const list = Object.fromEntries(Object.entries(everyone).filter(([f]) => wanted(f)));
  const names = Object.keys(list);
  const everything = !words.length || command === "write";
  if (!names.length && !found.length) fail("Нет героев с именем " + words.join(", "));

  const result = Object.fromEntries(names.map(f => [f, Object.fromEntries(Object.entries(list[f]).map(([level, hero]) => [level, { hero }]))]));
  const unknown = new Map(), reached = new Set();
  const threads = pool({ start: code.start, program: code.program, hits: true });
  const answers = jobs(program, list, everyone).map(async job => {
    const { value, error, unknown: texts, scenes } = await threads.call(job.name, job.args);
    for (const [id, text] of texts) unknown.set(id, text);
    for (const s of scenes) for (const site of s.hits) reached.add(site);
    const level = result[job.file][job.level];
    if (job.part === "numbers") Object.assign(level, value ?? { sheet: { error }, rests: {}, states: {} });
    else level[job.part] = value ?? { error: { error } };
  });
  for (const site of await threads.constants) reached.add(site);
  await Promise.all(answers);
  await threads.close();

  let count = 0;
  for (const [file, levels] of Object.entries(result)) for (const [level, next] of Object.entries(levels)) {
    count++;
    // One order of the parts whatever thread has answered first.
    levels[level] = { hero: next.hero, sheet: next.sheet, rests: next.rests, states: next.states, ...(next.steps && { steps: next.steps }), ui: next.ui };
    const before = saved[file]?.[level];
    if (!before) { found.push({ file, level, path: "герой", text: fresh }); continue; }
    for (const c of program.levelChanges(before, levels[level])) found.push({ file, level, path: c.path, text: program.describe(c) });
  }
  const gone = rebuild ? files.filter(f => !built[f]) : [];
  for (const file of gone) found.push({ file, level: "все", path: "герой", text: "удалён" });
  const catalogue = everything ? program.tables() : undefined;
  if (catalogue && tables) for (const c of program.changes(tables, catalogue)) found.push({ file: "каталог", path: c.path, text: program.describe(c) });

  const time = ((performance.now() - started) / 1000).toFixed(0) + " с";
  const added = found.filter(f => f.text === fresh).length;
  const touched = new Set(found.filter(f => f.level && f.text !== lost).map(f => f.file + " " + f.level)).size - added;
  const changed = found.filter(f => f.text !== fresh && f.text !== lost).length;
  const amount = [added && `новых героев ${added}`, found.some(f => f.text === lost) && `потеряно героев ${found.filter(f => f.text === lost).length}`,
    changed && `${changed} ${plural(changed, "значение", "значения", "значений")}` + (touched ? ` у ${touched} ${plural(touched, "героя", "героев", "героев")}` : "")].filter(Boolean).join(", ");
  const now = code.sources;
  const moved = [...new Set([...Object.keys(old), ...Object.keys(now)])].filter(f => old[f] !== now[f]).sort();
  const total = `Слепок листа: ${count} ${plural(count, "герой", "героя", "героев")} из ${names.length} ${plural(names.length, "файла", "файлов", "файлов")}${everything ? " и каталог" : ""}, ${time}.`;
  for (const [id, text] of unknown) console.log(`Подпись без имени ${id}: «${text}». Добавьте её в tools/snapshot/names.ts`);
  // A formula nobody has computed is a hole: its change would pass unnoticed.
  const blind = everything ? code.sites.filter((s, i) => (s.kind === "dice" || s.kind === "text") && !reached.has(i) && !isKnown(s)) : [];
  if (blind.length) console.log(`Формулы костей, до которых слепок не доходит (${blind.length}):\n${blind.map(s => `  ${s.file}:${s.line}   ${s.text}`).join("\n")}\n` +
    "Откройте их экраном в tools/snapshot/scenes.ts или назовите причину в tools/snapshot/known.mjs.\n");

  if (command === "check") {
    if (!found.length) {
      console.log(total, "Расхождений нет." + (moved.length ? ` С последней записи менялись файлы (${moved.length}), на числа это не повлияло.` : ""));
      return blind.length ? 1 : 0;
    }
    const lines = report(found);
    const full = join(root, "test-results/snapshot.txt");
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, lines.join("\n") + "\n");
    console.log(total, `Изменилось: ${amount}.\n`);
    console.log(lines.slice(0, 200).join("\n"));
    if (lines.length > 200) console.log(`\n… ещё ${lines.length - 200} строк. Всё целиком: ${relative(process.cwd(), full)}`);
    console.log("\nИзменённые файлы с последней записи слепка" + (moved.length ? ":\n  " + moved.slice(0, 40).join("\n  ") + (moved.length > 40 ? `\n  … и ещё ${moved.length - 40}` : "") : " не найдены."));
    console.log(found.some(f => f.text === lost) ? "\nПотерянные файлы верните из Git." : '\nЕсли так и задумано: npm run snapshot:write -- "номер задачи, правило и страница"');
    return 1;
  }

  for (const file of gone) rmSync(join(store, "heroes", file + ".json"));
  const put = (name, body) => {
    const path = join(store, name);
    if (existsSync(path) && read(path) === body) return;
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, body);
  };
  for (const file of names) put(`heroes/${file}.json`, program.print(result[file]) + "\n");
  put("tables.json", program.print(catalogue) + "\n");
  put("index.json", program.print(Object.fromEntries(names.sort().map(f => [f, Object.keys(result[f])]))) + "\n");
  if (found.length) journal(found.filter(f => f.text !== fresh), touched, added);
  if (core) console.log("Слепок записан с другим Core, отметки исходников не тронуты.");
  else put("sources.json", JSON.stringify(now, null, 1) + "\n");
  console.log(total, found.length ? `Записано: ${amount}. Причина внесена в data/snapshot/history.md.`
    : "Значения прежние, обновлены только отметки исходников.");
  return 0;
}

/** Spoils one formula at a time in memory and asks the same heroes again. */
async function holes(program) {
  const { heroes: saved } = stored();
  const list = Object.fromEntries(Object.entries(saved).map(([f, levels]) => [f, Object.fromEntries(Object.entries(levels).map(([level, x]) => [level, x.hero]))]));
  const threads = pool({ start: code.start, program: code.program, hits: true });
  const digest = value => createHash("md5").update(JSON.stringify(value) ?? "").digest("hex");
  /** Site → who computes it: the cheapest first. */
  const users = new Map(), all = [];
  await Promise.all([...jobs(program, list), { name: "tables", args: [], part: "tables", file: "каталог", level: "" }].map(async job => {
    const { value, scenes } = await threads.call(job.name, job.args);
    for (const s of scenes) {
      // One screen is asked for by its name.
      const screen = job.name === "buttons" ? s.id : undefined;
      // A screen that adds nothing new is not in the answer.
      if (screen && !value[screen]) continue;
      const use = { ...job, screen, args: screen ? [...job.args, screen] : job.args, ms: s.ms, expect: digest(screen ? { [screen]: value[screen] } : value) };
      all.push(use);
      for (const site of s.hits) users.set(site, [...users.get(site) ?? [], use]);
    }
  }));
  const constants = new Set(await threads.constants);
  const mine = code.sites.map((s, i) => ({ ...s, i })).filter(s => !words.length || words.some(w => s.file.includes(w)));
  const formula = s => s.kind === "dice" || s.kind === "text";
  const unreached = mine.filter(s => formula(s) && !users.has(s.i) && !constants.has(s.i));
  const reached = mine.filter(s => users.has(s.i)), quiet = [];
  await Promise.all(reached.map(async site => {
    // One hero of every class, on every kind of a screen. The number may not matter to the first ones.
    const kinds = new Map();
    for (const use of users.get(site.i).sort((a, b) => a.ms - b.ms)) {
      const kind = [use.part, use.file.split("/")[0], use.screen].join();
      kinds.set(kind, [...kinds.get(kind) ?? [], use]);
    }
    const tries = [0, 1, 2].flatMap(n => [...kinds.values()].flatMap(list => list[Math.floor(n * list.length / 3)] ?? []));
    // The numbers are asked before the screens: they are quicker and say more.
    tries.sort((a, b) => Number(a.part === "ui") - Number(b.part === "ui"));
    for (const use of new Set(tries)) if ((await threads.call(use.name, use.args, { site: site.i, short: true })).digest !== use.expect) return;
    quiet.push(site);
  }));
  await threads.close();
  // A constant is spoiled before the program is loaded, so every one needs threads of its own.
  const fixed = mine.filter(s => constants.has(s.i) && !users.has(s.i) && s.kind !== "result");
  for (const site of fixed) {
    const spoiled = pool({ start: code.start, program: code.program, site: site.i }, 8);
    const seen = await new Promise(resolve => {
      const order = [...all].sort((a, b) => Number(b.name === "tables") - Number(a.name === "tables") || a.ms - b.ms);
      Promise.all(order.map(use => spoiled.call(use.name, use.args, { short: true }).then(r => { if (r.digest !== use.expect) resolve(true); }))).then(() => resolve(false), () => resolve(true));
    });
    await spoiled.close();
    if (!seen) quiet.push(site);
  }

  const line = s => `  ${s.file}:${s.line}   ${s.kind === "result" ? s.name + " → " : ""}${s.text}`;
  const bad = [...unreached, ...quiet].filter(s => !isKnown(s)).sort((a, b) => a.file < b.file ? -1 : a.file > b.file ? 1 : a.line - b.line);
  const dice = mine.filter(formula).length;
  console.log(`Испорчено по одной: ${reached.length + fixed.length} мест, из них ${reached.concat(fixed).filter(formula).length} ${plural(dice, "формула", "формулы", "формул")} костей из ${dice}, ${((performance.now() - started) / 1000).toFixed(0)} с.`);
  if (!bad.length) { console.log("Слепок заметил каждую, кроме названных с причиной в tools/snapshot/known.mjs."); return 0; }
  const full = join(root, "test-results/snapshot-holes.txt");
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, bad.map(line).join("\n") + "\n");
  console.log(`Не замечено ${bad.length}, из них формул костей ${bad.filter(formula).length}:\n${bad.slice(0, 200).map(line).join("\n")}` + (bad.length > 200 ? `\n… Всё целиком: ${relative(process.cwd(), full)}` : ""));
  return 1;
}

function plural(n, one, few, many) {
  const d = n % 10, t = n % 100;
  return d === 1 && t !== 11 ? one : d > 1 && d < 5 && (t < 12 || t > 14) ? few : many;
}

/** "states/rage/attacks/rapier/hit" → "[rage] attacks/rapier/hit" */
function place(path) {
  return path.replace(/^sheet\//, "").replace(/^states\/([^/]+)\/?/, "[$1] ").replace(/^rests\//, "отдых: ").replace(/^hero\//, "герой: ")
    .replace(/^steps\/(\d+)\//, "[уровень $1] ").replace(/^ui\/([^/]+)\//, (_, screen) => `кнопки${screen === "rested" ? "" : " [" + screen + "]"}: `);
}

function groups(found) {
  const same = new Map();
  for (const f of found) {
    const key = place(f.path) + "   " + f.text;
    same.set(key, [...same.get(key) ?? [], f.file + " " + f.level]);
  }
  return [...same].sort((a, b) => b[1].length - a[1].length);
}

function report(found) {
  const common = groups(found).filter(([, heroes]) => heroes.length > 2).slice(0, 25);
  const lines = common.length ? ["Одинаковое у нескольких героев:", ...common.map(([text, heroes]) => `  ${String(heroes.length).padStart(3)} ×  ${text}`), ""] : [];
  let last;
  for (const f of found) {
    const name = f.level ? f.file + ", уровень " + f.level : f.file;
    if (name !== last) lines.push(last ? "\n" + name : name);
    last = name;
    lines.push(`  ${place(f.path)}   ${f.text}`);
  }
  return lines.join("\n").split("\n");
}

function journal(found, touched, added) {
  const file = join(store, "history.md");
  let head = "";
  try { head = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch { /* no git around */ }
  const id = pinId(JSON.parse(read(join(root, "package.json"))).dependencies["@garizs/dnd-core"]) ?? "?";
  const version = core ? "другая копия" : id.includes("-rework.") ? id : id.slice(0, 7);
  const date = today.toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" }).replace(" г.", " года");
  const rows = groups(found).slice(0, 12).map(([text, heroes]) => {
    const [where, change] = text.split("   ");
    const cut = s => s.length > 160 ? s.slice(0, 157) + "…" : s;
    return `| ${heroes.length} | \`${cut(where).replaceAll("|", "\\|")}\` | \`${cut(change).replaceAll("|", "\\|").replaceAll("`", "'")}\` |`;
  });
  const entry = [`## ${date}`, "", `**Причина.** ${reason}`, "", `Лист после \`${head}\`, Core \`${version}\`. ${[added && `Новых героев: ${added}.`, found.length && `Изменилось значений: ${found.length}, героев: ${touched}.`].filter(Boolean).join(" ")}`,
    ...(rows.length ? ["", "| Героев | Где | Было → стало |", "| ---: | --- | --- |", ...rows] : []), ...(groups(found).length > 12 ? ["", `Ещё ${groups(found).length - 12} видов изменений — в самих файлах героев.`] : [])].join("\n");
  const title = "# Почему менялся слепок листа\n\nНовые записи сверху. Пишет `npm run snapshot:write`, руками не правится.\n";
  const before = existsSync(file) ? read(file).slice(title.length).trim() : "";
  writeFileSync(file, title + "\n" + entry + "\n" + (before ? "\n" + before + "\n" : ""));
}
