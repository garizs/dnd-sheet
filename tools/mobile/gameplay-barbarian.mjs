// Real phone runs are invoked via tools/mobile/gameplay.mjs barbarian-01 ...
import { expect } from "@playwright/test";
import { leo, mira } from "./profiles.mjs";
export const gear = (baseId, extra={}) => ({uid:baseId,baseId,magicId:null,custom:null,qty:1,equipped:true,attuned:false,...extra});
const paths = {
  "ancestral-guardian":"Руна", "berserker":"Олаф", "totem-warrior":"Гуннар", "battlerager":"Хельга",
  "path-of-wild-magic":"Юна", "path-of-the-beast":"Лив", "storm-herald":"Хальвар", "zealot":"Ивар",
};
export const rune = (subclassId="ancestral-guardian",level=5,extra={})=>({
  ...leo,id:"test-"+subclassId,name:paths[subclassId],classes:[{classId:"barbarian",subclassId,level,hpRolls:[]}],
  base:{str:15,dex:13,con:15,int:9,wis:9,cha:7},skills:["athletics","survival"],
  asi:level>=4?{"barbarian:4":{kind:"asi",abilities:{str:2}}}:{},choices:{},used:{},
  hp:{current:level*10+5,temp:0,maxOverride:null},inventory:[gear("greataxe",{twoHanded:true})],...extra,
});
const battle = '[data-act="rage"] .game-row-main';
const risk = '[data-act="reckless-attack"] .game-row-main';
const axe = '[data-attack="greataxe"] .game-row-main';
const spec = (id, initial, procedure, ids=[]) => [id,[id,...ids],initial,procedure];
const report = (run,id,initial,procedure,ids) => run(...spec("barbarian-"+String(id).padStart(2,"0"),initial,procedure,ids));

export async function barbarianChecks(run) {
  await report(run,1,rune(),async({tap,loc,state,face,hold,close,snap,reload})=>{
    await snap("before");
    await expect(loc(axe)).toContainText(/1к12\s*\+\s*4/);
    await expect(loc(axe)).toContainText("+7");
    await expect(loc(".vital-ac")).toContainText("КД 15");
    expect((await loc('[data-act="base:opportunity-attack"]').boundingBox()).y).toBeLessThan((await loc(".bottomnav").boundingBox()).y);
    await tap(battle);
    const paid=await snap("active");
    expect(paid.used.rage).toBe(1); expect(paid.turn.bonus).toBeTruthy();
    await expect(loc(axe)).toContainText(/1к12\s*\+\s*6/);
    await expect(loc(battle)).toHaveCount(0);
    await face(.51);
    await tap(axe);
    const roll=await snap("rolled");
    expect(roll.turn.attacks).toBe(1);
    expect(roll.history[0].total).toBe(18);
    expect(roll.history[0].faces).toHaveLength(1);
    await tap(loc("dialog.roll .sheet-head button").filter({hasText:/Описание/}).first().or(loc("dialog.roll .roll-info").first()).first());
    await close();
    expect((await state()).history).toEqual(roll.history);
    await tap(".roll .miss");
    await reload();
    const resumed=await snap("after");
    expect(resumed.warrior.attacked).toBe(true);
    expect(resumed.used.rage).toBe(1);
  });
  await report(run,2,rune(),async({tap,face,snap,reload,loc})=>{
    await tap(risk); await tap(risk); await tap(risk);
    await face(.22,.67,.22,.67,.52); await tap(axe);
    const roll=await snap("risk");
    expect(roll.history[0].faces.map(f=>f.v)).toEqual([5,14]);
    expect(roll.history[0].total).toBe(21);
    await tap(".roll .miss"); await tap(axe);
    expect((await snap("second")).history[0].faces).toHaveLength(2);
    await tap(".roll .miss"); await tap(".play-next");
    expect((await snap("exposed")).warrior.reckless).toBe(true);
    await tap('[data-act="base:opportunity-attack"] .game-row-main');
    await tap(loc("dialog[open] .game-row-main").filter({hasText:"Секира"}));
    expect((await snap("reaction")).history[0].faces).toHaveLength(1);
    await tap(".roll .miss"); await tap(".play-next"); await reload();
    const next=await snap("next");
    expect(next.warrior?.reckless).toBeFalsy(); expect(next.used.rage||0).toBe(0);
  });
  await report(run,3,rune(undefined,5,{inventory:[gear("javelin")]}),async({tap,face,snap,reload,btn,loc})=>{
    const spear='[data-attack="javelin"] .game-row-main';
    await tap(battle); await tap(risk); await face(.22,.67,.67); await tap(spear);
    expect((await snap("melee")).history[0].faces).toHaveLength(2);
    await tap(".roll .miss"); await tap(btn(/^Метнуть/));
    await expect(loc(spear)).toContainText(/1к6\s*\+\s*4/); await tap(spear);
    expect((await snap("thrown")).history[0].faces).toHaveLength(1);
    await tap(".roll .miss"); await tap(".play-next"); await tap(".play-next");
    await reload(); await expect(loc(spear)).toContainText(/1к6\s*\+\s*6/);
    await tap(spear); await tap(".roll .miss");
    await expect(loc(risk)).toContainText("Только перед первой"); await tap(risk);
    expect((await snap("too-late")).warrior.reckless).toBeFalsy();
  });
  const rage = {toggles:{rage:true},used:{rage:1},vitals:{rageSeconds:60}};
  const hp = current=>({current,temp:0,maxOverride:null});
  const stop = /^▲ Завершить ярость/;
  const rest=async({tap,btn,reload},long=false)=>{
    await tap(btn("Отдых")); if(long)await tap(btn("Продолжительный"));
    await tap(".rest-modal .sheet-footer button.primary"); await reload();
  };
  const typeDamage=async({tap,btn,page},values,total)=>{
    await tap(".vital-hp"); await tap(btn("По типам"));
    for(const [name,n] of Object.entries(values))await page.getByRole("textbox",{name,exact:true}).fill(String(n));
    await tap(btn("Принять урон · "+total));
  };
  await report(run,4,rune(undefined,5,{...rage,exhaustion:1}),async({loc,tap,snap,face,btn,reload,close})=>{
    await tap(btn("Лист"));
    const skill=loc(".main-skill-group .main-check").filter({hasText:"Атлетика"});
    const save=loc(".main-check").filter({hasText:"Сила"}).first();
    await face(.5,.55,.41,.18,.56,.4);
    for(const [i,b,n] of [[1,skill,1],[2,save,2],[3,skill,2],[4,save,1]]){
      if(i===3){await tap(btn("Бой"));await tap(btn(stop));await reload();await tap(btn("Лист"));}
      await tap(b);
      const v=(await snap("check-"+i)).history[0];
      expect(v.faces).toHaveLength(n);expect(v.parts.some(p=>p.value===4)).toBe(true);
      if(i<=2)expect(v.note).toContain("Ярость");
      await close();
    }
  });
  await report(run,5,rune(undefined,5,rage),async ui=>{
    const {tap,btn,snap,reload}=ui;
    await snap("before");
    await typeDamage(ui,{"рубящий":9,"огонь":5},9);
    expect((await snap("injured")).hp.current).toBe(46);
    await reload();await tap(".play-next");
    expect((await snap("still")).toggles.rage).toBe(true);
    await tap(".play-next"); await tap(".play-next"); await snap("idle");
    await tap(btn("Закончить ход и ярость")); await reload();
    const s=await snap("expired");
    expect(s.toggles.rage).toBeFalsy();expect(s.hp.current).toBe(46);
  });
  await report(run,6,rune(undefined,2,{...mira,id:"rune-mage",classes:[
    {classId:"barbarian",level:2,hpRolls:[]},{classId:"wizard",subclassId:"evocation",level:3,hpRolls:[]}
  ],base:{...mira.base,str:13,int:13},used:{},inventory:[gear("greataxe")],slotsUsed:[0,1,0,0,0,0,0,0,0]}),async({tap,snap,close,reload,btn,loc})=>{
    await tap(battle); await expect(loc("dialog[open]")).toContainText("Прервётся Паутина");
    await snap("warning"); await close();
    const first=await snap("cancelled"); expect(first.turn?.bonus).toBeFalsy(); expect(first.concentration).toBe("web");
    await tap(battle);await tap("dialog[open] .sheet-footer .primary");
    const started=await snap("paid");expect(started.used.rage).toBe(1);expect(started.concentration).toBeFalsy();
    await expect(loc("#combat-reactions")).toContainText(/ярости/i);
    await tap(axe);await tap(".roll .miss");await tap(".play-next");await tap(".play-next");
    await tap(btn(stop));await reload();
    const done=await snap("after");expect(done.slotsUsed[1]).toBe(1);expect(done.concentration).toBeFalsy();
  });
  await report(run,7,rune(undefined,11,{...rage,hp:hp(3),used:{rage:2}}),async ui=>{
    const {tap,btn,face,snap,reload,close}=ui;
    await typeDamage(ui,{"огонь":4},4);await face(.8);
    await tap(btn(/Непреклонная ярость · ТЕЛ/));expect((await snap("saved")).effects.relentlessDC).toBe(15);
    await reload();await tap(btn("Отдых"));await close();
    expect((await snap("cancel")).effects.relentlessDC).toBe(15);
    await rest(ui);const short=await snap("short");
    expect(short.hp.current).toBe(1);expect(short.effects.relentlessDC??10).toBe(10);expect(short.used.rage).toBe(2);
    await rest(ui,true);
    expect((await snap("long")).used.rage||0).toBe(0);
  });
  await report(run,8,rune(undefined,5,{classes:[{classId:"fighter",subclassId:"champion",level:5,hpRolls:[]},...rune().classes],
    inventory:[gear("greataxe",{twoHanded:true}),gear("chain-mail")]}),async({tap,loc,btn,snap,reload})=>{
    await tap(battle); await expect(loc("dialog[open]")).toContainText("Тяжёлый доспех");
    await snap("warning");await tap("dialog[open] .sheet-footer .primary");await snap("armored");
    await expect(loc(axe)).toContainText(/1к12\s*\+\s*4/);
    await expect(loc(".personal-combat")).toContainText("2 из 2");await expect(loc("#combat-stats")).toContainText("30 фт");
    await tap(btn("Вещи"));await tap('[data-gear-uid="chain-mail"] input[type=checkbox]');
    await reload();await snap("light");
    await expect(loc(axe)).toContainText(/1к12\s*\+\s*6/);
    await expect(loc("#combat-stats")).toContainText("40 фт");
  });
  await report(run,9,rune("berserker",3),async({tap,btn,snap,reload,page,loc})=>{
    await tap(battle); await page.getByLabel("Бешенство",{exact:true}).check();
    await snap("choice"); await tap("dialog[open] .sheet-footer .primary");
    const strike=loc("#combat-attacks .game-row-main").filter({hasText:/Бешенство.*Секира/});
    await expect(strike).toHaveCount(0);await tap(axe);await tap(".roll .miss");await tap(".play-next");await tap(".play-next");
    await snap("next");await tap(strike);
    const cost=await snap("bonus");expect(cost.turn.bonus).toBe("Бешенство");expect(cost.turn.attacks).toBeFalsy();
    await tap(".roll .miss");await tap(".play-next");await tap(".play-next");await tap(btn(stop));await reload();
    const after=await snap("fatigue");expect(after.exhaustion).toBe(1);expect(after.used.rage).toBe(1);
  });
  await report(run,10,rune("totem-warrior",3,{choices:{"totem-warrior-totem-spirit":["totem-warrior-totem-spirit-bear"]}}),async ui=>{
    const {tap,snap,reload}=ui;
    await tap(battle);await snap("bear");await typeDamage(ui,{"рубящий":9,"огонь":9,"психическая энергия":9},17);
    await reload();const after=await snap("protected");
    expect(after.hp.current).toBe(18);expect(after.used.rage).toBe(1);
  });
  await report(run,11,rune("battlerager",3,{raceId:"dwarf",subraceId:"mountain-dwarf",base:{str:14,dex:14,con:14,int:10,wis:8,cha:8},
    inventory:[gear("scale-mail"),gear("handaxe")]}),async({tap,snap,reload,close,loc,btn,page,face})=>{
    await tap(btn("Вещи")); await tap('[data-gear-uid="scale-mail"] .game-row-main');
    await page.getByLabel(/Шипованный доспех/).check();await snap("spikes");await close();await tap(btn("Бой"));
    await tap(battle);await tap('[data-attack="handaxe"] .game-row-main'); await tap(".roll .miss");await tap(".play-next");await tap(".play-next");
    await face(.51,.51);
    const action=loc("#combat-attacks .game-row-main").filter({hasText:"Броня бушующего"});
    await expect(action).toContainText(/1к4\s*\+\s*5/);await snap("bonus");await tap(action);
    expect((await snap("rolled")).history[0].total).toBe(16);
    await tap(".roll .hit");expect((await snap("damage")).history[0].total).toBe(8);await close();
    await tap(btn("Вещи"));await tap('[data-gear-uid="scale-mail"] input[type=checkbox]');
    await reload();await tap(".play-next");await tap(".play-next");await snap("removed");
    await expect(action).toContainText("Наденьте шипованный доспех");
  });
  await report(run,12,rune("path-of-wild-magic",3),async({tap,snap,reload,loc,btn,face,close})=>{
    await snap("before");await expect(loc(".vital-ac")).toContainText("15");
    await face(.69);await tap(battle);
    const d=await snap("six");expect(d.history[0].total).toBe(6);expect(d.warrior.surge).toBe(6);
    await close();await reload();const active=await snap("active");expect(active.history).toHaveLength(1);
    await expect(loc(".vital-ac")).toContainText("16");await tap(btn("Лист"));
    await expect(loc(".main-stat").filter({hasText:"КД"})).toContainText("16");await snap("sheet");
    await tap(btn("Бой"));await tap(axe);await tap(".roll .miss");await tap(".play-next");await tap(".play-next");
    await tap(btn(stop));await expect(loc(".vital-ac")).toContainText("15");await snap("expired");
  });
  await report(run,13,rune("path-of-the-beast",5,{inventory:[gear("handaxe")]}),async({tap,snap,reload,loc,btn})=>{
    await tap(battle);await tap(btn("Когти"));await snap("choice");await tap("dialog[open] .sheet-footer .primary");
    const claw='[data-attack="rage:claws"] .game-row-main';
    for(let i=0;i<3;i++){
      await tap(claw);const roll=await snap("strike-"+(i+1));
      expect(roll.turn.attacks).toBe(i===2?2:1);expect(roll.pendingAttack.payment.from).toBe(i===1?"claws":"action");
      await tap(".roll .miss");if(i===0)await reload();
    }
    await tap(claw);const end=await snap("refused");expect(end.history).toHaveLength(3);expect(end.pendingAttack).toBeUndefined();
    await expect(loc('[data-attack="rage:bite"]')).toHaveCount(0);
  });
  await report(run,14,rune("storm-herald",3),async({tap,snap,reload,btn,face,page,close})=>{
    await tap(battle);await tap(btn("Море"));await tap("dialog[open] .sheet-footer .primary");
    for(const i of [1,2]){
      await tap(btn(/Аура бури · Море/).first());await page.getByLabel("Цель",{exact:true}).fill("Скелет");
      await page.getByLabel(/Другое видимое/).check();await page.getByLabel(/Полное укрытие/).check();
      await expect(btn("Применить ауру")).toBeDisabled();await snap("blocked-"+i);
      await page.getByLabel(/Полное укрытие/).uncheck();await face(.72);await tap(btn("Применить ауру"));
      const result=await snap("storm-"+i);expect(result.history[0].total).toBe(5);
      expect(result.history[0].note).toContain("ЛОВ против 13");
      expect(result.history[0].verdict).toContain("Успех · 2");
      expect(result.turn.bonus).toContain(i===1?"Ярость":"Аура бури");
      await close();if(i===1){await tap(axe);await tap(".roll .miss");await tap(".play-next");await tap(".play-next");await reload();}
    }
  });
  await report(run,15,rune(undefined,6,rage),async({tap,btn,snap,face,loc,page,close,reload})=>{
    for(const i of [1,2]){
      await face(.51,.51);await tap(axe);
      const choice=loc(".roll .game-row-main").filter({hasText:"Древние защитники"});
      if(i===1){
        await tap(choice);
        await page.getByLabel("Первый противник, по которому попали").fill("А");
      }else await expect(choice).toHaveCount(0);
      await tap(".roll .hit");const damage=await snap("hit-"+i);expect(damage.warrior.ancestors).toBe("А");
      await close();
    }
    await tap(".play-next");await tap('[data-act="ancestral-guardian-spirit-shield"] .game-row-main');
    await page.getByLabel("Союзник",{exact:true}).fill("Руна");
    await page.getByLabel("Вижу союзника").check();
    await page.getByLabel("Расстояние, фт").fill("20");await page.getByLabel("Урон до сопротивления").fill("11");
    await expect(btn("Заслонить союзника")).toBeDisabled();await snap("self");
    await page.getByLabel("Союзник",{exact:true}).fill("Мира");
    await face(.43,.53);await tap(btn("Заслонить союзника"));const d=await snap("reduced");
    expect(d.history[0].verdict).toContain("11 − 7 = 4");expect(d.turn.reaction).toBeTruthy();await close();
    await reload();await tap(".play-next");const ended=await snap("next");expect(ended.warrior.ancestors).toBeFalsy();
  });
  for(const critical of [false,true]){
    const id="barbarian-16"+(critical?"-crit":"");
    await run(id,["barbarian-16"],rune("zealot"),async({tap,btn,snap,face,close,reload})=>{
      await tap(battle);await tap(btn("Излучение"));await tap("dialog[open] .sheet-footer .primary");
      await face(.32);await tap(axe);await tap(".roll .miss");await snap("miss");
      await face(critical?.97:.55);await tap(axe);await tap(".roll .hit");
      const d=(await snap("first")).history[0];expect(d.groups[1].type).toBe("radiant");
      expect(d.groups[1].count).toBe(critical?2:1);expect(d.groups[1].flat).toBe(2);
      await close();await tap(".play-next");await tap(".play-next");
      for(const i of [1,2]){
        await face(.55);await tap(axe);await tap(".roll .hit");const hit=(await snap("next-"+i)).history[0];
        expect(!!hit.groups).toBe(i===1);await close();
      }
      await tap(".play-next");await reload();const s=await snap("outside");
      expect(s.warrior.divine).toBe("radiant");
    });
  }
  await report(run,17,rune(undefined,5,{used:{rage:2}}),async({tap,snap,btn,reload})=>{
    await tap(battle);await tap(axe);await tap(".roll .miss");await tap(".play-next");
    const outside=await snap("outside");expect(outside.used.rage).toBe(3);expect(outside.effects.rageSeconds).toBe(60);
    await reload();await tap(".play-next");const next=await snap("next");
    expect(next.effects.rageSeconds).toBe(54);expect(next.toggles.rage).toBe(true);
    await tap(btn(stop));await reload();const after=await snap("off");
    expect(after.toggles.rage).toBe(false);expect(after.used.rage).toBe(3);
  });
  for(const heal of [false,true]){
    await run("barbarian-18"+(heal?"-healed":""),["barbarian-18"],rune("zealot",14,{...rage,hp:hp(0),deathSaves:{ok:0,fail:3}}),
    async({loc,tap,snap,btn,reload})=>{
      const start=await snap("deferred");
      expect(start.death.fail).toBe(3);
      if(heal){
        await tap(".vital-hp");await loc("#vital-amount").fill("1");
        await tap(loc(".vital-entry").getByText("Лечение",{exact:true}));await reload();
        expect((await snap("healed")).hp.current).toBe(1);
      }
      await tap(btn(stop));await reload();const after=await snap("end");
      expect(after.hp.current).toBe(heal?1:0);expect(after.death.fail).toBe(heal?0:3);
      expect(after.toggles.rage).toBe(false);if(!heal)await expect(loc(".personal-combat")).toContainText(/умер|смерть|погиб/i);
    });
  }
  await report(run,19,rune(undefined,20,{asi:{"barbarian:4":{kind:"asi",abilities:{str:2}},"barbarian:8":{kind:"asi",abilities:{str:2}}}}),
    async({tap,btn,loc,snap,face,close,reload})=>{
      await tap(battle);const start=await snap("before");
      expect(start.turn.bonus).toBeTruthy();await expect(btn(stop)).toBeDisabled();
      await expect(loc(".personal-combat")).toContainText(/Без ограничений/i);
      await tap(btn("Лист"));await face(.01,.07,.01,.07);
      await tap(loc(".main-stat").filter({hasText:"СИЛ"}));
      expect((await snap("check")).history[0].total).toBe(9);
      await tap(btn(/Неукротимая мощь/));expect((await snap("improved")).history[0].total).toBe(24);await close();
      await tap(loc(".main-check").filter({hasText:"Сила"}).first());expect((await snap("save")).history[0].total).toBe(15);
      await expect(btn(/Неукротимая мощь/)).toHaveCount(0);await close();
      await reload();expect((await snap("after")).turn.bonus).toBeTruthy();
    },["RES-10"]);
}
