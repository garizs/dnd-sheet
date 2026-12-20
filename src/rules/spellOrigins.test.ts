import { expect, it } from "vitest";
import { blankCharacter } from "./character";
import { derive } from "./derive";
import { listedSpells, spellListKey } from "./listedSpells";
import { castLocalSpell, type SpellDraft } from "./spellAction";
import { exchangeOriginSpell, originExchange } from "./spellOrigins";
import { spellSelectionStatus, subclassSpellAccess } from "./spellselection";

function gain(subclassId:string,level=7) {
  const c=blankCharacter();
  c.hp.current=8;
  c.classes=[{classId:"sorcerer",subclassId,level,hpRolls:[]}];
  const before=structuredClone(c);
  before.classes[0].level--;
  return {c,before};
}

it("uses the class table and owner keys, permits a single eligible replacement and undo",()=>{
  const {c,before}=gain("clockwork-soul");
  const key="clockwork-soul-clockwork-magic#6";
  const count=()=>spellSelectionStatus(c,derive(c).casting[0],before).known;
  const old=count();
  expect(exchangeOriginSpell(c,before,key,"divination")).toBe(false); // wrong school
  expect(exchangeOriginSpell(c,before,key,"shield")).toBe(false); // wrong level
  expect(exchangeOriginSpell(c,before,key,"freedom-of-movement")).toBe(false); // outside the three lists
  expect(exchangeOriginSpell(c,before,key,"polymorph")).toBe(true);
  expect(subclassSpellAccess(c,"sorcerer").always).toContain("polymorph");
  expect(subclassSpellAccess(c,"sorcerer").always).not.toContain("summon-construct");
  expect(count()).toEqual(old);
  expect(exchangeOriginSpell(c,before,"clockwork-soul-clockwork-magic#1","shield")).toBe(false);
  expect(exchangeOriginSpell(c,before,key)).toBe(true);
  expect(subclassSpellAccess(c,"sorcerer").always).toContain("summon-construct");
  expect(originExchange(c,c)).toBeUndefined();
});

it("a replaced psionic spell still requires its consumed offering, paid in addition to four sorcery points",()=>{
  const {c,before}=gain("aberrant-mind");
  const key="aberrant-mind-psionic-spells#7";
  expect(exchangeOriginSpell(c,before,key,"divination")).toBe(true);
  const l=listedSpells(c,derive(c)).find(g=>g.spell.id==="divination")!;
  expect(l.always).toBe(true);
  const d:SpellDraft={spellId:l.spell.id,access:spellListKey(l),classId:l.classId,target:"self",slot:4,source:"",special:"psionic"};
  const copy=structuredClone(c);
  expect(castLocalSpell(c,d)).toContain("компонентов");expect(c).toEqual(copy);
  expect(castLocalSpell(c,{...d,confirmed:true})).toBeNull();
  expect(c.used["sorcery-points"]).toBe(4);
  expect(c.slotsUsed.every(n=>n===0)).toBe(true);
});

it("ignores an imported choice of the wrong school and blocks a second replacement before applying a level",()=>{
  const {c,before}=gain("aberrant-mind");
  c.choices["aberrant-mind-psionic-spells#7"]=["fireball"];
  expect(subclassSpellAccess(c,"sorcerer").always).not.toContain("fireball");
  expect(originExchange(c,before)?.problem).toBeTruthy();
  c.choices["aberrant-mind-psionic-spells#7"]=["divination"];
  c.choices["aberrant-mind-psionic-spells#1"]=["friends"];
  expect(originExchange(c,before)?.problem).toContain("только один");
});

it("preserves a previously released replacement across another class level",()=>{
  const {c,before}=gain("clockwork-soul",6);
  const key="clockwork-soul-clockwork-magic#";
  expect(exchangeOriginSpell(c,before,key+1,"shield")).toBe(true);
  const next=structuredClone(c);
  next.classes[0].level++;
  expect(exchangeOriginSpell(next,c,key+0,"alarm")).toBe(true);
  const granted=listedSpells(next,derive(next)).filter(l=>l.always).map(l=>l.spell.id);
  expect(granted).toContain("alarm");expect(granted).toContain("shield");
  expect(granted).not.toContain("protection-from-evil-and-good");
  expect(granted.filter(id=>id==="alarm")).toHaveLength(1);
});
