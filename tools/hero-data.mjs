// Сведения о росте героя для Core и сервера. Включаются только номера, числа и закрытые перечисления.
// В каталоге листа бывают личные дополнения. На сервер попадает только проверяемая общая часть.
import { readFileSync, writeFileSync } from "node:fs";
const read = name => JSON.parse(readFileSync(new URL("../src/data/gen/" + name + ".json", import.meta.url), "utf8"));
const pick = (o, keys) => Object.fromEntries(keys.split(" ").filter(k => o[k] != null).map(k => [k, o[k]]));
const levelRows = rows => rows.filter(r => r.level <= 12).map(r => pick(r, "level features"));
const keep = new Set(["ability", "abilityChoice", "featChoice", "featureChoice", "skillChoice", "expertiseChoice", "toolChoice", "prof", "saveProf"]);
const fields = "ability abilities ids n value from saveProf max";
const effects = o => o.effects?.some(e => keep.has(e.k)) ? { effects: o.effects.map(e => keep.has(e.k) ? pick(e, "k " + fields) : null) } : {};
const lines = [
  "// Создаёт dnd-sheet/tools/hero-data.mjs. PHB 2014 с. 11–15, 46–119, 144–149, 163–165. Таблицы дополнений по source классов и умений.",
  'import type { WeaponData } from "../catalog.js";',
  'import type { Advancement } from "../progression.js";',
  'import type { Heritage } from "./heroBuild.js";',
];
function records(name, type, rows, fields) {
  lines.push("export const " + name + ": Record<string, " + type + "> = {");
  for (const row of rows) {
    const v = fields(row);
    if (v !== undefined) lines.push("  " + JSON.stringify(row.id) + ": " + JSON.stringify(v) + ",");
  }
  lines.push("};");
}
records("classes", 'Advancement["classes"][string] & { saves: string[]; profs: string[]; multiProfs: string[]; die: number; ability?: string }',
  read("classes"), c => ({ ...pick(c, "saves profs multiProfs"), die: c.hitDie, ability: c.casting?.ability, levels: levelRows(c.levels) }));
records("subclasses", 'Advancement["subclasses"][string] & { cls: string; ability?: string }',
  read("subclasses"), s => ({ cls: s.class, ability: s.casting?.ability, levels: levelRows(s.levels) }));
records("features", 'Advancement["features"][string]', read("features").filter(f => f.level <= 12), f =>
  ({ ...pick(f, "id class level optional parent invocations"), ...(f.choice?.kind === "feature" && { choice: f.choice }), ...effects(f) }));
for (const name of ["races", "subraces", "traits", "feats", "backgrounds"]) records(name, "Heritage", read(name), row =>
  ({ ...pick(row, "race speed languages traits bonuses bonusChoice profs profChoice replaceBonuses removeTraits options"), ...effects(row) }));
records("weaponData", "WeaponData & {weight:number}", read("equipment"), e => e.weapon ? { ...e.weapon, weight: e.weight } : undefined);
records("spellLists", "readonly string[]", read("spells"), s => s.level <= 6 ? s.classes : undefined);
writeFileSync(new URL("../../dnd-core/src/engine/heroData.ts", import.meta.url), lines.join("\n") + "\n");
