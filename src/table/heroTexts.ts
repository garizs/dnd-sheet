import { heroFields, textParts } from "../state/heroFields";
import { blankCharacter, type Character } from "../rules/character";

// What the player writes himself: the diary, the story, the notes to the things. A text is known by its key:
// notes, player, alignment, story.<part>, appearance.<part>, item:<uid>. The table keeps each apart and with a number
// of its own, so two devices argue only about the same one.

export type Texts = Record<string, string>;

type Name = "notes" | "player" | "alignment" | keyof typeof textParts;
const names = Object.entries(heroFields).flatMap(([name, rule]) => rule.at === "texts" ? [name as Name] : []);
const keys = new Set(names.flatMap(name => name === "story" || name === "appearance"
  ? Object.keys(textParts[name]).map(part => name + "." + part) : [name]));
const thing = "item:";

const read = (c: Character, key: string): string => {
  const [name, part] = key.split("."), value: unknown = c[name as Name];
  return (part ? (value as Texts | undefined)?.[part] : value as string | null | undefined) ?? "";
};

/** Only what is written: an empty text has no key. */
export function textsOf(c: Character): Texts {
  const texts: Texts = {};
  for (const key of keys) if (read(c, key)) texts[key] = read(c, key);
  for (const { uid, notes } of c.inventory) if (notes) texts[thing + uid] = notes;
  return texts;
}

/** The hero with these texts. An empty one is wiped, a key that is not here stays. Nothing new: the same object. */
export function withTexts(c: Character, texts: Texts): Character {
  const next: Character = { ...c }, fields = next as unknown as Record<string, unknown>, blank = blankCharacter();
  let changed = false;
  for (const key of keys) {
    if (!Object.hasOwn(texts, key) || texts[key] === read(c, key)) continue;
    const text = texts[key], [name, part] = key.split(".");
    changed = true;
    if (!part) fields[name] = text || blank[name as Name];
    else {
      const { [part]: _old, ...group } = (fields[name] ?? {}) as Texts;
      fields[name] = text ? { ...group, [part]: text } : group;
    }
  }
  if (Object.keys(texts).some(key => key.startsWith(thing))) next.inventory = c.inventory.map(item => {
    const key = thing + item.uid, { notes = "", ...bare } = item;
    if (!Object.hasOwn(texts, key) || texts[key] === notes) return item;
    changed = true;
    return texts[key] ? { ...bare, notes: texts[key] } : bare;
  });
  return changed ? next : c;
}

/** Both have written: nothing is asked and nothing is lost. */
export function joinTexts(mine: string, table: string, from: string, when: number, oneLine = false): string {
  if (table.includes(mine)) return table;
  if (mine.includes(table)) return mine;
  // The same two words in another order are not news.
  if (oneLine) return [...new Set([...table.split(" / "), ...mine.split(" / ")])].join(" / ");
  const day = new Date(when).toLocaleDateString("ru-RU", { day: "numeric", month: "long" });
  return `${table}\n\n— ${from}, ${day} —\n${mine}`;
}

/** The same by the kind of the text. The alignment is picked from a list, and two of them glued together are not in it:
 * the one at the table stays. */
export function joinText(key: string, mine: string, table: string, from: string, when: number): string {
  if (key === "alignment") return table || mine;
  return joinTexts(mine, table, from, when, key === "player" || key.startsWith("appearance."));
}
