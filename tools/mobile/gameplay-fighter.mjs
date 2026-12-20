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
    rada(undefined,5,{hp:{current:hp,temp:0,maxOverride:null}}),async({tap,face,snap,reload,close,loc})=>{
      await expect(loc(wind).locator('[data-effect="heal"]')).toHaveAttribute("data-formula","1к10 + 5");
      await expect(loc(wind).locator('[data-resource="second-wind"]').first()).toContainText("1/1");
      await tap(wind);await snap("preview");
      const sheet=loc('dialog[open][data-mechanic="card"][data-kind="ability"][data-mode="apply"]');
      await expect(sheet.locator('[data-effect="heal"]')).toHaveAttribute("data-formula","1к10 + 5");
      await expect(sheet.locator('button[data-mechanic="apply"]')).toBeEnabled();await close();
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
    await expect(loc(trip).locator('[data-fact="save"]')).toContainText("15");
    await expect(loc(trip).locator('[data-damage-type="slashing"]')).toHaveAttribute("data-formula","1к8");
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
      await tap(btn("Лист"));const stat=loc(".main-abilities .main-stat").filter({hasText:"СИЛ"});
      await expect(stat).toContainText(save?"20":"18");await expect(stat).toContainText(save?"+5":"+4");
      await snap(save?"saved-sheet":"cancelled-sheet");await tap(btn("Бой"));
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
    await reload();
    await expect(loc('[data-kind="effect"]').filter({hasText:"Вдохновляющий всплеск"})).toContainText("Ивар");
    await snap("after");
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
    expect(r.history[0].note).toContain("13");
    await tap(btn("Успех"));await expect(loc("dialog.roll")).toContainText("Оков нет. Урон огнём остаётся.");
    const safe=await snap("free");expect(safe.warrior.restrained).toBe(false);expect(safe.history[0].total).toBe(r.history[0].total);
    await reload();
    await tap(sword);const next=await snap("spent");expect(next.used["act:rune-fire#1"]).toBe(1);
  });
  await report(run,15,rada("cavalier"),async({tap,btn,snap,loc,page,close,reload,face,resume})=>{
    await tap(sword);await tap(loc(trip).filter({hasText:"Непоколебимая метка"}));
    await page.getByLabel("Цель",{exact:true}).fill("Бандит");await resume();
    await expect(page.getByLabel("Цель",{exact:true})).toHaveValue("Бандит");
    await tap(".roll .hit");await close();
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
      const picture=await action.locator(".game-art img").first().getAttribute("src");
      await expect(action.locator('[data-price="free"]')).toHaveCount(1);
      await tap(action);
      await expect(loc("dialog[open] .sheet-title img").first()).toHaveAttribute("src",picture);
      await expect(loc('dialog[open] [data-price="free"]')).toHaveCount(1);
      await snap(key+"-price");await tap(confirm);expect((await snap(key+"-first")).used["act:"+key]).toBe(1);await tap(next);await tap(next);
      await expect(action.locator('[data-resource="'+psi+'"]')).toHaveCount(1);
      await tap(action);
      await expect(loc("dialog[open] .sheet-title img").first()).toHaveAttribute("src",picture);
      await expect(loc('dialog[open] [data-resource="'+psi+'"]')).toHaveCount(1);
      await snap(key+"-second");await tap(confirm);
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

  await run("fighter-12-bulwark",["fighter-12"],rada("purple-dragon-knight",18),async({tap,snap,page,loc,reload,btn,close})=>{
    await tap(surge);await page.getByLabel("Вдохновляющий всплеск").check();
    const targets=page.getByLabel("До двух союзников");
    await targets.fill("Ивар, Орк, Сира");await page.getByLabel(/В 30 фт, видит/).check();await page.getByLabel(/Свободна реакция/).check();
    await expect(btn("Получить +1 действие")).toBeDisabled();await snap("limit");await targets.fill("Ивар, Орк");await tap(confirm);
    const hero=await snap("two");expect(hero.warrior.allies).toContain("Ивар");expect(hero.warrior.allies).toContain("Орк");expect(hero.turn.reaction).toBeFalsy();
    await tap(wind);
    const allies=page.getByLabel(/До трёх союзников/);await allies.fill("Сира");await expect(loc(confirm)).toBeDisabled();
    await allies.fill("Ивар, Орк, Мира");await tap(confirm);
    const healing=await snap("heal");expect(healing.history[0].note).toContain("Ивар, Орк, Мира · каждому +18");
    await close();await tap(btn("Лист"));await tap(loc(".main-check").filter({hasText:"Сила"}).first());
    await expect(btn(/^Упорный/)).not.toContainText("Оплот");await close();
    await tap(loc(".main-check").filter({hasText:"Мудрость"}).first());await expect(btn(/^Упорный/)).toContainText("Оплот");
    await tap(btn(/^Упорный/));await snap("wisdom");await tap(btn("Перебросить"));await reload();
    const done=await snap("end");expect(done.used.indomitable).toBe(1);expect(done.turn.reaction).toBeFalsy();
  });
  await run("fighter-19-mind",["fighter-19"],rada("psi-warrior",10,{conditions:["charmed","frightened","poisoned"]}),async({tap,snap,btn,loc,reload})=>{
    await tap(next);await expect(btn(/^Защищённый разум/)).toHaveCount(0);await tap(next);await reload();
    await snap("opening");await tap(btn(/^Защищённый разум/));await reload();
    const done=await snap("clean");expect(done.conditions).toEqual(["poisoned"]);expect(done.used[psi]).toBe(1);
    expect(done.turn.action).toBeFalsy();expect(done.turn.bonus).toBeFalsy();expect(done.turn.reaction).toBeFalsy();
    await expect(btn(/^Защищённый разум/)).toHaveCount(0);
  });

  const rapid='[data-rapid="exchange"]',strike=rapid+" .game-row-main",extra='[data-rapid="extra"] .game-row-main';
  const spirit='[data-act="samurai-fighting-spirit"] .game-row-main';
  const trade=async({tap,page})=>{await tap(rapid+" summary");await page.getByLabel("Общая цель двух атак").fill("Гоблин");await tap(strike);};
  await run("fighter-17-rapid",["fighter-17"],rada("samurai",15),async ui=>{
    const {tap,loc,page,snap,btn,reload}=ui;await tap(spirit);await tap(confirm);await trade(ui);
    const paid=await snap("traded");expect(paid.hp.temp).toBe(15);expect(paid.history[0].faces).toHaveLength(1);
    expect(paid.history[0].note).toContain("преимущество обменено");expect(paid.turn.attacks).toBe(1);
    await tap(".roll .miss");await reload();await snap("extra");await tap(extra);
    const nextHit=await snap("same");expect(nextHit.history[0].note).toContain("Гоблин");expect(nextHit.history[0].faces).toHaveLength(2);
    expect(nextHit.turn.attacks).toBe(1);await tap(".roll .hit");await tap(btn("Готово"));
    await expect(loc(rapid)).toHaveCount(0);await expect(loc(extra)).toHaveCount(0);
    await tap(sword);await tap(".roll .miss");await tap(sword);await tap(".roll .miss");
    const done=await snap("done");expect(done.turn.attacks).toBe(3);expect(done.history).toHaveLength(5);
  });
  for(const kind of ["physical","inspiration","poisoned"])await run("fighter-17-"+kind,["fighter-17"],rada("samurai",15,{
    ...(kind==="poisoned"?{conditions:["poisoned"]}:{}),...(kind==="physical"?{}:{inspiration:true,resourceEffects:{pending:"inspiration"}})
  }),async ui=>{
    const {tap,loc,page,snap,btn,reload,close}=ui;
    if(kind==="physical"){
      await tap(".mode-btn");await page.getByLabel("Физические кости").check();await tap(btn("Готово"));
      await tap(".mode-btn");await tap(btn("С преимуществом"));
    }
    await trade(ui);
    if(kind==="poisoned"){
      const denied=await snap("conflict");expect(denied.turn?.action).toBeFalsy();expect(denied.inspiration).toBe(true);
      expect(denied.nextRoll).toBe("inspiration");expect(denied.history).toHaveLength(0);await tap(sword);
      const paid=await snap("ordinary");expect(paid.history[0].faces).toHaveLength(1);expect(paid.inspiration).toBeFalsy();
      expect(paid.history[0].note).toContain("отменяют");
      return;
    }
    if(kind==="physical"){
      await close();const cancelled=await snap("cancel");
      expect(cancelled.history).toHaveLength(0);expect(cancelled.turn?.action).toBeFalsy();expect(cancelled.warrior?.rapidTarget).toBeFalsy();
      await tap(strike);await loc('dialog[open] input[inputmode=numeric]').fill("11");await tap(btn("Подтвердить"));
    }
    const chosen=await snap("paid");expect(chosen.history[0].note).toContain("преимущество обменено");expect(chosen.inspiration).toBeFalsy();expect(chosen.nextRoll).toBeUndefined();
    expect(chosen.turn.attacks).toBe(1);await tap(".roll .miss");
    if(kind==="physical"){await tap(".mode-btn");await page.getByLabel("Физические кости").uncheck();await tap(btn("Готово"));}
    await tap(extra);const after=await snap("next");expect(after.history[0].faces).toHaveLength(1);expect(after.turn.attacks).toBe(1);
  });

  for(const mode of ["heal","zero","die","spent"])await run("fighter-17-"+mode,["fighter-17"],rada("samurai",18,{
    hp:{current:4,temp:0,maxOverride:null},turn:{action:"Атака",attacks:2,bonus:"Рывок",outsideTurn:mode!=="heal",reaction:mode==="spent"?"Провоцированная атака":null}
  }),async({tap,loc,btn,snap,reload,close})=>{
    const key="samurai-strength-before-death";
    const hit=async(amount)=>{await loc("#vital-amount").fill(String(amount));await tap(loc(".vital-entry").getByText("Урон",{exact:true}));};
    await tap(".vital-hp");await hit(6);
    if(mode==="spent"){
      await expect(btn(/Стойкость перед смертью/)).toHaveCount(0);const lost=await snap("blocked");expect(lost.used[key]).toBeFalsy();
      await expect(loc(".vital-death")).toContainText("Без сознания");return;
    }
    const before=await snap("choice");expect(before.hp.current).toBe(4);
    await close();await hit(6);await tap(btn(/Стойкость перед смертью/));await reload();
    const extra=await snap("interrupt");expect(extra.hp.current).toBe(0);expect(extra.used[key]).toBe(1);
    expect(extra.warrior.interrupted.turn.reaction).toBe("Стойкость перед смертью");
    expect(extra.turn.action).toBeFalsy();expect(extra.turn.bonus).toBeFalsy();expect(extra.turn.reaction).toBeFalsy();
    await expect(loc(".vital-death")).toContainText("В сознании");await tap(sword);await tap(".roll .miss");
    if(mode==="heal"){
      await tap(wind);await tap(confirm);const healed=await snap("healed");expect(healed.hp.current).toBeGreaterThan(0);await close();
    }else if(mode==="die"){
      await tap(".vital-hp");for(const i of [1,2,3]){await hit(1);expect((await snap("damage-"+i)).death.fail).toBe(i);}
      await expect(loc(".vital-death")).toContainText("Погиб");await reload();await expect(loc(".vital-death")).toContainText("Погиб");return;
    }
    await tap(next);await reload();const end=await snap("back");expect(end.warrior.interrupted).toBeUndefined();expect(end.used[key]).toBe(1);
    expect(end.turn.action).toBe("Атака");expect(end.turn.attacks).toBe(2);expect(end.turn.bonus).toBe("Рывок");
    expect(end.turn.outsideTurn).toBe(mode!=="heal");
    if(mode==="zero")await expect(loc(".vital-death")).toContainText("Без сознания");
    else {await tap(sword);expect((await snap("continued")).turn.attacks).toBe(3);}
  });

  await run("fighter-10-size",["fighter-10"],rada(),async({tap,snap,page,resume,reload})=>{
    await tap(sword);await tap(trip);
    const size=page.getByLabel("Цель крупнее Большой");
    await size.check();await resume();await expect(size).toBeChecked();
    await tap(".roll .hit");const hit=await snap("hit");
    expect(hit.history[0].note).toContain("без спасброска");
    expect(hit.used["superiority-dice"]).toBe(1);
    await reload();expect((await snap("paid")).used["superiority-dice"]).toBe(1);
  });
  await run("fighter-11-curse",["fighter-11"],knight(10),async({tap,snap,page,loc,resume,reload})=>{
    await tap(sword);await tap(loc(trip).filter({hasText:"Мистический удар"}));
    const target=page.getByLabel("Цель",{exact:true});
    await target.fill("Лич");await resume();await expect(target).toHaveValue("Лич");
    await tap(".roll .hit");const hit=await snap("hit");
    expect(hit.warrior.curse).toBe("Лич");expect(hit.turn.attacks).toBe(1);
    await reload();expect((await snap("paid")).warrior.curse).toBe("Лич");
    await page.setViewportSize({width:320,height:640});
    await page.evaluate(()=>document.documentElement.style.fontSize="200%");
    const status=loc('[data-kind="effect"]').filter({hasText:"Мистический удар"});
    await status.scrollIntoViewIfNeeded();
    await snap("narrow","320 × 640, размер текста 200%");
    const release=status.getByRole("button",{name:"Спасбросок сделан",exact:true});
    await tap(release);const after=await snap("released");
    expect(after.warrior?.curse).toBeFalsy();expect(after.turn).toEqual(hit.turn);expect(after.history).toEqual(hit.history);
  });
  await run("fighter-11-busy",["fighter-11"],knight(7),async({tap,btn,loc,snap,close,reload})=>{
    await tap(wind);await tap(confirm);await close();const before=await snap("before");
    await tap(spell("fire-bolt"));await tap(confirm);await tap(".roll .miss");await reload();
    await expect(loc("#combat-attacks button.game-row-main").filter({hasText:"Боевая магия"})).toHaveCount(0);
    await expect(loc("#combat-attacks")).toContainText("Второе дыхание");
    const denied=await snap("denied");expect(denied.slotsUsed).toEqual(before.slotsUsed);expect(denied.turn.bonus).toBe(before.turn.bonus);
    expect(denied.history).toHaveLength(before.history.length+1);
  });
  await run("fighter-14-tools",["fighter-14"],rada("rune-knight",5,{extraProfs:["thieves-tools"]}),async({tap,snap,loc,btn,reload,face,close})=>{
    const tool=async(tag,n)=>{
      await tap(btn("Лист"));await tap(btn("Проверка инструментами"));
      await snap(tag+"-formula");await face(.51);await tap(btn(/^Бросить к20/));const check=await snap(tag+"-roll");
      const roll=check.history[0];expect(roll.total).toBe(n);await close();
    };
    const shield='[data-gear-uid="shield"] .game-row-main';
    await tool("before",15);await tap(btn("Вещи"));await tap(shield);
    await tap(loc("dialog[open] .game-row-main").filter({hasText:"Огненная руна"}));await close();
    await tap('[data-gear-uid="shield"] input[type=checkbox]');await reload();
    await tool("carried",18);await tap(btn("Вещи"));await tap(shield);await tap(btn("Удалить"));await tap(btn("Удалить").last());
    await reload();await tool("gone",15);await tap(btn("Бой"));await tap(sword);
    await expect(loc(trip).filter({hasText:"Огненная руна"})).toHaveCount(0);await snap("no-rune");
  });
}
