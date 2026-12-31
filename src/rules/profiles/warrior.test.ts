import { expect, it } from "vitest";
import { blankCharacter } from "../character";
import { warriorRest } from "./barbarian";
import { validWarriorState, warrior } from "./warrior";

function create(classId: string, subclassId: string, level = 5) {
  const c = blankCharacter();
  c.classes = [{ classId, subclassId, level, hpRolls: [] }];
  c.base.str = 15;
  c.hp.current = 20;
  c.inventory = [{ baseId: "javelin", uid: "javelin", equipped: true, qty: 1, magicId: null, custom: null, attuned: false }];
  return c;
}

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
