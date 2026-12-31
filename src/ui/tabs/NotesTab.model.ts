import type { TableTexts } from "../../table/bridge";

/** UTF-16 offsets match textarea.selectionStart, including words after emoji. */
export function occurrences(text: string, value: string): [number, number][] {
  const q = value.trim();
  if (!q) return [];
  // Ё and Е are interchangeable only for matching. Using a character class
  // preserves the source string and its exact UTF-16 offsets for selection.
  const literal = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(literal.replace(/[её]/giu, "[её]"), "giu");
  const matches: [number, number][] = [];
  for (const match of text.matchAll(pattern)) {
    matches.push([match.index, match.index + match[0].length]);
  }
  return matches;
}

export function noteExcerpt(text: string, start: number, end: number) {
  const from = Math.max(0, start - 40);
  const to = Math.min(text.length, end + 64);
  return {
    before: (from ? "… " : "") + text.slice(from, start),
    match: text.slice(start, end),
    after: text.slice(end, to) + (to < text.length ? " …" : ""),
  };
}

/** Where the records of a hero at the table are. The GM's screen has no place for them. */
export const recordsAtTable = "Записи лежат на компьютере мастера и ездят с героем. На экране мастера и у других игроков их нет.";
export const textStates: Record<TableTexts["state"], string> = {
  saved: "Сохранено за столом", saving: "Сохраняем…",
  offline: "Нет связи. Записи лежат на этом телефоне и уйдут, как только связь вернётся",
  elsewhere: "Открыта другая кампания. Записи лежат на этом телефоне и уйдут, когда мастер вернётся к вашей",
  taken: "Герой открыт на другом телефоне. Записи уйдут, когда вы вернёте его сюда",
  full: "Записи не помещаются у стола. Сократите дневник или заметки к вещам",
};
