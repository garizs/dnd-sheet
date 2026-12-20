import { strict as assert } from "node:assert";
import { suite } from "./martial-ui.mjs";
import { leo, warlock } from "./profiles.mjs";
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
