import { describe, expect, it } from "vitest";
import { POINT_BUY_COST } from "./character";
import { changePointBuy, isStandardArray, pointBuyState, switchAbilityDraft, type AbilityScores } from "./pointbuy";

const scores = (...v: number[]): AbilityScores => ({ str: v[0], dex: v[1], con: v[2], int: v[3], wis: v[4], cha: v[5] });

describe("PHB 2014 point buy", () => {
  it("matches every printed cost and both sample 27-point spreads", () => {
    expect(POINT_BUY_COST).toEqual({ 8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9 });
    for (const base of [scores(15, 15, 15, 8, 8, 8), scores(13, 13, 13, 12, 12, 12), scores(15, 14, 13, 12, 10, 8)]) {
      expect(pointBuyState(base)).toEqual({ spent: 27, remaining: 0, valid: true });
    }
  });

  it("refuses overspending, refunds the full cost, and enforces both bounds", () => {
    const base = scores(13, 13, 13, 12, 12, 12);
    expect(changePointBuy(base, "str", 1)).toBeNull();
    const refunded = changePointBuy(scores(15, 15, 15, 8, 8, 8), "str", -1)!;
    expect(pointBuyState(refunded).remaining).toBe(2);
    const spent = changePointBuy(refunded, "int", 1)!;
    expect(pointBuyState(spent).remaining).toBe(1);
    expect(changePointBuy(spent, "str", 1)).toBeNull(); // 14 → 15 needs two points
    expect(changePointBuy(spent, "dex", 1)).toBeNull();
    expect(changePointBuy(spent, "wis", -1)).toBeNull();
    expect(base.str).toBe(13); // updates never mutate a stored draft
  });

  it("recognizes invalid imports without a fake numeric cost and allows overspend repair", () => {
    for (const invalid of [7, 16, 12.5, Number.NaN]) {
      const base = scores(invalid, 8, 8, 8, 8, 8);
      expect(pointBuyState(base)).toEqual({ spent: null, remaining: null, valid: false });
      expect(changePointBuy(base, "str", 1)).toBeNull();
    }
    const over = scores(15, 15, 15, 15, 15, 15);
    expect(pointBuyState(over).valid).toBe(false);
    expect(changePointBuy(over, "str", -1)?.str).toBe(14);
  });

  it("preserves independent drafts without clamping manual or custom arrays", () => {
    const standard = scores(15, 14, 13, 12, 10, 8);
    const custom = scores(15, 15, 15, 8, 8, 8);
    const first = switchAbilityDraft({}, "standard", "pointbuy", standard);
    expect(first.base).toEqual(standard);
    const second = switchAbilityDraft(first.drafts, "pointbuy", "standard", custom);
    expect(second.base).toEqual(standard);
    const third = switchAbilityDraft(second.drafts, "standard", "pointbuy", standard);
    expect(third.base).toEqual(custom);
    const manual = scores(20, 9, 17, 3, 11, 12);
    expect(switchAbilityDraft({}, "manual", "pointbuy", manual).base).toEqual(manual);
    expect(isStandardArray(custom)).toBe(false);
    expect(isStandardArray(standard)).toBe(true);
  });
});
