import { describe, expect, it } from "vitest";
import { noteExcerpt, occurrences } from "./NotesTab.model";

describe("Поиск в заметках", () => {
  it("находит отдельные неперекрывающиеся вхождения", () => {
    expect(occurrences("Кинжал, кинжал!", " КИНЖАЛ ")).toEqual([[0, 6], [8, 14]]);
    expect(occurrences("кококо", "коко")).toEqual([[0, 4]]);
    expect(occurrences("слово", "   ")).toEqual([]);
  });
  it("читает запрос как буквальный текст, возвращает смещения для выделения в поле ввода", () => {
    const text = "🗝️ · [A+B](1)в";
    const range = occurrences(text, "[a+b](1)")[0];
    expect(text.slice(...range)).toEqual("[A+B](1)");
    expect(noteExcerpt(text, ...range)).toEqual({ before: "🗝️ · ", match: "[A+B](1)", after: "в" });
  });
  it("находит Е и Ё в обе стороны с исходными буквами и смещениями", () => {
    const text = "🗝️ · Ёж, еж и ЁЖ";
    for (const query of ["Еж", "ЁЖ"]) {
      const ranges = occurrences(text, query);
      expect(ranges.map(range => text.slice(...range))).toEqual(["Ёж", "еж", "ЁЖ"]);
      expect(noteExcerpt(text, ...ranges[1]).match).toBe("еж");
    }
  });
});
