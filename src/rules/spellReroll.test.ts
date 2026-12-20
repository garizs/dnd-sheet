import { expect, it } from "vitest";
import { physicalDamage, physicalReroll } from "./spellReroll";

const die = (d: number, from: number, to: number) => ({ sides:d, before:String(from), after:String(to) });

it("replaces just the declared physical dice and preserves the flat modifier", () => {
  const pool = physicalDamage("Физический бросок · 8к6 + 4")!;
  const dice = [die(6,1,4),die(6,2,6)];
  expect(physicalReroll(pool, 31, dice, 4)).toMatchObject({delta:7});
  expect(physicalReroll(pool, 31, dice, 1)).toBeUndefined();
  expect(physicalReroll(pool, 31, [die(6,3,1)], 4)).toMatchObject({delta:-2});
});

it("rejects impossible originals, impossible replacements and excessive dice per group", () => {
  const pool = physicalDamage("Физический бросок · 1к6 + 1к8 − 2")!;
  expect(physicalReroll(pool, 9, [die(6,1,3)], 4)).toBeUndefined();
  expect(physicalReroll(pool, 9, [die(6,3,7)], 4)).toBeUndefined();
  expect(physicalReroll(pool, 9, [die(6,5,4),die(6,6,5)], 4)).toBeUndefined();
  expect(physicalReroll(pool, 9, [die(6,3,1),die(8,8,2)], 4)).toMatchObject({delta:-8});
  expect(physicalDamage("Физический бросок · некорректная формула")).toBeUndefined();
  expect(physicalDamage("1к6")).toBeUndefined();
});
