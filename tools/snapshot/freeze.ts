// The rules read the clock and the random generator in places. A repeated run has
// to give the same answer, so both are fixed before the first rule is loaded.

const NOW = Date.UTC(2026, 0, 1);
let seed = 0;

/** While buttons are pressed every die shows the same share of its faces: one more
 * press somewhere must not change the results of all the others. */
export const dice = { steady: false, share: 0.7, ids: 0 };

function next() {
  if (dice.steady) return dice.share;
  // mulberry32
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
}

export function reset() { seed = 20260101; }

const RealDate = Date;
class FixedDate extends RealDate {
  constructor(...args: ConstructorParameters<typeof Date> | []) {
    if (args.length) super(...args as ConstructorParameters<typeof Date>);
    else super(NOW);
  }
  static override now() { return NOW; }
}

/** Returns a function that puts everything back. */
export function freeze(): () => void {
  reset();
  const { random } = Math;
  const own = { getRandomValues: crypto.getRandomValues, randomUUID: crypto.randomUUID };
  globalThis.Date = FixedDate as DateConstructor;
  Math.random = next;
  Object.defineProperty(crypto, "getRandomValues", { configurable: true, writable: true, value: <T extends ArrayBufferView>(array: T) => {
    const words = new Uint8Array(array.buffer, array.byteOffset, array.byteLength);
    for (let i = 0; i < words.length; i++) words[i] = Math.floor(next() * 256);
    return array;
  } });
  Object.defineProperty(crypto, "randomUUID", { configurable: true, writable: true, value: () => {
    if (dice.steady) return "00000000-0000-4000-8000-" + String(++dice.ids).padStart(12, "0");
    const hex = Array.from({ length: 32 }, () => Math.floor(next() * 16).toString(16)).join("");
    return [hex.slice(0, 8), hex.slice(8, 12), "4" + hex.slice(13, 16), "8" + hex.slice(17, 20), hex.slice(20)].join("-");
  } });
  return () => {
    globalThis.Date = RealDate;
    Math.random = random;
    for (const [name, value] of Object.entries(own)) Object.defineProperty(crypto, name, { configurable: true, writable: true, value });
  };
}
