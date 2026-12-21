import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { blankCharacter } from "../../rules/character";
import { derive } from "../../rules/derive";
import { PersonalCombat } from "./PersonalCombat";

it.each([true,false])("keeps one Shield, Flash and secondary reaction with a second spell source, outside turn %s",outsideTurn=>{
  const c=blankCharacter();
  c.name="Руна";
  c.classes=[{classId:"artificer",subclassId:"battle-smith",level:7,hpRolls:[]},
    {classId:"wizard",subclassId:"abjuration",level:5,hpRolls:[]}];
  c.spells=["shield","counterspell","fireball"].map(id=>({classId:"wizard",id,prepared:true}));
  c.base.int=18;
  c.turn={outsideTurn,reaction:"Проблеск гениальности"};
  c.used["flash-of-genius"]=1;
  const before=structuredClone(c);
  const html=renderToStaticMarkup(<PersonalCombat c={c} sheet={derive(c)} />);
  const markers=['data-act="artificer-flash-of-genius"','aria-label="Описание. Щит"','aria-label="Описание. Контрзаклинание"'];
  for(const marker of markers)expect(html.split(marker).length-1,marker).toBe(1);
  expect(markers.map(x=>html.indexOf(x))).toEqual(markers.map(x=>html.indexOf(x)).sort((a,b)=>a-b));
  expect(html).toContain('aria-label="Описание. Огненный шар"');
  expect(html.match(/data-price="next"/g)?.length).toBeGreaterThanOrEqual(3);
  expect(html).toContain('data-resource="flash-of-genius"');
  expect(html).toContain("3/4");
  expect(c).toEqual(before);
});
