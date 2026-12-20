import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { catalog } from "../../data/catalog";
import { blankCharacter } from "../../rules/character";
import { derive } from "../../rules/derive";
import { savedRoll } from "../../rules/pendingSpell";
import { computeSpell } from "../../rules/spellcalc";
import { rollEffects } from "../DamageType";
import { EffectsPreview } from "../library/Mechanics";
import { spellMechanics } from "./spellMechanics";
import { snapshot } from "./spellRoll";

function result(id:string,slot:number) {
  const c = blankCharacter();
  const spell = catalog.spells[id];
  const [classId,subclassId] = spell.classes.includes("wizard") ? ["wizard","divination"] : ["warlock","fiend"];
  c.classes = [{classId,subclassId,level:17,hpRolls:[]}];
  c.spells = [{id,classId,prepared:true}];
  return computeSpell(spell,c,derive(c),{slot,classId});
}

it.each([
  ["scorching-ray",4,"2к6",5,"fire"],
  ["magic-missile",3,"1к4 + 1",5,"force"],
  ["eldritch-blast",0,"1к10",4,"force"],
] as const)("preserves the individual expression and count of %s", (id,slot,formula,times,type)=>{
  const r = result(id,slot);
  for (const mode of ["row","book","card"] as const) {
    const m = spellMechanics(r,mode);
    expect(m.effects).toMatchObject([{formula,times,type,kind:"damage"}]);
    const markup = renderToStaticMarkup(<EffectsPreview mode={mode === "card" ? "card" : "row"} parts={m.effects}/>);
    expect(markup).toContain('data-damage-type="'+type+'"');
    expect(markup).toContain('data-times="'+times+'"');
    expect(markup).toContain('data-formula="'+formula+'"');
  }
});

it("keeps simultaneous storm damage additive and conditional phases distinct",()=>{
  const storm = spellMechanics(result("ice-storm",4));
  expect(storm.effects).toMatchObject([
    {formula:"2к8",type:"bludgeoning",conditional:false},
    {formula:"4к6",type:"cold",conditional:false},
  ]);
  expect(storm.separate).toHaveLength(0);
  const knife = spellMechanics(result("ice-knife",1),"card");
  expect(knife.effects).toMatchObject([{type:"piercing",conditional:true}]);
  expect(knife.separate).toMatchObject([{type:"cold",conditional:true,note:expect.stringContaining("промахе")}]);
  const shroud = spellMechanics(result("spirit-shroud",3),"book");
  expect(shroud.effects).toHaveLength(1);
  expect(shroud.meta.filter(f=>typeof f==="object" && f.kind==="effects")).toHaveLength(2);
  expect([...shroud.effects,...shroud.separate].map(p=>p.type)).toEqual(["radiant","necrotic","cold"]);
});

it("preserves declared damage types across a manual ray resume without inventing component totals",()=>{
  const declared = [
    {formula:"1к10 + 4",type:"force",label:"Силовое поле"},
    {formula:"1к6",type:"necrotic",label:"Сглаз"},
  ];
  const saved = snapshot({id:"cast",at:1,label:"Луч 1",dice:"Физический бросок · 1к10 + 1к6 + 4",
    declared,total:12,parts:[],effectKind:"damage"});
  expect(savedRoll(saved)).toBe(true);
  expect(rollEffects(saved)).toEqual(declared.map(p=>({...p,kind:"damage"})));
  expect(savedRoll({...saved,declared:[{...declared[0],formula:"1".repeat(2049)}]})).toBe(false);
});
