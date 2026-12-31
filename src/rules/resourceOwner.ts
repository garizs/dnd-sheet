import { catalogFor } from "../data/personal";
import type { Character } from "./character";
import { sheetBook } from "./sheetBook";
import type { Resource, Sheet } from "./derive";

/** Упоминает ли запись умения этот запас: в цене, условии или восстановлении. */
function spends(record: unknown, id: string) {
  const seen = new Set<unknown>();
  const walk = (node: unknown): boolean => {
    if (!node || typeof node !== "object" || seen.has(node)) return false;
    seen.add(node);
    const { kind, id: own } = node as { kind?: string; id?: string };
    if (kind === "pool") return own === id;
    return !(kind === "skill" && node !== record) && Object.values(node).some(walk);
  };
  return walk(record);
}

/** A counter can be owned by a class, subclass, shared Channel Divinity,
 * trait, feat or a spell granted by one of them. A display name is never an ID. */
export function resourceOwner(c: Character, sheet: Sheet, r: Resource) {
  if (r.id === "channel-divinity" && c.classes.some(x => x.classId === "cleric" && x.level >= 2) &&
      c.classes.some(x => x.classId === "paladin" && x.level >= 3)) return "Жрец и паладин · общий запас";
  const id = r.id.replace(/^act:/, "").split("#")[0];
  const owner = sheet.features.find(f => f.feature.id === id || f.feature.effects?.some(e => e.k === "resource" && e.id === id));
  const cat = catalogFor(c);
  if (owner) return (owner.feature.subclass && cat.subclasses[owner.feature.subclass]?.name) || cat.classes[owner.classId]?.name;
  // Запас без своей строки в справочнике назван умением, которое его тратит.
  const uses = (own: string) => spends(sheetBook().get("skill:" + own), id);
  const trait = sheet.traits.find(t => t.id === id || "trait:" + t.id === id ||
    t.effects?.some(e => e.k === "resource" && e.id === id)) ?? sheet.traits.find(t => uses(t.id));
  if (trait) {
    const subrace = c.subraceId && cat.subraces[c.subraceId];
    const origin = subrace && subrace.traits.includes(trait.id) ? subrace : cat.races[c.raceId];
    return "Раса · " + (origin?.name ?? trait.name);
  }
  const feat = sheet.feats.find(f => f.id === id || "feat:" + f.id === id ||
    f.effects?.some(e => e.k === "resource" && e.id === id)) ?? sheet.feats.find(f => sheetBook().entries.some(e =>
    "from" in e && !!e.from && "feat" in e.from && (e.from.feat === true ? e.id : e.from.feat) === f.id && spends(e, id)));
  if (feat) return "Черта · " + feat.name;
  const builtin: Record<string, string> = {
    "ki": "Монах", "bardic-inspiration": "Бард", "arcane-recovery": "Волшебник",
    "channel-divinity": "Жрец", "channel-divinity-paladin": "Паладин", "divine-sense": "Паладин",
    "lay-on-hands": "Паладин", "wild-shape": "Друид", "rage": "Варвар", "second-wind": "Воин",
    "action-surge": "Воин", "indomitable": "Воин", "sorcery-points": "Чародей",
  };
  if (builtin[id]) return builtin[id];
  const spender = sheet.features.find(f => uses(f.feature.id));
  if (spender) return (spender.feature.subclass && cat.subclasses[spender.feature.subclass]?.name) || cat.classes[spender.classId]?.name;
  const source = sheet.racialSpells.find(rs => rs.resourceId === r.id);
  if (source?.note) return source.note;
  return undefined;
}
