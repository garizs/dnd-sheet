import { catalogFor } from "../data/personal";
import type { Catalog } from "../data/catalog";
import type { Character, InvItem } from "../rules/character";
import { equipmentAction, type EquipmentAction } from "../rules/itemEquipment";
import { ABILITIES } from "../rules/types";
import { abilityShort, derive, inventoryName, itemBase, type Sheet } from "../rules/derive";
import { clean } from "../rules/running";
import { heroProfile } from "./profile";

// What an edit has changed, for the journal of the GM. The table itself compares the level, hit points, armour class and
// the spells of the profile, see changesOf in hero-accept.ts there. Here is the rest, and nothing twice.
// Names come from the catalogue, never from the owner: a thing he has named himself is told by its kind.

const maxLines = 12, maxLength = 160, shown = 6;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** «книга: + Щит, + Сон и ещё 2». Not one word is cut in the middle, except a name that is too long alone. */
function line(title: string, parts: string[]): string[] {
  if (!parts.length) return [];
  const head = title && title + ": ", room = maxLength - 12;
  let text = head + parts[0], n = 1;
  while (n < Math.min(shown, parts.length) && text.length + 2 + parts[n].length <= room) text += ", " + parts[n++];
  return [clean(text, room) + (n < parts.length ? ` и ещё ${parts.length - n}` : "")];
}
/** Both sides by name: a name that has several sources is one. */
function differ(before: Iterable<string>, after: Iterable<string>): string[] {
  const old = new Set(before), now = new Set(after);
  return [...[...now].filter(name => !old.has(name)).map(name => "+ " + name), ...[...old].filter(name => !now.has(name)).map(name => "− " + name)];
}
const step = (what: string, from: number, to: number) => from === to ? [] : [`${what} ${from} → ${to}`];

// ── The things ──

function thingName({ stats, ...item }: InvItem, cat: Catalog): string {
  if (item.custom) return "своя вещь";
  const { name: _own, ...numbers } = stats ?? {};
  return inventoryName({ ...item, stats: numbers }, cat);
}

/** Everything else is put on. */
const places: Partial<Record<EquipmentAction["kind"], string>> = { hold: "в руках", carry: "при себе", orbit: "на орбите" };

function things(before: Character, after: Character): string[] {
  if (same(before.inventory, after.inventory)) return [];
  const cat = catalogFor(after), former = catalogFor(before), old = new Map(before.inventory.map(item => [item.uid, item]));
  // A stack may be split or joined, so equal things are counted together. Two of the owner's own are never the same.
  const count = (items: InvItem[], data: Catalog) => {
    const rows = new Map<string, { name: string; qty: number }>();
    for (const item of items) {
      const name = thingName(item, data), key = item.custom ? "own:" + item.uid : name;
      rows.set(key, { name, qty: (rows.get(key)?.qty ?? 0) + item.qty });
    }
    return rows;
  };
  const was = count(before.inventory, former), now = count(after.inventory, cat);
  /** Those of one side that the other does not have. Several of the owner's own look the same from here. */
  const only = (sign: string, rows: typeof was, others: typeof was) => {
    const sums = new Map<string, number>();
    for (const [key, { name, qty }] of rows) if (!others.has(key)) sums.set(name, (sums.get(name) ?? 0) + qty);
    return [...sums].map(([name, qty]) => `${sign} ${name}` + (qty > 1 ? ` ×${qty}` : ""));
  };
  const moved = [...only("+", now, was), ...only("−", was, now)];
  const counted = [...now].flatMap(([key, { name, qty }]) => was.has(key) ? step(name, was.get(key)!.qty, qty) : []);

  const worn = new Map<string, string[]>();
  const bound: string[] = [], held: string[] = [], edited: string[] = [];
  for (const item of after.inventory) {
    const prior = old.get(item.uid), name = thingName(item, cat);
    if (item.equipped !== !!prior?.equipped) {
      const { kind } = equipmentAction({ base: itemBase(item, cat), magic: item.magicId ? cat.magicItems[item.magicId] : null, stats: item.stats, attuned: true });
      const title = item.equipped ? places[kind] ?? "надето" : places[kind] ? "убрано" : "снято";
      worn.set(title, [...worn.get(title) ?? [], name]);
    }
    if (item.attuned !== !!prior?.attuned) bound.push((item.attuned ? "+ " : "− ") + name);
    if (!prior) continue;
    const grip = ({ twoHanded, offHand }: InvItem) => [!!twoHanded, !!offHand];
    if (item.equipped && prior.equipped && !same(grip(prior), grip(item))) held.push(name);
    // Its numbers, its kind or the owner's words about it. The words themselves stay with him.
    const own = ({ baseId, magicId, custom, stats }: InvItem) => [baseId, magicId, custom, stats ?? {}];
    if (!same(own(prior), own(item)) && thingName(prior, former) === name) edited.push(name);
  }
  return [...line("", moved), ...line("", counted), ...[...worn].flatMap(([title, names]) => line(title, names)),
    ...line("настройка", bound), ...line("хват", held), ...line("изменено", edited)];
}

const coins = [["pp", "платина"], ["gp", "золото"], ["ep", "электрум"], ["sp", "серебро"], ["cp", "медь"]] as const;
const purse = (before: Character, after: Character) => line("", coins.flatMap(([id, name]) => step(name, before.money[id], after.money[id])));

// ── The spells ──

/** Those the profile has are the business of the table. Left are the ones written into the book and the like. */
function spells(before: Character, after: Character): string[] {
  if (same(before.spells, after.spells)) return [];
  const cat = catalogFor(after), former = catalogFor(before);
  const seen = (c: Character) => new Set(heroProfile(c).spells.map(spell => spell.id)), old = seen(before), now = seen(after);
  const silent = ({ id }: { id: string }) => old.has(id) === now.has(id);
  const name = ({ id }: { id: string }) => (cat.spells[id] ?? former.spells[id])?.name ?? id;
  const names = (c: Character, book: boolean) => c.spells.filter(spell => silent(spell) && (spell.classId === "wizard") === book).map(name);
  // A new spell that is prepared at once is one change, not two.
  const both = new Set(before.spells.filter(a => after.spells.some(b => b.id === a.id && b.classId === a.classId)).map(spell => spell.id));
  const ready = (c: Character) => c.spells.filter(spell => spell.prepared && both.has(spell.id) && silent(spell)).map(name);
  return [...line("книга заклинаний", differ(names(before, true), names(after, true))), ...line("заклинания", differ(names(before, false), names(after, false))),
    ...line("подготовка", differ(ready(before), ready(after)))];
}

// ── The hero ──

const heroParts = ["raceId", "subraceId", "backgroundId", "customBackground", "base", "raceBonusChoice", "classes", "asi", "skills", "expertise", "extraProfs",
  "languages", "choices", "hpMethod", "inventory"] as const satisfies (keyof Character)[];

function build(before: Character, after: Character): string[] {
  if (heroParts.every(part => same(before[part], after[part]))) return [];
  const cat = catalogFor(after), former = catalogFor(before), old = derive(before), now = derive(after);
  const classes = (c: Character, { classes, subclasses }: Catalog) => c.classes.flatMap(({ classId, subclassId }) =>
    [classes[classId]?.name ?? classId, ...(subclassId ? [subclasses[subclassId]?.name ?? subclassId] : [])]);
  const origin = (c: Character, { races, subraces, backgrounds }: Catalog) => [(races[c.raceId]?.name ?? c.raceId) + (c.subraceId ? " · " + (subraces[c.subraceId]?.name ?? c.subraceId) : ""),
    ...(c.backgroundId ? [backgrounds[c.backgroundId]?.name ?? c.backgroundId] : c.customBackground ? ["своя предыстория"] : [])];
  const gifts = ({ features, traits }: Sheet) => [...features.map(({ feature }) => feature.name), ...traits.map(trait => trait.name)];
  const trained = ({ profNames: { armor, weapons, tools, languages }, skills }: Sheet) => [...armor, ...weapons, ...tools, ...languages,
    ...cat.ref.skills.filter(({ id }) => ["prof", "expert"].includes(skills[id].prof)).map(skill => skill.name)];
  const expert = (sheet: Sheet) => cat.ref.skills.filter(({ id }) => sheet.skills[id].prof === "expert").map(skill => skill.name);
  return [
    ...line("класс", differ(classes(before, former), classes(after, cat))), ...line("происхождение", differ(origin(before, former), origin(after, cat))),
    ...line("", ABILITIES.flatMap(id => step(abilityShort(id), old.scores[id].value, now.scores[id].value))),
    ...line("черты", differ(old.feats.map(feat => feat.name), now.feats.map(feat => feat.name))), ...line("умения", differ(gifts(old), gifts(now))),
    ...line("владения", differ(trained(old), trained(now))), ...line("компетентность", differ(expert(old), expert(now))),
  ];
}

/** The journal of the stocks has already counted them, see recordResourceChanges. */
function stocks(before: Character, after: Character): string[] {
  const [event] = after.resourceHistory ?? [];
  if (!event || same(event, before.resourceHistory?.[0])) return [];
  const name = ({ id, name }: { id: string; name: string }) => {
    const item = after.inventory.concat(before.inventory).find(({ uid }) => id === "gear:charges:" + uid);
    // The die has the name of whoever gave it, in the words of the player.
    return item ? thingName(item, catalogFor(after)) + ", заряды" : id === "ally" ? "Кость союзника" : name;
  };
  return line("запасы", event.changes.flatMap(change => step(name(change), change.from, change.to)));
}

/** Up to 12 lines of up to 160 signs, the most important first. Empty: the table has seen everything itself. */
export function changeLines(before: Character, after: Character): string[] {
  const lines = [
    ...(before.name === after.name ? [] : [clean(`имя: ${before.name} → ${after.name}`, maxLength)]),
    ...build(before, after), ...spells(before, after), ...things(before, after), ...purse(before, after), ...stocks(before, after),
    ...step("временные хиты", before.hp.temp, after.hp.temp),
    ...(same(before.spellSets ?? [], after.spellSets ?? []) ? [] : ["наборы заклинаний изменены"]),
    ...(same(before.companions ?? {}, after.companions ?? {}) ? [] : ["спутники изменены"]),
    ...(before.portrait === after.portrait ? [] : [after.portrait ? "новый портрет" : "портрет убран"]),
  ];
  return lines.length > maxLines ? [...lines.slice(0, maxLines - 1), `и ещё изменений: ${lines.length - maxLines + 1}`] : lines;
}
