import assert from "node:assert/strict";
import { item,career,collect } from "./equipment-guide.mjs";
import { waitRoll } from "../../e2e/helpers.ts";
export const worn={equipped:true},attuned={...worn,attuned:true};
export const eye="hunters-mark",preferred="favored-foe";
export const defense="infusion-enhanced-defense",sharp="infusion-mind-sharpener",enhance="infusion-enhanced-weapon",
  rep="infusion-repeating-shot",shield="infusion-repulsion-shield",strength="infusion-armor-of-magical-strength",arcane="infusion-enhanced-arcane-focus";
export const ranger=(sub="hunter",level=5,opts=[],overrides={})=>({
  created:true,id:"iva",name:"Ива",raceId:"human",classes:career("ranger",level,level<3?null:sub),
  base:{str:9,dex:17,con:13,int:12,wis:15,cha:7},
  choices:{"optional:ranger":opts,"ranger-fighting-style":["ranger-fighting-style-archery"],"hunters-prey":["hunters-prey-colossus-slayer"]},
  hp:{current:level<4?15:28,temp:0,maxOverride:null},skills:["survival","perception","insight"],
  inventory:[item("longbow",null,1,worn),item("studded-leather-armor",null,1,worn),item("arrow",null,12),item("dagger",null,1,worn)],
  spells:[eye,"cure-wounds","goodberry","silence"].slice(0,level<2?0:level<3?2:level<5?3:4).map(id=>({id,classId:"ranger",prepared:true})),
  ...overrides,
});
export const mark=(name="Огр",slot=1)=>({concentration:eye,concentrationSlot:slot,
  vitals:{cast:1,effects:[{id:eye,slot,cast:1,remaining:slot===3?28800:3600,concentration:true,target:"other",targetName:name}]}});
export const tinker=(sub="battle-smith",level=7,overrides={})=>({
  created:true,id:"runa",name:"Руна",raceId:"human",classes:career("artificer",level,level<3?null:sub),
  base:{str:9,dex:13,con:13,int:17,wis:11,cha:7},
  choices:{"artificer-infuse-item":level>=2?[defense,sharp,enhance,rep,strength,shield,arcane,"infusion-returning-weapon"].slice(0,level<6?4:level<10?6:8):[]},
  hp:{current:level===7?39:level>=6?42:18,temp:0,maxOverride:null},
  inventory:[item("longsword",null,1,worn),item("shield",null,1,worn),item("scale-mail",null,1,worn),item("crossbow-light"),item("smiths-tools"),
    item("thieves-tools"),item("quarterstaff")],
  spells:["guidance","mending","cure-wounds","alarm","feather-fall","detect-magic","identify","web","invisibility"].slice(0,level>=5?9:7).map(id=>({id,classId:"artificer",prepared:true})),
  profiles:{artificer:{infusions:level<6?[]:[{id:defense,uid:"shield"},{id:sharp,uid:"scale-mail",charges:4},{id:enhance,uid:"longsword"}]}},
  ...overrides,
});
export const heroRun=(b,title,ids,hero,fn)=>collect(b,title,ids,hero,async h=>{
  const {l,tap,tab,snap,active,page,state,faces,btn}=h;
  const match=(s,scope=page)=>scope.getByRole("button",{name:s}).first();
  const exact=(s,scope=page)=>scope.getByText(s,{exact:true}).first();
  const body=()=>l("body").innerText();
  const dialog=()=>active().innerText();
  const act=(id,n=0)=>tap(l(`[data-variant="${id}#${n}"] .game-row-main`).first(),id);
  const turn=async()=>tap(match(/Завершить ход/),"Завершить ход");
  const start=async()=>tap(match(/Следующий ход/),"Следующий ход");
  const next=async()=>{await turn();await start();};
  const roll=async key=>{const box=await waitRoll(page);await snap(key);return box;};
  const shot=async(uid="longbow",face=11,key="attack")=>{
    await faces([20,face]);await tap(l(`[data-attack="${uid}"] .game-row-main`).first(),"Атака · "+uid);
    await roll(key);
    return (await state()).log[0];
  };
  const damage=async(key="damage")=>{
    await tap(l("dialog .hit").last(),"Попал · урон");
    if(await l(".roll-rider").first().isVisible()&&await l("dialog .hit").count()) await tap(l("dialog .hit").last(),"Бросить урон");
    await roll(key);
    const result=(await state()).log[0];
    assert.match(result.label,/Урон|Волк · Укус|Стальной защитник · Силовой удар/);
    await tap(btn("Готово"),"Завершить бросок");
    return result;
  };
  const fight=()=>tab("Бой");
  // Consecutive level-up sheets put their footer buttons at the same
  // coordinates. Give each new step a deliberate tap, outside double-tap time.
  const wait=async()=>{await page.waitForTimeout(330);};
  const rest=async(long=false)=>{
    await fight();await tap("Отдых");if(long) await tap(exact("Продолжительный",active()),"Продолжительный отдых");
  };
  const finish=async(key="rest")=>{
    await tap(match(/Завершить .*отдых/,active()),"Подтвердить отдых");
    await btn("Готово").waitFor();await snap(key);await tap("Готово");
  };
  const startLevel=async()=>{
    await tap("Меню");await tap(match(/Повысить уровень/),"Повысить уровень");
  };
  const chooseSpell=async title=>{
    await tap(exact(title,active()),"Прочесть "+title);await tap("Выбрать");
  };
  const verify=async(key,check)=>{
    await page.reload();await fight();await wait();await check(await state());await snap(key+"-reload");
  };
  const growth=async()=>{
    const {subclassId:sub,classId:id}=hero.classes[0];
    const old=id==="ranger"?ranger(sub,2):tinker(sub,2);
    if(id==="ranger") delete old.choices["hunters-prey"];
    await h.enter(old);
    await fight();
    assert.equal((await state()).classes[0].subclassId,null);
    await l('[data-art="badge:'+id+'"] img').first().waitFor();
    await snap("level-2");
    await startLevel();
    await active().locator('select[aria-label="Подкласс"]').selectOption(sub);
    await snap("choose");
    await tap("Далее");await wait();
    if((await dialog()).includes("Умения и навыки")){
      if(sub==="hunter") await active().getByRole("radio",{name:"Убийца колоссов"}).check();
      if(sub==="fey-wanderer") await tap(exact("Убеждение",active()),"Убеждение");
      await tap("Далее");
    }
    if(id==="ranger") await chooseSpell("Чудо-ягоды");
    await wait();
    if(await btn("К итогам").isVisible()) await tap("К итогам");
    await snap("level-summary");
    await tap("Повысить уровень");await wait();
    assert.equal((await state()).classes[0].subclassId,sub);
    if(await l("dialog[open]").count())await h.close();
    await fight();await l('[data-art="badge:'+sub+'"] img').first().waitFor();
    await snap("level-3");
    await h.enter(hero);
  };
  await fn({...h,match,exact,body,dialog,act,turn,start,next,roll,shot,damage,fight,rest,finish,startLevel,chooseSpell,verify,growth,wait});
});
