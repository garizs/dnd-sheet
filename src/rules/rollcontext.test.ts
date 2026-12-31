import { checkSources } from "@garizs/dnd-core/engine/heroRead";
import { describe, expect, it } from "vitest";
import { blankCharacter, type Character, type InvItem } from "./character";
import { derive } from "./derive";
import { combineRollMode } from "./dice";
import type { RollContext } from "./rollcontext";

const worn = (baseId: string, magicId: string | null = null): InvItem => ({ uid: baseId, baseId, magicId, custom: null, qty: 1, equipped: true, attuned: false });
const context = (c: Character, kind: RollContext["kind"], extra: Partial<RollContext> = {}): RollContext => ({ character: c, sheet: derive(c), kind, ...extra });

type Asked = RollContext & { initiative?: true };
const automaticDisadvantages = (at: RollContext) => checkSources(at).dis;
/** Так же лист складывает причины Core со своим переключателем: ui/roll. */
function contextualRollMode(own: Parameters<typeof combineRollMode>[0], at?: Asked) {
  const { adv, dis } = at ? checkSources(at) : { adv: [], dis: [] };
  return { mode: combineRollMode(own, !!adv.length, !!dis.length), why: [...adv, ...dis] };
}

// PHB RU pp. 49, 173, 291.
describe("own advantage on initiative", () => {
  const first = (c: Character, initiative?: false) => contextualRollMode("normal", { ...context(c, "check", { ability: "dex" }), ...(initiative !== false && { initiative: true as const }) });
  const barbarian = (level: number, exhaustion = 0) => {
    const c = blankCharacter();
    c.classes = [{ classId: "barbarian", subclassId: null, level, hpRolls: [] }];
    c.exhaustion = exhaustion;
    return c;
  };
  it("feral instinct gives it from the 7th level, and exhaustion cancels it", () => {
    expect(first(barbarian(6))).toEqual({ mode: "normal", why: [] });
    expect(first(barbarian(7))).toEqual({ mode: "advantage", why: ["Дикий инстинкт"] });
    expect(first(barbarian(7, 1))).toEqual({ mode: "normal", why: ["Дикий инстинкт", expect.stringContaining("Истощение")] });
    // Any other check of Dexterity stays as it was.
    expect(first(barbarian(7), false)).toEqual({ mode: "normal", why: [] });
  });
  // DMG RU p. 159.
  it("comes from a thing in hand and attuned", () => {
    const c = blankCharacter(), rod = { ...worn("club", "rod-of-alertness"), baseId: null, attuned: true };
    for (const [item, mode] of [[rod, "advantage"], [{ ...rod, attuned: false }, "normal"], [{ ...rod, equipped: false }, "normal"]] as const) {
      c.inventory = [item];
      expect(first(c).mode).toBe(mode);
    }
  });
});

describe("automatic 2014 roll disadvantage", () => {
  // SRD 5.1 pp. 3, 63–64, 231. Chain mail needs 13 and plate needs 15.
  it.each(["chain-mail", "plate-armor"])("keeps armor warnings in sync with speed for %s", (armor) => {
    for (const raceId of ["dwarf", "human"]) {
      const c = blankCharacter();
      c.raceId = raceId;
      c.base.str = 8;
      c.inventory = [worn(armor)];
      const sheet = derive(c);
      expect(sheet.speed.value).toBe(raceId === "dwarf" ? 25 : 20);
      expect(sheet.warnings.some(w => w.text.includes(" · СИЛ "))).toBe(raceId === "human");
      expect(sheet.warnings.some(w => w.text.includes("Скрытность"))).toBe(true);
      c.inventory = [worn(armor, "mithral-armor")];
      const lighter = derive(c);
      expect(lighter.speed.value).toBe(raceId === "dwarf" ? 25 : 30);
      expect(lighter.warnings.some(w => / · СИЛ |Скрытность/.test(w.text))).toBe(false);
    }
  });

  it("exhaustion 1 affects checks, including initiative, but not attacks or saves", () => {
    const c = blankCharacter();
    c.exhaustion = 1;
    expect(automaticDisadvantages(context(c, "check", { ability: "dex" }))).toHaveLength(1);
    expect(automaticDisadvantages(context(c, "attack", { ability: "str" }))).toEqual([]);
    expect(automaticDisadvantages(context(c, "save", { ability: "con" }))).toEqual([]);
  });

  it("exhaustion 3 affects attacks and all saves, including death and concentration", () => {
    const c = blankCharacter();
    c.exhaustion = 3;
    for (const kind of ["check", "attack", "save"] as const) expect(contextualRollMode("normal", context(c, kind)).mode).toBe("disadvantage");
    expect(contextualRollMode("normal", context(c, "save", { ability: "con" })).mode).toBe("disadvantage");
  });

  it("poisoned affects checks and attacks, not saves", () => {
    const c = blankCharacter();
    c.conditions = ["poisoned"];
    expect(contextualRollMode("normal", context(c, "attack", { ability: "int" })).mode).toBe("disadvantage");
    expect(contextualRollMode("normal", context(c, "check")).mode).toBe("disadvantage");
    expect(contextualRollMode("normal", context(c, "save")).mode).toBe("normal");
  });

  it("does not infer frightened, blindness on checks, or distance-dependent conditions", () => {
    const c = blankCharacter();
    c.conditions = ["frightened", "blinded", "prone"];
    expect(automaticDisadvantages(context(c, "check", { ability: "wis", skillId: "perception" }))).toEqual([]);
  });

  it("unproficient armor affects STR/DEX checks, saves and attacks only", () => {
    const c = blankCharacter();
    c.classes = [{ classId: "wizard", subclassId: null, level: 1, hpRolls: [] }];
    c.inventory = [worn("chain-mail")];
    for (const kind of ["check", "save", "attack"] as const) {
      expect(automaticDisadvantages(context(c, kind, { ability: "str" }))).toHaveLength(1);
      expect(automaticDisadvantages(context(c, kind, { ability: "dex" }))).toHaveLength(1);
      expect(automaticDisadvantages(context(c, kind, { ability: "int" }))).toEqual([]);
      expect(automaticDisadvantages(context(c, kind))).toEqual([]);
    }
  });

  it("unproficient shields count, proficient or unequipped armor does not", () => {
    const c = blankCharacter();
    c.inventory = [worn("shield")];
    expect(automaticDisadvantages(context(c, "attack", { ability: "str" }))).toEqual([]); // fighter
    c.classes = [{ classId: "wizard", subclassId: null, level: 1, hpRolls: [] }];
    expect(automaticDisadvantages(context(c, "attack", { ability: "str" }))).toHaveLength(1);
    c.inventory[0].equipped = false;
    expect(automaticDisadvantages(context(c, "attack", { ability: "str" }))).toEqual([]);
  });

  it("stealth armor affects only explicit Stealth checks, even with armor proficiency", () => {
    const c = blankCharacter();
    c.inventory = [worn("chain-mail")];
    expect(automaticDisadvantages(context(c, "check", { ability: "dex", skillId: "stealth" }))).toHaveLength(1);
    expect(automaticDisadvantages(context(c, "check", { ability: "dex", skillId: "sleight-of-hand" }))).toEqual([]);
    expect(automaticDisadvantages(context(c, "save", { ability: "dex", skillId: "stealth" }))).toEqual([]);
  });

  it("respects mithral stealth and elven-chain proficiency exceptions", () => {
    const c = blankCharacter();
    c.inventory = [worn("chain-mail", "mithral-armor")];
    expect(automaticDisadvantages(context(c, "check", { ability: "dex", skillId: "stealth" }))).toEqual([]);
    c.classes = [{ classId: "wizard", subclassId: null, level: 1, hpRolls: [] }];
    c.inventory = [worn("chain-shirt", "elven-chain")];
    expect(automaticDisadvantages(context(c, "attack", { ability: "dex" }))).toEqual([]);
  });

  it("multiple disadvantages never outweigh a single advantage", () => {
    const c = blankCharacter();
    c.exhaustion = 3;
    c.conditions = ["poisoned"];
    const result = contextualRollMode("advantage", context(c, "attack"));
    expect(result).toEqual({ mode: "normal", why: expect.arrayContaining([expect.stringContaining("Истощение"), expect.stringContaining("Отравлен")]) });
  });

  it("manual normal/disadvantage preserve automatic disadvantage and unknown context stays manual", () => {
    const c = blankCharacter();
    c.conditions = ["poisoned"];
    expect(contextualRollMode("normal", context(c, "attack")).mode).toBe("disadvantage");
    expect(contextualRollMode("disadvantage", context(c, "attack")).mode).toBe("disadvantage");
    expect(contextualRollMode("advantage")).toEqual({ mode: "advantage", why: [] });
    expect(combineRollMode("disadvantage", true)).toBe("normal");
  });
});
