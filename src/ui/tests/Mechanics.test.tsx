import { resourcePrice } from "../../rules/resourceView";
import { rollView } from "../rollView";
import { renderToStaticMarkup as html } from "react-dom/server";
import { expect, expectTypeOf, it } from "vitest";
import { ApplyButton, EffectsPreview, MechanicRow, MechanicSummary, type Price } from "@garizs/dnd-ui/Mechanics";
import { RollHistoryEntry, RollOutcome } from "@garizs/dnd-ui/Outcomes";
import { damageLabel } from "@garizs/dnd-ui/DamageType";
import { examples, family, rolls, damageKinds, weapons, monk } from "../../library/cases";
import { rollEffects } from "@garizs/dnd-ui/EffectsPreview";
import { RowChoice } from "@garizs/dnd-ui/RowChoice";
import { Geometry } from "@garizs/dnd-ui/Geometry";

const noop=()=>{};
const marks=(s:string)=>[...s.matchAll(/data-damage-type="([^"]+)" data-formula="([^"]+)"/g)].map(m=>m.slice(1));
const price: Price=resourcePrice({id:"ki",n:2,...monk});

it("requires an owner for both the price and balance of an identified pool",()=>{
  expectTypeOf<{kind:"resource";id:string}>().not.toExtend<Price>();
  expectTypeOf<{kind:"stock";id:string;left:number}>().not.toExtend<Price>();
  expectTypeOf<{kind:"stock";left:number}>().toExtend<Price>();
  expectTypeOf<{kind:"resource";id:string;art:string}>().toExtend<Price>();
  expectTypeOf<{id:string}&typeof monk>().toExtend<Parameters<typeof resourcePrice>[0]>();
});

it("keeps each part of the attack through every preview, result and history",()=>{
  const rows=(["weapon","spell","ability","item","feature"] as const).map(kind=>
    html(<MechanicRow key={kind} kind={kind} title="Пример" art="item:dagger" effects={weapons}/>));
  const results=[html(<MechanicSummary effects={weapons}/>),
    html(<RollOutcome roll={rollView(rolls.mixed)} animate={false} landed land={noop}/>),
    html(<RollHistoryEntry roll={rolls.mixed}/>),html(<RollHistoryEntry roll={rolls.manual}/>)];
  for(const text of rows.concat(results)){
    expect(marks(text)).toEqual([["piercing","1к6 + 3"],["psychic","3к6"]]);
    expect(text).toContain('data-art="damage:piercing"');
    expect(text).toContain('data-art="damage:psychic"');
  }
  expect(rollEffects(rolls.manual).every(p=>!p.dice&&p.total===undefined)).toBe(true);
  expect(rollEffects(rolls.mixed).map(p=>p.total)).toEqual([7,12]);
});

it.each(damageKinds)("exposes a readable type, shape and amount for %s",type=>{
  const text=html(<EffectsPreview parts={[{formula:"2к6",type}]} mode="card"/>);
  expect(text).toContain(damageLabel(type));
  expect(text).toContain('data-art="damage:'+type+'"');
  expect(text).toContain('data-art="die:D6_');
  expect(text).not.toContain("data-art-error");
});
it("distinguishes healing and temporary hit points in both outcomes",()=>{
  for(const [key,kind,title] of [["healing","heal","Лечение"],["temporary","temp","Временные хиты"]]){
    expect(rollEffects(rolls[key])[0].kind).toBe(kind);
    for(const markup of [html(<RollHistoryEntry roll={rolls[key]}/>),
      html(<RollOutcome roll={rollView(rolls[key])} animate={false} landed land={noop}/>)]) {
      expect(markup).toContain('data-effect="'+kind+'"');
      expect(markup).toContain(title);
      expect(markup).not.toContain("data-damage-type");
    }
  }
});
it("keeps the price, effect and reason when a custom action name replaces button text",()=>{
  const row=html(<MechanicRow kind="ability" title="Приём" label="Подробнее" art="feature:stunning-strike"
    onTap={noop} onInfo={noop} price={price} detail={{kind:"duration",text:"1 час"}} reason="Осталась одна ци"/>);
  const refs=row.match(/aria-describedby="([^"]+)"/)?.[1].split(" ");
  expect(refs).toHaveLength(3);
  for(const id of refs!)expect(row).toContain('id="'+id+'"');
  expect(row).toContain('data-fact="reason"');
  expect(row).toContain('data-fact="duration"');
  expect(row).toContain('aria-label="2 · Ци"');
  expect(row).toContain('data-owner="Монах"');
  expect(row).not.toContain('disabled=""');
});
it("does not add prices to read-only text, or let a blocked action apply twice",()=>{
  expect(html(<MechanicSummary price={{kind:"all",prices:[]}}/>)).toBe("");
  const htmlButton=html(<ApplyButton aria-label="Применить" price={price} pending>Начать</ApplyButton>);
  expect(htmlButton).toContain('aria-busy="true"');
  expect(htmlButton).toContain('aria-describedby=');
  expect(htmlButton).toContain('disabled=""');
  expect(html(<ApplyButton reason="Нет ячеек">Наложить</ApplyButton>)).toContain('data-fact="reason">Нет ячеек');
});
it("distinguishes a known selection and a preparation draft from casting",()=>{
  const available=html(<RowChoice mode="choose" title="Полёт" selected={false} onTap={noop}/>);
  const marked=html(<RowChoice mode="prepare" title="Полёт" selected onTap={noop}/>);
  expect(available).toContain('aria-pressed="false"');
  expect(marked).toContain('role="checkbox"');
  expect(marked).toContain('aria-checked="true"');
  expect(marked).not.toContain('data-price');
});
it("keeps three slot sources distinct at the same level",()=>{
  const prices: Price[]=[{kind:"slot",level:2},{kind:"slot",level:2,created:true},{kind:"slot",level:2,source:"pact"}];
  const markup=html(<MechanicSummary price={{kind:"all",prices}}/>);
  expect([...markup.matchAll(/data-source="(\w+)"/g)].map(m=>m[1])).toEqual(["ordinary","created","pact"]);
});
it("does not reuse the SVG arrow id across simultaneous diagrams",()=>{
  const shapes=html(<><Geometry title="Пузырь" type="sphere">Радиус 5</Geometry>
    <Geometry title="Волна" type="cone" physical>Длина 15</Geometry></>);
  const ids=[...shapes.matchAll(/id="(arrow[^"]+)"/g)].map(m=>m[1]);
  expect(new Set(ids).size).toBe(2);
  for(const id of ids)expect(shapes).toContain("url(#"+id+")");
});
it("provides one distinct library route for every class and every state",()=>{
  expect(new Set(examples.map(e=>e.id)).size).toBe(examples.length);
  expect(examples.filter(e=>e.section==="identity").map(e=>e.id)).toEqual(family.map(c=>c.id));
  expect(family).toHaveLength(13);
  expect(new Set(family.flatMap(c=>c.children.map(s=>s.id))).size).toBe(108);
});
