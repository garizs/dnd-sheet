import { renderToStaticMarkup as html } from "react-dom/server";
import { expect, it } from "vitest";
import { abilityList } from "../../rules/abilityList";
import { blankCharacter } from "../../rules/character";
import { derive } from "../../rules/derive";
import { abilityOffer, type AbilityOffer } from "../abilityOffer";
import { AbilityRow } from "./AbilityRow";

const noop=()=>{};
function prepare(classId:string,subclassId:string,key:string,used:Record<string,number>={}) {
  const c=blankCharacter();
  c.raceId="human";
  c.base={str:12,dex:16,con:14,int:12,wis:16,cha:16};
  c.classes=[{classId,subclassId,level:5,hpRolls:[]}];
  c.used=used;
  const sheet=derive(c);
  const row=abilityList(c,sheet).find(r=>r.key.startsWith(key));
  if(!row)throw new Error("Missing ability "+key);
  return abilityOffer(row,c,sheet);
}

function variants(offer:AbilityOffer) {
  return [
    html(<AbilityRow view="features" remaining={0} offer={offer} onInfo={noop}/>),
    html(<AbilityRow view="combat" offer={offer} onInfo={noop} onUse={noop}/>),
    html(<AbilityRow view="reference" offer={offer} onInfo={noop}/>),
  ];
}

it.each([
  ["monk","open-hand","patient-defense"],
  ["bard","lore","bardic-inspiration-d"],
  ["fighter","champion","second-wind"],
])("preserves the actual resource, owner, effects and image on all %s rows",(classId,subclassId,key)=>{
  const offer=prepare(classId,subclassId,key);
  const rows=variants(offer);
  const mechanics=rows.map(row=>row.match(/data-(?:art|resource|owner|formula|damage-type|muted)="[^"]+"/g));
  expect(mechanics[0]).toEqual(expect.arrayContaining([
    expect.stringMatching(/^data-resource=".+"/),expect.stringMatching(/^data-owner=".+"/),
    'data-art="'+offer.row.art+'"',
  ]));
  for(const parts of mechanics)expect(parts).toEqual(mechanics[0]);
});

it("keeps the exhausted rule readable and does not charge the second strike",()=>{
  const offer=prepare("monk","open-hand","flurry-of-blows",{ki:5});
  for(const row of variants(offer)) {
    expect(row).toContain('data-muted="true"');
    expect(row).toContain('data-resource="ki"');
    expect(row).not.toContain("disabled");
  }
  const strike={bonus:6,effects:[{formula:"1к6 + 3",type:"bludgeoning"}]};
  const next=html(<AbilityRow view="combat" offer={offer} onInfo={noop} onUse={noop}
    followUp={{title:"Второй удар",strike}}/>);
  expect(next).toContain("уже оплачено");
  expect(next).toContain('data-formula="1к6 + 3"');
  expect(next).toContain('data-price="attack"');
  expect(next).not.toContain('data-muted="true"');
  expect(next).not.toContain('data-resource="ki"');
});
