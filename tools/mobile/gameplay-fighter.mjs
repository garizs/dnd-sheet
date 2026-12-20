// Phone integration checks. Invoke via tools/mobile/gameplay.mjs fighter-01 ...
import { expect } from "@playwright/test";
import { leo } from "./profiles.mjs";
import { gear } from "./gameplay-barbarian.mjs";
const names={"battle-master":"Рада",champion:"Марк","eldritch-knight":"Илис","purple-dragon-knight":"Сира",
  "psi-warrior":"Лейла","rune-knight":"Скальд",cavalier:"Миро","arcane-archer":"Лина",samurai:"Акира"};
const choices={
  "battle-master-maneuvers":["maneuver-precision-attack","maneuver-trip-attack","maneuver-riposte"],
  "arcane-archer-arcane-shot":["arcane-shot-bursting-arrow","arcane-shot-beguiling-arrow"],
  "rune-knight-rune-carver":["rune-fire","rune-stone"],
};
export const rada=(subclassId="battle-master",level=5,extra={})=>({
  ...leo,id:"test-"+subclassId,name:names[subclassId],classes:[{classId:"fighter",subclassId,level,hpRolls:[]}],
  base:{str:15,dex:11,con:13,int:13,wis:9,cha:7},skills:["athletics","survival"],
  asi:level>=4?{"fighter:4":{kind:"asi",abilities:{str:2}}}:{},used:{},
  choices:{"fighter-fighting-style":["fighter-fighting-style-dueling"],
    ...Object.fromEntries(Object.entries(choices).filter(([id])=>id.startsWith(subclassId)))},
  hp:{current:level*8+4,temp:0,maxOverride:null},inventory:[gear("longsword"),gear("shield"),gear("chain-mail")],...extra,
});
const id=n=>"fighter-"+String(n).padStart(2,"0");
const report=(run,n,hero,procedure,...ids)=>run(id(n),[id(n),...ids],hero,procedure);
const sword = '[data-attack="longsword"] .game-row-main';
const surge = '[data-act^="action-surge-"] .game-row-main';
const wind = '[data-act="second-wind"] .game-row-main';
const trip = ".roll .roll-rider .game-row-main";
const precision = /Точная атака.*к попаданию/;
const confirm = "dialog[open] .sheet-footer button.primary";
const next = ".play-next";
const rest=async({tap,btn,reload,snap},long=false)=>{
  await tap(btn("Отдых"));if(long)await tap(btn("Продолжительный"));
  await snap(long?"long-preview":"short-preview");await tap(".rest-modal .sheet-footer button.primary");await reload();
};
export async function fighterChecks(run) {
  for(const w of [430,320]){
    await run("fighter-01"+(w===320?"-small":""),["fighter-01"],rada(undefined,5,{hp:{current:31,temp:0,maxOverride:null}}),
      async({tap,loc,face,snap,reload,hold,close,state})=>{
        await snap("before");
        await expect(loc(sword)).toContainText(/1к8\s*\+\s*6/);
        await expect(loc(".vital-ac")).toContainText("КД 18");
        if(w===430){
          const last=await loc('[data-act="base:opportunity-attack"]').boundingBox();
          expect(last.y+last.height).toBeLessThanOrEqual((await loc(".bottomnav").boundingBox()).y);
        }
        await face(.48);await tap(sword);const first=await snap("roll");
        expect(first.history[0].total).toBe(17);expect(first.history[0].faces[0].v).toBe(10);
        await hold(loc(trip));await snap("rule");await close();
        expect((await state()).history).toEqual(first.history);
        await tap(".roll .miss");await reload();
        const done=await snap("miss");expect(done.history).toHaveLength(1);
        expect(done.turn.attacks).toBe(1);expect(done.used["superiority-dice"]||0).toBe(0);
      },w,w===430?932:670);
  }
  await report(run,2,rada(),async({tap,snap,reload,loc})=>{
    await tap(sword);await tap(".roll .miss");await tap(surge);await snap("confirm");await tap(confirm);
    const active=await snap("extra");expect(active.turn.extraActions).toBe(1);expect(active.turn.attacks).toBe(1);
    for(const n of [2,3,4]){
      await tap(sword);const d=await snap("attempt-"+n);
      expect(d.history[0].note).toContain((n>2?"Всплеск · ":"")+"Атака "+(n===3?1:2)+" из 2");
      await tap(".roll .miss");
    }
    await reload();await tap(sword);const end=await snap("refused");
    expect(end.history).toHaveLength(4);expect(end.used["action-surge"]).toBe(1);
    expect(end.turn.bonus).toBeFalsy();await expect(loc(".play-left")).toContainText("0 из 2");
  });
  await report(run,3,rada("champion",17,{turn:{bonus:"Уже использовано"}}),async({tap,snap,reload,loc,close})=>{
    await tap(surge);await tap(confirm);const first=await snap("charged");expect(first.used["action-surge"]).toBe(1);
    await expect(loc(surge)).toContainText("Уже использован в этот ход");await tap(surge);
    expect((await snap("blocked")).used["action-surge"]).toBe(1);await close();await tap(next);await tap(next);
    await reload();const after=await snap("next");expect(after.turn?.bonus).toBeFalsy();
    await tap(surge);await tap(confirm);expect((await snap("second")).used["action-surge"]).toBe(2);
  },"RES-10");
  for(const hp of [31,41])await run("fighter-04"+(hp===41?"-cap":""),["fighter-04"],
    rada(undefined,5,{hp:{current:hp,temp:0,maxOverride:null}}),async({tap,face,snap,reload,close})=>{
      await tap(wind);await snap("preview");await close();
      expect((await snap("cancel")).used["second-wind"]||0).toBe(0);
      await face(.55);await tap(wind);await tap(confirm);const after=await snap("rolled");
      expect(after.history[0].total).toBe(11);expect(after.turn.bonus).toBeTruthy();
      await reload();const end=await snap("after");expect(end.hp.current).toBe(Math.min(44,hp+11));expect(end.used["second-wind"]).toBe(1);
    });
  await report(run,5,rada(undefined,9,{used:{"action-surge":1,"second-wind":1,"superiority-dice":4}}),async ui=>{
    const {tap,face,snap,btn,loc,reload}=ui;
    await tap(btn("Лист"));await face(.42,.33);await tap(loc(".main-check").filter({hasText:"Мудрость"}).first());
    expect((await snap("failed")).history[0].total).toBe(9);await tap(btn(/^Упорный/));await tap(btn("Перебросить"));
    const d=await snap("replace");expect(d.history[0].total).toBe(7);expect(d.used.indomitable).toBe(1);
    await reload();await rest(ui);const after=await snap("short");expect(after.used.indomitable).toBe(1);
    for(const k of ["action-surge","second-wind","superiority-dice"])expect(after.used[k]||0).toBe(0);
    await rest(ui,true);expect((await snap("long")).used.indomitable||0).toBe(0);
  });
  await report(run,6,rada(),async({tap,snap,loc,page,reload,close})=>{
    await tap(next);await tap('[data-act="maneuver-riposte"] .game-row-main');
    const melee=loc("dialog .game-row-main").filter({hasText:"Длинный меч"});
    await expect(melee).not.toHaveRole("button");await snap("ranged");
    await page.getByLabel("Враг промахнулся рукопашной атакой").check();await tap(melee);
    const roll=await snap("counter");expect(roll.turn.reaction).toBe("Ответный удар");
    await tap(loc("dialog.roll .roll-info").first());
    await expect(loc("dialog[open]").last()).toContainText("Длинный меч");
    await snap("weapon");await close();
    await expect(loc(".roll .total")).toHaveText(String(roll.history[0].total));
    await tap(".roll .miss");await reload();const after=await snap("paid");
    expect(after.used["superiority-dice"]).toBe(1);expect(after.turn.attacks).toBeFalsy();
    await expect(loc('[data-act="base:opportunity-attack"]')).toContainText(/потрачена/);
  });
  for(const [level,face,crit] of [[3,.91,true],[3,.67,false],[15,.87,true]]){
    await run("fighter-09-"+level+"-"+Number(crit),["fighter-09"],rada("champion",level),async ui=>{
      await ui.face(face);await ui.tap(sword);const d=await ui.snap("d20");expect(d.history[0].crit).toBe(crit);
      await ui.tap(".roll .hit");expect((await ui.snap("damage")).history[0].faces).toHaveLength(crit?2:1);
      await ui.reload();expect((await ui.snap("after")).turn.attacks).toBe(1);
    });
  }
  await report(run,10,rada(),async({tap,snap,face,loc,btn,reload})=>{
    await face(.23,.42,.55,.61,.28);await tap(sword);
    expect((await snap("before")).history[0].total).toBe(12);
    await tap(btn(precision));const aim=await snap("precision");
    expect(aim.history[0].total).toBe(16);expect(aim.used["superiority-dice"]).toBe(1);
    await expect(loc(trip)).toContainText("Уже применена");
    await tap(".roll .miss");await tap(sword);await tap(trip);await snap("trip");
    await tap(".roll .hit");const after=await snap("damage");
    expect(after.history[0].note).toContain("СИЛ против 15");expect(after.history[0].groups).toHaveLength(2);
    await reload();expect((await snap("paid")).used["superiority-dice"]).toBe(2);
  });
  await report(run,7,rada(),async({tap,btn,snap,loc,reload,close})=>{
    await snap("before");
    for(const save of [false,true]){
      await tap(btn("Меню"));await tap(btn(/Повысить уровень/));await tap(btn("Далее"));
      await tap(btn("СИЛ"));await tap(btn(/^СИЛ\s*\+1/));await tap(btn("Далее"));await snap(save?"preview":"draft");
      await expect(loc(".growth-numbers").filter({hasText:"Сл приёмов"}).first()).toContainText("15 → 16");
      if(save)await tap(btn("Повысить уровень"));else await close();
      await reload();const after=await snap(save?"after":"cancel");
      expect(after.classes[0].level).toBe(save?6:5);
      await expect(loc(sword)).toContainText(save?"+8":"+7");
      await expect(loc("summary").filter({hasText:"Варианты атаки"})).toContainText(save?"16":"15");
      await expect(loc(".play-left")).toContainText("2 из 2");
    }
  });
  const knight=level=>rada("eldritch-knight",level,{
    base:{str:15,dex:11,con:13,int:15,wis:9,cha:7},slotsUsed:[2,0,0,0,0,0,0,0,0],
    spells:["fire-bolt","mage-hand","magic-missile","shield","burning-hands","thunderwave","shatter",...(level>=8?["misty-step"]:[])].map(id=>({classId:"fighter",id,prepared:true})),
  });
  const spell=id=>'.game-row-main:has([data-art="spell:'+id+'"])';
  for(const mist of [false,true])await run("fighter-08"+(mist?"-step":""),["fighter-08"],knight(8),async({tap,btn,snap,loc,close,reload})=>{
    await snap("before");if(mist){await tap(spell("misty-step"));await tap(confirm);}
    for(const i of [1,2]){
      await tap(spell("magic-missile"));
      if(mist){await snap("blocked-"+i);await expect(loc("dialog[open]")).toContainText(/заговор/i);await close();}
      else{await tap(btn("Наложить и бросить 1к4 + 1"));const r=await snap("darts-"+i);expect(r.slotsUsed[0]).toBe(i+2);await close();}
      if(i===1){await tap(surge);await tap(confirm);await snap("surge");}
    }
    if(mist){await tap(spell("fire-bolt"));await tap(confirm);await tap(".roll .miss");}
    await reload();const end=await snap("next");
    expect(end.slotsUsed[0]).toBe(mist?2:4);expect(end.slotsUsed[1]).toBe(mist?1:0);expect(end.used["action-surge"]).toBe(1);
  });
  await report(run,11,knight(7),async({tap,btn,snap,reload,loc})=>{
    await snap("before");await tap(spell("fire-bolt"));await tap(confirm);await tap(".roll .miss");
    await snap("trigger");await tap(btn(/^Боевая магия · Длинный меч/));
    const r=await snap("attack");expect(r.turn.bonus).toBe("Боевая магия");expect(r.turn.attacks).toBeFalsy();
    await tap(".roll .miss");await reload();const a=await snap("paid");
    expect(a.slotsUsed[0]).toBe(2);await expect(loc("#combat-attacks button.game-row-main").filter({hasText:"Боевая магия"})).toHaveCount(0);
  });
  await report(run,12,rada("purple-dragon-knight",10),async({tap,page,btn,snap,reload,loc})=>{
    await tap(surge);await page.getByLabel("Вдохновляющий всплеск").check();await page.getByLabel("Союзник",{exact:true}).fill("Ивар");
    await page.getByLabel("В 30 фт, видит и слышит вас").check();await expect(btn("Получить +1 действие")).toBeDisabled();await snap("no-ally-reaction");
    await page.getByLabel("Свободна реакция союзника").check(); await tap(confirm);
    const r=await snap("granted");expect(r.turn.reaction).toBeFalsy();expect(r.turn.extraActions).toBe(1);expect(r.used["action-surge"]).toBe(1);
    await reload();await expect(loc(".play-state").first()).toContainText("Ивар");await snap("after");
  });
  const psi="psi-warrior-psionic-dice",soul="soulknife-psionic-dice";
  const field='[data-variant="psi-warrior-psionic-power#0"]';
  const recover='[data-variant="psi-warrior-psionic-power#3"] .game-row-main';
  await report(run,13,rada("psi-warrior"),async ui=>{
    const {tap,btn,snap,reload,page,loc,close}=ui;
    await tap(field+" .game-row-info");await snap("rule");await close();await tap(field+" .game-row-main");
    await page.getByLabel("Входящий урон").fill("9");await page.getByLabel("Грань к8").fill("4");
    expect((await snap("before")).used[psi]||0).toBe(0);await tap(btn("Подтвердить снижение"));
    const r=await snap("shield");expect(r.used[psi]).toBe(1);expect(r.turn.reaction).toBeTruthy();
    await tap(btn("К хитам · −3"));await tap(loc(".vital-entry").getByText("Урон",{exact:true}));await reload();
    expect((await snap("after")).hp.current).toBe(41);await rest(ui);
    expect((await snap("short")).used[psi]).toBe(1);
    await tap(recover);expect((await snap("restored")).used[psi]||0).toBe(0);
  });
  await report(run,14,rada("rune-knight"),async({tap,btn,snap,loc,close,reload})=>{
    await tap(btn("Вещи"));await tap('[data-gear-uid="shield"] .game-row-main');
    await tap(loc("dialog[open] .game-row-main").filter({hasText:"Огненная руна"}));await snap("fire");
    await close();await tap(btn("Бой"));await tap(sword);await snap("available");
    await tap(loc(trip).filter({hasText:"Огненная руна"}));await tap(".roll .hit");
    const r=await snap("flame");expect(r.history[0].groups[1].type).toBe("fire");expect(r.history[0].groups[1].count).toBe(2);
    expect(r.history[0].note).toContain("13");await reload();
    await tap(sword);const next=await snap("spent");expect(next.used["act:rune-fire#1"]).toBe(1);
  });
  await report(run,15,rada("cavalier"),async({tap,btn,snap,loc,page,close,reload,face})=>{
    await tap(sword);await tap(loc(trip).filter({hasText:"Непоколебимая метка"}));
    await page.getByLabel("Цель",{exact:true}).fill("Бандит");await tap(".roll .hit");await close();
    const marked=await snap("marked");expect(marked.used["cavalier-unwavering-mark"]||0).toBe(0);
    await tap(next);await page.getByLabel("Цель ранила другое существо").check();await tap(next);await reload();
    await snap("reprisal");await face(.17,.62,.45);await tap(btn(/^Особая атака по метке/));
    const r=await snap("strike");expect(r.history[0].faces).toHaveLength(2);expect(r.used["cavalier-unwavering-mark"]).toBe(1);
    await tap(".roll .hit");expect((await snap("damage")).history[0].groups.at(-1).flat).toBe(2);
  });
  await report(run,16,rada("arcane-archer",5,{inventory:[gear("longbow"),gear("arrow",{qty:10,equipped:false})]}),async ui=>{
    const {tap,snap,loc,close,reload}=ui;
    const bow='[data-attack="longbow"] .game-row-main';
    const blast=loc(trip).filter({hasText:"Взрывная стрела"});
    const qty=s=>s.inventory.find(x=>x.baseId==="arrow").qty;
    const used=s=>s.used["arcane-archer-arcane-shot"];
    await snap("before");await tap(bow);await tap(blast);await snap("chosen");await tap(".roll .hit");
    const hit=await snap("blast");expect(used(hit)).toBe(1);expect(qty(hit)).toBe(9);
    expect(hit.history[0].groups[1].type).toBe("force");expect(hit.history[0].groups[1].count).toBe(2);
    await close();await tap(bow);await expect(blast).toContainText("Уже в этот ход");await snap("blocked");
    await tap(".roll .hit");await close();await reload();const two=await snap("two");expect(qty(two)).toBe(8);expect(used(two)).toBe(1);
    await tap(next);await tap(next);
    const options=loc("details").filter({hasText:"Варианты · Выстрелы"});
    await tap(options.locator("summary"));
    await expect(options).toContainText("1/2");
    await expect(options).toContainText("При попадании из лука");
    await expect(options).not.toContainText("Уже в этот ход");
    await snap("next");await rest(ui);
    const after=await snap("short");expect(qty(after)).toBe(8);expect(used(after)||0).toBe(0);
  },"RES-17");
  for(const temp of [0,7])await run("fighter-17"+(temp?"-keep":""),["fighter-17"],rada("samurai",5,{hp:{current:44,temp,maxOverride:null}}),
    async({tap,btn,snap,reload,face})=>{
      await tap('[data-act="samurai-fighting-spirit"] .game-row-main');await snap("choice");
      if(temp)await tap(btn("Оставить 7"));await tap(confirm);
      const r=await snap("spirit");expect(r.hp.temp).toBe(temp||5);expect(r.used["samurai-fighting-spirit"]).toBe(1);
      await face(.23,.69);await tap(sword);expect((await snap("attack")).history[0].faces).toHaveLength(2);
      await tap(".roll .miss");await tap(next);await reload();const end=await snap("after");expect(end.hp.temp).toBe(temp||5);expect(end.warrior?.spirit).toBeFalsy();
    });
  await report(run,18,rada("psi-warrior",5,{classes:[...rada("psi-warrior").classes,{classId:"rogue",subclassId:"soulknife",level:3,hpRolls:[]}],
    base:{str:15,dex:13,con:13,int:13,wis:9,cha:7}}),async ui=>{
    const {tap,snap,loc,btn,close,reload}=ui;
    await tap(sword);await tap(".roll .hit");await snap("choice");
    await tap(btn(/^Описание. Псионический удар/));await snap("rule");await close();
    await tap(btn(/^Псионический удар/));await tap(btn(/Цель в 30 фт/));const hit=await snap("strike");
    expect(hit.used[psi]).toBe(1);expect(hit.used[soul]||0).toBe(0);expect(hit.history[0].faces[0].d).toBe(8);
    await close();await tap(next);await tap('[data-act="base:opportunity-attack"] .game-row-main');
    await tap(loc("dialog[open] button.game-row-main").filter({hasText:"Длинный меч"}));await tap(".roll .hit");
    await expect(btn(/^Псионический удар/)).toHaveCount(0);await snap("outside");await reload();
    await rest(ui);expect((await snap("short")).used[psi]).toBe(1);await tap(recover);
    const restored=await snap("one-back");expect(restored.used[psi]||0).toBe(0);expect(restored.used[soul]||0).toBe(0);
  });
  const jump="psi-warrior-telekinetic-adept",wall="psi-warrior-bulwark-of-force";
  await report(run,19,rada("psi-warrior",18,{used:{[psi]:12,["act:"+jump]:1,["act:"+wall]:1}}),async ui=>{
    const {tap,snap,loc,reload}=ui;
    await snap("before");await rest(ui);const short=await snap("short");
    expect(short.used[psi]).toBe(12);expect(short.used["act:"+jump]||0).toBe(0);expect(short.used["act:"+wall]).toBe(1);
    await rest(ui,true);const long=await snap("long");expect(long.used[psi]||0).toBe(0);expect(long.used["act:"+wall]||0).toBe(0);
    let spent=0;
    for(const key of [jump,wall]){
      const action=loc('[data-act="'+key+'"] .game-row-main').first();
      await tap(action);await tap(confirm);expect((await snap(key+"-first")).used["act:"+key]).toBe(1);await tap(next);await tap(next);
      await tap(action);await snap(key+"-second");await tap(confirm);
      await reload();expect((await snap(key+"-paid")).used[psi]).toBe(++spent);
      await tap(next);await tap(next);
    }
  });
  await report(run,20,rada("cavalier",18),async({tap,snap,loc,page,close,reload,btn})=>{
    const special='[data-act="cavalier-vigilant-defender"] .game-row-main';
    await snap("own");await tap(next);await tap('[data-act="cavalier-warding-maneuver"] .game-row-main');
    await page.getByLabel(/Попали по мне/).check();await tap(btn("Защитить"));await close();
    await tap(special);await snap("enemy-a");await expect(loc("dialog[open]")).toContainText("уже потрачена обычная реакция");
    await tap(btn(/Следующее существо/));await page.getByLabel(/Видимый враг/).check();
    await tap(loc("dialog[open] button.game-row-main").filter({hasText:"Длинный меч"}));await snap("enemy-b");
    await tap(".roll .miss");await reload();const after=await snap("paid");
    expect(after.turn.reaction).toBeTruthy();expect(after.warrior.special).toBe(true);
    await tap(special);await expect(loc("dialog[open]")).toContainText("Особая реакция уже потрачена");await snap("denied");
  });

  await run("fighter-02-dash",["fighter-02"],rada(),async({tap,btn,snap,reload,loc})=>{
    for(const i of [1,2]){await tap(sword);await tap(".roll .miss");}
    await tap(surge);await tap(confirm);await snap("surge");
    await tap(loc("summary").filter({hasText:"Базовые действия"}));
    await tap('[data-act="base:dash"] .game-row-main');
    if(await loc(confirm).count())await tap(confirm);
    await reload();const result=await snap("spent");expect(result.turn.action).toContain("Рывок");
    expect(result.turn.extraActions).toBeFalsy();await tap(sword);expect((await snap("denied")).history).toHaveLength(2);
  });
  await run("fighter-05-success",["fighter-05"],rada(undefined,9,{concentration:"bless"}),async({tap,loc,btn,snap,face,close,reload})=>{
    await tap(".vital-hp");await loc("#vital-amount").fill("1");await snap("before");await face(.81);
    await tap(loc(".vital-entry").getByText("Урон",{exact:true}));
    const x=await snap("saved");expect(x.history[0].verdict).toContain("Успех");await expect(btn(/^Упорный/)).toHaveCount(0);
    await close();await reload();const after=await snap("after");expect(after.used.indomitable||0).toBe(0);expect(after.concentration).toBe("bless");
  });
  await run("fighter-15-safe",["fighter-15"],rada("cavalier"),async({tap,snap,loc,page,btn,close,reload})=>{
    await tap(sword);await tap(loc(trip).filter({hasText:"Непоколебимая метка"}));
    await page.getByLabel("Цель",{exact:true}).fill("Орк");await tap(".roll .hit");await close();
    await tap(next);await snap("safe");await tap(next);await reload();
    const x=await snap("next");expect(x.warrior?.reprisal).toBeFalsy();expect(x.used["cavalier-unwavering-mark"]||0).toBe(0);
    await expect(btn(/^Особая атака по метке/)).toHaveCount(0);
  });
  await run("fighter-16-crossbow",["fighter-16"],rada("arcane-archer",5,{inventory:[gear("crossbow-light"),gear("crossbow-bolt",{qty:10,equipped:false})]}),
    async({tap,loc,snap,reload})=>{
      await snap("before");await tap('[data-attack="crossbow-light"] .game-row-main');
      await expect(loc(trip).filter({hasText:/Взрывная стрела|Обманная стрела/})).toHaveCount(0);
      await snap("bolt");await tap(".roll .hit");await reload();const after=await snap("after");
      expect(after.used["arcane-archer-arcane-shot"]||0).toBe(0);expect(after.inventory[1].qty).toBe(9);
    });
  await run("fighter-16-surge",["fighter-16"],rada("arcane-archer",5,{inventory:[gear("shortbow"),gear("arrow",{qty:10,equipped:false})]}),
    async({tap,loc,snap,close,reload})=>{
      const weapon='[data-attack="shortbow"] .game-row-main';
      await tap(weapon);await tap(loc(trip).filter({hasText:"Взрывная стрела"}));await tap(".roll .hit");await close();
      await tap(weapon);await tap(".roll .miss");await tap(surge);await tap(confirm);await snap("surge");
      await tap(weapon);await expect(loc(trip).filter({hasText:"Обманная стрела"})).toContainText("Уже в этот ход");
      await snap("blocked");await tap(".roll .hit");await reload();const x=await snap("after");expect(x.inventory[1].qty).toBe(7);
      expect(x.used["arcane-archer-arcane-shot"]).toBe(1);
    });
  await run("fighter-17-replace",["fighter-17"],rada("samurai",5,{hp:{current:44,temp:7,maxOverride:null}}),async({tap,btn,snap,reload})=>{
    await tap('[data-act="samurai-fighting-spirit"] .game-row-main');await tap(btn("Взять 5"));await snap("choice");await tap(confirm);
    await reload();const x=await snap("replaced");expect(x.hp.temp).toBe(5);expect(x.used["samurai-fighting-spirit"]).toBe(1);
  });
}
