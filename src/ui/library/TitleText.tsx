import { Fragment, type ReactNode } from "react";
import type { TextRanges } from "./model";

// Some mobile engines have no Russian hyphenation dictionary. Offer a
// discretionary break before a consonant + vowel near the middle of a long
// caption. Leave at least four letters on both sides. The glyph is generated
// in CSS, so the saved name, search offsets and spoken label do not change.
function breakPoint(word: string) {
  const middle = word.length * .6;
  let best = 0;
  for (let i=4; i<=word.length-4; i++) {
    if (!/[бвгджзклмнпрстфхцчшщ][аеёиоуыэюя]/iu.test(word.slice(i,i+2))) continue;
    if (!/[аеёиоуыэюя]/iu.test(word.slice(i-2,i))) continue;
    if (Math.abs(i-middle)<Math.abs(best-middle)) best=i;
  }
  return best;
}

export function compactTitle(text: string): ReactNode {
  const pieces = text.split(/([а-яё]{13,})/iu);
  if (pieces.length===1) return titleText(text);
  return pieces.map((word,i)=>{
    const point=i%2 ? breakPoint(word) : 0;
    if (!point) return <Fragment key={i}>{titleText(word)}</Fragment>;
    return <span key={i}><span className="compact-break">{word.slice(0,point)}</span>{word.slice(point)}</span>;
  });
}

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
