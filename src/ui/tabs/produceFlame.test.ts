import { afterEach, describe, expect, it } from "vitest";
import { blankCharacter, type Character } from "../../rules/character";
import { derive } from "../../rules/derive";
import { listedSpells, spellListKey } from "../../rules/listedSpells";
import { castLocalSpell, releaseReadiedSpell, type SpellDraft } from "../../rules/spellAction";
import { isPendingSpell } from "../../rules/pendingSpell";
import { castOutcome } from "../../rules/spellPlan";
import { advanceTime, getSpellEffect, markSpellEffect } from "../../rules/vitals";
import { normalizeSavedState } from "../../state/saves";
import { useStore } from "../../state/store";
import { resolveSpell, spellResult } from "./spellRoll";

const state = useStore.getState;
const initial = state();
afterEach(() => useStore.setState(initial,true));
const current = () => state().chars[state().currentId!];
const id = "produce-flame";
const held = (c: Character) => getSpellEffect(c,id);
function druid() {
  const c = blankCharacter();
  c.classes = [
    { classId:"druid", subclassId:"wildfire", level:6, hpRolls:[] },
    { classId:"warlock", subclassId:"fiend", level:1, hpRolls:[] },
  ];
  c.base.wis = 18;
  c.hp.current = 18;
  c.spells = [{id,classId:"druid",prepared:true},{id:"hex",classId:"warlock",prepared:true}];
  c.concentration = "hex";
  c.pactUsed = 1;
  markSpellEffect(c,"hex",1,"other");
  getSpellEffect(c,"hex")!.targetName = "Огр";
  const access = spellListKey(listedSpells(c,derive(c)).find(l => l.spell.id === id)!);
  const light: SpellDraft = { classId:"druid",spellId:id,access,target:"self",slot:0,source:"" };
  const attack: SpellDraft = { ...light,target:"other",throwFlame:true,targets:["Огр"] };
  return {c, light, attack};
}
function open(c: Character, d: SpellDraft) {
  useStore.setState({currentId:c.id,chars:{[c.id]:c},history:[],lastRoll:null,physicalPrompt:null,physicalDice:true,rollMode:"normal"});
  resolveSpell(c,d);
}

describe("Produce flame uses one action for each cast or later use", () => {
  it("throws immediately, uses WIS and scales by total level, keeping Hex separate", () => {
    const {c,attack} = druid();
    expect(castLocalSpell(c,attack)).toBeNull();
    expect(c.turn?.spells).toEqual([{economy:"action",level:0}]);
    expect(castLocalSpell(c,attack)).toBeTruthy();
    expect(held(c)).toBeUndefined();
    const result = spellResult(c,attack);
    expect(castOutcome(result)).toBe("attack");
    expect(result.attack?.value).toBe(7);
    expect(result.spell.range).toContain("30");
    open(c,attack);
    state().physicalPrompt!.submit(13);
    expect(state().lastRoll?.riders?.map(r => r.id)).toContain("hex");
    state().lastRoll!.followUp!.run(false,["hex"]);
    state().physicalPrompt!.submit(12);
    expect(state().lastRoll?.declared).toMatchObject([{type:"fire",formula:"2к8"},{type:"necrotic",formula:"1к6"}]);
    expect(current().pendingSpell).toBeUndefined();
    expect(current().concentration).toBe("hex");
    expect(current().pactUsed).toBe(1);
  });

  it("holds light, consumes it on the later attack and resumes the same natural one after reload", () => {
    const {c,light,attack} = druid();
    expect(castLocalSpell(c,light)).toBeNull();
    expect(castOutcome(spellResult(c,light))).toBe("effect");
    open(c,light);
    expect(state().physicalPrompt).toBeNull();
    expect(held(c)).toMatchObject({slot:0,classId:"druid",target:"self",remaining:600});
    const d = {...attack,repeat:true,flameCast:held(c)!.cast};
    expect(castLocalSpell(c,d)).toBeTruthy();
    c.turn = {};
    advanceTime(c,6);
    expect(castLocalSpell(c,d)).toBeNull();
    expect(held(c)).toBeUndefined();
    expect(c.turn?.action).toBe("Метнуть пламя");
    expect(c.turn?.spells).toBeUndefined();
    expect(castLocalSpell(c,d)).toBeTruthy();
    open(c,d);
    state().physicalPrompt!.submit(1);
    const roll = state().lastRoll!;
    roll.onDismiss!(roll,[]);
    const p = current().pendingSpell!;
    expect(p).toMatchObject({stage:"attack",throwFlame:true,repeat:true});
    expect(isPendingSpell(p)).toBe(true);
    expect(isPendingSpell({...p,flameCast:-1})).toBe(false);
    expect(isPendingSpell({...p,spellId:"fire-bolt"})).toBe(false);
    const saved = normalizeSavedState(JSON.parse(JSON.stringify({chars:state().chars,currentId:c.id,history:state().history})),true);
    expect(saved.quarantined).toEqual([]);
    useStore.setState({...saved,lastRoll:null,physicalPrompt:null});
    const resume = current().pendingSpell!;
    resolveSpell(current(),resume,undefined,resume);
    expect(state().lastRoll?.id).toBe(roll.id);
    expect(state().physicalPrompt).toBeNull();
    state().lastRoll!.onMiss!();
    expect(current().pendingSpell).toBeUndefined();
    expect(held(current())).toBeUndefined();
    expect(current().concentration).toBe("hex");
    expect(state().history).toHaveLength(1);
  });

  it("rejects expired or superseded light and lets the holder dismiss the current light without damage", () => {
    const {c,light,attack} = druid();
    expect(castLocalSpell(c,light)).toBeNull();
    const stale = {...attack,repeat:true,flameCast:held(c)!.cast};
    c.turn = {};
    advanceTime(c,601);
    expect(castLocalSpell(c,stale)).toBeTruthy();
    expect(castLocalSpell(c,light)).toBeNull();
    c.turn = {};
    expect(castLocalSpell(c,stale)).toBeTruthy();
    const d = {...light,repeat:true,throwFlame:false,flameCast:held(c)!.cast};
    expect(castLocalSpell(c,d)).toBeNull();
    expect(c.turn.action).toBe("Развеять пламя");
    expect(held(c)).toBeUndefined();
    open(c,d);
    expect(state().physicalPrompt).toBeNull();
    expect(state().lastRoll).toBeNull();
  });

  it("uses the readied choice only on release", () => {
    const {c,light} = druid();
    expect(castLocalSpell(c,{...light,ready:"Когда погаснет свет"})).toBeNull();
    const ready = c.pendingSpell!;
    expect(ready.stage).toBe("ready");
    expect(c.vitals?.effects?.some(x => x.id === id)).toBeFalsy();
    expect(releaseReadiedSpell(c,ready)).toBeNull();
    expect(held(c)?.remaining).toBe(600);
    expect(c.turn?.reaction).toBeTruthy();
    expect(releaseReadiedSpell(c,ready)).toBeTruthy();
  });
});
