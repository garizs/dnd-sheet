// What the catalogue says by itself, without a hero: how far a spell flies, how
// hard every beast bites, how many charges a wand holds. A hero shows only what
// he has chosen, and nobody turns into eighty beasts at once.

import { catalog } from "../../src/data/catalog";
import { sheetBook } from "../../src/rules/sheetBook";
import type { Character } from "../../src/rules/character";
import { gearCounter } from "../../src/rules/itemGear";
import { beasts } from "@garizs/dnd-core/data/beasts";
import type { Tree } from "./compare";
import { latin, measures } from "./names";

/** Fields made of words, and marks of the translation. */
const words = new Set(["id", "name", "en", "desc", "higher", "src", "tr", "source", "rarityName", "flavor", "prereqText", "age", "alignment", "sizeDesc", "languageDesc", "label", "note", "text", "summary", "when"]);

/** { dc: { ability: "dex", value: 11 }, multi: [...] } → "dc(ability dex, value 11)". A Russian text leaves its numbers. */
function brief(value: unknown): string {
  if (value === null || value === undefined || value === false || value === "") return "";
  if (typeof value === "string") return /[а-яё]/i.test(value) ? /^[\dк\s+−-]+$/.test(value) ? latin(value) : measures(value) : value;
  if (typeof value !== "object") return String(value);
  if (Array.isArray(value)) return value.map(brief).filter(Boolean).join("/");
  return Object.entries(value).filter(([k]) => !words.has(k)).map(([k, v]) => {
    const text = brief(v);
    return text && (v === true ? k : k + (typeof v === "object" && !Array.isArray(v) ? `(${text})` : " " + text));
  }).filter(Boolean).join(", ");
}
const table = <T extends { id: string }>(rows: Iterable<T>, line: (row: T) => string): Tree =>
  Object.fromEntries([...rows].sort((a, b) => a.id < b.id ? -1 : 1).map(row => [row.id, line(row)]));

const letters: Record<string, string> = { В: "V", С: "S", М: "M" };
const reach = (text: string) => [/касание/i.test(text) && "touch", /на себя/i.test(text) && "self", measures(text)].filter(Boolean).join(" ");

export function tables(): Tree {
  return {
    spells: table(Object.values(catalog.spells), ({ cast, range, dur, comp, mat, ...s }) => {
      const time = sheetBook().of("spell", "spell:" + s.id)?.cast;
      const economy = !time ? measures(cast) : time.kind === "long" ? time.kind : time.id;
      const n = time?.kind === "long" && "n" in time.lasts ? time.lasts.n : undefined;
      return [economy, typeof n === "number" && time?.kind === "long" ? n + " " + time.lasts.t : "", "range " + reach(range), "for " + (measures(dur) || "instant"), comp.map(x => letters[x] ?? x).join(""),
        mat && measures(mat) && "mat " + measures(mat), brief(s)].filter(Boolean).join("; ");
    }),
    beasts: table(beasts, brief),
    weapons: table(catalog.equipmentList.filter(e => e.weapon), e => brief(e)),
    armor: table(catalog.equipmentList.filter(e => e.armor), e => brief(e)),
    gear: table(catalog.equipmentList.filter(e => !e.weapon && !e.armor), e => brief(e)),
    "magic items": table(Object.values(catalog.magicItems), m => {
      const c = { inventory: [{ uid: "x", magicId: m.id, baseId: null, qty: 1 }], used: {} } as unknown as Character;
      const charges = gearCounter(c, "gear:charges:x")?.max;
      return [brief(m), charges && "charges " + charges].filter(Boolean).join("; ");
    }),
    feats: table(Object.values(catalog.feats), brief), races: table(catalog.raceList, brief), subraces: table(Object.values(catalog.subraces), brief),
    traits: table(Object.values(catalog.traits), brief), backgrounds: table(Object.values(catalog.backgrounds), brief), features: table(Object.values(catalog.features), brief),
    subclasses: table(Object.values(catalog.subclasses), brief),
    ...Object.fromEntries(catalog.classList.map(({ levels, ...cls }) => ["class " + cls.id, { base: brief(cls), ...Object.fromEntries(levels.map(l => ["level " + l.level, brief(l)])) }])),
  };
}
