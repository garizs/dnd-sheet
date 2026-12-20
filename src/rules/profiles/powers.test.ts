import { describe,it,expect } from "vitest";
import { afterRest } from "@garizs/dnd-core/resources";
import type { PaidDamage } from "../pendingAttack";
import { blankCharacter,type Character } from "../character";
import { flat } from "../dice";
import { derive } from "../derive";
import { newTurn } from "../turn";
import { BARD, INFECTIOUS, applyBardInspiration, applyRestResources, absorbSorcererSlot, availableResourceSlots, normalizeResourceEffects } from "../resources";
import { giftBonus, spendCombatGift } from "../resourcesGift";
import { bardSecrets, bardAction, bardSpellCast, onBardTurn, flourishHit, whisperHit, MANTLE, CREATION, WORDS, whisperDice } from "./bard";
import { normalizeProfileState, profile, ownPowers } from "./powers";
import { BLADE, CHAIN, TALISMAN, SMITE, THIRST, createPactBlade, giveAttack, pactSmite, talismanBonus } from "./warlockPact";
import { patronAttack, patronAttackRolled, patronHit, patronAction, onPatronTurn, onPatronTurnEnd,
  onPatronDeathSuccess, onPactSpell, blessing, patronItem, isBookBlocked, recordRitual,
  ENTROPIC, TOME, SECRETS, DEFY, CURSE, WRATH, TENTACLE, PRESENCE, MASTERY, LIMITED, REPEL } from "./warlock";

const hero = (subclassId:string,level:number,classId = "warlock") => {
  const c = blankCharacter();
  c.classes=[{classId,subclassId,level,hpRolls:[]}];
  c.name="Тея";
  c.base.cha=17;
  c.base.con=13;
  c.hp.current=10;
  return c;
};
const damage = ():PaidDamage => ({name:"Рапира",type:"piercing",expr:flat(0),extra:[],crit:false,parts:[],note:""});
function rest(c: Character, kind: "short" | "long") {
  const sheet = derive(c);
  Object.assign(c, afterRest(c, sheet, kind));
  applyRestResources(c,sheet,kind);
  newTurn(c);
}
const left = (c:Character,id:string) => {
  const row = derive(c).resources.find(r=>r.id===id)!;
  return row.max-row.used;
};
const college = (id:string,level:number) => hero(id,level,"bard");

describe("Бард, расходы и эффекты",()=>{
  it("bard-05 · дополнительные тайны вне лимита. Заговор обычной тайны занимает одно место",()=>{
    const c=college("lore",10);
    c.choices["additional-magical-secrets"]=["counterspell","fireball"];
    c.choices["magical-secrets-1"]=["eldritch-blast","wall-of-force"];
    expect(bardSecrets(c,derive(c))).toEqual({bonus:2,known:2,places:2});
    c.classes[0].level=9;
    expect(bardSecrets(c,derive(c))).toEqual({bonus:2,known:0,places:0});
    c.classes[0].level=5;
    expect(bardSecrets(c,derive(c))).toEqual({bonus:0,known:0,places:0});
  });
  it("Заразительное вдохновение оплачивает передачу другому союзнику отдельной реакцией",()=>{
    const c=college("college-of-eloquence",14);
    expect(applyBardInspiration(c,derive(c),"Лев")).toBe(true);
    expect(applyBardInspiration(c,derive(c),"лев",{successBy:"Лев"})).toBe(false);
    expect(applyBardInspiration(c,derive(c),"Мира",{successBy:"Огр"})).toBe(false);
    expect(applyBardInspiration(c,derive(c),"Мира",{successBy:"Лев"})).toBe(true);
    expect(c.resourceEffects?.granted).toEqual([{target:"Мира",die:10,expires:600}]);
    expect(c.turn?.reaction).toContain("Заразительное вдохновение");
    expect([left(c,BARD),left(c,INFECTIOUS)]).toEqual([3,3]);
    rest(c,"short");
    expect([left(c,BARD),left(c,INFECTIOUS)]).toEqual([4,3]);
    rest(c,"long");
    expect(left(c,INFECTIOUS)).toBe(4);
  });
  it("Получатель · Доблесть даёт урон или КД против одной атаки без второго расхода",()=>{
    const c=hero("fiend",5), d=damage();
    const gift={source:"Лира",die:8,expires:600,valor:true};
    c.resourceEffects=normalizeResourceEffects({ally:gift});
    expect(spendCombatGift(c,gift,9,d)).toBe(false);
    expect(spendCombatGift(c,gift,5,d)).toBe(true);
    expect(d.extra[0].expr.flat).toBe(5);
    expect(c.turn?.reaction).toBeUndefined();
    expect(spendCombatGift(c,gift,6)).toBe(false);
    c.resourceEffects!.ally=gift;
    const ac=derive(c).ac.value;
    expect(spendCombatGift(c,gift,3)).toBe(true);
    expect(c.turn?.reaction).toContain("КД +3");
    expect(derive(c).ac.value).toBe(ac);
  });
  it("Частица потенциала · атака с ТЕЛ, спасбросок с временными хитами, устаревший источник",()=>{
    const bard=college("college-of-creation",5);
    expect(applyBardInspiration(bard,derive(bard),"Лев",{mote:true})).toBe(true);
    expect(bard.resourceEffects?.granted?.[0].mote).toBe(true);
    const c=hero("fiend",5);
    const gift={source:"Лира",die:8,expires:600,mote:{dc:15,charisma:4}};
    c.resourceEffects=normalizeResourceEffects({ally:gift});
    expect(giftBonus(c,{...gift,mote:{dc:15,charisma:0}},"check",14,3)).toBeUndefined();
    expect(giftBonus(c,gift,"attack",14,3)).toContain("ТЕЛ Сл 15, при провале 3 звуком");
    expect(giftBonus(c,gift,"save",14,3)).toBeUndefined();
    c.resourceEffects!.ally=gift;
    expect(giftBonus(c,gift,"save",14,3)).toContain("7 временных");
    expect(c.hp.temp).toBe(7);
    c.resourceEffects!.ally=gift;
    expect(giftBonus(c,gift,"save",14,2)).toContain("сохранены прежние 7");
    expect(c.hp.temp).toBe(7);
  });
  it("bard-09 · доступ только после заклинания барда за действие, с уровня 14",()=>{
    const c=college("valor",13);
    bardSpellCast(c,"bard","action");
    expect(profile(c).battleMagic).toBeFalsy();
    c.classes[0].level++;
    bardSpellCast(c,"warlock","action");
    bardSpellCast(c,"bard","bonus");
    expect(profile(c).battleMagic).toBeFalsy();
    bardSpellCast(c,"bard","action");
    expect(profile(c).battleMagic).toBe(true);
    onBardTurn(c);
    expect(profile(c).battleMagic).toBeFalsy();
  });
  it("bard-10 · граница 60 фт, вычитание сохраняется до начала хода",()=>{
    const c=college("college-of-eloquence",3);
    const choice = {key:WORDS,name:"Огр",distance:61,see:true,face:4} as const;
    expect(bardAction(c,derive(c),choice)).toBeUndefined();
    expect(bardAction(c,derive(c),{...choice,distance:60,see:false})).toBeUndefined();
    expect(bardAction(c,derive(c),{...choice,distance:60})).toContain("−4");
    expect(left(c,BARD)).toBe(3);
    expect(normalizeProfileState(profile(c))?.unsettled).toEqual({target:"Огр",face:4});
    onBardTurn(c);
    expect(profile(c).unsettled).toBeUndefined();
  });
  it("bard-11 · первый предмет и замена без бесплатного восстановления",()=>{
    const c=college("college-of-creation",3);
    const choice = {key:CREATION,name:"Мост",distance:10,support:true,cost:60,size:0} as const;
    expect(bardAction(c,derive(c),{...choice,cost:61})).toBeUndefined();
    expect(bardAction(c,derive(c),{...choice,size:1})).toBeUndefined();
    expect(bardAction(c,derive(c),choice)).toContain("Мост");
    expect(profile(c).creation?.expires).toBe(7200);
    rest(c,"short");
    expect(left(c,CREATION)).toBe(0);
    expect(bardAction(c,derive(c),choice)).toBeUndefined();
    const slot=availableResourceSlots(c,derive(c),2)[0];
    expect(bardAction(c,derive(c),{...choice,name:"Ведро",slot})).toContain("заменяет");
    expect(c.slotsUsed[1]).toBe(1);
    expect(profile(c).creation?.name).toBe("Ведро");
    rest(c,"long");
    expect(left(c,CREATION)).toBe(1);
  });
  it("bard-12/16 · цветение, одна грань даёт две прибавки, повтор закрыт",()=>{
    for (const level of [6,13,14]) {
      const c=college("swords",level), d=damage();
      const old=derive(c).ac.value;
      const master=level>=13;
      c.used[BARD]=master?4:3;
      const face=master?3:4;
      const ok=flourishHit(c,derive(c),d,{type:0,master,face});
      if(level===13) {expect(ok).toBe(false); continue;}
      expect(ok).toBe(true);
      expect(d.extra[0].expr.flat).toBe(face);
      expect(derive(c).ac.value).toBe(old+face);
      expect(left(c,BARD)).toBe(0);
      c.used[BARD]=2;
      expect(flourishHit(c,derive(c),d,{type:0,master:false,face})).toBe(false);
      onBardTurn(c);
      expect(derive(c).ac.value).toBe(old);
    }
  });
  it("bard-13 · четыре цели, обоюдная видимость, решение о реакции",()=>{
    const c=college("glamour",5);
    const targets=["Тея","Мира","Лев","Рен","Лин"].map((name,i)=>({name,distance:15,see:true,move:i===0}));
    expect(bardAction(c,derive(c),{key:MANTLE,targets})).toBeUndefined();
    targets.pop();
    targets[1].see=false;
    expect(bardAction(c,derive(c),{key:MANTLE,targets})).toBeUndefined();
    targets[1].see=true;
    expect(bardAction(c,derive(c),{key:MANTLE,targets})).toContain("8 временных");
    expect(left(c,BARD)).toBe(3);
    expect(c.hp.temp).toBe(8);
    expect(c.turn?.reaction).toBeTruthy();
  });
  it("bard-14 · психический урон один раз в свой ход",()=>{
    expect([3,5,10,15].map(whisperDice)).toEqual([2,3,5,8]);
    const c=college("whispers",5), d=damage();
    expect(whisperHit(c,derive(c),d)).toBe(true);
    expect(d.extra[0]).toMatchObject({type:"psychic",expr:{dice:[{n:3,d:6}]}});
    expect(whisperHit(c,derive(c),d)).toBe(false);
    newTurn(c);
    c.turn!.outsideTurn=true;
    expect(whisperHit(c,derive(c),d)).toBe(false);
    expect(left(c,BARD)).toBe(3);
  });
});

describe("Колдун, Договор и покровители",()=>{
  it("Договор клинка · владение с призыва, одна Кара за III, замена и предел атак",()=>{
    const c=hero("fiend",5);
    c.choices["pact-boon"]=[BLADE];
    c.choices["eldritch-invocations"]=[THIRST,SMITE];
    expect(derive(c).attacksPerAction).toBe(1);
    expect(createPactBlade(c,"rapier",false)).toBeUndefined();
    expect(createPactBlade(c,"longbow",true)).toBeUndefined();
    expect(createPactBlade(c,"rapier",true)).toBe("Рапира");
    const uid=profile(c).blade!;
    const attack=derive(c).attacks.find(a=>a.uid===uid)!;
    expect(attack.proficient && attack.magical).toBe(true);
    expect(derive(c).attacksPerAction).toBe(2);
    expect(pactSmite(c,derive(c),"unarmed",damage())).toBe(false);
    newTurn(c);
    const paid=damage();
    expect(pactSmite(c,derive(c),uid,paid)).toBe(true);
    expect(paid.extra[0]).toMatchObject({expr:{dice:[{n:4,d:8}]},type:"force"});
    expect(pactSmite(c,derive(c),uid,paid)).toBe(false);
    expect(c.pactUsed).toBe(1);
    c.classes.push({classId:"fighter",level:5,hpRolls:[],subclassId:"champion"});
    expect(derive(c).attacksPerAction).toBe(2);
    newTurn(c);
    expect(createPactBlade(c,"dagger",true)).toBe("Кинжал");
    expect(c.inventory.some(i=>i.uid===uid)).toBe(false);
    expect(derive(c).attacksPerAction).toBe(2);
  });
  it("Договор цепи · завершение ритуала, передача одной атаки за реакцию фамильяра",()=>{
    const c=hero("fiend",5);
    c.choices["pact-boon"]=[CHAIN];
    expect(giveAttack(c,derive(c))).toBe(false);
    onPactSpell(c,"find-familiar","warlock");
    expect(giveAttack(c,derive(c))).toBe(false);
    ownPowers(c).familiar={form:"Спрайт"};
    c.turn={action:"Мистический заряд"};
    expect(giveAttack(c,derive(c))).toBe(false);
    newTurn(c);
    expect(giveAttack(c,derive(c))).toBe(true);
    expect(c.turn.attacks).toBe(1);
    expect(c.turn.reaction).toBeFalsy();
    expect(normalizeProfileState(profile(c))?.familiar?.reacted).toBe(true);
    newTurn(c);
    expect(giveAttack(c,derive(c))).toBe(false);
    rest(c,"short");
    expect(giveAttack(c,derive(c))).toBe(true);
  });
  it("Договор талисмана · только провал проверки у носителя, восстановление после долгого отдыха",()=>{
    const c=hero("fiend",5);
    c.choices["pact-boon"]=[TALISMAN];
    expect(talismanBonus(c,derive(c),TALISMAN,"save",true,3)).toBe(false);
    expect(talismanBonus(c,derive(c),TALISMAN,"check",false,3)).toBe(false);
    ownPowers(c).talismanHolder="Мира";
    expect(talismanBonus(c,derive(c),TALISMAN,"check",true,3)).toBe(false);
    delete ownPowers(c).talismanHolder;
    expect(talismanBonus(c,derive(c),TALISMAN,"check",true,3)).toBe(true);
    rest(c,"short");
    expect(left(c,TALISMAN)).toBe(2);
    rest(c,"long");
    expect(left(c,TALISMAN)).toBe(3);
  });
  it("warlock-01/02 · толчок только при попадании Мистическим зарядом с воззванием",()=>{
    const c=hero("fiend",5);
    expect(patronAttack(c,"Огр","eldritch-blast").riders).toHaveLength(0);
    c.choices["eldritch-invocations"]=[REPEL];
    expect(patronAttack(c,"Огр","eldritch-blast").riders[0].id).toBe(REPEL);
    expect(patronAttack(c,"Огр","scorching-ray").riders).toHaveLength(0);
    patronHit(c,"Огр",[REPEL],"scorching-ray");
    expect(profile(c).events).toBeUndefined();
    patronHit(c,"Огр",[REPEL],"eldritch-blast");
    expect(profile(c).events?.[0].detail).toContain("Огр");
  });
  it("warlock-05 · утрата, восстановление и запись нового ритуала в книгу",()=>{
    const c=hero("fiend",5);
    c.choices["pact-boon"]=[TOME];
    c.choices[TOME]=["light","mage-hand","druidcraft"];
    c.choices["eldritch-invocations"]=[SECRETS];
    c.money.gp=100;
    expect(patronItem(c,derive(c),TOME,"lose")).toBe(true);
    expect(isBookBlocked(c,"light","warlock",false)).toBe(true);
    expect(isBookBlocked(c,"light","bard",false)).toBe(false);
    expect(isBookBlocked(c,"alarm","warlock",true)).toBe(true);
    expect(patronItem(c,derive(c),TOME,"replace")).toBe(true);
    expect(isBookBlocked(c,"light","warlock",false)).toBe(false);
    expect(recordRitual(c,derive(c),"alarm")).toBe(true);
    expect(c.money.gp).toBe(50);
    expect(derive(c).racialSpells.find(r=>r.spellId==="alarm")?.ritualOnly).toBe(true);
    expect(recordRitual(c,derive(c),"alarm")).toBe(false);
  });
  it("warlock-08 · только за своё добивание, временные хиты не складываются",()=>{
    const c=hero("fiend",5);
    c.hp.temp=3;
    expect(blessing(c,derive(c),false)).toBe(false);
    expect(c.hp.temp).toBe(3);
    expect(blessing(c,derive(c),true)).toBe(true);
    expect(c.hp.temp).toBe(9);
  });
  it("warlock-09 · испуг после провала до конца следующего хода",()=>{
    const c=hero("archfey",5);
    const choice={key:PRESENCE,target:"Огр",fear:true,failed:true} as const;
    expect(patronAction(c,derive(c),choice)).toContain("испуг");
    expect(left(c,PRESENCE)).toBe(0);
    onPatronTurnEnd(c);
    onPatronTurn(c);
    expect(profile(c).fey?.fear).toBe(true);
    onPatronTurnEnd(c);
    expect(profile(c).fey).toBeUndefined();
    rest(c,"short");
    expect(left(c,PRESENCE)).toBe(1);
    expect(patronAction(c,derive(c),{...choice,failed:false})).toContain("без эффекта");
    expect(profile(c).fey).toBeUndefined();
  });
  it("warlock-10 · имя и первая попытка, независимо от попадания",()=>{
    const c=hero("great-old-one",6);
    const choice={key:ENTROPIC,target:"Тролль",missed:true} as const;
    expect(patronAction(c,derive(c),choice)).toContain("преимущество");
    expect(patronAttack(c,"Огр").advantage).toBeUndefined();
    expect(patronAttack(c,"Тролль").advantage).toBeTruthy();
    patronAttackRolled(c,"Тролль");
    expect(patronAttack(c,"Тролль").advantage).toBeUndefined();
    rest(c,"short");
    expect(patronAction(c,derive(c),{...choice,missed:false})).toContain("попадание");
    expect(patronAttack(c,"Тролль").advantage).toBeUndefined();
  });
  it("warlock-11 · спасбросок от смерти, лечение и очистка отметок",()=>{
    const c=hero("undying",6);
    c.hp.current=0;
    c.deathSaves={ok:1,fail:1};
    const choice={key:DEFY,face:4} as const;
    expect(patronAction(c,derive(c),choice)).toBeUndefined();
    onPatronDeathSuccess(c);
    expect(patronAction(c,derive(c),choice)).toContain("+6");
    expect(c.hp.current).toBe(6);
    expect(c.deathSaves).toEqual({ok:0,fail:0});
    rest(c,"short");
    expect(left(c,DEFY)).toBe(0);
    rest(c,"long");
    expect(left(c,DEFY)).toBe(1);
  });
  it("warlock-12 · щупальце призывается, затем перемещается без повторной платы",()=>{
    const c=hero("fathomless",5);
    const choice = {key:TENTACLE,point:"Колонна",distance:60,move:false} as const;
    expect(patronAction(c,derive(c),choice)).toContain("призыв");
    expect(left(c,TENTACLE)).toBe(2);
    newTurn(c);
    expect(patronAction(c,derive(c),{...choice,move:true})).toBeUndefined();
    expect(patronAction(c,derive(c),{...choice,move:true,distance:30})).toContain("перемещение");
    expect(left(c,TENTACLE)).toBe(2);
    rest(c,"short");
    expect(profile(c).tentacle).toBeUndefined();
    expect(left(c,TENTACLE)).toBe(2);
    rest(c,"long");
    expect(left(c,TENTACLE)).toBe(3);
  });
  it("warlock-13 · Гнев гения, без сосуда/при повторе не срабатывает",()=>{
    const c=hero("genie",5);
    ownPowers(c).genie="efreeti";
    expect(patronHit(c,"Огр",[WRATH])).toEqual([]);
    expect(patronItem(c,derive(c),WRATH,"wear")).toBe(true);
    expect(patronHit(c,"Огр",[WRATH])[0]).toMatchObject({type:"fire",expr:{flat:3}});
    expect(patronHit(c,"Огр",[WRATH])).toEqual([]);
    newTurn(c);
    expect(patronAttack(c,"Огр").riders).toHaveLength(1);
    expect(patronAttack(c,"Огр").riders[0].effects).toEqual([{kind:"damage",formula:"3",type:"fire"}]);
    c.classes[0].level++;
    expect(derive(c).resists).toContain("fire");
  });
  it("warlock-14 · крит и добавка урона для выбранной цели",()=>{
    const c=hero("hexblade",5);
    c.concentration="hex";
    const choice={key:CURSE,target:"Огр",distance:30} as const;
    expect(patronAction(c,derive(c),{...choice,distance:31})).toBeUndefined();
    expect(patronAction(c,derive(c),choice)).toBeTruthy();
    expect(c.concentration).toBe("hex");
    expect(patronAttack(c,"Огр").critFrom).toBe(19);
    expect(patronAttack(c,"Тролль").critFrom).toBeUndefined();
    for(let i=0;i<2;i++) expect(patronHit(c,"Огр",[])).toEqual([expect.objectContaining({expr:flat(3)})]);
    expect(patronHit(c,"Тролль",[])).toEqual([]);
    rest(c,"short");
    expect(left(c,CURSE)).toBe(1);
    expect(patronHit(c,"Огр",[])).toEqual([]);
  });
  it("warlock-17 · четыре V после минуты и восстановление умения только долгим отдыхом",()=>{
    const c=hero("fiend",20);
    c.pactUsed=4;
    expect(patronAction(c,derive(c),{key:MASTERY})).toContain("4/4");
    expect(c.pactUsed).toBe(0);
    expect(c.vitals?.elapsed).toBe(60);
    rest(c,"short");expect(left(c,MASTERY)).toBe(0);
    rest(c,"long");expect(left(c,MASTERY)).toBe(1);
  });
  it("warlock-18 · к4=3, срок считается подтверждёнными продолжительными отдыхами",()=>{
    const c=hero("genie",14);
    const choice={key:LIMITED,spellId:"fireball",face:3} as const;
    expect(patronAction(c,derive(c),choice)).toBeUndefined();
    ownPowers(c).vessel="held";
    expect(patronAction(c,derive(c),choice)).toContain("к4 = 3");
    rest(c,"short");expect(profile(c).wishRests).toBe(3);
    rest(c,"long");rest(c,"long");expect(profile(c).wishRests).toBe(1);
    expect(patronAction(c,derive(c),choice)).toBeUndefined();
    rest(c,"long");
    expect(patronAction(c,derive(c),choice)).toContain("к4 = 3");
  });
});

it("RES-06 · обратный обмен с ограничением максимума, повторной проверки и разных источников",()=>{
  const c=hero("wild-magic",3,"sorcerer");
  c.classes.push({classId:"warlock",subclassId:"fiend",level:3,hpRolls:[]});
  const points="sorcery-points";
  const slot = availableResourceSlots(c,derive(c),2).find(s=>s.source==="spell")!;
  expect(absorbSorcererSlot(c,derive(c),slot)).toBe(false);
  c.used[points]=1;
  expect(absorbSorcererSlot(c,derive(c),slot)).toBe(true);
  expect(c.slotsUsed[1]).toBe(1);
  expect(c.pactUsed).toBe(0);
  expect(c.used[points]).toBe(0);
  c.used[points]=3;
  expect(absorbSorcererSlot(c,derive(c),slot)).toBe(false);
  newTurn(c);
  expect(absorbSorcererSlot(c,derive(c),slot)).toBe(false);
  const pact=availableResourceSlots(c,derive(c),2).find(s=>s.source==="pact")!;
  expect(absorbSorcererSlot(c,derive(c),pact)).toBe(true);
  expect(c.pactUsed).toBe(1);
  expect(c.used[points]).toBe(1);
});
