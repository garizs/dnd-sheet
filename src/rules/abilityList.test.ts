import { describe, expect, it } from "vitest";
import { catalog } from "../data/catalog";
import { actsFor } from "../data/personal";
import { actCards } from "./acts";
import { blankCharacter } from "./character";
import { derive, optionalKey } from "./derive";
import { abilityList, abilityMatches } from "./abilityList";
import { abilityCalculation, canTryKnack, deflectResult, focusAim, martialArtsRestriction } from "./abilityUse";

function hero(classId: string, subclassId: string) {
  const c = blankCharacter();
  c.raceId = "human";
  c.classes = [{ classId, subclassId, level: 5, hpRolls: [] }];
  c.base = { str: 9, dex: 15, con: 13, int: 15, wis: 15, cha: 17 };
  return c;
}

describe("mobile abilities", () => {
  it("retains every granted card once across the 18 monk and rogue paths at levels 1–20",()=>{
    const paths=Object.values(catalog.subclasses).filter(s=>["monk","rogue"].includes(s.class));
    expect(paths).toHaveLength(18);
    for (const path of paths) for (let level=1;level<=20;level++) {
      const c=hero(path.class,path.id);
      c.classes[0].level=level;
      if (level<3) c.classes[0].subclassId=null;
      const sheet=derive(c);
      const cards=actCards(c,sheet,actsFor(c));
      const entries=abilityList(c,sheet,cards);
      const live=entries.flatMap(row=>row.cards.map(card=>card.id)).sort();
      const message=path.id+" "+level;
      expect(live,message).toEqual(cards.map(c=>c.id).sort());
      expect(new Set(live).size,message).toBe(live.length);
      const granted=entries.filter(e=>abilityMatches(e,"all",path.id));
      expect(granted.length>0,message).toBe(level>=3);
      expect(entries.every(row=>row.title && row.art && !row.art.includes("undefined")),message).toBe(true);
    }
  });
  it("abilities-01,13: keeps reactions, continuations and exhausted states", () => {
    const c = hero("monk","open-hand");
    c.used.ki = 5;
    const list = abilityList(c, derive(c));
    expect(list.filter(x => abilityMatches(x,"all")).map(x => x.key)).toEqual([
      "flurry-of-blows","martial-arts","patient-defense","step-of-the-wind","deflect-missiles","slow-fall",
      "stunning-strike","open-hand-technique","monk-unarmored-defense","unarmored-movement-1","monk-extra-attack","ki"]);
    expect(list.filter(x => abilityMatches(x,"reaction")).map(x => x.cards.length)).toEqual([2,1]);
    expect(list.filter(x => abilityMatches(x,"reaction","open-hand"))).toEqual([]);
    expect(list.filter(x => abilityMatches(x,"hit","open-hand"))[0].cards.map(k => k.id))
      .toEqual(["open-hand-technique#0","open-hand-technique#1","open-hand-technique#2"]);
    expect(list.filter(x => abilityMatches(x,"base")).length).toBeGreaterThan(5);
    expect(c.used.ki).toBe(5);
  });

  it("abilities-02: movement follows equipment", () => {
    const c = hero("monk","open-hand");
    expect(abilityCalculation("unarmored-movement-1", derive(c))).toMatchObject({ text: "30 + 10 = 40 фт", reason: null });
    c.inventory.push({ uid: "left", baseId: "shield", magicId: null, custom: null, qty: 1, equipped: true, attuned: false });
    const shield = derive(c);
    expect(abilityCalculation("unarmored-movement-1", shield)).toMatchObject({ text: "30 фт", reason: "Надет щит" });
    expect(martialArtsRestriction(c, shield)).toBe("Надет щит");
    c.inventory.pop();
    c.turn = { action: "Атака", attacks: 2, once: { "attack:attempt": 1 } };
    expect(martialArtsRestriction(c, derive(c))).toBeTruthy();
    c.turn.once!["attack:monk"] = 1;
    expect(martialArtsRestriction(c, derive(c))).toBeNull();
  });

  it("abilities-04: focused aim needs opt-in, valid amount and available points", () => {
    const c = hero("monk","open-hand");
    c.used.ki = 2;
    expect(focusAim(c, derive(c), 2)).toBe(0);
    c.choices[optionalKey("monk")] = ["focused-aim"];
    const sheet = derive(c);
    expect(abilityList(c,sheet).find(x => x.key === "focused-aim")?.when).toBe("miss");
    expect(focusAim(c, sheet, 4)).toBe(0);
    expect(13 + focusAim(c, sheet, 2)).toBe(17);
    expect(focusAim(c, sheet, 2)).toBe(0);
    expect(c.used.ki).toBe(4);
  });

  it("abilities-05 and monk-06: no negative remaining damage", () => {
    expect(deflectResult(9, 11)).toEqual({remaining:0, canCatch:true});
    expect(deflectResult(12, 12)).toEqual({remaining:0, canCatch:true});
    expect(deflectResult(13, 12)).toEqual({remaining:1, canCatch:false});
    expect(deflectResult(0, 12).canCatch).toBe(false);
  });

  it("abilities-06: recovery and three passives", () => {
    const c = hero("wizard","evocation");
    expect(abilityList(c, derive(c)).filter(x => abilityMatches(x,"all")).map(x=>[x.when,x.key])).toEqual([
      ["short","arcane-recovery"],["passive","spellcasting-wizard"],["passive","evocation-savant"],["passive","sculpt-spells"]]);
  });

  it("abilities-12: proficiency or expertise required", () => {
    const c = hero("rogue","soulknife");
    c.skills = ["stealth"];
    const sheet = derive(c);
    expect(canTryKnack(sheet,"stealth")).toBe(true);
    expect(canTryKnack(sheet,"religion")).toBe(false);
    expect(canTryKnack(sheet)).toBe(false);
    sheet.skills.stealth.prof = "half";
    expect(canTryKnack(sheet,"stealth")).toBe(false);
    sheet.skills.stealth.prof = "expert";
    expect(canTryKnack(sheet,"stealth")).toBe(true);
  });
});
