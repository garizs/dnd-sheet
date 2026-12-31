import { describe,it,expect } from "vitest";
import { blankCharacter } from "../character";
import { derive } from "../derive";
import { bardSecrets } from "./bard";

const hero = (subclassId:string,level:number,classId = "warlock") => {
  const c = blankCharacter();
  c.classes=[{classId,subclassId,level,hpRolls:[]}];
  c.name="Тея";
  c.base.cha=17;
  c.base.con=13;
  c.hp.current=10;
  return c;
};
const college = (id:string,level:number) => hero(id,level,"bard");

describe("Бард, расходы и эффекты",()=>{
  it("bard-05 · дополнительные тайны вне лимита. Заговор обычной тайны занимает одно место",()=>{
    const c=college("lore",10);
    c.choices["additional-magical-secrets"]=["counterspell","fireball"];
    c.choices["magical-secrets-1"]=["eldritch-blast","wall-of-force"];
    expect(bardSecrets(c,derive(c))).toEqual({bonus:2,known:2,places:2});
    c.classes[0].level=9;
    expect(bardSecrets(c,derive(c))).toEqual({bonus:2,known:0,places:0});
    c.classes[0].level=5;
    expect(bardSecrets(c,derive(c))).toEqual({bonus:0,known:0,places:0});
  });
});
