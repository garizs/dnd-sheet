import { expect } from "@playwright/test";
import { button, close, setup, state, tab } from "./gearart-run.mjs";

export const classEntry = (classId,subclassId,level) => ({classId,subclassId,level,hpRolls:[]});
export const equipped = (baseId,uid=baseId)=>({baseId,uid,magicId:null,custom:null,qty:1,attuned:false,equipped:true});
export const channel = "channel-divinity-paladin";
export const ada = (oath="devotion",level=6,more={}) => ({
  id:"test-ada",name:"Ада",raceId:"human",created:true,
  base:{str:15,dex:9,con:13,int:7,wis:11,cha:15},skills:["athletics","persuasion"],
  hp:{current:Math.min(41,8*level+4),temp:0,maxOverride:null},
  classes:[classEntry("paladin",level>=3?oath:null,level)],
  inventory:[equipped("longsword","blade"),equipped("shield"),equipped("chain-mail")],
  choices:level>=2?{"paladin-fighting-style":["fighting-style-protection"]}:{},
  spells:(level>=2?["bless","shield-of-faith","cure-wounds","wrathful-smite","command","heroism"]
    .slice(0,3+Math.floor(level/2)):[]).map(id=>({id,classId:"paladin",prepared:true})),
  ...more,
});

export function scene({page,context,capture,record}) {
  const loc = selector=>page.locator(selector);
  const modal = page.getByRole("dialog").last();
  const btn = name=>button(page,name);
  const tap = async what => (typeof what==="string"?btn(what):what).first().tap();
  const input = (label,value)=>modal.getByLabel(label,{exact:typeof label==="string"}).first().fill(String(value));
  const act = id=>loc('[data-act="'+id+'"] .game-row-main').first();
  const attack = (id="blade")=>loc('[data-attack="'+id+'"] .game-row-main').first();
  const spell = id=>loc('.game-row-main:has([data-art="spell:'+id+'"])').first();
  const smite = loc(".roll-rider .game-row-main").filter({hasText:"Божественная кара"});
  const nav = name=>tab(page,name);
  const hide = async()=>{if(await btn("Скрыть").isVisible())await btn("Скрыть").tap();};
  const enter = async(hero,name="Бой")=>{await setup(page,[hero]);await nav(name);await hide();};
  const again = async(name="Бой")=>{await page.reload();await nav(name);await hide();};
  const next = async()=>{await hide();await tap(loc(".play-next"));await tap(loc(".play-next"));};
  const snap = async(label)=>{
    const saved=await state(page);
    const c=saved.chars[saved.currentId];
    await capture(label);
    const {name,classes,hp,turn,used,slotsUsed,pactUsed,concentration,profiles,resourceHistory,vitals,conditions,spells} = c;
    const history=saved.history.slice(0,5);
    record(label,{name,classes,hp,turn,used,slotsUsed,pactUsed,concentration,history,profiles,resourceHistory,vitals,conditions,
      prepared:spells.filter(s=>s.prepared).map(s=>s.id)});
    return {...c,history};
  };
  const faces = values=>page.evaluate(values=>{
    const random = crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues = a=>{
      if(a instanceof Uint32Array && a.length===1 && values.length){
        const [sides,face]=values.shift();
        a[0]=Math.floor((face-.5)/sides*2**32);
        return a;
      }
      return random(a);
    };
  },values);
  const hold = async(el)=>{
    await el.scrollIntoViewIfNeeded();
    const r=await el.boundingBox();
    const touch=await context.newCDPSession(page);
    await touch.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:r.x+10,y:r.y+r.height/2}]});
    await page.waitForTimeout(540);
    await touch.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    await touch.detach();
  };
  const roll = async()=>{await expect(loc("dialog.roll[open] .total")).toHaveText(/^-?\d+$/);};
  const apply = async()=>{await tap(button(modal,"Применить"));await expect(modal).toHaveCount(0);await hide();};
  const rest = async(kind="short",name)=>{
    await hide();await tap("Отдых");
    if(kind==="long")await tap("Продолжительный");
    if(name)await snap(name);
    await tap(loc(".rest-modal .sheet-footer button.primary"));
    if(await button(modal,"Готово").isVisible())await tap(button(modal,"Готово"));
    await hide();
    await expect(loc(".rest-modal")).toHaveCount(0);
  };
  const strike = async(face=11,id="blade")=>{
    await faces([[20,face]]);await tap(attack(id));await roll();
  };
  const select = async(level="I",source="Обычная")=>{
    await tap(smite);
    const slot=button(modal,new RegExp("^"+source+" "+level+" ·"));
    await tap(slot);await expect(slot).toHaveAttribute("aria-pressed","true");
    return slot;
  };
  const land = async()=>{
    await faces(Array(12).fill([8,3]));await tap(loc("dialog.roll .hit"));
    await expect(loc("dialog.roll .hit")).toHaveCount(0);await roll();
  };
  const done = async()=>{await tap("Готово");await hide();};
  const condition = async(name)=>{
    await hide();await tap("Состояния");await tap(modal.getByText(name,{exact:true}));await close(page);
  };
  const oath = async id=>{
    await tap(loc('[data-resource="'+channel+'"]'));
    await tap(modal.locator('.game-row-main:has([data-art="feature:'+id+'"])'));
  };
  return {page,loc,modal,btn,tap,input,act,attack,spell,smite,nav,hide,enter,again,next,snap,faces,hold,roll,apply,
    close:()=>close(page),channel:()=>tap(loc('[data-resource="'+channel+'"]')),record,
    rest,strike,select,land,done,condition,oath};
}
