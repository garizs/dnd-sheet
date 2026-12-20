// Source data for the offline audit. Do not bundle these dictionaries in the sheet.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = file => readFileSync(new URL("../../" + file, import.meta.url), "utf8");
const json = file => JSON.parse(read(file));
const gen = table => json("src/data/gen/" + table + ".json");
const lookup = table => new Map(gen(table).map(r => [r.id,r]));
const registry = table => json("docs/mobile/registry/" + table + ".json");
const cells = line => line.split("|").slice(1,-1).map(s => s.trim());
const table = file => new Map(read("docs/mobile/" + file + ".md").split("\n")
  .filter(line => line.startsWith("| ") && line.charCodeAt(2) === 96)
  .map(line => [line.split(String.fromCharCode(96))[1],cells(line)]));
const clean = str => str?.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/\s*\x60[^\x60]+\x60/g,"").trim();
const school = { evocation:"Воплощение", conjuration:"Вызов", abjuration:"Ограждение", transmutation:"Преобразование",
  enchantment:"Очарование", necromancy:"Некромантия", divination:"Прорицание", illusion:"Иллюзия" };
const gearType = {
  weapon:"Оружие", armor:"Доспехи", "adventuring-gear":"Снаряжение", tools:"Инструменты",
  "mounts-and-vehicles":"Транспорт и скакуны", ammunition:"Боеприпасы", "wondrous-items":"Чудесные предметы",
  rod:"Жезлы", potion:"Зелья", ring:"Кольца", scroll:"Свитки", staff:"Посохи", wand:"Волшебные палочки",
};
const reserve = {
  "spell-slot":"Ячейки заклинаний", "pact-magic":"Ячейки договора", inspiration:"Вдохновение от мастера",
  "infusion-mind-sharpener":"Усилитель разума", "artificer-infuse-item":"Инфузии предметов",
  "scribes-awakened-spellbook":"Пробуждённая книга заклинаний",
};
function resources() {
  const map = new Map();
  const sections = read("docs/mobile/resource-index.md").split(/^## /m).slice(1,5);
  for (const [i,section] of sections.entries()) {
    for (const line of section.split("\n").filter(l => l.startsWith("| ") && l.includes(String.fromCharCode(96)))) {
      const row = cells(line);
      const id = row[0].split(String.fromCharCode(96))[1];
      const name = i === 0 ? row[2] : i === 3 ? row[3] : clean(row[0]);
      map.set(id, { name, family:clean(row[1]), detail:i === 3 ? "Порог уровня — " + row[2] : "" });
    }
  }
  return map;
}

export function labels({bindings}) {
  const out = new Map();
  const classes = lookup("classes");
  const backgrounds = lookup("backgrounds");
  const sub = lookup("subclasses");
  const races = lookup("races");
  const damage = table("damage");
  const spells = table("spell-icons");
  const badges = table("badges");
  const resource = resources();
  function put(key, name, category, family, detail, options = {}) {
    assert(!out.has(key), "Repeated semantic key " + key);
    assert(name && category && family, "Missing label for " + key);
    out.set(key, { name, category, family, detail:detail || "", ...options });
  }
  for (const c of [...classes.values(), ...sub.values()]) {
    const owner = c.class && classes.get(c.class);
    put("badge:" + c.id, c.name, "Эмблемы", owner?.name ?? "Классы", badges.get(c.id)?.[3], { subclass:!!owner });
  }
  for (const b of backgrounds.values()) {
    put("background:" + b.id, b.name, "Предыстории", "Происхождение", b.feature?.name);
  }
  for (const r of [...races.values(), ...gen("subraces")]) {
    put("race:" + r.id, r.name, "Расы", r.race ? races.get(r.race)?.name : "Основные расы", "", { subrace:!!r.race });
  }
  for (const s of gen("spells")) {
    const level = s.level ? s.level + "-й круг" : "Заговор";
    put("spell:" + s.id, s.name, "Заклинания", school[s.school],
      [level, s.conc && "Концентрация", clean(spells.get(s.id)?.[4])].filter(Boolean).join(" · "), { concentration:!!s.conc });
  }
  const attacks = new Map();
  for (const b of json("src/data/beasts.json")) {
    put("beast:" + b.id, b.name, "Дикий облик", b.elemental ? "Стихии" : "Звери", "Облик друида");
    for (const a of b.attacks) {
      if (!attacks.has(a.id)) attacks.set(a.id, { name:a.name, forms:[] });
      const act = attacks.get(a.id);
      assert.equal(a.name, act.name, a.id);
      act.forms.push(b.name);
    }
  }
  for (const [id, act] of attacks) {
    put("beastact:" + id, act.name, "Действия облика", "Дикий облик", act.forms.join(", "));
  }
  const standard = lookup("equipment");
  const magic = lookup("magicItems");
  for (const row of registry("gear")) {
    const regular = row.catalog === "equipment";
    const item = (regular ? standard : magic).get(row.id);
    assert(item, row.id);
    assert.equal(row.name, item.name, row.id);
    const base = row.previewBase && standard.get(row.previewBase);
    const key = "item:" + row.id;
    const detail = row.groupOnly ? "Заголовок семейства. Игрок выбирает один из вариантов." :
      base ? "До выбора основы показан предмет «" + base.name + "»." :
      bindings[key].previousStatus ? "" : row.rationale;
    put(key, row.name, regular ? "Снаряжение" : "Магические предметы", gearType[item.cat], detail,
      { groupOnly:!!row.groupOnly, basis:row.previewBase, weapon:item.cat === "weapon", regular });
  }
  for (const key of Object.keys(bindings)) {
    const [prefix, id] = key.split(":");
    if (prefix === "condition") put(key, id === "concentration" ? "Концентрация" : damage.get(id)?.[1],
      "Состояния", "Эффекты", clean(damage.get(id)?.[3]));
    if (prefix === "damage") put(key, damage.get(id)?.[1], "Типы урона", "Урон", "");
    if (prefix === "die") {
      const [, n, material] = /^D(\d+)(?:_(\w+))?$/.exec(id);
      const family = material === "Physical" ? "Физический урон" : material === "Healing" ? "Лечение" :
        material ? damage.get(material.toLowerCase())?.[1] : "Проверка";
      put(key, "Кость к" + n + " · " + family, "Кости", family, "");
    }
  }
  const context = suffix => {
    if (classes.has(suffix)) return classes.get(suffix).name;
    if (suffix === "unicorn") return "Дух единорога";
    if (suffix === "melee") return "Ближний бой";
    if (suffix === "ranged") return "Дальний бой";
    const [type, area] = suffix.split("/");
    return [damage.get(type)?.[1], {line:"линия", cone:"конус"}[area]].filter(Boolean).join(" · ");
  };
  const live = lookup("features");
  const feats = lookup("feats");
  const traits = lookup("traits");
  for (const row of [...registry("features"), ...registry("other-actions")]) {
    const [prefix,id] = row.id.split(":");
    const owner = id ? (prefix === "feat" ? feats : traits).get(id) : live.get(row.id);
    if (prefix !== "base") assert(owner, "No ability owner " + row.id);
    const base = "feature:" + row.id;
    const category = {feat:"Черты", trait:"Расовые особенности", base:"Общие действия"}[prefix] ?? "Классовые умения";
    const family = row.class ? [classes.get(row.class)?.name, sub.get(row.subclass)?.name].filter(Boolean).join(" · ") : category;
    const meta = { role:row.role, classId:row.class, owner:row.id, economy:row.economy };
    put(base, row.name, category, family, row.role === "fold" ? "Служебный этап развития без отдельного действия." : "", meta);
    for (const variant of row.variants) {
      const name = variant.name === row.name ? variant.name : row.name + " · " + variant.name;
      put(base + "#" + variant.index, name, category, family, "Вариант " + (variant.index + 1),
        { ...meta, variant:variant.index, economy:variant.economy });
    }
    const contexts = row.id === "sneak-attack" ? ["ranged", "melee"] : Object.keys(row.contexts ?? {});
    for (const suffix of contexts) {
      assert(context(suffix), suffix);
      put(base + "/" + suffix, row.name + " · " + context(suffix), category, family, "", { ...meta, context:suffix });
    }
  }
  put("feature:unarmed-strike", "Безоружный удар", "Общие действия", "Атаки", "");
  for (const [key, b] of Object.entries(bindings)) {
    if (!key.startsWith("resource:")) continue;
    const id = key.slice("resource:".length);
    const row = resource.get(id);
    const owner = out.get(b.origin);
    put(key, row?.name ?? reserve[id] ?? owner?.name, "Запасы", row?.family || owner?.family || "Счётчики",
      row?.detail ?? "", { owner:owner ? b.origin : undefined });
  }
  assert.deepEqual([...out.keys()].sort(), Object.keys(bindings).sort());
  return out;
}
