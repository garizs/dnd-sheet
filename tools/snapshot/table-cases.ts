import { afterAll, beforeAll, expect, it } from "vitest";
import { sameBuild } from "@garizs/dnd-vtt-client/protocol";
import { condition, setExhaustion } from "@garizs/dnd-core/active";
import { speedAfterExhaustion } from "@garizs/dnd-core/character";
import type { Condition } from "@garizs/dnd-core/mechanic";
import { unpackEffects } from "@garizs/dnd-core/travel";
import { installPage } from "./dom";
import { freeze } from "./freeze";
import { archived, files } from "./archive";
import savedIndex from "../../data/snapshot/index.json";

const index: Record<string, string[]> = savedIndex;

// Чередуем файлы, чтобы заклинатели и воины попали в обе части. У каждого героя
// проверяем все 12 переходов с настоящим расчётом профиля при каждом возвращении.
export function checkProfiles(part: 0 | 1) {
  let unfreeze: () => void;
  beforeAll(() => { unfreeze = freeze(); installPage(); });
  afterAll(() => unfreeze());

  // Отдельное имя и предел времени на группу. Все двенадцать переходов
  // одного героя остаются вместе, без разделения состояния между тестами.
  const groups = 6;
  for (let group = 0; group < groups; group++)
    it(`recognises every stored hero whatever the table does to him · часть ${part + 1}.${group + 1}`, async () => {
    const [{ restore }, { heroProfile }, { projectResources }] = await Promise.all([
      import("./program"), import("../../src/table/profile"), import("../../src/table/resources")]);
    const inPart = (_: string, i: number) => i % (2 * groups) === 2 * group + part;
    const expected = Object.keys(index).sort().filter(inPart).flatMap(file => index[file].map(level => file + " " + level));
    const wrong: string[] = [], visited: string[] = [];
    let cases = 0;
    for (const file of files.filter(inPart)) for (const [level, x] of Object.entries(archived(file))) {
      const c = restore(x.hero), where = file + " " + level;
      visited.push(where);
      c.hp.current = Math.max(1, c.hp.current);
      const bound = heroProfile(c, undefined, true);
      const at = { round: 9, turn: "", n: 1 }, own = unpackEffects(bound.effects ?? [], c.id, "seat", at);
      const check = (what: string, sheet: object, token: object, expected = bound) => {
        cases++;
        try {
          const now = projectResources(c, { ...bound, self: "seat", turn: null, exhaustion: 0, raging: false, focus: null, ...sheet,
            clock: at.round, token: { kind: "hero", id: "seat", health: bound.hp, movement: { conditions: bound.travel?.conditions }, effects: own,
              slots: { levels: bound.slots.max.flatMap((max, i) => max ? [{ level: i + 1, max, current: max - bound.slots.used[i] }] : []) }, ...token } });
          if (!sameBuild(heroProfile(now, undefined, true), expected)) wrong.push(`${where}, ${what}`);
        } catch (error) { wrong.push(`${where}, ${what}: ${(error as Error).message}`); }
      };
      for (const flag of ["grappled", "paralyzed", "unconscious"] satisfies Condition[]) {
        check(flag, {}, { effects: [...own, { ...condition(flag), uid: "mark:" + flag, on: "seat", power: 0, since: at }] });
        check(flag + ", an earlier table", {}, { effects: undefined, movement: { conditions: { [flag]: true } } });
      }
      check("zero hit points", { concentration: null, deathSaves: { ok: 0, fail: 0 } }, { health: { ...bound.hp, current: 0 } });
      check("own turn", { turn: "seat", inCombat: true }, { actions: { action: "used", bonus: true, reaction: true, prone: true } });
      // The server itself changes only these two fields of the build, see reflectExhaustion.
      for (const exhaustion of [1, 2, 4, 5]) {
        const travel = { ...(bound.travel ?? { walk: bound.speed }), conditions: { ...bound.travel?.conditions, exhaustion } };
        check("exhaustion " + exhaustion, { exhaustion }, { effects: setExhaustion(own, "seat", exhaustion, { now: at }).effects }, { ...bound, travel, speed: speedAfterExhaustion(travel.walk, exhaustion) });
      }
    }
    expect(wrong).toEqual([]);
    expect(visited).toEqual(expected);
    expect(cases).toBe(12 * expected.length);
  }, 180_000);
}
