import type { Character } from "./character";
import type { Sheet } from "./derive";
import { catalogFor } from "../data/personal";
import { recoveryRule } from "@garizs/dnd-core/data/restActs";
import { sheetBook } from "./sheetBook";
import type { Skill_ } from "@garizs/dnd-core/skills/kit/index";
import { growth, readGrowth } from "@garizs/dnd-core/engine/heroBuild";

export const timing = {
  action: "Действия", bonus: "Бонусные действия", reaction: "Реакции",
  hit: "При попадании", short: "Короткий отдых", long: "Долгий отдых",
  free: "Без затраты действия", passive: "Пассивные умения",
};
export type Timing = keyof typeof timing;
export type AbilityFilter = "all" | "action" | "bonus" | "reaction" | "hit" | "none" | "passive" | "base";
export interface AbilityEntry {
  key: string; title: string; source: string; sourceOnly: boolean; art: string;
  detail: string; when: Timing; record?: Skill_;
}

function timingOf(r?: Skill_): Timing {
  if (!r) return "passive";
  if ((recoveryRule(r.id) ?? recoveryRule("act:" + r.id))?.slotsOf) return "short";
  for (const part of r.parts) {
    const how = part.how;
    const events = part.on && ("kind" in part.on ? [part.on] : part.on);
    if (events?.some(e => e.at === "hit")) return "hit";
    if (events?.some(e => e.at === "shortRest")) return "short";
    if (events?.some(e => e.at === "longRest")) return "long";
    if (how.kind === "long") return "free";
    if (how.id === "react") return "reaction";
    if (how.id === "action" || how.id === "bonus" || how.id === "free") return how.id;
  }
  return r.use === "card" ? "free" : "passive";
}

/** Один источник, в том числе когда у него несколько способов применения. */
export function featureRows(c: Character, sheet: Sheet) {
  const cat = catalogFor(c), book = sheetBook(), parsed = readGrowth(c, c.id, sheet.level);
  const g = parsed && growth(book, parsed);
  const rows = new Map<string, AbilityEntry>();
  function put(key: string, title: string, source: string, detail: string, record?: Skill_) {
    const old = rows.get(key);
    rows.set(key, { key, title: old?.title ?? title, source: old?.source ?? source, sourceOnly: false,
      art: "feature:" + key, detail: old?.detail ?? detail, record, when: timingOf(record) });
  }
  for (const {feature: f, classId} of sheet.features) {
    if (/improvement-\d$|ability-score-improvement/.test(f.id) || /feature$/i.test(f.en)) continue;
    put(f.id, f.name, f.subclass || classId, cat.classes[classId]?.name + " · " + f.level + " ур.");
  }
  const sub = c.subraceId && cat.subraces[c.subraceId];
  for (const t of sheet.traits) if (!t.parent) put("trait:" + t.id, t.name,
    sub && sub.traits.includes(t.id) ? "subrace" : "race", "Расовая особенность");
  for (const t of sheet.feats) put("feat:" + t.id, t.name, "feat", "Черта");
  if (g) for (const id of new Set([...book.owned(g.build), ...g.known])) {
    const record = book.of("skill", id);
    if (!record || !("from" in record) || "item" in record.from) continue;
    const from = record.from;
    const key = ("race" in from ? "trait:" : "feat" in from ? "feat:" : "") + ("feat" in from && from.feat !== true ? from.feat : record.id);
    const source = "cls" in from ? from.cls.id : "sub" in from ? from.sub.id :
      "everyone" in from ? "base" : "race" in from ? "race" : "feat";
    const cite = record.source;
    put(key, record.name, source, cite ? cite.book.id.toUpperCase() + " · с. " + cite.page : "", record);
  }
  return [...rows.values()];
}

export function abilityMatches(row: AbilityEntry, filter: AbilityFilter, source = "") {
  if (source && row.source !== source) return false;
  if (filter === "base") return row.source === "base";
  if (!source && (row.source === "base" || row.sourceOnly)) return false;
  return filter === "all" || (filter === "none" ? "free" : filter) === row.when;
}
