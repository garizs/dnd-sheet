import { afterEach, describe, expect, it } from "vitest";
import { blankCharacter, type Character } from "../../rules/character";
import { derive } from "../../rules/derive";
import { listedSpells, spellListKey } from "../../rules/listedSpells";
import { castLocalSpell, releaseReadiedSpell, spellSequence, type SpellDraft } from "../../rules/spellAction";
import { clearUnresolvedHarvest, harvestSource, validArcanaState } from "../../rules/profiles/arcana";
import { arcana } from "../../rules/profiles/caster";
import { harvest } from "../../rules/profiles/arcaneSpells";
import { useWizardFeature } from "../../rules/profiles/wizard";
import { endSpellEffect } from "../../rules/vitals";
import { useStore } from "../../state/store";
import { resolveSpell } from "./spellRoll";

const initial = useStore.getState();
afterEach(() => useStore.setState(initial,true));
const current = () => useStore.getState().chars[useStore.getState().currentId!];
const last = () => useStore.getState().lastRoll!;
const claim = (c:Character, defeated=true) => useWizardFeature(c,derive(c),harvest,{defeated});
function prepared(spellId:string, opts:Partial<SpellDraft>={}) {
  const c=blankCharacter();
  c.classes=[{classId:"wizard",subclassId:"necromancy",level:5,hpRolls:[]}];
  c.base.int=18;
  c.hp.current=6;
  c.spells=[{classId:"wizard",id:spellId,prepared:true}];
  const l=listedSpells(c,derive(c)).find(v=>v.spell.id===spellId)!;
  const slot=l.spell.level;
  const d:SpellDraft={spellId,access:spellListKey(l),classId:"wizard",target:"other",slot,source:slot?"spellcasting:"+slot:"",...opts};
  expect(castLocalSpell(c,d)).toBeNull();
  return {c,d};
}

function open(c:Character,d:SpellDraft,resume=false) {
  useStore.setState({currentId:c.id,chars:{[c.id]:c},history:[],lastRoll:null,physicalDice:false,rollMode:"normal"});
  resolveSpell(c,d,undefined,resume?c.pendingSpell:undefined);
}

describe("Grim Harvest follows damaging spell resolution",()=>{
  it("never offers healing for paying for an attack, dismissing the d20 or missing it",()=>{
    const {c,d}=prepared("ray-of-sickness");
    expect(harvestSource(c)).toBeUndefined();
    open(c,d);
    last().onDismiss!(last(),[]);
    const saved=structuredClone(current());
    expect(saved.pendingSpell?.stage).toBe("attack");
    expect(claim(saved)).toBeTruthy();
    open(saved,d,true);last().onMiss!();
    expect(current().pendingSpell).toBeUndefined();
    expect(claim(current())).toBeTruthy();
    expect(current().hp.current).toBe(6);
  });

  it("requires a separate kill confirmation, respects upcasting and cannot heal twice",()=>{
    const {c,d}=prepared("ray-of-sickness",{slot:2,source:"spellcasting:2"});
    open(c,d);last().followUp!.run(false,[]);
    const x=current();
    expect(harvestSource(x)).toMatchObject({spellId:d.spellId,slot:2});
    expect(claim(x,false)).toBeTruthy();
    expect(x.hp.current).toBe(6);
    expect(claim(x)).toBeNull();
    expect(claim(x)).toBeTruthy();
    expect(x.hp.current).toBe(12);
  });

  it("cancelling physical damage after the attack does not establish a kill",()=>{
    const {c,d}=prepared("ray-of-sickness");
    open(c,d);
    useStore.setState({physicalDice:true});
    last().followUp!.run(false,[]);
    expect(useStore.getState().physicalPrompt?.formula).toBe("2к8");
    useStore.setState({physicalPrompt:null});
    expect(harvestSource(current())).toBeUndefined();
    expect(claim(current())).toBeTruthy();
    expect(current().hp.current).toBe(6);
  });

  it.each(["acid-arrow","ice-knife"])("retains the secondary damage on a miss with %s",id=>{
    const {c,d}=prepared(id);
    open(c,d);
    expect(harvestSource(current())).toBeUndefined();
    last().onMiss!();
    expect(harvestSource(current())?.spellId).toBe(id);
    expect(current().hp.current).toBe(6);
  });

  it.each(["chromatic-orb","chaos-bolt"])("recognises rolled damage without a fixed catalogue type for %s",id=>{
    const {c,d}=prepared(id,id==="chromatic-orb"?{element:"cold",confirmed:true}:{});
    open(c,d);
    expect(harvestSource(current())).toBeUndefined();
    last().followUp!.run(false,[]);
    expect(harvestSource(current())?.spellId).toBe(id);
  });

  it.each(["fireball","magic-missile"])("allows manual confirmation only after releasing %s",id=>{
    const {c}=prepared(id,{ready:"Враг подходит"});
    const pending=c.pendingSpell!;
    expect(harvestSource(c)).toBeUndefined();
    expect(releaseReadiedSpell(c,pending)).toBeNull();
    expect(harvestSource(c)?.spellId).toBe(id);
    expect(c.hp.current).toBe(6);
  });

  it("discarding preparation cannot leave an offer from an old premature marker",()=>{
    const {c}=prepared("fireball",{ready:"Открывают дверь"});
    arcana(c).aftermath={classId:"wizard",slot:3,spellId:"fireball"};
    expect(harvestSource(c)).toBeUndefined();
    endSpellEffect(c,"fireball");
    expect(c.pendingSpell).toBeUndefined();
    expect(claim(c)).toBeTruthy();
  });

  it("a readied attack must still hit after release",()=>{
    const {c}=prepared("ray-of-sickness",{ready:"Открывают дверь"});
    const p=c.pendingSpell!;
    expect(releaseReadiedSpell(c,p)).toBeNull();
    expect(harvestSource(c)).toBeUndefined();
    open(c,p);
    last().onMiss!();
    expect(harvestSource(current())).toBeUndefined();
  });

  it("a previous hit survives reopening the second attack and missing the last two rays",()=>{
    const {c,d}=prepared("scorching-ray");
    open(c,d);last().followUp!.run(false,[]);
    const first=structuredClone(current());
    expect(first.pendingSpell?.stage).toBe("damage");
    open(first,d,true);last().next!.run();
    const second=structuredClone(current());
    expect(second.pendingSpell?.number).toBe(2);
    open(second,d,true);last().onMiss!();last().onMiss!();
    expect(current().pendingSpell).toBeUndefined();
    expect(harvestSource(current())?.spellId).toBe(d.spellId);
    expect(claim(current())).toBeNull();
    expect(current().hp.current).toBe(10);
  });

  it("later hits in the same series do not restore the spent once-per-turn confirmation",()=>{
    const {c,d}=prepared("scorching-ray");
    open(c,d);last().followUp!.run(false,[]);
    useStore.getState().update(c.id,x=>{expect(claim(x)).toBeNull()});
    last().next!.run();last().followUp!.run(false,[]);
    expect(harvestSource(current())).toBeUndefined();
    expect(claim(current())).toBeTruthy();
    expect(current().hp.current).toBe(10);
  });

  it("clears only the premature offer for this exact saved series",()=>{
    const {c,d}=prepared("scorching-ray");
    const earned={classId:"wizard",slot:2,spellId:d.spellId};
    c.pendingSpell={...spellSequence(d,"attack"),number:2,outcomes:["Огр · промах"]};
    arcana(c).aftermath=earned;
    expect(harvestSource(c)).toBeUndefined();
    clearUnresolvedHarvest(c);
    expect(arcana(c).aftermath).toBeUndefined();
    for(const other of [{...earned,slot:3},{...earned,classId:"sorcerer"},{...earned,spellId:"acid-arrow"}]){
      arcana(c).aftermath=other;
      clearUnresolvedHarvest(c);
      expect(harvestSource(c)).toEqual(other);
    }
    arcana(c).aftermath=earned;
    open(c,d,true);last().onMiss!();last().onMiss!();
    expect(harvestSource(current())).toBeUndefined();
  });

  it("rejects absent and blank imported spell sources",()=>{
    const {c}=prepared("shield");
    expect(claim(c)).toBeTruthy();
    arcana(c).aftermath={classId:" ",slot:1,spellId:"ray-of-sickness"};
    expect(validArcanaState(arcana(c))).toBe(false);
    expect(claim(c)).toBeTruthy();
    expect(c.hp.current).toBe(6);
  });

  it("cantrips and non-damaging attacks are ineligible even after a hit",()=>{
    for(const id of ["fire-bolt","ray-of-enfeeblement"]){
      const {c,d}=prepared(id);
      open(c,d);last().followUp!.run(false,[]);
      expect(harvestSource(current())).toBeUndefined();
    }
  });
});
