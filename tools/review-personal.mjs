import { readFileSync, readdirSync } from "node:fs";
import { registerHooks } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { parseSync } from "vite";
import { mobileOpportunityAttack } from "../src/data/acts/feats-races.ts";

const root = join(import.meta.dirname, "..");
const read = (file) => readFileSync(join(root, file), "utf8");
const json = (file) => JSON.parse(read(file));
const files = (dir) => readdirSync(join(root, dir), { recursive: true })
  .filter((file) => file.endsWith(".json")).sort();
const args = process.argv.slice(2);
if (args.some((arg) => arg !== "--json")) throw Error("Поддерживается только параметр --json.");

const actionsPath = pathToFileURL(join(root, "src/data/acts/index.ts")).href;
const hook = registerHooks({
  resolve(specifier, context, next) {
    return next(context.parentURL === actionsPath && specifier.startsWith("./") ? `${specifier}.ts` : specifier, context);
  },
});
const { ACT_BATCHES } = await import(actionsPath);
hook.deregister();

const sections = {
  classes: ["name", "desc", "hitDie", "saves", "casting", "multiclass", "multiSkill", "multiProfs", "startEquip", "profs", "skillChoice", "levels"],
  subclasses: ["name", "flavor", "desc", "class", "spells", "spellMode", "casting", "effects"],
  features: ["name", "desc", "level", "class", "subclass", "choice", "effects", "prereq", "parent", "optional"],
  spells: ["name", "desc", "higher", "cast", "range", "dur", "mat", "comp", "level", "school", "conc", "ritual", "classes", "subclasses", "attack", "dmg", "heal", "save", "aoe", "effects"],
  races: ["name", "desc", "size", "speed", "bonuses", "bonusChoice", "languages", "languageChoice", "profs", "traits", "effects"],
  subraces: ["name", "desc", "race", "bonuses", "traits", "profs", "languageChoice", "speed", "replaceBonuses", "removeTraits", "effects"],
  traits: ["name", "desc", "profs", "profChoice", "options", "spellOptions", "damageType", "breath", "parent", "effects"],
  backgrounds: ["name", "desc", "feature", "profs", "languageChoice", "equipment", "gold", "effects"],
  feats: ["name", "desc", "prereqText", "prereq", "effects"],
};
const textKeys = /^(?:name|desc|flavor|cast|range|dur|mat|comp|higher|prereqText|size|note|label|when|effect|summary|area|duration|about|tagline|roles|term|text)$/;
const expression = /\{[^}]+\}|\b\d*d\d+\b|\b(?:SRD|PHB|DMG|MM|XGE|TCE|SCAG|EEPC|VGM|MTF)\b/gi;
const recognizedCast = new Map([
  ["1 action", "1 действие"], ["1 bonus action", "1 бонусное действие"], ["1 reaction", "1 реакция"],
]);
const stats = {};
const issues = [];
const candidates = [];
function stat(key) {
  return stats[key] ??= { rows: 0, text: 0, comparedText: 0, sameText: 0, comparedFields: 0, sameFields: 0 };
}
function textLeaves(value, path = "", isText = false) {
  if (Array.isArray(value)) return value.flatMap((item, index) => textLeaves(item, `${path}[${index}]`, isText));
  if (value && typeof value === "object") {
    return Object.entries(value).flatMap(([key, child]) => {
      const externalEffectKey = /^effects\[\d+\]$/.test(path) && (key === "when" || key === "range");
      const printedStat = /^stats\[\d+\]$/.test(path) && key === "value";
      return textLeaves(child, path ? `${path}.${key}` : key, (textKeys.test(key) || printedStat) && !externalEffectKey);
    });
  }
  return isText && typeof value === "string" && value.trim() ? [[path, value]] : [];
}
function inventory(count, record, where) {
  const texts = textLeaves(record);
  count.rows++;
  count.text += texts.length;
  for (const [field, value] of texts) {
    const latin = value.replace(expression, "").match(/[A-Za-z][A-Za-z'-]*/g);
    if (latin) candidates.push({ where, field, value, latin });
  }
}
function compare(count, where, field, expected, actual, nTexts = 0) {
  count.comparedFields++;
  count.comparedText += nTexts;
  if (isDeepStrictEqual(expected, actual)) {
    count.sameFields++;
    count.sameText += nTexts;
  } else issues.push({ where, field, expected, actual: actual ?? null });
}

const gen = Object.fromEntries(Object.keys(sections).map((section) =>
  [section, new Map(json(`src/data/gen/${section}.json`).map((row) => [row.id, row]))],
));
const owners = new Map();
function reviewBook(section, row, file, context = {}) {
  const record = gen[section].get(row.id);
  const where = `${file}:${row.id}`;
  const count = stat(section);
  const known = { ...context, ...row };
  if (["features", "traits", "feats"].includes(section)) {
    owners.set(section === "features" ? row.id : `${section.slice(0, -1)}:${row.id}`, { row: known, where });
  }
  const { features: nested, ...fields } = known;
  inventory(count, fields, where);
  if (!record) issues.push({ where, field: "id", expected: row.id, actual: null });
  else {
    compare(count, where, "source", file.split("/")[0], record.source);
    compare(count, where, "en", known.en, record.en);
    for (const key of sections[section]) {
      if (known[key] === undefined) continue;
      const actual = key === "aoe" && record.aoe ? Object.fromEntries(Object.entries(record.aoe).filter(([field]) => field !== "name")) : record[key];
      const expected = section === "subraces" && key === "desc" ? known.desc.join("\n")
        : section === "feats" && file === "phb/feats.json" && row.id === "mobile" && key === "desc"
          ? [...known.desc.slice(0, 2), mobileOpportunityAttack, ...known.desc.slice(3)]
        : key === "cast" ? recognizedCast.get(known.cast) ?? known.cast
        : key === "classes" ? [...new Set([...known.classes, ...(classSpells.get(row.id) ?? [])])]
        : key === "levels" ? known.levels.map((level) => ({
          level: level.level, prof: level.prof ?? Math.ceil(level.level / 4) + 1,
          features: level.features ?? [], asi: 0, cs: level.cs ?? null,
          spell: level.spell ? {
            cantrips: level.spell.cantrips ?? 0, known: level.spell.known ?? null,
            slots: Array.from({ length: 9 }, (_, index) => level.spell.slots?.[index] ?? 0),
          } : null,
        }))
        : key === "choice" && known.choice && options.has(row.id)
          ? { ...known.choice, options: [...(known.choice.options ?? []), ...options.get(row.id)] }
        : known[key];
      compare(count, where, key, expected, actual, textLeaves({ [key]: known[key] }).length);
    }
  }
  for (const feature of nested ?? []) {
    reviewBook("features", feature, file, { class: section === "classes" ? row.id : row.class, subclass: section === "subclasses" ? row.id : undefined });
  }
}

const bookFiles = files("data/books");
const books = bookFiles.map((file) => [file.replaceAll("\\", "/"), json(`data/books/${file}`)]);
const classSpells = new Map();
const options = new Map();
let expansions = 0;
for (const [file, book] of books) {
  for (const list of book.classSpells ?? []) {
    for (const id of list.spells) {
      classSpells.set(id, [...(classSpells.get(id) ?? []), list.class]);
      compare(stat("classSpells"), `${file}:${list.class}`, id, true, gen.spells.get(id)?.classes.includes(list.class));
      expansions++;
    }
  }
  const features = [...book.features ?? [], ...[...book.subclasses ?? [], ...book.classes ?? []].flatMap((row) => row.features ?? [])];
  for (const feature of features) {
    for (const parent of feature.addTo ?? []) {
      options.set(parent, [...(options.get(parent) ?? []), feature.id]);
      const record = gen.features.get(parent);
      compare(stat("featureOptions"), `${file}:${feature.id}`, parent, true, (record?.invocations ?? record?.choice?.options)?.includes(feature.id));
    }
  }
}
for (const [file, book] of books) for (const section of Object.keys(sections)) {
  for (const row of book[section] ?? []) reviewBook(section, row, file);
}

const guide = json("src/data/gen/guide.json");
const guideFiles = files("data/guide");
for (const file of guideFiles) {
  const section = file.split(/[.-]/)[0];
  const count = stat(`guide.${section}`);
  for (const [id, row] of Object.entries(json(`data/guide/${file}`))) {
    const where = `data/guide/${file}:${id}`;
    inventory(count, row, where);
    compare(count, where, "record", row, guide[section]?.[id], textLeaves(row).length);
  }
}
const glossary = [...read("data/guide/glossary.md").matchAll(/^- \*\*(.+?)\*\* — (.+)$/gm)]
  .map((match) => ({ term: match[1], text: match[2].trim() }));
for (const [index, row] of glossary.entries()) {
  const count = stat("guide.glossary");
  const where = `data/guide/glossary.md:${row.term}`;
  inventory(count, row, where);
  compare(count, where, "record", row, guide.glossary[index], textLeaves(row).length);
}

const ownerSections = { trait: "traits", feat: "feats" };
let bookActions = 0;
let unpairedActions = 0;
let saveChecks = 0;
let restChecks = 0;
let constantChecks = 0;
const semanticCandidates = [];
const explicitNumbers = [
  ["range", /^(\d+)\s*фт\.?$/, /(?:в пределах|до|на расстояни[ие])\s+(\d+)\s+фут/gi],
  ["duration", /^(?:до\s+)?(\d+)\s+минут\S*$/, /(\d+)\s+минут/gi],
  ["area", /^(\d+)\s*фт\.?$/, /(?:радиусом|радиусе)\s+(\d+)\s+фут/gi],
];
const abilities = {
  str: /\bSTR\b|(?<![А-ЯЁ])СИЛ(?![А-ЯЁ])|Силы/i,
  dex: /\bDEX\b|(?<![А-ЯЁ])ЛОВ(?![А-ЯЁ])|Ловкости/i,
  con: /\bCON\b|(?<![А-ЯЁ])ТЕЛ(?![А-ЯЁ])|Телосложения/i,
  int: /\bINT\b|(?<![А-ЯЁ])ИНТ(?![А-ЯЁ])|Интеллекта/i,
  wis: /\bWIS\b|(?<![А-ЯЁ])МДР(?![А-ЯЁ])|Мудрости/i,
  cha: /\bCHA\b|(?<![А-ЯЁ])ХАР(?![А-ЯЁ])|Харизмы/i,
};
const seenActions = new Map();
for (const [batch, actions] of Object.entries(ACT_BATCHES)) {
  for (const [key, value] of Object.entries(actions)) {
    const where = `src/data/acts/${batch}.ts:${key}`;
    if (seenActions.has(key)) issues.push({ where, field: "action", expected: "Один источник карточки", actual: seenActions.get(key) });
    seenActions.set(key, where);
    const [type, id] = key.split(":");
    const owner = owners.get(key) ?? (type === "base" ? undefined : gen[ownerSections[type] ?? "features"].get(id ?? type));
    for (const [index, card] of (Array.isArray(value) ? value : [value]).entries()) {
      const authored = owners.get(key);
      if (authored) {
        bookActions++;
        const desc = (authored.row.desc ?? []).join(" ");
        const saves = new Set([...desc.matchAll(/спасброс(?:ок|ка|ке|ком)\s+(\S+)/gi)].flatMap((match) =>
          Object.entries(abilities).filter(([, pattern]) => pattern.test(match[1])).map(([ability]) => ability),
        ));
        if (card.save && saves.size === 1) {
          saveChecks++;
          if (!saves.has(card.save.ability)) {
            semanticCandidates.push({ where, index, owner: authored.where, field: "save.ability", book: [...saves][0], card: card.save.ability });
          }
        }
        const resource = authored.row.effects?.find((effect) => effect.k === "resource" && effect.id === key);
        if (resource && card.uses) {
          restChecks++;
          if (resource.reset !== card.uses.reset) {
            semanticCandidates.push({ where, index, owner: authored.where, field: "uses.reset", book: resource.reset, card: card.uses.reset });
          }
        }
        for (const [field, cardPattern, prosePattern] of explicitNumbers) {
          const number = card[field]?.match(cardPattern)?.[1];
          const values = new Set([...desc.matchAll(prosePattern)].map((match) => match[1]));
          if (!number || values.size !== 1) continue;
          constantChecks++;
          if (!values.has(number)) {
            semanticCandidates.push({ where, index, owner: authored.where, field, book: [...values][0], card: number });
          }
        }
      }
      if (!owner && type !== "base") unpairedActions++;
      inventory(stat(owners.has(key) ? "actions.book" : owner || type === "base" ? "actions.other" : "actions.unpaired"), card, `${where}#${index}`);
    }
  }
}

const { program, errors } = parseSync("acts.ts", read("src/rules/acts.ts"));
if (errors.length) throw Error("Не удалось разобрать базовые действия.");
const base = program.body.flatMap((node) => node.declaration?.declarations ?? [])
  .find((node) => node.id.name === "BASE_ACTIONS")?.init;
if (base?.type !== "ArrayExpression") throw Error("Не найден список базовых действий.");
function literal(node) {
  if (node.type === "Literal") return node.value;
  if (node.type === "ArrayExpression") return node.elements.map(literal);
  if (node.type === "ObjectExpression") return Object.fromEntries(node.properties.map((prop) => [prop.key.name, literal(prop.value)]));
  throw Error("В базовом действии найдено вычисляемое поле.");
}
for (const node of base.elements) {
  const row = literal(node);
  inventory(stat("actions.base"), row, `src/rules/acts.ts:${row.id}`);
}

const report = {
  bookFiles: bookFiles.length, guideFiles: guideFiles.length + 1, expansions, bookActions,
  unpairedActions, saveChecks, restChecks, constantChecks, stats, issues, candidates, semanticCandidates,
};
if (args.includes("--json")) console.log(JSON.stringify(report, null, 2));
else {
  console.table(stats);
  console.log(`Книги: ${report.bookFiles}. Файлы памятки: ${report.guideFiles}. Связи списков заклинаний: ${expansions}.`);
  console.log(`Расхождения проекции: ${issues.length}. Кандидаты с латиницей: ${candidates.length}. Действия без записи владельца: ${unpairedActions}.`);
  console.log(`Парные проверки действий: характеристики спасброска — ${saveChecks}, восстановление ресурса — ${restChecks}, дальность, радиус и длительность — ${constantChecks}. Кандидаты: ${semanticCandidates.length}.`);
  for (const issue of issues) console.log(issue.where, issue.field);
  for (const candidate of candidates) console.log(candidate.where, candidate.field, candidate.latin.join(", "));
  for (const candidate of semanticCandidates) console.log(candidate.where, candidate.field, candidate.book, candidate.card);
}
if (issues.length || candidates.length || unpairedActions) process.exitCode = 1;
