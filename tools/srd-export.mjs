import { existsSync, mkdirSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";

const root = resolve(import.meta.dirname, "..");
const outside = (path) => {
  const rel = relative(root, path);
  return rel === ".." || rel.startsWith(".." + sep) || isAbsolute(rel);
};

// Do not merge with another export or with the working sheet. Check the real
// ancestor as well, since a Windows junction can point back into the checkout.
export function destination(path) {
  if (!isAbsolute(path)) throw new Error("Укажите абсолютный путь к новой папке для SRD.");
  const dir = resolve(path);
  if (existsSync(dir)) throw new Error("Папка для экспорта SRD уже существует.");
  let parent = dirname(dir);
  while (!existsSync(parent)) {
    if (dirname(parent) === parent) throw new Error("Не найден диск для экспорта SRD.");
    parent = dirname(parent);
  }
  if (!outside(dir) || !outside(realpathSync(parent))) {
    throw new Error("Для экспорта SRD нужна папка вне проекта листа.");
  }
  return dir;
}

// Only the reviewed translation batches, in the same order as the full build.
// Adding a local JSON file to data/ru/parts must not change the public catalog.
export const parts = Object.entries({
  equipment: 12, "features-1": 12, "features-2": 11, "magic-items-1": 10,
  "magic-items-2": 10, misc: 8, "spells-1": 4, "spells-2": 4, "spells-3": 5,
  "spells-4": 5, "spells-5": 5, "spells-6": 4,
}).flatMap(([name, n]) => Array.from({ length: n }, (_, i) => `${name}.${String(i + 1).padStart(2, "0")}.json`));

const batches = { core: "CORE", "classes-a": "CLASSES_A", "classes-b": "CLASSES_B", "feats-races": "FEATS_RACES" };
const reference = ["Alignments", "Conditions", "Languages", "Skills"];
const english = [
  ...reference, "Backgrounds", "Classes", "Damage-Types", "Equipment", "Equipment-Categories",
  "Feats", "Features", "Levels", "Magic-Items", "Proficiencies", "Races", "Spells", "Subclasses",
  "Subraces", "Traits", "Weapon-Properties",
];
export const inputs = new Set([
  "data/srd-errata.json", "data/srd-patches.json",
  ...english.map((name) => "sources/srd/en/5e-SRD-" + name + ".json"),
  ...reference.map((name) => "sources/srd/ru/5e-SRD-" + name + ".json"),
  ...parts.map((name) => "data/ru/parts/" + name),
  ...Object.keys(batches).map((name) => "src/data/acts/" + name + ".ts"),
]);

export function source(file) {
  if (!inputs.has(relative(root, file).split(sep).join("/"))) throw new Error("Неизвестный источник данных SRD.");
  if (relative(file, realpathSync(file))) throw new Error("Ссылки на другие файлы запрещены в экспорте SRD.");
  return file;
}

const baseActions = [
  "dash", "disengage", "dodge", "help", "hide", "ready", "search",
  "use-object", "grapple", "shove", "opportunity-attack",
].map((id) => "base:" + id);

export async function exportCards(dir, catalog) {
  for (const category of ["spells", "classes", "subclasses", "features", "races", "subraces", "traits", "feats", "backgrounds"]) {
    const rows = catalog[category];
    if (!rows.length || rows.some((row) => row.source !== "srd")) throw new Error("Проверьте SRD " + category);
  }
  const allowed = new Set(catalog.features.map((f) => f.id));
  for (const row of [...catalog.classes, ...catalog.subclasses]) {
    if (row.levels.some((l) => l.features.some((id) => !allowed.has(id)))) {
      throw new Error("В уровнях классов есть ссылка на умение вне SRD.");
    }
  }
  for (const row of catalog.traits) allowed.add("trait:" + row.id);
  for (const row of catalog.feats) allowed.add("feat:" + row.id);
  for (const id of baseActions) allowed.add(id);

  // Do not load the all-books index. The four source modules also contain
  // non-SRD cards, so admit individual keys only after building the SRD catalog.
  const cards = {};
  for (const [name, key] of Object.entries(batches)) {
    const file = source(join(root, "src/data/acts", name + ".ts"));
    const batch = (await import(pathToFileURL(file)))[key];
    for (const [id, card] of Object.entries(batch)) {
      if (allowed.has(id)) cards[id] = card;
    }
  }
  if (![...baseActions, "martial-arts"].every((id) => cards[id])) throw new Error("Не собраны карточки действий SRD.");
  mkdirSync(dirname(dir), { recursive: true });
  mkdirSync(dir);
  writeFileSync(join(dir, "acts.ts"), "export const ACTS = " + JSON.stringify(cards), { flag: "wx" });
}
