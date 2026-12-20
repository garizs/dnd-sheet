import { describe, expect, it } from "vitest";
import { blankCharacter, type Character, type InvItem } from "../character";
import { derive } from "../derive";
import { damagePreview, recordHit, revival } from "../combat";
import { advanceTime, isVitalState, markSpellEffect, recordVitalChanges } from "../vitals";
import { planRest, projectRest, restProblem, reviewDraft, spendHitDie } from "../rest";
import { spendResources } from "../resources";
import { applyDivineSpell, channel, divineGate, MAP_BOLT, supremeHealing } from "../divineSpells";
import type { SpellDraft } from "../pendingSpell";
import { beasts, costOfForm, formLimit, takeBody, wild } from "./beast";
import { allocation, recoverSlot, threshold } from "./cleric";
import { divineState, restForge, validDivineState } from "./divineState";

const career = (classId: string, level: number, subclassId: string) => ({ classId, level, subclassId, hpRolls: [] });
function actor(classId: string, level: number, subclassId: string): Character {
  const c = blankCharacter();
  c.classes = [career(classId,level,subclassId)];
  c.created = true;
  c.name = "Веда";
  c.hp.current = 23;
  c.base = { str:9, dex:15, con:11, int:11, wis:17, cha:9 };
  return c;
}
const gear = (baseId:string): InvItem => ({
  uid:baseId, baseId, custom:null, magicId:null, qty:1, equipped:true, attuned:false,
});
const wolf = beasts.find(b => b.id === "dire-wolf")!;
const cleric = (n=6, id="life") => actor("cleric",n,id);
const druid = (n=5, id="moon") => actor("druid",n,id);
const spell = (classId:string, spellId:string, slot:number): SpellDraft => ({
  spellId, classId, slot, source:"", access:"", target:"other",
});
function rest(c:Character, kind:"long"|"short"){
  const s=derive(c);
  return projectRest(c,s,planRest(c,s,kind)).next;
}

describe("Жрец, домен и общий Божественный канал",()=>{
  it("cleric-19 · урон уже после выбора Святилища не даёт повторной выгоды в этот ход",()=>{
    const c=cleric(2,"twilight");
    c.hp.temp=8;
    divineState(c).twilight=60;
    divineState(c).twilightTurn=[c.name];
    recordHit(c,derive(c),6);
    expect(c.hp.temp).toBe(2);
    expect(divineState(c).twilightTurn).toEqual([c.name]);
    advanceTime(c,6);
    expect(divineState(c).twilightTurn).toBeUndefined();
    expect(divineState(c).twilight).toBe(60);
  });
  it("cleric-04 · порог уничтожения зависит от уровня жреца",()=>{
    expect([1,4,5,7,8,10,11,13,14,16,17,20].map(threshold)).toEqual([-1,-1,.5,.5,1,1,2,2,3,3,4,4]);
  });
  it("cleric-06/07 · общая цена применений и выбор потраченной ячейки",()=>{
    const c = cleric();
    c.classes.push(career("paladin",4,"devotion"));
    c.slotsUsed.splice(0,3,0,1,1);
    const s = derive(c);
    expect(s.resources.filter(r=>r.id.startsWith(channel)).map(r=>[r.id,r.max])).toEqual([[channel,2]]);
    expect([1,2,3,4].map(level=>recoverSlot(c,s,level))).toEqual([false,true,false,false]);
    expect(s.slots[3]).toBe(2);
    expect(spendResources(c,s,{[channel]:1})).toBe(true);
    expect(spendResources(c,derive(c),{[channel]:1})).toBe(true);
    expect(spendResources(c,derive(c),{[channel]:1})).toBe(false);
    expect(rest(c,"short").used[channel]??0).toBe(0);
    expect(c.used[channel]).toBe(2);
  });
  it("cleric-09/22 · предел каждой цели округляется вниз, повторы исключены",()=>{
    const c=cleric(),s=derive(c);
    const a={name:"Глеб",kind:"ally",hp:"3",max:"17",grant:"5"};
    const b={name:"Яна",kind:"ally",hp:"0",max:"26",grant:"13"};
    expect(allocation(c,s,[a,b])).toMatchObject({blocked:null,max:30,total:18});
    for(const invalid of [{hp:"4"},{max:"25"},{kind:"undead"},{kind:"construct"},{name:" гЛеБ "},{grant:"-5"},{grant:"1.5"},{grant:"1e1"}]){
      expect(allocation(c,s,[a,{...b,...invalid}]).blocked).toBeTruthy();
    }
    expect(allocation(c,s,[a,{...b,max:"60",grant:"26"}]).blocked).toBeTruthy();
    expect(allocation(c,s,[a,{...b,max:"60",grant:"25"}]).blocked).toBeNull();
  });
  it("cleric-13 · канал тратится только при допустимом уроне",()=>{
    const c=cleric(2,"tempest"),s=derive(c);
    const wrath:SpellDraft={...spell("cleric","thunderwave",1),divine:"wrath"};
    expect(divineGate(c,s,{...wrath,spellId:"guiding-bolt"})).toBeTruthy();
    expect(divineGate(c,s,wrath)).toBeNull();
    applyDivineSpell(c,s,wrath);
    expect(c.used[channel]).toBe(1);
    expect(divineGate(c,derive(c),wrath)).toBeTruthy();
  });
  it("cleric-20 · благословение прекращается при смерти, исходная вещь сохранна",()=>{
    const c=cleric(1,"forge");
    c.hp.current=9;
    c.inventory=[gear("chain-mail"),gear("shield")];
    expect(restForge(c,"shield")).toBeTruthy();
    expect(restForge(c,"chain-mail")).toBeNull();
    expect(derive(c).ac.value).toBe(19);
    expect(derive(rest(c,"long")).ac.value).toBe(18);
    expect(c.inventory[0].stats).toBeUndefined();
    const fallen=structuredClone(c);
    recordHit(fallen,derive(fallen),18);
    recordVitalChanges(c,fallen);
    expect(fallen.profiles?.divine?.forge).toBeUndefined();
    expect(derive(fallen).ac.value).toBe(18);
  });
  it("cleric-24 · Высшее исцеление, возврат жрецу до четырёх, переход 17 → 18",()=>{
    const c=cleric(17),s=derive(c),d=spell("cleric","cure-wounds",2);
    expect(supremeHealing(c,s,d)?.total).toBe(24);
    applyDivineSpell(c,s,d);
    expect(c.hp.current).toBe(27);
    applyDivineSpell(c,s,{...d,target:"self"});
    expect(c.hp.current).toBe(27);
    expect(s.resources.find(r=>r.id===channel)?.max).toBe(2);
    expect(derive(cleric(18)).resources.find(r=>r.id===channel)?.max).toBe(3);
  });
});

describe("Друид и разные тела",()=>{
  it("druid-09/17/19 · ПО, плавание, полёт и элементали для всех 89 форм",()=>{
    expect(beasts).toHaveLength(89);
    expect(new Set(beasts.map(b=>b.id)).size).toBe(89);
    expect(beasts.filter(b=>b.elemental)).toHaveLength(4);
    const basic=druid(2,"land"),moon=druid(2);
    for(const b of beasts){
      expect(costOfForm(b)).toBe(b.elemental?2:1);
      const min=Math.max(2,b.speeds.swim?4:0,b.speeds.fly?8:0);
      const unlock=b.elemental?10:Math.max(min,b.cr>1?3*b.cr:2);
      for(let level=1;level<=20;level++){
        basic.classes[0].level=level;moon.classes[0].level=level;
        const ordinary=level>=min&&!b.elemental&&b.cr<=(level>=8?1:level>=4?.5:.25);
        expect(!formLimit(basic,b)).toBe(ordinary);
        expect(!formLimit(moon,b)).toBe(level>=unlock);
      }
      expect(b.hp).toBeGreaterThan(0);
      expect(b.hd).toMatch(/^\d+d\d+$/);
    }
  });
  it("druid-02/05/06 · волк сохраняет навыки героя и заклинание при переходе",()=>{
    const c=druid();
    c.inventory=[gear("leather-armor"),gear("shield")];c.skills=["perception","nature"];
    expect(derive(c).ac.value).toBe(16);
    c.concentration="call-lightning";
    markSpellEffect(c,"call-lightning",3,"other");
    takeBody(c,wolf,{});
    const s=derive(c);
    expect([s.scores.str.value,s.scores.dex.value,s.scores.con.value,s.scores.wis.value]).toEqual([17,15,15,18]);
    expect([s.ac.value,s.speed.value,s.initiative.value,s.saves.con.calc.value]).toEqual([14,50,2,2]);
    expect([s.skills.perception.calc.value,s.skills.stealth.calc.value,s.passive.perception.value]).toEqual([7,4,17]);
    expect(recordHit(c,s,24)).toBe(12);
    expect(c.vitals?.form?.current).toBe(13);
    expect(recordHit(c,s,18)).toBe(10);
    expect(c.hp.current).toBe(18);
    expect(c.vitals?.form).toBeUndefined();
    expect(derive(c).ac.value).toBe(16);
  });
  it("druid-02 · доспех, магический щит и Доспехи мага используют ЛОВ зверя",()=>{
    const c=druid();
    c.inventory=[gear("leather-armor"),{...gear("shield"),stats:{acBonus:1,magical:true}}];
    takeBody(c,wolf,{"leather-armor":"worn",shield:"worn"});
    expect(derive(c).ac.value).toBe(11+2+2+1);
    takeBody(c,wolf,{shield:"worn"});
    expect(derive(c).ac.value).toBe(14+2+1);
    markSpellEffect(c,"mage-armor",1,"self");
    expect(derive(c).ac.value).toBe(13+2+2+1);
    takeBody(c,wolf,{});
    expect(derive(c).ac.value).toBe(15);
    expect(c.inventory.every(item=>item.equipped)).toBe(true);
  });
  it("druid-02 · Защита без доспехов монаха недоступна в облике со щитом",()=>{
    const c=druid();
    c.classes.push(career("monk",1,""));
    c.inventory=[gear("shield")];
    takeBody(c,wolf,{});
    expect(derive(c).ac.value).toBe(10+2+4);
    expect(derive(c).ac.parts[0].label).toContain("монах");
    takeBody(c,wolf,{shield:"worn"});
    expect(derive(c).ac.value).toBe(14+2);
    expect(derive(c).ac.parts[0].label).toBe(wolf.name);
  });
  it("druid-07/11 · при коротком отдыхе в облике кости и лечение остаются у зверя",()=>{
    const c=druid();
    takeBody(c,wolf,{});
    c.vitals!.form!.current=13;
    c.hitDiceUsed[8]=1;
    const next=rest(c,"short");
    expect(next.vitals?.form?.remaining).toBe(3600);
    expect(spendHitDie(next,derive(next),10,5)).toBe(7);
    expect(next.vitals?.form).toMatchObject({current:20,diceUsed:1});
    expect(next.hp.current).toBe(23);
    expect(next.hitDiceUsed[8]).toBe(1);
    expect(isVitalState(next.vitals)).toBe(true);
    const sheet=derive(c);
    for (const change of [{sleep:30},{minutes:120}]) {
      const draft={...planRest(c,sheet,"short"),firstDie:10,...change};
      expect(restProblem(c,sheet,draft)).toContain("Кость Хитов");
      expect(reviewDraft(c,sheet,draft).firstDie).toBeUndefined();
      expect(restProblem(c,sheet,{...draft,firstDie:8})).toBeNull();
      const hero=projectRest(c,sheet,{...draft,firstDie:8}).next;
      expect(hero.vitals?.form).toBeUndefined();
      expect(spendHitDie(hero,derive(hero),10,8)).toBeUndefined();
      expect(spendHitDie(hero,derive(hero),8,6)).toBe(7);
      expect(hero.hp.current).toBe(30);
      expect(hero.hitDiceUsed[8]).toBe(2);
    }
    const end=rest(next,"short");
    expect(end.vitals?.form).toBeUndefined();
    expect(derive(end).hitDice).toEqual([{die:8,total:5,used:1}]);
  });
  it("druid-12 · возрождение срабатывает один раз, при потере сознания концентрация завершается",()=>{
    const c=druid(14,"wildfire");
    const spirit={hp:75,max:75,expires:3600};
    divineState(c).spirit={...spirit};
    c.concentration="call-lightning";
    markSpellEffect(c,"call-lightning",3,"other");
    const sheet=derive(c);
    expect(damagePreview(c,sheet,23).rekindle).toBe(true);
    expect(recordHit(c,sheet,23,false,{rekindle:true})).toBeUndefined();
    expect(c.hp.current).toBe(Math.floor(sheet.hpMax.value/2));
    expect(c.concentration).toBeNull();
    expect(divineState(c).spirit).toBeUndefined();
    expect(c.used[revival]).toBe(1);
    divineState(c).spirit={...spirit};
    expect(damagePreview(c,derive(c),c.hp.current).rekindle).toBe(false);
    expect(rest(c,"short").used[revival]).toBe(1);
    expect(rest(c,"long").used[revival]??0).toBe(0);
  });
  it("druid-12 · без выбора, при мгновенной смерти, без духа или вне срока запас сохраняется",()=>{
    const c=druid(14,"wildfire");
    const s=derive(c);
    const canRevive=(n=23)=>damagePreview(c,s,n).rekindle;
    expect(canRevive()).toBe(false);
    divineState(c).spirit={hp:0,max:75,expires:3600};
    expect(canRevive()).toBe(false);
    divineState(c).spirit={hp:75,max:75,expires:0};
    expect(canRevive()).toBe(false);
    divineState(c).spirit={hp:75,max:75,expires:3600};
    expect(canRevive(22)).toBe(false);
    expect(canRevive(23+s.hpMax.value)).toBe(false);
    expect(canRevive(22+s.hpMax.value)).toBe(true);
    const fatal=structuredClone(c);
    recordHit(fatal,s,23+s.hpMax.value,false,{rekindle:true});
    expect(fatal.hp.current).toBe(0);
    expect(fatal.used[revival]??0).toBe(0);
    recordHit(c,s,23);
    expect(c.hp.current).toBe(0);
    expect(canRevive()).toBe(false);
    expect(c.used[revival]??0).toBe(0);
    expect(divineState(c).spirit?.hp).toBe(75);
  });
  it("druid-18/19 · разные владельцы платы, у архидруида нет расхода обликов",()=>{
    const c=druid(6,"stars");c.used[MAP_BOLT]=2;
    const d:SpellDraft={...spell("druid","guiding-bolt",1),divine:"card"};
    expect(divineGate(c,derive(c),d)).toBeNull();
    expect(divineGate(c,derive(c),{...d,slot:2})).toBeTruthy();
    applyDivineSpell(c,derive(c),d);
    expect(divineGate(c,derive(c),d)).toBeTruthy();
    expect(rest(c,"short").used[MAP_BOLT]).toBe(3);
    expect(rest(c,"long").used[MAP_BOLT]??0).toBe(0);
    const high=druid(20);
    for(let i=0;i<3;i++)expect(spendResources(high,derive(high),{[wild]:2})).toBe(true);
    expect(high.used[wild]??0).toBe(0);
  });
  it("druid-20 · возврат слитых и оставленных вещей различается",()=>{
    const c=druid();c.inventory=[gear("leather-armor"),gear("shield")];
    takeBody(c,wolf,{shield:"ground"});
    expect(derive(c).ac.value).toBe(14);
    advanceTime(c,7200);
    expect(derive(c).ac.value).toBe(14);
    expect(c.inventory[1].equipped).toBe(false);
    expect(divineState(c).ground).toEqual(["shield"]);
    expect(validDivineState(divineState(c))).toBe(true);
    expect(validDivineState({ground:[1]})).toBe(false);
    expect(validDivineState({spirit:{hp:37,max:35,expires:3600}})).toBe(false);
    expect(validDivineState({stars:{type:"dragon",expires:-1}})).toBe(false);
  });
});
