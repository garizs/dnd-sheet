import {strict as assert} from "node:assert";
export const item=(baseId,extra={})=>({uid:baseId,baseId,magicId:null,custom:null,qty:1,equipped:true,attuned:false,...extra});
export const armor=item("studded-leather-armor");
export const sword=item("shortsword",{uid:"blade"});
export const dagger=item("dagger");
export const nika=(subclassId="thief",level=5,extra={})=>({
  id:"test-nika",name:"Ника",created:true,raceId:"human",
  base:{str:9,dex:17,con:13,int:13,wis:11,cha:13},
  classes:[{classId:"rogue",subclassId,level,hpRolls:[]}],
  hp:{current:10+(level-1)*7,temp:0,maxOverride:null},skills:["stealth","insight","perception","sleight-of-hand"],
  expertise:["thieves-tools","stealth"],inventory:[armor,sword,dagger,item("thieves-tools",{equipped:false})],used:{},...extra,
});
export const state=async page=>page.evaluate(()=>JSON.parse(localStorage.getItem("dnd-sheet-v1")).state);
export const history=async page=>(await state(page)).history;
export async function start(t,preset) {
  await t.seed(preset);
  await t.nav("Бой");
  await t.face(11,20);
  await t.shot("start-"+preset.classes[0].subclassId);
}
export async function reload(t) {
  await t.page.reload();
  await t.page.locator(".bottomnav").waitFor();
  await t.nav("Бой");
  await t.face(11,20);
}
export const action=async (t,id)=> t.action(id).locator(".game-row-main").first().tap();
export const attack=async (t,id="blade")=> t.page.locator('[data-attack="'+id+'"] .game-row-main').first().tap();
export const hit=async t=>t.dialog.locator("button.hit").tap();
export const miss=async t=>t.tap("Промах",t.dialog);
export const sneak=t=>t.dialog.locator(".roll-rider .game-row-main",{hasText:"Скрытая атака"});
export const total=async t=> Number(await t.dialog.locator(".result-sum .total").innerText());
export async function addSneak(t,name="") {
  await sneak(t).tap();
  if (name) await t.dialog.locator(".aa-inline input").fill(name);
}
export async function mode(t,m="С преимуществом") {
  await t.page.locator(".mode-btn").first().tap();
  await t.tap(m,t.dialog);
}
export async function next(t,count=2){
  while(count-->0) {
    await t.page.locator(".play-next").tap();
    await t.page.waitForTimeout(130);
  }
}
export async function reaction(t) {
  await action(t,"base:opportunity-attack");
  await t.dialog.locator("button.game-row-main").first().tap();
}
export async function note(t,caption) {
  const c=await t.hero(),historyRows=await history(t.page);
  const {turn,used,inventory,resourceHistory,hp,profiles,vitals,classes}=c;
  t.note(caption,{turn,used,hp,profiles,vitals,classes,resourceHistory,inventory:inventory.map(({uid,baseId,equipped,qty})=>({uid,baseId,equipped,qty})),history:historyRows.slice(0,8)});
}
export async function sequence(t,faces) {
  await t.page.evaluate(list=>{
    const prior=crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues=x=>{
      if(list.length && x instanceof Uint32Array && x.length===1) {
        const [v,d]=list.shift();
        x[0]=Math.floor((v-.5)/d * 2**32);
        return x;
      }
      return prior(x);
    };
  },faces);
}
export async function d6(t,n) {
  const row=(await history(t.page))[0];
  assert.equal(row.faces?.filter(f=>f.d===6).length,n,JSON.stringify(row));
}
export async function verify(t,name,check) {
  await check(await t.hero());
  await reload(t);
  await check(await t.hero());
  await t.shot("reload-"+name);
  await note(t,"После перезапуска · "+name);
}
export const sequenceFace=async(t,x)=>sequence(t,x.map(v=>[v,20]));
export const seen=async loc=>{await loc.waitFor({state:"visible"}); await loc.scrollIntoViewIfNeeded()};
