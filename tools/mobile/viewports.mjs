// Phones the sheet is checked on, upright, in CSS pixels. Text stays at the
// browser default. A keyboard may reduce the visible area of a phone.
export const phones = Object.freeze([
  [360,800], [384,832], [390,844], [393,873], [414,896], [430,932], [440,956],
].map(([width,height])=>Object.freeze({width,height})));
export const smallest = phones[0], largest = phones.at(-1);
export function phone(width) {
  const profile=phones.find(p=>p.width===width);
  if(!profile)throw new RangeError("Неизвестная ширина телефона "+width);
  return profile;
}
export const referencePhone=phone(430);
