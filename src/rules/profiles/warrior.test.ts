import { expect, it } from "vitest";
import { blankCharacter } from "../character";
import { derive } from "../derive";
import { aimed, finishTurn, quoteAttempt } from "../attempt";
import { addAction, economyReason, newTurn, turnMut } from "../turn";
import { barbarianEnd, barbarianStart, endRage, needsRageEvent, startRage, tookDamage, warriorRest } from "./barbarian";
import { ARCHERY, RETALIATE, WAR_MAGIC, die, fighterBonus, fighterEnd, fighterStart, maneuverDC, ordinaryThisTurn, otherCreature, useShot } from "./fighter";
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
