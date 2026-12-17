import { readFileSync, readdirSync } from "node:fs";
import { registerHooks } from "node:module";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const root = resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const json = args.includes("--json");
const dirs = args.filter((arg) => arg !== "--json");
if (dirs.length !== 1) throw new Error("Usage: node tools/audit-catalog.mjs <SRD export directory> [--json]");
const srd = resolve(dirs[0]);

// Resolve the extensionless imports in the same batch index the personal sheet uses.
const index = pathToFileURL(join(root, "src/data/acts/index.ts")).href;
const hook = registerHooks({
  resolve(specifier, context, next) {
    return next(context.parentURL === index && specifier.startsWith("./") ? `${specifier}.ts` : specifier, context);
  },
});
const { ACTS } = await import(index);
hook.deregister();
const srdActs = JSON.parse(readFileSync(join(srd, "acts.ts"), "utf8").replace(/^export const ACTS = /, ""));

const textField = /^(?:name|desc|flavor|age|alignment|sizeDesc|languageDesc|size|cast|range|dur|mat|higher|comp|prereqText|rarityName|instr|short|tagline|about|roles|term|text|summary|area|duration|when)(?:\.\[\])?$/;
const textNested = /^(?:feature\.(?:name|desc\.\[\])|aoe\.name|effects\.\[\]\.(?:label|name|note)|quickBuild\.note|stats\.\[\]\.(?:label|value)|(?:save\.effect|cost\.label|dice\.label))$/;
const english = /[A-Za-z][A-Za-z'-]*/g;
const expressions = /\{[^}]+\}|\b\d*d\d+\b|\bSRD 5\.1\b/gi;

function strings(value, path = "") {
  if (typeof value === "string") return value.trim() ? [[path, value]] : [];
  if (value === null || typeof value !== "object") return [];
  if (Array.isArray(value)) return value.flatMap((child) => strings(child, path ? `${path}.[]` : ""));
  return Object.entries(value).flatMap(([key, child]) => strings(child, path ? `${path}.${key}` : key));
}

function rows(value) {
  if (Array.isArray(value)) return value.map((row, index) => [row.id ?? row.term ?? String(index), row]);
  return Object.entries(value);
}

function inventory(gen, actions) {
  const categories = {};
  for (const file of readdirSync(gen).filter((name) => name.endsWith(".json"))) {
    const name = file.slice(0, -5);
    const value = JSON.parse(readFileSync(join(gen, file), "utf8"));
    if (name === "ref" || name === "guide") {
      for (const [key, child] of Object.entries(value)) categories[`${name}.${key}`] = rows(child);
    } else {
      categories[name] = rows(value);
    }
  }
  categories.actions = Object.entries(actions).flatMap(([key, value]) =>
    (Array.isArray(value) ? value : [value]).map((card, index) => [`${key}#${index}`, card]),
  );
  return Object.fromEntries(Object.entries(categories).map(([category, entries]) => {
    const fields = {};
    const candidates = [];
    const withoutTranslation = [];
    const englishAliases = [];
    for (const [id, value] of entries) {
      if (value.tr === false) withoutTranslation.push(id);
      for (const [path, text] of strings(value)) {
        if (path === "en") englishAliases.push(id);
        const display = textField.test(path) || textNested.test(path) || (category === "ref.categories" && path === "");
        if (!display) continue;
        const field = path || "(value)";
        fields[field] = (fields[field] ?? 0) + 1;
        const latin = text.replace(expressions, "").match(english);
        if (latin) candidates.push({ id, field, text, latin });
      }
    }
    return [category, { ids: entries.map(([id]) => id), fields, withoutTranslation, englishAliases, candidates }];
  }));
}

const inventories = {
  personal: inventory(join(root, "src/data/gen"), ACTS),
  srd: inventory(join(srd, "gen"), srdActs),
};

if (json) {
  console.log(JSON.stringify(inventories, null, 2));
} else {
  console.log("Категория | Записи (личный / SRD) | Текстовые поля (числа значений, личный / SRD) | Латиница (кандидаты)");
  for (const [category, personal] of Object.entries(inventories.personal)) {
    const game = inventories.srd[category];
    const fields = Object.entries(personal.fields).map(([field, count]) => `${field} ${count}/${game.fields[field] ?? 0}`);
    console.log(`${category} | ${personal.ids.length}/${game.ids.length} | ${fields.join(", ") || "—"} | ${personal.candidates.length}/${game.candidates.length}`);
  }
}

if (Object.values(inventories).some((mode) => Object.values(mode).some((category) =>
  category.withoutTranslation.length || category.candidates.length
))) {
  process.exitCode = 1;
}
