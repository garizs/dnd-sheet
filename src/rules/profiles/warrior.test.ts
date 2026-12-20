import { expect, it } from "vitest";
import { blankCharacter } from "../character";
import { damagePreview, recordHit } from "../combat";
import { blockedTurn, dead } from "../vitals";
import { derive } from "../derive";
import { aimed, finishTurn, quoteAttempt } from "../attempt";
import { addAction, economyReason, newTurn, turnMut } from "../turn";
import { barbarianEnd, barbarianStart, endRage, needsRageEvent, startRage, tookDamage, warriorRest } from "./barbarian";
import { ARCHERY, RETALIATE, STRENGTH, WAR_MAGIC, die, extraTurn, resumeTurn, fighterBonus, fighterEnd, fighterStart, maneuverDC, ordinaryThisTurn, otherCreature, useShot } from "./fighter";
import { validWarriorState, warrior, warriorAdvantages } from "./warrior";

function create(classId: string, subclassId: string, level = 5) {
  const c = blankCharacter();
  c.classes = [{ classId, subclassId, level, hpRolls: [] }];
  c.base.str = 15;
  c.hp.current = 20;
  c.inventory = [{ baseId: "javelin", uid: "javelin", equipped: true, qty: 1, magicId: null, custom: null, attuned: false }];
  return c;
}

it("barbarian-02/05: separates the decision before the first weapon roll, attack risk, rage and the prior hit window", () => {
  const c = create("barbarian", "berserker");
  warrior(c).attacked = true;
  warrior(c).reckless = true;
  warrior(c).first = true;
  startRage(c, { frenzy:true });
  expect(needsRageEvent(c)).toBe(false);
  barbarianEnd(c);
  expect(warrior(c).reckless).toBe(true);
  finishTurn(turnMut(c));
  expect(needsRageEvent(c)).toBe(false);
  tookDamage(c);
  newTurn(c);
  barbarianStart(c);
  expect(warrior(c).reckless).toBeUndefined();
  expect(warrior(c).furious).toBe(true);
  expect(needsRageEvent(c)).toBe(false);
  barbarianEnd(c);
  expect(c.toggles.rage).toBe(true);
  barbarianStart(c);
  expect(needsRageEvent(c)).toBe(true);
  barbarianEnd(c);
  expect(c.toggles.rage).toBe(false);
  expect(c.exhaustion).toBe(1);
  endRage(c,"stop");
  expect(c.exhaustion).toBe(1);
  c.classes[0].level = 15;
  startRage(c);
  expect(needsRageEvent(c)).toBe(false);
});

it("barbarian-03/08: rage modifies only melee damage through Strength, not attack accuracy or a throw", () => {
  const c = create("barbarian", "zealot");
  const base = derive(c);
  startRage(c);
  const sheet = derive(c);
  expect(sheet.attacks[0].toHit.value).toBe(base.attacks[0].toHit.value);
  expect(sheet.attacks[0].damage.flat).toBe(base.attacks[0].damage.flat+2);
  expect(aimed(sheet.attacks[0],sheet,true).damage).toEqual(base.attacks[0].damage);
  const check = { character:c, sheet, ability:"str" as const };
  expect(warriorAdvantages({ ...check, kind:"check" })).toEqual(["Ярость"]);
  expect(warriorAdvantages({ ...check, kind:"save" })).toEqual(["Ярость"]);
  expect(warriorAdvantages({ ...check, kind:"attack" })).toEqual([]);
  c.inventory.push({...c.inventory[0],uid:"armor",baseId:"chain-mail"});
  const armored = derive(c);
  expect(armored.rageDamage).toBe(0);
  expect(armored.attacks[0].damage).toEqual(base.attacks[0].damage);
  expect(warriorAdvantages({ ...check, sheet:armored, kind:"save" })).toEqual([]);
});

it("barbarian-13: claws consume only one extra attack across Action Surge and need a free hand", () => {
  const c = create("barbarian","path-of-the-beast");
  startRage(c,{beast:"claws"});
  const sheet = derive(c);
  const claw = sheet.attacks.find(a=>a.uid==="rage:claws")!;
  expect(claw).toBeDefined();
  addAction(turnMut(c));
  const steps = Array.from({length:6},()=>{
    const plan=quoteAttempt(turnMut(c),sheet,claw);
    if ("error" in plan) return false;
    c.turn = plan.next;
    return plan.payment.from;
  });
  expect(steps).toEqual(["action","claws","action","action","action",false]);
  c.inventory.push({...c.inventory[0],baseId:"shield",uid:"shield"});
  expect(derive(c).attacks.some(a=>a.uid==="rage:claws")).toBe(false);
});

it("fighter-07/10: maneuver DC follows the selected ability and superiority dice scale by fighter level", () => {
  const c = create("fighter","battle-master");
  const s=derive(c);
  expect(maneuverDC(c,s)).toBe(8+s.prof.value+s.mods.str);
  warrior(c).maneuverAbility="dex";
  expect(maneuverDC(c,s)).toBe(8+s.prof.value+s.mods.dex);
  expect([3,9,10,17,18].map(n=>{c.classes[0].level=n;return die(c);})).toEqual([8,8,10,10,12]);
});

it("fighter-11: War Magic requires an action cantrip until level 18 and never applies on another turn", () => {
  const c=create("fighter","eldritch-knight",7);
  const addSpell=(level:number)=>{turnMut(c).spells=[{level,economy:"action"}];};
  addSpell(1);
  expect(fighterBonus(c)).toBeUndefined();
  addSpell(0);
  expect(fighterBonus(c)).toBe(WAR_MAGIC);
  c.classes[0].level=18;
  addSpell(2);
  expect(fighterBonus(c)).toBe(WAR_MAGIC);
  c.turn!.outsideTurn=true;
  expect(fighterBonus(c)).toBeUndefined();
});

it("fighter-15/20: a cavalier's special reaction belongs to one enemy turn and the mark expires after reprisal", () => {
  const c=create("fighter","cavalier",18);
  warrior(c).marked="Орк";
  fighterEnd(c);
  finishTurn(turnMut(c));
  turnMut(c).reaction="Защитный манёвр";
  expect(ordinaryThisTurn(c)).toBe(true);
  warrior(c).wounded=true;
  otherCreature(c);
  expect(ordinaryThisTurn(c)).toBe(false);
  expect(c.turn?.reaction).toBe("Защитный манёвр");
  warrior(c).special=true;
  expect(economyReason(c,"reaction")).toContain("особая реакция");
  newTurn(c);
  fighterStart(c);
  expect(fighterBonus(c)).toBe(RETALIATE);
  expect(economyReason(c,"reaction")).toBeNull();
  fighterEnd(c);
  expect(warrior(c).marked).toBeUndefined();
  expect(fighterBonus(c)).toBeUndefined();
});

it("fighter-16: an extra action cannot remove the per-turn arcane shot flag or duplicate payment", () => {
  const c=create("fighter","arcane-archer");
  useShot(c);
  addAction(turnMut(c));
  expect(c.turn?.once?.[ARCHERY]).toBe(1);
  newTurn(c);
  expect(c.turn?.once?.[ARCHERY]).toBeUndefined();
  expect(c.used[ARCHERY]).toBe(1);
});

it("fighter-17: declaring a trade is inert, the paid turn grants one extra shot before the next action", () => {
  const c = create("fighter", "samurai", 15);
  const sheet = derive(c);
  const attack = sheet.attacks[0];
  const t = turnMut(c);
  expect(quoteAttempt(t, sheet, attack, "rapid")).toHaveProperty("error");
  const exchange = quoteAttempt(t, sheet, attack, "exchange");
  if ("error" in exchange) throw Error(exchange.error);
  expect(t).toEqual({});
  expect(exchange.next.attacks).toBe(1);
  expect(quoteAttempt(exchange.next, sheet, attack, "exchange")).toHaveProperty("error");
  const again = quoteAttempt(exchange.next, sheet, attack, "rapid");
  if ("error" in again) throw Error(again.error);
  expect(again.next.attacks).toBe(1);
  expect(again.next.bonus).toBeUndefined();
  expect(quoteAttempt(again.next, sheet, attack, "rapid")).toHaveProperty("error");
});

it("fighter-17: a samurai can interrupt one turn and must resume it with the new reaction cost", () => {
  const c = create("fighter", "samurai", 18);
  const s = derive(c);
  c.turn = { action:"Атака", attacks:2, once:{"attack:weapon":2}, bonus:"Рывок" };
  expect(damagePreview(c,s,20+s.hpMax.value).samurai).toBe(false);
  expect(damagePreview(c,s,20).samurai).toBe(true);
  recordHit(c,s,20,false,{samurai:true});
  expect(extraTurn(c)).toBe(true);
  expect(blockedTurn(c)).toBeNull();
  expect(validWarriorState(JSON.parse(JSON.stringify(warrior(c))))).toBe(true);
  expect(validWarriorState({interrupted:{turn:{once:{a:"b"}}}})).toBe(false);
  expect(c.turn.action).toBeUndefined();
  c.turn.reaction = "Провоцированная атака";
  resumeTurn(c);
  expect(c.turn).toMatchObject({action:"Атака",attacks:2,bonus:"Рывок",reaction:"Провоцированная атака"});
  expect(c.used[STRENGTH]).toBe(1);
  expect(blockedTurn(c)).toMatch(/сознания/);
});

it("fighter-17: lasting for an extra turn does not defer death from critical hits", () => {
  const c = create("fighter","samurai",18);
  const s = derive(c);
  recordHit(c,s,20,false,{samurai:true});
  recordHit(c,s,2,true);
  expect(c.deathSaves.fail).toBe(2);
  expect(dead(c)).toBe(false);
  recordHit(c,s,2);
  expect(dead(c)).toBe(true);
  expect(blockedTurn(c)).toMatch(/погиб/);
});

it("barbarian-12: the recipient's long rest owns the limit for bolstering magic", () => {
  const c = create("barbarian", "path-of-wild-magic", 6);
  Object.assign(warrior(c),{restoredSelf:true,restoredOthers:["Мира"]});
  warriorRest(c,false);
  expect(warrior(c).restoredSelf).toBe(true);
  warriorRest(c,true);
  expect(warrior(c).restoredSelf).toBeUndefined();
  expect(warrior(c).restoredOthers).toEqual(["Мира"]);
});

it("keeps permanent profile choices on rest, without carrying combat triggers or unrecognised state", () => {
  const c=create("fighter","rune-knight");
  const keep={runes:{"rune-fire":"javelin"},maneuverAbility:"dex" as const};
  Object.assign(warrior(c),keep,{special:true,spirit:true,giant:8});
  warriorRest(c,false);
  const saved=JSON.parse(JSON.stringify(warrior(c)));
  expect(saved).toEqual(keep);
  expect(validWarriorState(saved)).toBe(true);
  for(const bad of [{special:1},{bogus:true},{surge:9},{runes:{"rune-x":"uid"}},{beast:"giant"},{terrain:"bog"},{bonds:["a","b","c"]}])
    expect(validWarriorState(bad)).toBe(false);
});
