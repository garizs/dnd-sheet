import { describe, expect, it } from "vitest";
import { catalog } from "../../data/catalog";
import { normalizeCharacter } from "../../state/saves";
import { applyAttune } from "../attune";
import { blankCharacter, type Character } from "../character";
import { derive } from "../derive";
import { formatDice } from "../dice";
import { ammoFor, gearItem } from "../itemGear";
import { artLimit, clearForgottenInfusions, giveGear, infused, needsLink, repeating, replicated, sharpener, type Infusion } from "./artificer";
import { applyEquipmentRest, infusionProblem, setInfusion } from "./equipmentRest";

const defense="infusion-enhanced-defense",weapon="infusion-enhanced-weapon";
const fromCatalog=Object.keys(catalog.features).filter(k=>k.startsWith("infusion-"));
function character(level=7,subclassId="battle-smith",classId="artificer") {
  const c=blankCharacter();
  c.hp.current=10;
  c.name="Руна";
  c.raceId="human";
  c.base={str:9,dex:13,con:13,int:17,wis:15,cha:7};
  c.classes=[{classId,level,subclassId,hpRolls:[]}];
  c.choices["artificer-infuse-item"]=fromCatalog;
  c.inventory=["shield","longsword","scale-mail","thieves-tools","smiths-tools","crossbow-light","quarterstaff"].map((id,n)=>({
    ...gearItem(id),uid:id,equipped:n<3,
  }));
  return c;
}
function start(c:Character) {
  const list=[{id:defense,uid:"shield"},{id:sharpener,uid:"scale-mail"},{id:weapon,uid:"longsword"}];
  for(const i of list) expect(setInfusion(c,i)).toBeUndefined();
}
const sword=(c:Character)=>derive(c).attacks.find(a=>a.uid==="longsword")!;

describe("инфузии и носители",()=>{
  it("artificer-01/03: восстановление исходного оружия при передаче, возвращении и смене имени",()=>{
    const c=character();
    start(c);
    expect(sword(c).toHit.value).toBe(8);expect(formatDice(sword(c).damage)).toBe("1к8 + 5");
    expect(derive(c).ac.value).toBe(19);
    const another={...gearItem("longsword"),uid:"twin",equipped:true};
    c.inventory.push(another);
    const owner=derive(c);
    const it=c.inventory[1];
    giveGear(c,it,"Лев");
    expect(derive(c).weight.total).toBe(owner.weight.total-3);
    expect(derive(c).attacks.find(a=>a.uid==="twin")?.toHit.value).toBe(3);
    expect(infused(c)).toHaveLength(3);
    giveGear(c,it,"");it.equipped=true;it.stats={name:"Светоч"};
    expect(sword(c).toHit.value).toBe(8);expect(it.stats).toEqual({name:"Светоч"});
    expect(normalizeCharacter(c)?.profiles).toEqual(c.profiles);
  });
  it("artificer-02: отмена, перепроверка, смена старейшего эффекта и расход без болтов",()=>{
    const c=character();start(c);
    const crossbow={uid:"crossbow-light",id:repeating};
    const snapshot=structuredClone(c);
    const preview=structuredClone(c);
    expect(applyEquipmentRest(preview,derive(c),"long",{infusions:[crossbow]})).toBeNull();
    expect(c).toEqual(snapshot);expect(derive(preview).ac.value).toBe(18);
    expect(ammoFor(preview,crossbow.uid)?.qty).toBe(0);
    expect(applyAttune(preview,{uid:crossbow.uid,infusion:repeating,mode:"attune"})).toBeUndefined();
    expect(derive(preview).attuned).toBe(1);
    c.inventory[5].stats={magical:true};
    expect(infusionProblem(c,crossbow)).toMatch(/магический/);
  });
  it("artificer-01: вклад инфузии виден отдельно от основы щита и ручного бонуса",()=>{
    const c=character();start(c);
    const shield=c.inventory[0];
    const original=derive(c).ac;
    expect(original.value).toBe(19);
    expect(original.parts).toEqual(expect.arrayContaining([{label:"Щит",value:2},{label:"Улучшенная защита",value:1}]));
    shield.stats={name:"Бастион",acBonus:1};
    c.classes[0].level=10;
    const up=derive(c).ac;
    expect(up.value).toBe(21);
    expect(up.parts).toContainEqual({label:"Улучшенная защита",value:2});
    expect(shield.stats.acBonus).toBe(1);
    giveGear(c,shield,"Лев");
    expect(derive(c).ac.value).toBe(16);
  });
  it("artificer-06: забытая инфузия уходит без удаления предмета",()=>{
    const c=character();start(c);
    c.choices["artificer-infuse-item"]=[defense,sharpener];
    clearForgottenInfusions(c);expect(infused(c)).toHaveLength(2);
    expect(sword(c).toHit.value).toBe(3);expect(formatDice(sword(c).damage)).toBe("1к8");
  });
  it("artificer-12: дополнительные места бронника работают только на частях доспеха",()=>{
    const c=character(9,"armorer");
    expect(applyEquipmentRest(c,derive(c),"short",{armor:"scale-mail",model:"guardian"})).toBeNull();
    expect(artLimit(c)).toMatchObject({max:5,base:3});
    for(const i of [{uid:"shield",id:defense},{uid:"longsword",id:weapon},{uid:"crossbow-light",id:repeating}])
      expect(setInfusion(c,i)).toBeUndefined();
    expect(setInfusion(c,{uid:"quarterstaff",id:"infusion-enhanced-arcane-focus"})).toMatch(/особого доспеха/);
    const plate:Infusion={uid:"scale-mail",id:sharpener,part:"armor"};
    expect(setInfusion(c,plate)).toBeUndefined();
    expect(setInfusion(c,{uid:plate.uid,id:"infusion-boots-of-the-winding-path",part:"boots"})).toBeUndefined();
    expect(applyEquipmentRest(c,derive(c),"short",{model:"infiltrator"})).toBeNull();
    expect(infused(c)).toHaveLength(5);
  });
  it("49 копий: проверяет порог уровня для каждой записи и требование настройки",()=>{
    const c=character(2);
    const all=fromCatalog.filter(id=>!!replicated(id));
    expect(all).toHaveLength(49);
    const byLevel:Record<number,number>={};
    for(const id of all){
      const level=catalog.features[id].level;
      byLevel[level]=(byLevel[level]??0)+1;
      c.classes[0].level=level-1;
      expect(infusionProblem(c,{uid:"quarterstaff",id})).toBeTruthy();
      c.classes[0].level=level;
      expect(infusionProblem(c,{uid:"quarterstaff",id})).toBeUndefined();
      expect(needsLink(c,id)).toBe(!!catalog.magicItems[replicated(id)!]?.attune);
    }
    expect(byLevel).toEqual({2:8,6:8,10:21,14:12});
  });
});
