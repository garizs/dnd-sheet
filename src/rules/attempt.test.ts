import { expect, it } from "vitest";
import { actsFor } from "../data/personal";
import { actCards } from "./acts";
import { aimed, attemptsLeft, canSkip, finishTurn, hitCards, quoteAttempt, releaseAction, type Attempt } from "./attempt";
import { blankCharacter, type Character } from "./character";
import { derive } from "./derive";
import { addAction, applyCardPlan, cardPlan, markOnce, newTurn, turnMut } from "./turn";
import { undoChanges } from "./undo";

function monk() {
  const c = blankCharacter();
  c.classes[0] = { classId: "monk", subclassId: "open-hand", level: 5, hpRolls: [] };
  c.inventory = [{ uid:"blade",baseId:"dagger",magicId:null,custom:null,qty:1,equipped:true,attuned:false,
    stats:{name:"Психический кинжал",magical:true,extraDamage:[{dice:"3d6",type:"psychic"}]}}];
  c.hp.current = 27;
  c.base.dex = c.base.wis = 15;
  c.used.ki = 2;
  const sheet = derive(c);
  const cards = actCards(c, sheet, actsFor(c));
  return { c, sheet, cards, dagger: sheet.attacks[0], fist: sheet.attacks[1] };
}

function accept(c: Character, plan: Attempt) {
  if ("error" in plan) throw Error(plan.error);
  c.turn = plan.next;
  return plan.payment;
}

it("quotes rather than spends a strike, preserving the two ranges and the melee trigger", () => {
  const { c, sheet, dagger, cards } = monk();
  const t = turnMut(c);
  const first = quoteAttempt(t, sheet, dagger);
  expect(t).toEqual({});
  const payment = accept(c, first);
  expect(payment).toMatchObject({ n: 1, of: 2 });
  expect(dagger.toHit.value).toBe(6);
  expect(dagger.extra).toEqual([{type:"psychic", dice:"3к6"}]);
  expect(hitCards(cards, dagger, sheet, payment).map(k => k.key)).toContain("stunning-strike");
  expect(attemptsLeft(c.turn!, 2)).toBe(1);
  expect(canSkip(c.turn!, 2)).toBe(true);
  const thrown = aimed(dagger, sheet, true);
  expect(thrown.range).toBe("20/60 фт");
  expect(dagger.melee).toBe(true);
  const second = accept(c, quoteAttempt(c.turn!, sheet, thrown));
  expect(second.n).toBe(2);
  expect(hitCards(cards, thrown, sheet, second).map(k => k.key)).not.toContain("stunning-strike");
  expect(c.turn?.once?.["attack:monk"]).toBe(2);
  expect(c.used.ki).toBe(2);
});

it("limits open-hand techniques to a real flurry and preserves its second strike after a miss", () => {
  const { c, sheet, dagger, cards, fist } = monk();
  const flurry = cards.find(k => k.key === "flurry-of-blows")!;
  c.turn = { action: "Атака", attacks: 1 };
  expect(cardPlan(c.turn, flurry, 2, false, false)).toBe("attack");
  c.turn.attacks = 2;
  const plan = cardPlan(c.turn, flurry, 2, false, false);
  if (typeof plan === "string") throw Error(plan);
  applyCardPlan(c.turn, flurry, plan);
  const quote = quoteAttempt(c.turn, sheet, fist);
  expect(c.turn.pool?.left).toBe(2);
  const p = accept(c, quote);
  expect(hitCards(cards, fist, sheet, p).filter(k => k.key === "open-hand-technique")).toHaveLength(3);
  expect(c.turn.pool?.left).toBe(1);
  expect(quoteAttempt(c.turn, sheet, dagger)).toHaveProperty("error");
  expect(quoteAttempt(c.turn, sheet, fist, "contest")).toHaveProperty("error");
  expect(accept(c, quoteAttempt(c.turn, sheet, fist))).toMatchObject({ from: "pool", n: 2, of: 2 });
  expect(quoteAttempt(c.turn, sheet, fist)).toHaveProperty("error");
  expect(hitCards(cards, fist, sheet, { ...p, label: "Боевые искусства" }).map(k => k.key)).not.toContain("open-hand-technique");
});

it("allows a single reaction before or after ending the turn without refreshing ordinary actions", () => {
  const { c, sheet, dagger } = monk();
  c.turn = { action:"Атака", attacks:1, reaction:"Отражение снарядов" };
  finishTurn(c.turn);
  expect(attemptsLeft(c.turn, 2)).toBe(0);
  expect(quoteAttempt(c.turn, sheet, dagger, "opportunity")).toHaveProperty("error");
  newTurn(c);
  markOnce(c.turn, "sneak-attack");
  finishTurn(c.turn);
  expect(c.turn.once).toBeUndefined();
  expect(quoteAttempt(c.turn, sheet, aimed(dagger, sheet, true), "opportunity")).toHaveProperty("error");
  const available = quoteAttempt(c.turn, sheet, dagger, "opportunity");
  expect(c.turn.reaction).toBeFalsy();
  expect(accept(c, available).from).toBe("reaction");
  expect(c.turn.action).toBeUndefined();
  expect(quoteAttempt(c.turn, sheet, dagger, "opportunity")).toHaveProperty("error");
  newTurn(c);
  expect(c.turn).toEqual({});
});

it("keeps effects until the next own turn and consumes only one follow-up from the paid guardian reaction", () => {
  const { c, sheet, dagger } = monk();
  c.turn = { once: { "agile-parry":1, "blessed-strikes":1, "sneak-attack":1 } };
  finishTurn(c.turn);
  expect(c.turn.once).toEqual({ "agile-parry":1, "blessed-strikes":1 });
  c.turn.reaction = "Притяжение Стража";
  markOnce(c.turn, "armorer-grasp");
  expect(quoteAttempt(c.turn, sheet, aimed(dagger, sheet, true), "grasp")).toHaveProperty("error");
  const attempt = quoteAttempt(c.turn, sheet, dagger, "grasp");
  expect(c.turn.once?.["armorer-grasp"]).toBe(1);
  expect(accept(c, attempt)).toMatchObject({from:"reaction", label:"После притяжения"});
  expect(c.turn.reaction).toBe("Притяжение Стража");
  expect(quoteAttempt(c.turn, sheet, dagger, "grasp")).toHaveProperty("error");
  expect(quoteAttempt(c.turn, sheet, dagger, "opportunity")).toHaveProperty("error");
  newTurn(c);
  expect(c.turn).toEqual({});
});

it("separates contests, Action Surge, extra attacks and once-per-turn limits", () => {
  const { c, sheet, dagger } = monk();
  expect(accept(c, quoteAttempt({}, sheet, dagger, "contest")).n).toBe(1);
  expect(c.turn!.once?.["attack:monk"]).toBeUndefined();
  markOnce(c.turn!, "sneak-attack");
  addAction(c.turn!);
  const paid = [2,1,2].map(() => accept(c, quoteAttempt(c.turn!, sheet, dagger)).n);
  expect(paid).toEqual([2,1,2]);
  expect(c.turn!.once?.["sneak-attack"]).toBe(1);
  expect(c.turn!.action).toBe("Атака, Атака");
  expect(c.turn!.bonus).toBeUndefined();
  expect(quoteAttempt(c.turn!, sheet, dagger)).toHaveProperty("error");
});

it("undoes a transition after an independent HP edit, without reimbursing ki on manual release", () => {
  const { c } = monk();
  c.turn = { action:"Атака", attacks:2, bonus:"Шквал ударов",pool:{ label:"Шквал ударов", left:1 } };
  const before = structuredClone(c);
  finishTurn(c.turn);
  const after = structuredClone(c);
  c.hp.current = 20;
  undoChanges(c, before, after);
  expect(c.turn).toEqual(before.turn);
  expect(c.hp.current).toBe(20);
  releaseAction(c.turn, "bonus");
  expect(c.turn.pool).toBeNull();
  expect(c.used.ki).toBe(2);
  expect(c.turn.attacks).toBe(2);
});
