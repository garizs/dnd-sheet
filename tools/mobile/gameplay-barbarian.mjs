// Real phone runs are invoked via tools/mobile/gameplay.mjs barbarian-01 ...
import { expect } from "@playwright/test";
import { smallest, largest } from "./viewports.mjs";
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
    for(const damage of ["bludgeoning","piercing","slashing"]) {
      await expect(loc('[data-kind="effect"] [data-damage-type="'+damage+'"]')).toHaveCount(1);
    }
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
  await report(run,3,rune(undefined,5,{inventory:[gear("javelin")]}),async({tap,face,snap,reload,btn,loc,close})=>{
    const spear='[data-attack="javelin"] .game-row-main';
    await tap(battle); await tap(risk); await face(.22,.67,.67); await tap(spear);
    expect((await snap("melee")).history[0].faces).toHaveLength(2);
    await face(.51);await tap(".roll .hit");
    const near=(await snap("melee-damage")).history[0];expect(near.total).toBe(10);expect(near.formula).toMatch(/1к6\s*\+\s*6/);
    await close();await tap(btn(/^Метнуть/));
    await tap('[data-attack="javelin"] .game-row-info');
    await expect(loc('dialog[open][data-kind="weapon"] [data-formula="1к6 + 4"]')).toHaveCount(1);
    await expect(loc('dialog[open][data-kind="weapon"] [data-formula="1к6 + 6"]')).toHaveCount(0);
    await snap("thrown-info");await close();
    await expect(loc(spear)).toContainText(/1к6\s*\+\s*4/); await tap(spear);
    expect((await snap("thrown")).history[0].faces).toHaveLength(1);
    await face(.51);await tap(".roll .hit");const far=(await snap("thrown-damage")).history[0];
    expect(far.total).toBe(8);expect(far.formula).toMatch(/1к6\s*\+\s*4/);await close();
    await tap(".play-next"); await tap(".play-next");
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
    inventory:[gear("greataxe",{twoHanded:true}),gear("chain-mail")]}),async ui=>{
    const {tap,loc,btn,snap,reload}=ui;
    await tap(battle); await expect(loc("dialog[open]")).toContainText("Тяжёлый доспех");
    await snap("warning");await tap("dialog[open] .sheet-footer .primary");await snap("armored");
    await expect(loc(axe)).toContainText(/1к12\s*\+\s*4/);
    await expect(loc(".personal-combat")).toContainText("2 из 2");
    const speed=loc('#combat-stats button[data-score="passive"]').filter({hasText:"Скорость, фт"});
    await expect(speed.locator("b")).toHaveText("30");
    await expect(loc(axe)).toContainText("+8");await typeDamage(ui,{"рубящий":9},9);
    expect((await snap("no-resistance")).hp.current).toBe(46);
    await tap(btn("Лист"));await expect(loc(".main-stat").filter({hasText:"Скорость"})).toContainText("30");await snap("heavy-sheet");await tap(btn("Вещи"));await tap('[data-gear-uid="chain-mail"] input[type=checkbox]');
    await reload();await snap("light");
    await expect(loc(axe)).toContainText(/1к12\s*\+\s*6/);
    await expect(speed.locator("b")).toHaveText("40");
    await typeDamage(ui,{"рубящий":9},4);expect((await snap("resistance")).hp.current).toBe(42);
    await tap(btn("Лист"));await expect(loc(".main-stat").filter({hasText:"Скорость"})).toContainText("40");await snap("light-sheet");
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
    await tap(battle);await tap(btn("Когти"));
    const picture='[data-art="beastact:claws"] img';
    const image=await loc('[data-mechanic="choice-tile"] [aria-pressed="true"] '+picture).getAttribute("src");
    await snap("choice");await tap("dialog[open] .sheet-footer .primary");
    const claw='[data-attack="rage:claws"] .game-row-main';
    await expect(loc(claw+" "+picture)).toHaveAttribute("src",image);
    for(let i=0;i<3;i++){
      await tap(claw);const roll=await snap("strike-"+(i+1));
      expect(roll.turn.attacks).toBe(i===2?2:1);expect(roll.pendingAttack.payment.from).toBe(i===1?"claws":"action");
      await tap(".roll .miss");if(i===0)await reload();
    }
    await tap(claw);const end=await snap("refused");expect(end.history).toHaveLength(3);expect(end.pendingAttack).toBeUndefined();
    await expect(loc('[data-attack="rage:bite"]')).toHaveCount(0);
  });
  await report(run,14,rune("storm-herald",3),async({tap,snap,reload,btn,face,page,close,loc})=>{
    await tap(battle);await tap(btn("Море"));
    const art='[data-art="feature:storm-herald-storm-aura#1"] img';
    const source=await loc('[data-mechanic="choice-tile"] [aria-pressed="true"] '+art).getAttribute("src");
    await snap("choice");await tap("dialog[open] .sheet-footer .primary");
    await tap(btn("Описание. Аура бури · Море"));
    await expect(loc("dialog[open] "+art)).toHaveAttribute("src",source);
    await expect(loc("dialog[open]")).toContainText("электричеством");
    await expect(loc("dialog[open]")).toHaveAttribute("data-mode","read");
    await expect(loc("dialog[open]")).toContainText("Без затраты действия");
    await expect(loc('dialog[open] [data-fact="reason"]')).toHaveCount(0);
    const read=await snap("rule");expect(read.history).toHaveLength(0);expect(read.warrior.tempest).toBe(true);await close();
    for(const i of [1,2]){
      await tap(btn(/Аура бури · Море/).first());await page.getByLabel("Цель",{exact:true}).fill("Скелет");
      await expect(loc("dialog[open] "+art)).toHaveAttribute("src",source);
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
  await report(run,15,rune(undefined,6,rage),async({tap,btn,snap,face,loc,page,close,reload,resume})=>{
    for(const i of [1,2]){
      await face(.51,.51);await tap(axe);
      const choice=loc(".roll .game-row-main").filter({hasText:"Древние защитники"});
      if(i===1){
        await tap(choice);
        await page.getByLabel("Первый противник, по которому попали").fill("А");
        await resume();await expect(page.getByLabel("Первый противник, по которому попали")).toHaveValue("А");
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
    await run(id,["barbarian-16"],rune("zealot"),async({tap,btn,snap,face,close,reload,loc})=>{
      await tap(battle);await tap(btn("Излучение"));
      await expect(loc('[data-mechanic="choice-tile"] button')).toHaveCount(2);
      await expect(loc('[data-mechanic="choice-tile"] [aria-pressed="true"] [data-art="damage:radiant"] img')).toHaveCount(1);
      await snap("choice");await tap("dialog[open] .sheet-footer .primary");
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
      await tap('[data-act="base:opportunity-attack"] .game-row-main');await tap(loc("dialog[open] .game-row-main").filter({hasText:"Секира"}));
      await tap(".roll .hit");const outside=(await snap("reaction")).history[0];
      expect(outside.groups).toBeUndefined();expect(outside.faces.map(f=>f.d)).toEqual([12]);
    });
  }
  await report(run,17,rune(undefined,5,{used:{rage:2}}),async({tap,snap,btn,reload,page,loc})=>{
    await tap(battle);await tap(axe);await tap(".roll .miss");await tap(".play-next");
    const outside=await snap("outside");expect(outside.used.rage).toBe(3);expect(outside.effects.rageSeconds).toBe(60);
    await reload();
    for(const [i,name] of ["Гоблин","Лев","Мира"].entries()){
      await tap(btn(i?/сменить участника/:"Чей ход"));
      await page.getByLabel(i?"Следующий участник":"Сейчас ходит").fill(name);
      await tap(btn(i?"Начать другой чужой ход":"Указать участника"));
      const other=await snap("other-"+(i+1));expect(other.effects.rageSeconds).toBe(60);expect(other.used.rage).toBe(3);
    }
    await tap(".play-next");const next=await snap("next");
    expect(next.effects.rageSeconds).toBe(54);expect(next.toggles.rage).toBe(true);
    await tap(btn(stop));await reload();const after=await snap("off");
    expect(after.toggles.rage).toBe(false);expect(after.used.rage).toBe(3);
    await tap(battle);await expect(loc("dialog[open]")).toContainText("Не хватает ресурса");
    const refused=await snap("empty");expect(refused.used.rage).toBe(3);expect(refused.toggles.rage).toBeFalsy();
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

  await run("barbarian-05-flat",["barbarian-05"],rune(undefined,5,rage),async({tap,loc,reload,snap})=>{
    await tap(".vital-hp");await loc("#vital-amount").fill("9");await snap("before");
    await tap(loc(".vital-entry").getByText("Урон",{exact:true}));await reload();
    const after=await snap("after");expect(after.hp.current).toBe(46);expect(after.warrior.damaged).toBe(true);
  });
  await run("barbarian-07-dead",["barbarian-07"],rune(undefined,11,{...rage,hp:hp(3),used:{rage:2}}),async ui=>{
    const {btn,snap,reload,loc}=ui;await snap("before");
    await typeDamage(ui,{"огонь":250},250);
    await expect(btn(/Непреклонная ярость · ТЕЛ/)).toHaveCount(0);await reload();
    const x=await snap("dead");expect(x.hp.current).toBe(0);expect(x.toggles.rage).toBeFalsy();
    await expect(loc(".vital-death")).toContainText("Погиб");
  });
  await run("barbarian-09-plain",["barbarian-09"],rune("berserker",3),async({tap,snap,reload,btn,loc})=>{
    await tap(battle);await tap("dialog[open] .sheet-footer .primary");
    await tap(axe);await tap(".roll .miss");await tap(".play-next");await tap(".play-next");
    const on=await snap("active");
    expect(on.warrior?.frenzy).toBeFalsy();
    await expect(loc("#combat-attacks .game-row-main").filter({hasText:/Бешенство.*Секира/})).toHaveCount(0);
    await tap(btn(stop));await reload();
    expect((await snap("stopped")).exhaustion).toBe(0);
  });
  const bear="totem-warrior-totem-spirit",aspect="totem-warrior-aspect-of-the-beast";
  await run("barbarian-10-aspect",["barbarian-10"],rune("totem-warrior",5,{choices:{[bear]:[bear+"-bear"]}}),async({tap,snap,reload,btn,loc})=>{
    await tap(btn("Меню"));await tap(btn(/Повысить уровень/));await tap(btn("Далее"));
    await tap(loc('.game-row:has([data-art="feature:'+aspect+'-eagle"]) .pick-toggle input'),"Аспект · Орёл");
    await snap("aspect");await tap(btn("Далее"));await tap(btn("Повысить уровень"));await reload();
    const after=await snap("after");
    expect(after.classes[0].level).toBe(6);expect(after.choices[bear]).toEqual([bear+"-bear"]);expect(after.choices[aspect]).toEqual([aspect+"-eagle"]);
  });
  await run("barbarian-18-chain",["barbarian-18"],rune("zealot",14,{...rage,hp:hp(0),deathSaves:{ok:0,fail:2}}),
    async({tap,snap,reload,btn,loc,face,close})=>{
      await snap("before");await face(.24);await tap(btn(/^Спасбросок от смерти к20/));await close();
      expect((await snap("third")).death.fail).toBe(3);
      await expect(loc(".vital-death")).toContainText("Смерть отложена");await reload();await tap(btn(stop));
      await snap("dead");await expect(loc(".vital-death")).toContainText("Погиб");
    });

  for(const conditions of [[],["deafened"],["blinded"],["stunned"]]){
    const kind=conditions[0]||"danger";
    await run("barbarian-04-"+kind,["barbarian-04"],rune(undefined,5,{...rage,conditions}),async({tap,loc,page,btn,snap,close,reload})=>{
      await tap(btn("Лист"));
      await expect(loc(".main-roll-note").filter({hasText:"Преимущество · Ярость"})).toHaveCount(3);
      const check=page.getByLabel(/Вижу угрозу/),save=loc(".main-check").filter({hasText:"Ловкость"}).first();
      await check.scrollIntoViewIfNeeded();await snap("before");
      if(conditions.length)await expect(check).toBeDisabled();else await check.check();
      await tap(save);const r=(await snap("save")).history[0];expect(r.faces).toHaveLength(conditions.length?1:2);
      if(!conditions.length)expect(r.note).toContain("Чувство опасности");
      await close();await expect(check).not.toBeChecked();await reload();await tap(btn("Лист"));await expect(check).not.toBeChecked();
      await page.setViewportSize(smallest);
      await check.scrollIntoViewIfNeeded();await snap("narrow");
    },largest.width);
  }

  for(const same of [false,true])await run("barbarian-12-"+(same?"double":"pair"),["barbarian-12"],rune("path-of-wild-magic",14),
  async({tap,btn,snap,reload,face,loc,close})=>{
    await face(.21,same?.21:.65);await tap(battle);const x=await snap("two");
    expect(x.warrior.surgeChoice).toEqual(same?[2,2]:[2,6]);expect(x.history).toHaveLength(1);
    await close();await reload();await snap("choice");
    await expect(loc(".personal-combat .aa-form button").filter({hasText:/^[1-8] · /})).toHaveCount(same?8:2);
    await tap(btn(/^6 · КД/));await reload();const done=await snap("six");
    expect(done.warrior.surge).toBe(6);expect(done.warrior.surgeChoice).toBeUndefined();expect(done.used.rage).toBe(1);
    await expect(loc(".vital-ac")).toContainText("16");
  });
  await run("barbarian-12-physical",["barbarian-12"],rune("path-of-wild-magic",14),async({page,loc,tap,btn,close,snap,reload})=>{
    await tap(".mode-btn");await page.getByLabel("Физические кости").check();await tap(btn("Готово"));await tap(battle);
    const input=loc("dialog[open] input").last();
    await input.fill("5");await tap(btn("Подтвердить"));await close();await reload();
    expect((await snap("first")).warrior.surgeChoice).toEqual([5]);
    await tap(".mode-btn");await page.getByLabel("Физические кости").check();await tap(btn("Готово"));
    await tap(btn(/Ввести вторую к8/));await input.fill("5");await tap(btn("Подтвердить"));await close();await reload();
    const both=await snap("second");expect(both.warrior.surgeChoice).toEqual([5,5]);expect(both.history).toHaveLength(2);
    await tap(btn(/^6 · КД/));expect((await snap("result")).warrior.surge).toBe(6);
  });
  await run("barbarian-13-hunt",["barbarian-13"],rune("path-of-the-beast",14,{inventory:[gear("handaxe")]}),async ui=>{
    const {loc,tap,page,btn,close,reload,snap,face}=ui;
    const call="path-of-the-beast-call-the-hunt",fury="path-of-the-beast-infectious-fury";
    await tap(loc("summary").filter({hasText:"Звериная душа"}));await tap(btn(/^Плавание и дыхание/));
    await tap(battle);await tap(btn("Когти"));
    await page.getByLabel(/Зов охоты ·/).check();await page.getByLabel(/Видимые согласные/).fill("Орк, Лев");
    await snap("invitation");await tap("dialog[open] .sheet-footer .primary");await reload();
    const paid=await snap("active");expect(paid.hp.temp).toBe(10);expect(paid.used[call]).toBe(1);expect(paid.warrior.movement).toBe("swim");
    await tap('[data-attack="handaxe"] .game-row-main');await expect(loc(".roll .game-row-main").filter({hasText:"Заразная ярость"})).toHaveCount(0);await tap(".roll .miss");
    await tap('[data-attack="rage:claws"] .game-row-main');await tap(loc(".roll .game-row-main").filter({hasText:"Заразная ярость"}));
    await tap(".roll .hit");const hit=await snap("hit");expect(hit.used[fury]).toBe(1);expect(hit.history[0].note).toContain("МДР против 16");await close();
    await reload();await face(.2,.7);await tap(btn(/^Провал · 2к12/));const d=await snap("psychic");expect(d.history[0].faces).toHaveLength(2);
    expect(d.history[0].damageType).toBe("psychic");expect(d.used[fury]).toBe(1);await close();await rest(ui);
    const short=await snap("rest");expect(short.warrior.movement).toBeUndefined();expect(short.used[fury]).toBe(1);expect(short.used[call]).toBe(1);
  });
  await run("barbarian-14-sea",["barbarian-14"],rune("storm-herald",14),async({page,loc,tap,btn,close,reload,snap})=>{
    await tap(battle);await tap(btn("Море"));await tap("dialog[open] .sheet-footer .primary");
    await expect(loc(".personal-combat")).toContainText("Сопротивление электричеству");
    await snap("aura");await tap(axe);await tap(loc(".roll .game-row-main").filter({hasText:"Неистовство бури"}));
    await tap(".roll .hit");const d=await snap("strength");expect(d.turn.reaction).toBe("Неистовство бури");
    expect(d.history[0].note).toContain("СИЛ против 16");await close();
    await tap(".play-next");await tap(".play-next");await tap(btn(stop));await reload();const after=await snap("outside");
    expect(after.toggles.rage).toBeFalsy();expect(after.warrior.terrain).toBe("sea");
    await expect(loc(".personal-combat")).toContainText("Сопротивление электричеству");
  });

  await run("barbarian-09-counter",["barbarian-09"],rune("berserker",14,{conditions:["charmed","frightened"]}),async({page,loc,btn,tap,close,snap,reload})=>{
    await tap(battle);await tap("dialog[open] .sheet-footer .primary");
    await tap(".vital-hp");await loc("#vital-amount").fill("2");await tap(loc(".vital-entry").getByText("Урон",{exact:true}));
    await snap("hurt");await tap(".play-next");await tap('[data-act="retaliation"] .game-row-main');
    const weapon=loc("dialog .game-row-main").filter({hasText:"Секира"});
    await expect(weapon).not.toHaveRole("button");await snap("distance");await page.getByLabel("Получен урон от существа в 5 фт").check();await tap(weapon);
    const shot=await snap("attack");expect(shot.turn.reaction).toBe("Возмездие берсерка");expect(shot.turn.attacks).toBeFalsy();expect(shot.used.rage).toBe(1);
    await tap(".roll .miss");await reload();await tap(".play-next");await tap(btn(stop));const end=await snap("returned");expect(end.conditions).toContain("charmed");
  });
  for(const keep of [false,true])await run("barbarian-11-"+(keep?"keep":"abandon"),["barbarian-11"],rune("battlerager",14,{
    raceId:"dwarf",subraceId:"mountain-dwarf",base:{str:14,dex:14,con:14,int:10,wis:8,cha:8},hp:{current:118,temp:8,maxOverride:null},
    inventory:[gear("scale-mail"),gear("handaxe")],profiles:{warrior:{spiked:"scale-mail"}}}),async({tap,snap,loc,btn,reload})=>{
    await tap(battle);await tap(risk);await expect(btn(/^Взять .* временных хитов/)).toHaveCount(0);
    await tap('[data-attack="handaxe"] .game-row-main');await tap(".roll .miss");await reload();await snap("offer");
    await expect(loc(".personal-combat")).toContainText("Возмездие шипами");
    await tap(btn(keep ? /^Оставить прежние/ : /^Взять 3 временных/));const chosen=await snap("taken");
    expect(chosen.hp.temp).toBe(keep?8:3);expect(chosen.turn.reaction).toBeFalsy();
    await tap(".play-next");await tap(".play-next");await tap(btn(stop));await reload();const expired=await snap("expired");
    expect(expired.hp.temp).toBe(keep?8:0);
  });
  await run("barbarian-13-tail",["barbarian-13"],rune("path-of-the-beast"),async({tap,snap,loc,page,btn,reload,close})=>{
    await tap(battle);await tap(btn("Хвост"));await tap("dialog[open] .sheet-footer .primary");
    await tap('[data-attack="rage:tail"] .game-row-main');await tap(".roll .miss");await tap(".play-next");
    await tap(btn(/^Хвост · отражение/));await expect(btn("Прибавить 1к8 к КД")).toBeDisabled();await snap("before");
    await page.getByLabel("Видимый враг в 10 фт попал по мне").check();await tap(btn("Прибавить 1к8 к КД"));
    const result=await snap("protected");expect(result.turn.reaction).toBe("Хвост · отражение");expect(result.history[0].verdict).toContain("КД 15 → 20");
    await close();await reload();await expect(loc(".vital-ac")).toContainText("КД 15");await snap("after");
  });

  await run("barbarian-18-instant",["barbarian-18"],rune("zealot",14,{...rage,hp:hp(3)}),async ui=>{
    const {tap,btn,snap,reload,loc}=ui;
    await typeDamage(ui,{"огонь":250},250);
    await expect(btn(/Непреклонная ярость · ТЕЛ/)).toHaveCount(0);await reload();
    const end=await snap("instant");expect(end.toggles.rage).toBeFalsy();expect(end.hp.current).toBe(0);expect(end.death.fail).toBe(3);
    await expect(loc(".vital-death")).toContainText("Погиб");
  });
  await run("barbarian-14-level",["barbarian-14"],rune("storm-herald",5),async ui=>{
    const {tap,btn,snap,reload,loc}=ui;
    await tap(battle);await tap(btn("Море"));await tap("dialog[open] .sheet-footer .primary");
    await rest(ui);await tap(battle);await expect(btn("Пустыня")).toHaveCount(0);expect((await snap("fixed")).warrior.terrain).toBe("sea");
    await rest(ui);await tap(btn("Меню"));await tap(btn(/Повысить уровень/));await tap(btn("Далее"));
    if(await btn("Далее").count())await tap(btn("Далее"));await tap(btn("Повысить уровень"));await reload();
    const before=await snap("inherited");expect(before.classes[0].level).toBe(6);expect(before.warrior.terrain).toBe("sea");
    await tap(battle);await tap(btn("Пустыня"));await tap("dialog[open] .sheet-footer .primary");await reload();
    const after=await snap("desert");expect(after.warrior.terrain).toBe("desert");expect(after.warrior.terrainLevel).toBe(6);
    await expect(loc(".personal-combat")).toContainText("Сопротивление огню");
  });

  const bolt="path-of-wild-magic-bolstering-magic",aware="path-of-wild-magic-magic-awareness";
  const wild='[data-act="'+bolt+'"] .game-row-main';
  await run("barbarian-12-bolster",["barbarian-12"],rune("path-of-wild-magic",6),async ui=>{
    const {tap,btn,page,snap,reload,face,close,loc}=ui;
    async function choose(){await tap(wild);await page.getByLabel("Получатель",{exact:true}).fill("Мира");await tap(btn("Вернуть ячейку"));}
    await choose();await face(.5);await tap(btn("Бросить к3 для ячейки"));
    const d=await snap("die");expect(d.history[0].total).toBe(2);expect(d.warrior.restoredOthers).toEqual(["Мира"]);
    expect(d.used[bolt]).toBe(1);expect(d.used[aware]||0).toBe(0);await close();await rest(ui,true);await choose();
    await expect(btn("Бросить к3 для ячейки")).toBeDisabled();const saved=await snap("recipient");expect(saved.used[bolt]||0).toBe(0);
    await tap(loc("dialog[open] summary").filter({hasText:"Получили восстановление"}));await tap(btn(/^Мира · завершён/));
    await expect(btn("Бросить к3 для ячейки")).toBeEnabled();await close();
    await tap(wild);await tap(btn("Дать прибавку на 10 минут"));await tap(".play-next");await tap(".play-next");
    await reload();await tap(axe);const d20=await snap("attack");await face(.81);await tap(btn(/^Поддерживающая магия ·/));const increased=await snap("added");
    expect(increased.history[0].total).toBe(d20.history[0].total+3);expect(increased.used[bolt]).toBe(1);expect(increased.used[aware]||0).toBe(0);
    await tap(".roll .miss");await rest(ui);const after=await snap("short");expect(after.used[bolt]).toBe(1);
    expect(after.effects.features?.some(f=>f.id===bolt)||false).toBe(false);
  });
  await run("barbarian-12-slots",["barbarian-12"],rune("path-of-wild-magic",6,{classes:[
    ...rune("path-of-wild-magic",6).classes,{classId:"wizard",level:3,subclassId:"evocation",hpRolls:[]}
  ],base:{...rune().base,int:13},slotsUsed:[1,2,0,0,0,0,0,0,0]}),async ui=>{
    const {tap,btn,snap,reload,face,close}=ui;
    await tap(wild);await tap(btn("Вернуть ячейку"));await face(.44);await tap(btn("Бросить к3 для ячейки"));await close();
    await reload();const before=await snap("choice");expect(before.warrior.restoreLimit).toBe(2);expect(before.slotsUsed[1]).toBe(2);
    await tap(btn("Восстановить · Обычная II"));await reload();
    const after=await snap("restored");expect(after.warrior.restoreLimit).toBeUndefined();expect(after.slotsUsed.slice(0,2)).toEqual([1,1]);
    await rest(ui);await tap(wild);await tap(btn("Вернуть ячейку"));await expect(btn("Бросить к3 для ячейки")).toBeDisabled();
    expect((await snap("short")).used[bolt]).toBe(1);
  });
  for(const pact of [true,false]){
    await run("barbarian-12-"+(pact?"pact":"ordinary"),["barbarian-12"],rune("path-of-wild-magic",6,{
      classes:[...rune("path-of-wild-magic",6).classes,{classId:"warlock",level:3,subclassId:"fiend",hpRolls:[]},
        {classId:"sorcerer",level:3,subclassId:"draconic",hpRolls:[]}],
      base:{...rune().base,cha:13},slotsUsed:[0,2,0,0,0,0,0,0,0],pactUsed:2,
      resourceEffects:{createdSlots:[0,1,0,0,0,0,0,0,0]},
    }),async({tap,btn,snap,reload,face,close})=>{
      await tap(wild);await tap(btn("Вернуть ячейку"));await face(.44);await tap(btn("Бросить к3 для ячейки"));await close();
      await reload();const before=await snap("choice");
      expect(before.warrior.restoreLimit).toBe(2);expect(before.used[bolt]).toBe(1);
      await expect(btn(/^Восстановить · /)).toHaveCount(2);
      await expect(btn("Восстановить · Создана II")).toHaveCount(0);
      await tap(btn(pact?"Восстановить · Договор II":"Восстановить · Обычная II"));await reload();
      await tap(btn("Магия"));const after=await snap("restored");
      expect(after.createdSlots[1]).toBe(1);expect(after.warrior.restoreLimit).toBeUndefined();
      expect(after.slotsUsed[1]).toBe(pact?2:1);expect(after.pactUsed).toBe(pact?1:2);
      expect(after.used[bolt]).toBe(1);expect(after.history).toEqual(before.history);
    });
  }
}
