import { expect, it } from "vitest";
import { actsFor } from "../../data/personal";
import { actCards } from "../../rules/acts";
import { hitCards } from "../../rules/attempt";
import { blankCharacter } from "../../rules/character";
import { derive } from "../../rules/derive";
import { criticalDice, flat, maximum, minimum, parseDice, rollExpr } from "../../rules/dice";
import { validPendingAttack, type PendingAttack } from "../../rules/pendingAttack";
import { damagePlan, hitEffects } from "./attackDamage";

it("presents the same typed parts for normal and critical riders and keeps their fixed modifiers", () => {
  const payment = hitEffects(parseDice("2d6+4"), "cold");
  expect(payment.effects).toEqual([{ kind:"damage", type:"cold", formula:"2к6 + 4" }]);
  expect(payment.criticalEffects).toEqual([{ kind:"damage", type:"cold", formula:"4к6 + 4" }]);
  expect(hitEffects(flat(3),"fire")).toMatchObject({effects:[{formula:"3"}],criticalEffects:undefined});
});

function setup() {
  const c = blankCharacter();
  c.base.dex = c.base.wis = 15;
  c.classes = [{ classId: "monk", subclassId: "open-hand", level: 5, hpRolls: [] }];
  c.inventory.push({
    baseId: "dagger", uid: "dagger", magicId: null, equipped: true, attuned: false, custom: null, qty: 1,
    stats: { name: "Психический кинжал", extraDamage: [{ dice: "3d6", type: "psychic" }] },
  });
  const sheet = derive(c);
  const cards = actCards(c, sheet, actsFor(c));
  const a = sheet.attacks[0];
  return { a, sheet, cards };
}

it.each([
  [false, 7, 12, 19],
  [true, 11, 24, 35],
] as const)("remembers damage by type before rolling it • critical %s", (crit, weapon, extra, total) => {
  const { a, sheet, cards } = setup();
  const d = damagePlan(a, crit, sheet, cards.filter(k => k.key === "stunning-strike"));
  expect(d.type).toBe("piercing");
  expect(d.extra).toHaveLength(1);
  expect(d.extra[0].type).toBe("psychic");
  expect(d.note).toContain("ТЕЛ");
  expect(d.note).toContain("Сл 14");
  expect(minimum(d.expr) + minimum(d.extra[0].expr)).toBe(7);
  expect(maximum(d.expr) + maximum(d.extra[0].expr)).toBe(27);
  const part = [d.expr, d.extra[0].expr].map(group => rollExpr(criticalDice(group, crit), { rng: () => .51 }).total);
  expect(part).toEqual([weapon, extra]);
  expect(part[0] + part[1]).toBe(total);
});

it("restores a paid physical damage input without reviving a previous choice", () => {
  const { a, sheet } = setup();
  const p: PendingAttack = {
    uid: "dagger", payment: { from: "action", of: 2, n: 1, label: "Атака 1 из 2" }, mode: "normal",
    last: { label: "Атака", id: "roll", total: 17, at: 1, dice: "к20", picked: [], parts: [{ label: "к20", value: 11 }] },
    damage: damagePlan(a, false, sheet, []),
  };
  expect(validPendingAttack(JSON.parse(JSON.stringify(p)))).toBe(true);
  expect(validPendingAttack({ ...p, last: { ...p.last, faces: [{d:20, v:21}] } })).toBe(false);
  expect(validPendingAttack({ ...p, damage: { ...p.damage, expr: { flat: 3, dice: [{ n: 101, d: 6 }] } } })).toBe(false);
  expect(validPendingAttack({ ...p, payment: { ...p.payment, n: 3 } })).toBe(false);
});

it("separates the three mutually exclusive techniques from the paid stun", () => {
  const { sheet, cards } = setup();
  const punch = sheet.attacks.find(a => a.uid === "unarmed")!;
  const hit = hitCards(cards, punch, sheet, { from: "pool", n: 1, of: 2, label: "Шквал ударов" });
  const hand = hit.filter(k => k.key === "open-hand-technique");
  expect(hand.map(k => k.save?.ability)).toEqual(["dex","str",undefined]);
  const push = damagePlan(punch, false, sheet, [hand[1]]);
  expect(push.note).toContain("СИЛ");
  expect(push.note).toContain("15 фт");
  expect(push.note).not.toContain("ЛОВ");
  const stun = hit.find(k => k.key === "stunning-strike")!;
  expect(damagePlan(punch, false, sheet, [hand[1], stun]).note).toContain("ТЕЛ");
});
