import type { ReactNode } from "react";
import type { TextRanges } from "./model";

// Keep search offsets and the accessible name identical to the saved name.
// A short level such as “2-й” should stay together even if its digit is marked.
export function markedText(text: string, ranges?: TextRanges, start = 0): ReactNode {
  if (!ranges?.length) return text;
  const result: ReactNode[] = [];
  let offset = 0;
  for (const [a, b] of ranges) {
    const from = Math.max(a - start, 0);
    const to = Math.min(b - start, text.length);
    if (from < offset || to <= from) continue;
    result.push(text.slice(offset, from), <mark key={a}>{text.slice(from, to)}</mark>);
    offset = to;
  }
  return [...result, text.slice(offset)];
}

export function titleText(text: string, ranges?: TextRanges): ReactNode {
  const words = text.split(/(\b\d{1,2}-(?:й|е|я|го|му|м|х)(?![а-яё]))/iu);
  if (words.length === 1) return markedText(text, ranges);
  let offset = 0;
  return words.map((word, i) => {
    const content = markedText(word, ranges, offset);
    offset += word.length;
    return i % 2 ? <span key={i} className="level-ordinal">{content}</span> : content;
  });
}
