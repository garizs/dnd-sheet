import { describe, expect, it } from "vitest";
import { parseDice } from "./dice";
import { weaponDamageRange, weaponGroups, type WeaponDamage } from "./weaponDamage";

describe("ordinary weapon hit preview", () => {
  const dagger: WeaponDamage = {
    damage:parseDice("1d6 + 3"), damageType:"piercing",
    extra:[{type:"psychic", dice:"3d6"}, {type:"fire", dice:"2d8", when:"При выполнении условия"}],
  };

  it("includes every automatic group and leaves the optional effect to the hit decision", () => {
    expect(weaponGroups(dagger).map(p=>p.type)).toEqual(["piercing", "psychic"]);
    expect(weaponDamageRange(dagger)).toEqual({low:7, high:27});
    expect(weaponDamageRange({...dagger, damage:parseDice("1d4")})).toEqual({low:4, high:22});
    expect(dagger.extra).toHaveLength(2);
  });

  it("keeps the improved divine smite on an ordinary hit", () => {
    expect(weaponDamageRange({...dagger, extra:[{
      type:"radiant", dice:"1d8", when:"Улучшенная божественная кара, каждое попадание",
    }]})).toEqual({low:5, high:17});
  });

  it("applies signed terms before the nonnegative lower bound", () => {
    const range = (expr:string)=>weaponDamageRange({damage:parseDice(expr),damageType:null,extra:[]});
    expect(range("1d8-1d4+2")).toEqual({low:0, high:9});
    expect(range("1d4-6")).toEqual({low:0, high:0});
    expect(range("3")).toEqual({low:3, high:3});
  });
});
