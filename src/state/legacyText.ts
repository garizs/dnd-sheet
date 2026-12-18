import type { Character } from "../rules/character";

// Some text editors saved UTF-8 bytes displayed as Windows-1251 back to UTF-8.
// Build the inverse map from the browser's decoder, including Ё and ё.
const letters = new Map<string, string>();
const encoder = new TextEncoder();
const decoder = new TextDecoder("windows-1251");
const utf8 = new TextDecoder("utf-8", { fatal: true });
for (const letter of "АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯабвгдеёжзийклмнопрстуфхцчшщъыьэюя«»—–…•“”„’№") {
  letters.set(decoder.decode(encoder.encode(letter)), letter);
}

/** Old Notepad exports may be UTF-16 with a BOM, or legacy Russian ANSI.
 * Never reinterpret valid UTF-8, including intentionally stored replacement characters. */
export function decodeSave(bytes: Uint8Array) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le", { fatal: true }).decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be", { fatal: true }).decode(bytes);
  try { return utf8.decode(bytes); }
  catch { return decoder.decode(bytes); }
}

// A second, lossy pass may also have folded ё/е, ѓ/г, ї/і and other accents.
// Only enable these substitutions for a recognizably damaged character.
const folded = new Map(Object.entries({
  "Ре": "и", "СГ": "с", "Сг": "у", "РУ": "С", "Ру": "Т", "Рк": "Н", "СК": "э",
  "Р ": "Р", "вЂу": "•", "Рі": "п",
}));
const sequence = /[РС][^\x00-\x1f!-\x7f]|В[«»]|вЂ.|в„–|р[^\x00-\x7f]{3}/gu;
const bytes = new Map(Array.from({ length: 128 }, (_, i) => [decoder.decode(Uint8Array.of(i + 128)), i + 128]));
function recoverPair(pair: string, lossy: boolean) {
  if (pair.startsWith("р")) {
    const codes = [...pair].map(ch => bytes.get(ch) ?? 0);
    try { return utf8.decode(Uint8Array.from(codes)); } catch { return pair; }
  }
  return (lossy && folded.get(pair)) || letters.get(pair) || pair;
}
const signature = /(?:[РС][^\x00-\x7f]){3,}/u;

export function recoverHeroText(c: Character): boolean {
  // Restrict repairs to player-written fields. Never touch IDs, rules, portraits or receipts.
  const fields = [
    [c, ["name", "player", "notes"]],
    [c.story, ["personality", "ideals", "bonds", "flaws", "allies", "history"]],
    [c.appearance, ["age", "height", "weight", "eyes", "hair", "skin"]],
    [c.customBackground, ["name", "description", "feature"]],
    ...c.inventory.flatMap(item => [[item, ["notes"]], [item.custom, ["name", "desc"]]] as const),
    ...c.log.map(entry => [entry, ["label", "text"]] as const),
  ] as const;
  const strings: [Record<string, unknown>, string, string][] = [];
  for (const [object, keys] of fields) {
    if (!object) continue;
    const record = object as Record<string, unknown>;
    for (const key of keys) {
      const text = record[key];
      if (typeof text === "string") strings.push([record, key, text]);
    }
  }
  const damaged = strings.filter(([, , text]) => signature.test(text) && /[РС][^а-яА-ЯёЁ\s]/u.test(text));
  if (!damaged.length) return false;
  const lossy = damaged.some(([, , text]) => /(?:[РС][^\x00-\x7f])(?:Ре|СГ|Сг|РУ|Рк)|(?:Ре|СГ|Сг|РУ|Рк)[РС]/u.test(text));
  let changed = false;
  for (const [object, key, text] of strings) {
    if (!signature.test(text) && !/^(?:[РС][^\x00-\x7f]){1,2}$/u.test(text)) continue;
    const result = text.replace(sequence, pair => recoverPair(pair, lossy));
    if (text !== result) {
      object[key] = result;
      changed = true;
    }
  }
  return changed;
}
