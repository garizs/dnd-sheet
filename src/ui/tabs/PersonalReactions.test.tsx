import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { blankCharacter } from "../../rules/character";
import { derive } from "../../rules/derive";
import { listedSpells } from "../../rules/listedSpells";
import { spellOffer } from "./BattleSpells";
import { PersonalCombat } from "./PersonalCombat";

function offer(c: ReturnType<typeof blankCharacter>, id: string) {
  const sheet=derive(c);
  const entry=listedSpells(c,sheet).find(l=>l.spell.id===id)!;
  return spellOffer(c,sheet,entry);
}

it("distinguishes ordinary, created and pact slots at the same level, even when exhausted",()=>{
  const c=blankCharacter();
  c.classes=[{classId:"sorcerer",subclassId:"draconic",level:3,hpRolls:[]},
    {classId:"warlock",subclassId:"fiend",level:3,hpRolls:[]}];
  c.spells=[{id:"misty-step",classId:"sorcerer",prepared:true}];
  c.resourceEffects={createdSlots:[0,1,0,0,0,0,0,0,0]};
  expect(offer(c,"misty-step")).toMatchObject({price:"ячейка 2 ур.",source:{id:"spellcasting:2"}});
  c.slotsUsed[1]=2;
  expect(offer(c,"misty-step")).toMatchObject({price:"созданная ячейка 2 ур.",source:{id:"created:2"}});
  delete c.resourceEffects;
  expect(offer(c,"misty-step")).toMatchObject({price:"договор 2 ур.",source:{id:"pact"}});
  c.pactUsed=2;
  expect(offer(c,"misty-step")).toMatchObject({price:"ячейка 2 ур.",source:{left:0},reason:"Нет подходящей ячейки."});
});

it("speaks the level actually granted by the pact after the last slot is spent",()=>{
  const c=blankCharacter();
  c.classes=[{classId:"warlock",subclassId:"fiend",level:5,hpRolls:[]}];
  c.spells=[{id:"misty-step",classId:"warlock",prepared:true}];
  c.pactUsed=2;
  expect(offer(c,"misty-step")).toMatchObject({price:"договор 3 ур.",slot:3,source:{id:"pact",left:0},reason:"Нет подходящей ячейки."});
});

it("does not call a prepared mastery or a free signature spell an ordinary slot",()=>{
  const c=blankCharacter();
  c.classes=[{classId:"wizard",subclassId:"divination",level:20,hpRolls:[]}];
  c.spells=["magic-missile","web","fireball","fly"].map(id=>({classId:"wizard",id,prepared:true}));
  c.choices={"spell-mastery#1":["magic-missile"],"spell-mastery#2":["web"],"signature-spell":["fireball","fly"]};
  expect(offer(c,"web")).toMatchObject({price:"мастерство 2 ур.",source:{kind:"mastery"}});
  expect(offer(c,"fireball")).toMatchObject({price:"фирменное 3 ур.",source:{kind:"signature"}});
  c.used["signature-spell:fireball"]=1;
  expect(offer(c,"fireball")).toMatchObject({price:"ячейка 3 ур.",source:{kind:"spellcasting"}});
});

it.each([["shadow-magic","darkness","eyes"],["aberrant-mind","detect-thoughts","psionic"]])(
  "offers %s class points only when the spell is eligible, out of slots and affordable", (subclassId,id,special)=>{
    const c=blankCharacter();
    c.classes=[{classId:"sorcerer",subclassId,level:6,hpRolls:[]}];
    c.spells=[{id:"misty-step",classId:"sorcerer",prepared:true}];
    expect(offer(c,id)).toMatchObject({price:"ячейка 2 ур.",special:undefined});
    c.slotsUsed=[4,3,3,0,0,0,0,0,0];
    const before=structuredClone(c);
    expect(offer(c,id)).toMatchObject({price:"2 · Единицы чародейства",slot:2,special,reason:null});
    expect(offer(c,"misty-step")).toMatchObject({reason:"Нет подходящей ячейки.",special:undefined});
    expect(c).toEqual(before);
    c.used["sorcery-points"]=5;
    expect(offer(c,id)).toMatchObject({price:"ячейка 2 ур.",special:undefined,reason:"Нет подходящей ячейки."});
  }
);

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
