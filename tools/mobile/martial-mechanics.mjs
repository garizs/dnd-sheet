import { strict as assert } from "node:assert";
import { suite } from "./martial-ui.mjs";
import { leo, mira, warlock } from "./profiles.mjs";
import { nika, attack, addSneak, mode, hit, sequence } from "./martial-rogue-hero.mjs";

const row = parent => parent.locator('[data-mechanic="row"][data-kind="ability"]').first();
const read = async (t, key) => {
  await t.nav("Умения");
  const entry = row(t.ability(key));
  await entry.waitFor();
  await entry.locator(".game-row-main").tap();
  await t.dialog.waitFor();
  assert.equal(await t.dialog.getAttribute("data-mechanic"),"card");
  assert.equal(await t.dialog.getAttribute("data-kind"),"ability");
  return entry;
};
const snapshot = async root => root.evaluate(el=>({
  effects: [...el.querySelectorAll("[data-effect][data-formula]")].map(e=>({
    formula:e.dataset.formula,type:e.dataset.damageType ?? null,times:Number(e.dataset.times || 1),kind:e.dataset.effect,
  })),
  costs:[...el.querySelectorAll('[data-price="resource"] [data-resource]')].map(e=>({id:e.dataset.resource,value:e.innerText.trim()})),
  saves:[...el.querySelectorAll('[data-fact="save"]')].map(e=>e.textContent.trim()),
}));
await suite({
  "library-slots": async t=>{
    const level=(classId,subclassId,level)=>({classId,subclassId,level,hpRolls:[]});
    const scribe={...mira,id:"creator",name:"Савелий",classes:[level("wizard","scribes",6),level("sorcerer","draconic",3)],
      slotsUsed:[4,0,0,0,0,0,0,0,0],resourceEffects:{createdSlots:[1,0,0,0,0,0,0,0,0]},base:{...mira.base,cha:15}};
    const open=async ()=>{
      await t.nav("Бой");
      await t.action("scribes-manifest-mind").locator(".game-row-main").first().tap();
      assert.equal((await t.dialog.innerText()).split("Вручную с мастером").length,2);
    };
    const counts=async (label,values)=>{
      const c=await t.hero();
      const actual=[c.slotsUsed[0],c.resourceEffects.createdSlots[0],c.pactUsed];
      assert.deepEqual(actual,values,label);
      assert.equal(c.used["act:scribes-manifest-mind"] || 0,0);
      assert(!c.turn?.bonus);
      t.note(label,{ordinaryUsed:actual[0],createdLeft:actual[1],pactUsed:actual[2],history:c.resourceHistory?.slice(0,4)});
    };
    const bank=id=>t.dialog.locator('[data-counter="'+id+'"]');
    const edit=async(id,delta)=>t.tap(delta==="-"?"Меньше":"Больше",bank(id));
    const reload=async()=>{
      await t.page.reload();
      await t.page.locator(".bottomnav").waitFor();
      await t.nav("Магия");
    };
    await t.seed(scribe);await open();
    const ordinary="level-1",created="created-1",pact="pact";
    assert(await t.button("Меньше",bank(ordinary)).isDisabled());
    assert(await t.button("Больше",bank(created)).isDisabled());
    assert.match(await bank(ordinary).innerText(),/0\s*\/4/);
    assert.match(await bank(created).innerText(),/1\s*\/1/);
    await t.shot("exhausted");
    await edit(created,"-");await counts("Списана только созданная",[4,0,0]);
    await t.shot("spent");
    await edit(created,"+");await counts("Возврат созданной",[4,1,0]);
    await edit(created,"-");
    await reload();
    await counts("Созданная не восстановилась при перезапуске",[4,0,0]);
    assert.equal(await t.page.locator(".slot-price[data-source=created][data-level='1']").count(),0);
    await t.shot("magic");
    await t.seed({...scribe,id:"three-sources",classes:[...scribe.classes,level("warlock","fiend",2)],
      slotsUsed:[2,0,0,0,0,0,0,0,0]});
    await open();await bank(pact).scrollIntoViewIfNeeded();await t.shot("three-sources");
    for (const [id,source] of [[ordinary,"ordinary"],[created,"created"],[pact,"pact"]]) {
      assert.equal(await bank(id).locator(".slot-price").getAttribute("data-source"),source);
      await edit(id,"-");
      await counts("Расход "+source,[id===ordinary?3:2,id===created?0:1,id===pact?1:0]);
      await edit(id,"+");
      await counts("Возврат "+source,[2,1,0]);
    }
    await edit(ordinary,"-");await edit(pact,"-");await edit(created,"-");
    await counts("Три независимых расхода",[3,0,1]);await bank(pact).scrollIntoViewIfNeeded();await t.shot("all-spent");
    const log=(await t.hero()).resourceHistory;
    assert.deepEqual(log.slice(0,3).map(e=>e.changes.map(x=>x.id)),[["created:1"],["pact"],["slot:1"]]);
    await reload();await counts("Все три значения сохранились",[3,0,1]);
    await t.page.locator(".slot-price[data-source=pact]").first().scrollIntoViewIfNeeded();
    await t.shot("all-magic");
    await open();
    assert.equal(await bank(created).count(),0);
    assert.match(await bank(ordinary).innerText(),/1\s*\/4/);
    assert.match(await bank(pact).innerText(),/1\s*\/2/);
    await bank(pact).scrollIntoViewIfNeeded();await t.shot("reopened");
    const res="act:scribes-manifest-mind";
    await t.seed({...scribe,id:"created-only",used:{[res]:1},slotsUsed:[4,3,3,3,1,0,0,0,0]});
    await t.nav("Бой");
    const act=t.action("scribes-manifest-mind");
    assert.equal(await row(act).getAttribute("data-muted"),null);
    assert.equal(await row(act).locator("[data-price=slot] .slot-price").getAttribute("data-source"),"created");
    await act.locator(".game-row-main").first().tap();
    await t.shot("created-only");
    await edit(created,"-");
    const paid=await t.hero();
    assert.equal(paid.used[res],1);
    assert.equal(paid.resourceEffects.createdSlots[0],0);
    assert.equal(paid.slotsUsed[0],4);
    await t.close();
    assert.equal(await row(act).getAttribute("data-muted"),"true");
    await act.locator(".game-row-main").first().tap();
    assert.equal(await t.dialog.getAttribute("data-mode"),"blocked");
    assert.equal(await t.dialog.locator("[data-price=choose]").count(),0);
    assert.equal(await t.dialog.locator("[data-counter]").count(),0);
    await t.shot("exhausted-retry");
    t.note("При исчерпанном основном применении доступен повтор за единственную созданную ячейку. После списания заблокирован.",paid.resourceHistory[0]);
  },
  "library-ancestry": async t=>{
    const key="draconic-ancestry";
    await t.seed({...leo,raceId:"dragonborn",choices:{[key]:[key+"-red"]}});
    await t.nav("Умения");
    await t.ability("trait:"+key).tap();
    const choices=t.dialog.locator('[data-kind="choice"]');
    assert.equal(await choices.count(),10);
    const brass=choices.filter({has:t.page.locator('[data-art="feature:trait:draconic-ancestry-brass"]')});
    const red=choices.filter({has:t.page.locator('[data-art="feature:trait:draconic-ancestry-red"]')});
    const draft=await snapshot(brass);
    assert.equal(draft.effects[0].type,"fire");
    assert.equal(draft.effects[0].formula,"2к6");
    assert.match(await brass.innerText(),/Линия 5 × 30 фт/);
    assert.match(await red.innerText(),/Конус 15 фт/);
    assert.equal((await t.hero()).choices[key][0],key+"-red");
    await t.shot("ancestry");
    await brass.getByRole("radio").check();
    await t.close();
    assert.equal((await t.hero()).choices[key][0],key+"-brass");
    await t.nav("Бой");
    const after=await snapshot(t.action("trait:breath-weapon"));
    assert.deepEqual(after.effects,draft.effects);
    assert.deepEqual(after.saves,draft.saves);
    await t.action("trait:breath-weapon").scrollIntoViewIfNeeded();
    await t.shot("breath");
    t.note("Десять вариантов наследия. Линия 5 × 30 фт после смены красного на латунного.",{draft,after});
  },
  "library-cantrip": async t=>{
    const key="high-elf-cantrip";
    await t.seed({...leo,raceId:"elf",subraceId:"high-elf",choices:{[key]:["light"]}});
    await t.nav("Умения");
    await t.ability("trait:"+key).tap();
    const spells=t.dialog.locator('[data-kind="spell"]');
    assert.equal(await spells.count(),14);
    const bolt=spells.filter({has:t.page.locator('[data-art="spell:fire-bolt"]')});
    const draft=await snapshot(bolt);
    assert.equal(draft.effects[0].formula,"2к10");
    assert.equal(draft.effects[0].type,"fire");
    await bolt.locator(".game-row-main").tap();
    await t.shot("reading");
    assert.equal((await t.hero()).choices[key][0],"light");
    await t.close();
    await bolt.getByRole("radio").check();
    await t.shot("pick");
    await t.close();
    assert.equal((await t.hero()).choices[key][0],"fire-bolt");
    t.note("Чтение без назначения. Выбор расового заговора отмечен отдельной кнопкой.",draft);
  },
  "library-flurry": async t=>{
    await t.seed(leo);
    const entry = await read(t,"flurry-of-blows");
    const list = await snapshot(entry);
    const card = await snapshot(t.dialog);
    assert.deepEqual(list.effects,[{formula:"1к6 + 3",times:2,type:"bludgeoning",kind:"damage"}]);
    assert.deepEqual(list.costs,[{id:"ki",value:"1"}]);
    assert.deepEqual(card,list);
    assert.equal(await t.dialog.getAttribute("data-mode"),"blocked");
    assert.equal(await t.dialog.locator('[data-mechanic="apply"]').count(),0);
    assert.match(await t.dialog.locator('[data-fact="reason"]').innerText(),/Нужна Атака/);
    await t.shot("blocked");
    await t.close();
    await t.nav("Бой");
    const combat = row(t.action("flurry-of-blows"));
    assert.deepEqual(await snapshot(combat),list);
    await combat.locator(".game-row-main").tap();
    assert.deepEqual(await snapshot(t.dialog),list);
    await t.close();
    assert.equal((await t.hero()).used.ki,2);
    await t.shot("combat");
    t.note("Две независимые попытки, один расход ци. До Атаки чтение из обоих мест без списания.",list);
  },
  "library-healing": async t=>{
    const key="celestial-healing-light";
    await t.seed({...warlock,used:{},classes:[{classId:"warlock",subclassId:"celestial",level:5,hpRolls:[]}]});
    const entry=await read(t,key);
    const list=await snapshot(entry);
    assert.equal(list.effects[0].kind,"heal");
    assert.equal(list.effects[0].formula,"1к6");
    assert.deepEqual(list.costs,[{id:key,value:"1"}]);
    const info=await snapshot(t.dialog);
    assert.deepEqual(info.effects[0],list.effects[0]);
    assert.deepEqual(info.costs,list.costs);
    await t.close();
    await t.nav("Бой");
    const combat=row(t.action(key));
    assert.deepEqual(await snapshot(combat),list);
    await combat.locator(".game-row-main").tap();
    await t.dialog.locator("input").first().fill("30");
    await t.dialog.getByRole("checkbox").check();
    await t.tap("4к6",t.dialog);
    const offer=await snapshot(t.dialog);
    assert.equal(offer.effects[0].formula,"4к6");
    assert.deepEqual(offer.costs,[{id:key,value:"4"}]);
    await t.shot("offer");
    assert.equal((await t.hero()).used[key] || 0,0);
    await t.tap(/Отметить вручную/,t.dialog);
    await t.shot("after");
    assert.equal((await t.hero()).used[key],4);
    assert.equal(await t.dialog.getAttribute("data-mode"),"result");
    t.note("Оплата учитывает выбранное число целительных костей и одно бонусное действие.",{list,offer});
  },
  "library-sneak": async t=>{
    await t.seed(nika());
    const entry=await read(t,"sneak-attack");
    const list=await snapshot(entry);
    assert.deepEqual(list.effects,[{kind:"damage",formula:"3к6",type:null,times:1}]);
    assert.deepEqual(list.costs,[]);
    assert.deepEqual(await snapshot(t.dialog),list);
    await t.close();
    await t.nav("Бой");
    const status=t.page.locator('[data-placement="status"].aa-sneak');
    assert.deepEqual(await snapshot(status),list);
    assert.match(await status.innerText(),/\+3к6/);
    const health=await t.page.locator(".vital-health").boundingBox();
    const box=await status.boundingBox();
    assert(box.x>=health.x+health.width && box.y<health.y+health.height);
    await t.shot("status");
    await mode(t);
    await sequence(t,[[8,20],[13,20],[3,6],[4,6],[6,6],[2,6]]);
    await attack(t);await addSneak(t,"Орк");
    const chosen=t.dialog.locator(".roll-rider",{hasText:"Скрытая атака"}).first();
    const paid=await snapshot(chosen);
    assert.equal(paid.effects[0].formula,"3к6");
    assert.equal(paid.effects[0].type,"piercing");
    await t.shot("typed");
    await hit(t);
    await t.shot("after");
    const result=await snapshot(t.dialog);
    assert(result.effects.some(e=>e.formula==="3к6" && e.type==="piercing"));
    assert.equal((await t.hero()).turn.once["sneak-attack"],1);
    t.note("Статус и справка без произвольного типа, тип оружия в выборе и результате.",{list,paid,result});
  },
});
