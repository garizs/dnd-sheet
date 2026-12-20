import { parseFormula } from "./dice";

export type PhysicalDie = { sides: number; before: string; after: string };

/** Physical damage records a sum. Only the faces chosen by the player are known. */
export function physicalDamage(dice: string) {
  const prefix = "Физический бросок · ";
  if (!dice.startsWith(prefix)) return;
  const formula = parseFormula(dice.slice(prefix.length));
  if (!formula) return;
  const counts = new Map<number, number>();
  let min = 0;
  let max = 0;
  for (const { sides, count, sign } of formula.terms) {
    if (sides) {
      if (sign < 0) return;
      counts.set(sides, count + (counts.get(sides) ?? 0));
      min += count;
      max += count * sides;
    } else {
      min += sign * count;
      max += sign * count;
    }
  }
  return { counts, min, max };
}

export function physicalReroll(pool: NonNullable<ReturnType<typeof physicalDamage>>, total: number, choice: PhysicalDie[], limit: number) {
  if (!choice.length || choice.length > limit) return;
  let delta = 0;
  let rest = total;
  let { min, max } = pool;
  const counts = new Map(pool.counts);
  const changes: string[] = [];
  for (const die of choice) {
    const { sides, before, after } = die;
    const left = counts.get(sides);
    if (!left || ![before,after].every(v => /^\d+$/.test(v) && +v >= 1 && +v <= sides)) return;
    counts.set(sides, left - 1);
    min--;
    max -= sides;
    rest -= +before;
    delta += +after - +before;
    changes.push("к" + sides + " · " + before + " → " + after);
  }
  if (rest < min || rest > max) return;
  return { delta, changes };
}
