import { describe, expect, it } from "vitest";
import { catalog } from "../../data/catalog";
import { normalizeCharacter } from "../../state/saves";
import { applyAttune, attuneLimit } from "../attune";
import { finishTurn } from "../attempt";
import { blankCharacter, type Character } from "../character";
import { BEAST, STEEL, SERVANT, command, companion, endCommander, joltReason, useJolt } from "../companion";
import { derive } from "../derive";
import { formatDice } from "../dice";
import { computeSpell } from "../spellcalc";
import { getSpellEffect } from "../vitals";
import { ammoFor, gearItem, removeGear, setEquipped, spendAmmo } from "../itemGear";
import { newTurn, turnMut } from "../turn";
import { applyArtificerSpells, artificerFocus, artLimit, artisan, clearForgottenInfusions, field, gauntlet, gearAdvantages, giveGear, infused, needsLink, pull, repeating, replicated,
  sharpener, type Infusion } from "./artificer";
import { activateGuardian, dawnCharge, giveReagents, issueStoredSpell, mindSharpeners, sharpenerForSave, spendCharge, spendSharpener, takeElixir, tinker } from "./artificerUse";
import { applyEquipmentRest, availableStoredSpells, canRescue, infusionProblem, rescue, setInfusion } from "./equipmentRest";
import { currentFoe, designate, foeDie, markFoe, preferred, rangerInitiative, rangerState, removeVeil, spendRanger,
  acceptFlurry, chooseTarget, missed, rangerAttackReason, recordRangerAttack, startSeries, whirlwind,
  veil, tireless } from "./ranger";

const defense="infusion-enhanced-defense",weapon="infusion-enhanced-weapon",knowing="infusion-helm-of-awareness";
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
const ranger=(level:number,id="hunter")=>{
  const c=character(level,id,"ranger");
  c.choices={"optional:ranger":[preferred,"deft-explorer",veil,"ranger-primal-awareness"]};
  return c;
};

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
    expect(spendAmmo(preview,crossbow.uid)).toBeUndefined();
    expect(preview.inventory).toEqual(c.inventory);
    c.inventory[5].stats={magical:true};
    expect(infusionProblem(c,crossbow)).toMatch(/магический/);
  });
  it("artificer-04/15/16: заряды не принадлежат носителю и восстановление ограничено максимумом",()=>{
    const c=character();start(c);
    const effect=infused(c)[1];
    expect(spendCharge(c,effect,true,"Усилитель")).toBe(true);
    expect(spendCharge(c,effect,true,"Усилитель")).toBe(false);
    expect(effect.charges).toBe(3);
    expect(applyEquipmentRest(c,derive(c),"short")).toBeNull();
    expect(effect.charges).toBe(3);
    giveGear(c,c.inventory[2],"Лев");
    expect(spendCharge(c,effect,true,"Усилитель")).toBe(true);expect(effect.charges).toBe(2);
    dawnCharge(c,effect,4);expect(effect.charges).toBe(4);
    expect(c.turn?.reaction).toBe("Усилитель");
  });
  it("artificer-01: вклад инфузии виден отдельно от основы щита и ручного бонуса",()=>{
    const c=character();start(c);
    const shield=c.inventory[0];
    const original=derive(c).ac;
    expect(original.value).toBe(19);
    expect(original.parts.filter(p=>p.label.includes("Щит"))).toEqual([
      {label:"Щит",value:2},{label:"Улучшенная защита · Щит",value:1},
    ]);
    shield.stats={name:"Бастион",acBonus:1};
    c.classes[0].level=10;
    const up=derive(c).ac;
    expect(up.value).toBe(21);
    expect(up.parts).toContainEqual({label:"Улучшенная защита · Бастион",value:2});
    expect(shield.stats.acBonus).toBe(1);
    giveGear(c,shield,"Лев");
    expect(derive(c).ac.value).toBe(16);
  });
  it("artificer-04: только провал своего спасброска допускает реакцию своего доспеха",()=>{
    const c=character();start(c);
    const roll={kind:"save",purpose:"concentration",dc:10,total:8};
    const armor=c.inventory[2],effect=infused(c)[1];
    expect(mindSharpeners(c)[0].item.uid).toBe(armor.uid);
    for(const change of [{kind:"check"},{purpose:"death"},{total:10},{total:11},{dc:undefined}])
      expect(sharpenerForSave(c,{...roll,...change})).toBeUndefined();
    armor.equipped=false;
    expect(mindSharpeners(c)).toHaveLength(0);
    expect(spendSharpener(c,armor.uid)).toBe(false);
    armor.equipped=true;
    expect(sharpenerForSave(c,roll)?.effect).toBe(effect);
    giveGear(c,armor,"Лев");
    expect(mindSharpeners(c)[0].wearer).toBe("Лев");
    expect(sharpenerForSave(c,roll)).toBeUndefined();
    expect(spendSharpener(c,armor.uid)).toBe(false);
    expect(effect.charges).toBe(4);
    expect(spendSharpener(c,armor.uid,"Лев")).toBe(true);
    expect(spendSharpener(c,armor.uid,"Лев")).toBe(false);
    expect(c.turn?.reaction).toBeFalsy();
    expect(artisan(c).events?.[0]).toMatch(/Лев · Усилитель разума · Чешуйчатый доспех · 4 → 3/);
    giveGear(c,armor,"");armor.equipped=true;
    expect(spendSharpener(c,armor.uid,"Лев")).toBe(false);
    expect(spendSharpener(c,armor.uid)).toBe(true);
    expect(c.turn?.reaction).toBe("Усилитель разума");
    expect(spendSharpener(c,armor.uid)).toBe(false);
    expect(effect.charges).toBe(2);
    expect(sharpenerForSave(c,roll)).toBeUndefined();
  });
  it("artificer-06: забытая инфузия уходит без удаления предмета",()=>{
    const c=character();start(c);
    c.choices["artificer-infuse-item"]=[defense,sharpener];
    clearForgottenInfusions(c);expect(infused(c)).toHaveLength(2);
    expect(sword(c).toHit.value).toBe(3);expect(formatDice(sword(c).damage)).toBe("1к8");
  });
  it("artificer-08/18: источники хранения и завершение при новой записи",()=>{
    const c=character(11);
    const storage={uid:"quarterstaff",spell:"web"};
    expect(availableStoredSpells(c).some(i=>i.id==="shield"||i.level>2)).toBe(false);
    expect(applyEquipmentRest(c,derive(c),"long",{store:storage})).toBeNull();
    giveGear(c,c.inventory[6],"Лев");
    expect(issueStoredSpell(c,storage.uid)).toBeNull();
    expect(c.concentration).toBeNull();expect(c.turn?.action).toBeFalsy();
    expect(applyEquipmentRest(c,derive(c),"long")).toBeNull();
    expect(artisan(c).stored?.left).toBe(7);
    expect(derive(c).resources.find(k=>k.id==="spell-storing-item")?.used).toBe(1);
    expect(applyEquipmentRest(c,derive(c),"long",{store:{uid:"longsword",spell:"web"}})).toBeNull();
    expect(issueStoredSpell(c,storage.uid)).toBeTruthy();
    expect(artisan(c).stored?.left).toBe(8);
    expect(issueStoredSpell(c,"longsword")).toBeNull();
    expect(getSpellEffect(c,"feature:spell-storing-item")?.remaining).toBe(3600);
    removeGear(c,"longsword");expect(artisan(c).stored).toBeUndefined();
  });
  it("усиление одного броска только через свою фокусировку изобретателя",()=>{
    function cast(c:Character,spellId:string,through=true,classId="artificer"){
      const spell=catalog.spells[spellId], sheet=derive(c);
      const d={spellId,classId,access:spellId,source:"spell",slot:spell.level,target:"other" as const,artificerFocus:through};
      const r=computeSpell(spell,c,sheet,d);
      const preview=artificerFocus(c,r,d);
      const initial=formatDice(r.effects[0].expr);
      applyArtificerSpells(c,sheet,r,d);
      return [preview,initial,formatDice(r.effects[0].expr)];
    }
    const chem=character(5,"alchemist");
    const tools=gearItem("alchemists-supplies");
    chem.inventory.push(tools);
    expect(cast(chem,"fire-bolt")).toEqual([expect.stringContaining("алхимика"),"2к10","2к10 + 4"]);
    expect(cast(chem,"cure-wounds")).toEqual([expect.any(String),"1к8 + 4","1к8 + 8"]);
    expect(cast(chem,"ray-of-frost")[0]).toBeUndefined();
    expect(cast(chem,"fire-bolt",false)[2]).toBe("2к10");
    expect(cast(chem,"fire-bolt",true,"wizard")[0]).toBeUndefined();
    giveGear(chem,tools,"Лев");
    expect(cast(chem,"fire-bolt")[0]).toBeUndefined();
    const gun=character(5,"artillerist");
    expect(cast(gun,"fire-bolt")[0]).toBeUndefined();
    artisan(gun).firearm="quarterstaff";
    expect(cast(gun,"fire-bolt")).toEqual([expect.stringContaining("оружие"),"2к10","2к10 + 1к8"]);
    expect(cast(gun,"cure-wounds")[0]).toBeUndefined();
    gun.classes[0].level=4;
    expect(cast(gun,"fire-bolt")[0]).toBeUndefined();
  });
  it("реагенты дают временные хиты выпившему эликсир один раз, включая повторный вход",()=>{
    const c=character(15,"alchemist");
    const vial=gearItem("vial");
    c.inventory.push(vial);
    const b={uid:vial.uid,kind:3};
    artisan(c).elixirs=[b,b];
    expect(derive(c).resists).toEqual(expect.arrayContaining(["acid","poison"]));
    expect(takeElixir(c,derive(c),0,"")).toBeTruthy();
    expect(normalizeCharacter(c)?.profiles?.artificer?.reagents?.bonus).toBe(4);
    expect(giveReagents(c,11)).toBeTruthy();
    expect(giveReagents(c,13)).toBeFalsy();
    expect(c.hp.temp).toBe(11);
    newTurn(c);
    expect(takeElixir(c,derive(c),0,"Лев")).toBeTruthy();
    expect(giveReagents(c,14)).toBeTruthy();
    expect(c.hp.temp).toBe(11);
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
    expect(gearAdvantages(c,false,"stealth")).toEqual(["Лазутчик"]);
    expect(derive(c).speed.value).toBe(35);expect(infused(c)).toHaveLength(5);
  });
  it("Страж использует свободную руку, поле и притяжение с независимыми ценами",()=>{
    const c=character(15,"armorer");
    artisan(c).armor="scale-mail";artisan(c).model="guardian";
    expect(derive(c).attacks.some(a=>a.uid===gauntlet)).toBe(false);
    setEquipped(c,"longsword",false);
    expect(derive(c).attacks.some(a=>a.uid===gauntlet)).toBe(true);
    expect(activateGuardian(c,derive(c),field)).toBe(true);
    expect(activateGuardian(c,derive(c),field)).toBe(false);
    expect(c.hp.temp).toBe(15);
    expect(activateGuardian(c,derive(c),pull,5)).toBe(false);
    finishTurn(turnMut(c));
    expect(activateGuardian(c,derive(c),pull,5)).toBe(true);
    expect(c.turn?.once?.["armorer-grasp"]).toBe(1);
    expect(c.used[field]).toBe(1);expect(c.used[pull]).toBe(1);
    setEquipped(c,"scale-mail",false);
    expect(c.hp.temp).toBe(0);
  });
  it("artificer-13/17: настройка, спасброски и спасение за одну инфузию",()=>{
    expect([9,10,14,18,20].map(n=>attuneLimit(character(n)))).toEqual([3,4,5,6,6]);
    const c=character(20);
    const startVal=derive(c).saves.dex.calc.value;
    for(const id of ["ring-of-protection","cloak-of-protection","ring-of-free-action","ring-of-jumping","ring-of-mind-shielding","ring-of-evasion"])
      c.inventory.push({...gearItem(null,id),attuned:true});
    const sheet=derive(c);
    expect(sheet.saves.dex.calc.value-startVal).toBe(6);
    expect(setInfusion(c,{uid:"shield",id:defense})).toBeUndefined();
    expect(setInfusion(c,{uid:"longsword",id:weapon})).toBeUndefined();
    expect(canRescue(c,sheet)).toBeTruthy();
    expect(rescue(c,"shield",defense)).toBe(true);
    expect(rescue(c,"longsword",weapon)).toBe(false);
    expect(derive(c).attuned).toBe(6);expect(infused(c)).toHaveLength(1);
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
  it("связь по экземпляру и отдельные свойства мастерового",()=>{
    const c=character(10);
    c.inventory.push({...gearItem("crystal"),uid:"heart"},{...gearItem("candle"),uid:"light",qty:3});
    expect(setInfusion(c,{uid:"heart",id:SERVANT})).toBeUndefined();
    expect(companion(c,derive(c),SERVANT)).toMatchObject({hp:15,ac:13});
    expect(tinker(c,derive(c),"light","light","",true)).toBeUndefined();
    expect(c.inventory.filter(i=>i.baseId==="candle").map(i=>i.qty)).toEqual([1,2]);
    expect(artisan(c).tinkering).toHaveLength(1);
    c.inventory.push({...gearItem(null),uid:"helm",custom:{name:"Шлем"}});
    expect(setInfusion(c,{uid:"helm",id:knowing,linked:true})).toBeUndefined();
    c.inventory.at(-1)!.equipped=true;
    expect(gearAdvantages(c,true)).toEqual(["Шлем осведомлённости"]);
  });
});

describe("расход на ход и сопровождение",()=>{
  it("artificer-14/RES-18: совместный лимит на один ход с защитником",()=>{
    const c=character(9),s=derive(c);
    expect(command(c,s,STEEL,"Атака")).toBe(true);
    expect(useJolt(c,s,"hero",false)).toBe(true);
    expect(joltReason(c,s,"hero")).toMatch(/этот ход/);
    endCommander(c,s,STEEL);finishTurn(turnMut(c));
    expect(useJolt(c,s,"defender",true)).toBe(true);
    expect(useJolt(c,s,"hero",false)).toBe(false);
    expect(c.used["arcane-jolt"]).toBe(2);
  });
  it("ranger-08: два исполнителя и оставшийся выстрел",()=>{
    const c=ranger(5,"beast-master"),s=derive(c);
    expect(command(c,s,BEAST,"Атака")).toBe(true);
    expect(command(c,s,BEAST,"Атака")).toBe(false);
    expect(c.turn?.attacks).toBe(1);
    expect(companion(c,s,BEAST)).toMatchObject({attackBonus:7,hp:20,ac:16});
    const young=ranger(6,"beast-master");
    expect(command(young,derive(young),BEAST,"Отход",true)).toBe(false);
    const trained=ranger(7,"beast-master");
    expect(command(trained,derive(trained),BEAST,"Атака",true)).toBe(false);
    expect(command(trained,derive(trained),BEAST,"Помощь",true)).toBe(true);
    expect(trained.turn?.bonus).toContain("Помощь");expect(trained.turn?.action).toBeFalsy();
  });
  it("после двух разных целей нельзя потратить выданный удар на прежнюю",()=>{
    const c=ranger(11,"horizon-walker");
    chooseTarget(c,"Орк");recordRangerAttack(c,1);
    turnMut(c).attacks=2;
    recordRangerAttack(c,2);expect(derive(c).attacksPerAction).toBe(2);
    chooseTarget(c,"Огр");recordRangerAttack(c,2);expect(derive(c).attacksPerAction).toBe(3);
    expect(rangerAttackReason(c,"longsword",3,3)).toBeTruthy();
    chooseTarget(c,"Оборотень");expect(rangerAttackReason(c,"longsword",3,3)).toBeUndefined();
  });
  it("Вихревая атака и Охотничья ярость не дают лишней обычной атаки",()=>{
    const c=ranger(11);c.choices.multiattack=[whirlwind];
    expect(startSeries(c,derive(c),whirlwind,"longsword",["Огр","огр"])).toBeTruthy();
    expect(startSeries(c,derive(c),whirlwind,"longsword",["Огр"])).toBeUndefined();
    expect(derive(c).attacksPerAction).toBe(1);
    expect(rangerAttackReason(c,"unarmed",1,1)).toBeTruthy();
    const g=ranger(11,"gloom-stalker");
    expect(acceptFlurry(g)).toBe(false);
    turnMut(g).once={[missed]:1};
    expect(acceptFlurry(g)).toBe(true);expect(acceptFlurry(g)).toBe(false);
    expect(derive(g).attacksPerAction).toBe(3);
    newTurn(g);expect(derive(g).attacksPerAction).toBe(2);
  });
  it("ranger-04/06/14/17: раздельные цены и время концентрации",()=>{
    const c=ranger(10),s=derive(c);
    expect([5,6,13,14].map(n=>foeDie(ranger(n)))).toEqual([4,6,6,8]);
    expect(markFoe(c,s,"Орк")).toBeUndefined();
    expect(currentFoe(c)).toBe("Орк");
    expect(spendRanger(c,s,tireless)).toBe(true);
    expect(spendRanger(c,s,veil)).toBe(true);
    expect(spendRanger(c,s,veil)).toBe(false);
    removeVeil(c);expect(c.conditions).not.toContain("invisible");
    expect(c.used).toMatchObject({[preferred]:1,[tireless]:1,[veil]:1});
    expect(s.racialSpells.filter(e=>e.spellId==="speak-with-animals")).toHaveLength(2);
  });
  it("ranger-11/12/13: дальность, время и предел хода",()=>{
    const c=ranger(5,"gloom-stalker");rangerInitiative(c);
    expect(derive(c).attacksPerAction).toBe(3);
    newTurn(c);delete rangerState(c).first;
    expect(derive(c).attacksPerAction).toBe(2);
    c.classes[0].subclassId="horizon-walker";
    expect(designate(c,"planar","Орк",31,true)).toBeTruthy();
    expect(designate(c,"planar","Орк",30,true)).toBeUndefined();
    newTurn(c);c.classes[0].subclassId="monster-slayer";
    expect(designate(c,"prey","Огр",60,true)).toBeUndefined();
    applyEquipmentRest(c,derive(c),"short");
    expect(c.profiles?.ranger?.prey).toBeUndefined();
  });
});
