import {describe,expect,it} from "vitest";
import {blankCharacter} from "./character";
import {derive,optionalKey} from "./derive";
import {newTurn,turnOf,turnMut,markOnce} from "./turn";
import {
  BLADE, SECOND, SOULS, WAILS, GHOST, markValue, marked, isRogueProfile, insightful, insightTarget,
  freeHands, mindBlade, phantomPayment, phantomToken, secondBladeReason, soulTokens, steadyAim,
} from "./rogueActs";

function hero(subclassId:string,level=5){
  const c=blankCharacter();
  c.raceId="human";
  c.classes=[{classId:"rogue",subclassId,level,hpRolls:[]}];
  c.base={str:9,dex:17,con:13,int:13,wis:11,cha:13};
  c.hp.current=38;
  return c;
}

describe("Мобильный лист плута",()=>{
  it("подтверждает только доступное прицеливание и возвращает скорость после хода",()=>{
    const c=hero("thief");
    expect(steadyAim(c,derive(c),false)).toBe(false);
    c.choices[optionalKey("rogue")]=["steady-aim"];
    expect(steadyAim(c,derive(c),true)).toBe(false);
    expect(turnOf(c).bonus).toBeFalsy();
    expect(steadyAim(c,derive(c),false)).toBe(true);
    expect(derive(c).speed.value).toBe(0);
    expect(steadyAim(c,derive(c),false)).toBe(false);
    newTurn(c);
    expect(derive(c).speed.value).toBe(30);
  });
  it("хранит цель до конца хода и оставляет прежнюю метку при провале против другой цели",()=>{
    const c=hero("inquisitive");
    markValue(c,"sneak-target","А");
    markValue(c,"sneak-target","  Б  ");
    expect(marked(c,"sneak-target")).toBe("Б");
    expect(insightful(c,derive(c),"Орк",16,12)).toBe(true);
    newTurn(c);
    expect(marked(c,"sneak-target")).toBeUndefined();
    expect(insightful(c,derive(c),"Рыцарь",12,12)).toBe(true);
    expect(insightTarget(c)).toBe("Орк");
    expect(insightful(c,derive(c),"Рыцарь",17,12)).toBe(false);
    newTurn(c);
    expect(insightful(c,derive(c),"Рыцарь",17,12)).toBe(true);
    expect(insightTarget(c)).toBe("Рыцарь");
  });
  it("не превращает психические клинки в предметы и сохраняет модификатор на втором",()=>{
    const c=hero("soulknife");
    const sheet=derive(c);
    expect(freeHands(sheet)).toBe(2);
    expect(mindBlade(c,sheet,BLADE)?.damage).toMatchObject({flat:4,dice:[{n:1,d:6}]});
    expect(mindBlade(c,sheet,SECOND)?.damage).toMatchObject({flat:4,dice:[{n:1,d:4}]});
    expect(secondBladeReason(c,sheet)).toBeTruthy();
    markOnce(turnMut(c),BLADE);
    expect(secondBladeReason(c,sheet)).toBeNull();
    expect(c.inventory).toHaveLength(0);
    c.inventory.push({uid:"dagger",qty:1,baseId:"dagger",custom:null,magicId:null,equipped:true,attuned:false});
    expect(secondBladeReason(c,derive(c))).toBe("Другая рука занята");
  });
  it("проверяет расход конкретной безделушки сразу при подтверждении",()=>{
    const c=hero("phantom",13),s=derive(c);
    expect(phantomToken(c,s,"Тень")).toBe(true);
    expect(phantomToken(c,s,"Клык")).toBe(false);
    const uid=soulTokens(c)[0].uid;
    expect(uid.startsWith(SOULS+":")).toBe(true);
    expect(phantomPayment(c,s,WAILS,uid)).toBe(false);
    expect(soulTokens(c)).toHaveLength(1);
    markOnce(turnMut(c),"wails-ready");
    expect(phantomPayment(c,s,WAILS,uid)).toBe(true);
    expect(phantomPayment(c,s,GHOST,uid)).toBe(false);
    expect(soulTokens(c)).toHaveLength(0);
    expect(turnOf(c).bonus).toBeFalsy();
    expect(phantomPayment(c,s,GHOST)).toBe(true);
    expect(c.used[GHOST]).toBe(1);
    expect(c.used[WAILS]).toBeFalsy();
  });
  it("разрешает воровские рефлексы только с конечным значением и известным этапом",()=>{
    expect(isRogueProfile({stage:"second",initiative:18,surprised:false})).toBe(true);
    expect(isRogueProfile({stage:"third",initiative:18,surprised:false})).toBe(false);
    expect(isRogueProfile({stage:"first",initiative:NaN,surprised:false})).toBe(false);
  });
});
