import { renderToStaticMarkup as html } from "react-dom/server";
import { afterEach, expect, it } from "vitest";
import { catalog, damageTypeById } from "../../data/catalog";
import { blankCharacter } from "../../rules/character";
import { derive } from "../../rules/derive";
import { add, dice, flat } from "../../rules/dice";
import { computeSpell } from "../../rules/spellcalc";
import { normalizeSavedState } from "../../state/saves";
import { useStore } from "../../state/store";
import { rollDamage } from "../roll";
import { SpellGeometry } from "../tabs/SpellGeometry";
import { DamageType } from "./DamageType";
import { EffectsPreview, rollEffects, weaponEffects, weaponGroups } from "./EffectsPreview";
import { Geometry } from "./Geometry";
import { RollHistoryEntry, RollOutcome } from "./Outcomes";

const state = useStore.getState;
const initial = state();
afterEach(()=>useStore.setState(initial));
function displays(){
  const roll = state().lastRoll!;
  const saved = normalizeSavedState(JSON.parse(JSON.stringify({chars:{},history:state().history})));
  expect(rollEffects(saved.history![0])).toEqual(rollEffects(roll));
  return [html(<RollOutcome roll={roll} landed animate={false} land={()=>{}}/>),
    html(<RollHistoryEntry roll={saved.history![0]}/>)];
}

it.each(["acid","bludgeoning","cold","fire","force","lightning","necrotic","piercing","poison","psychic","radiant","slashing","thunder"])(
  "shows one typed effect in the equipment preview, card, actual roll and restored history for %s", type=>{
    const attack = {damage:add(dice(1,6),flat(-1)),damageType:type,extra:[]};
    const preview = weaponEffects(attack);
    const name = damageTypeById[type].name;
    const badge = html(<DamageType type={type} />);
    expect(badge).toContain(name);
    expect(badge).toContain('data-art="damage:'+type+'"');
    useStore.setState({history:[],physicalDice:false});
    rollDamage("Урон",attack.damage,{damageType:type,maxDice:true});
    expect(state().lastRoll?.total).toBe(5);
    for(const surface of [html(<EffectsPreview parts={preview}/>),html(<EffectsPreview parts={preview} mode="card"/>),...displays()]) {
      expect(surface.match(/data-damage-type=/g)).toHaveLength(1);
      expect(surface).toContain('data-mechanic="damage-type"');
      expect(surface).toContain('data-art="damage:'+type+'"');
      expect(surface).toContain('data-formula="1к6 − 1"');
      expect(surface).toContain('aria-label="'+name+'"');
    }
});

it("separates guaranteed dice from a conditional rider and a subclass bonus",()=>{
  const weapon = { damage:add(dice(1,8),flat(4)), damageType:"slashing", extra:[
    {dice:"2d6",type:"fire"}, {dice:"1d6",type:"necrotic",when:"Сглаз"},
    {dice:"1d8",type:"radiant",when:"Улучшенная божественная кара, каждое попадание"},
  ]};
  expect(weaponGroups(weapon).map(g=>g.type)).toEqual(["slashing","fire","radiant"]);
  expect(weaponEffects(weapon).map(p=>p.formula)).toEqual(["1к8 + 4","2к6","1к8"]);
  const row = html(<EffectsPreview parts={[...weaponEffects(weapon),
    {type:"necrotic",formula:"1к6",label:"Сглаз",conditional:true}]}/>);
  expect(row.match(/data-conditional="true"/g)).toHaveLength(1);
  expect(row).toContain('aria-label="Сглаз · некротическая энергия"');
  expect(row).toContain(">+1к6<");
});

it("does not allocate a handwritten critical total to individual damage groups",()=>{
  useStore.setState({history:[],physicalDice:true});
  rollDamage("Урон",add(dice(1,6),flat(3)),{crit:true,damageType:"piercing",
    extraDamage:[{expr:dice(3,6),label:"Психический кинжал",type:"psychic"}]});
  expect(state().physicalPrompt?.effects?.map(e=>e.formula)).toEqual(["2к6 + 3","6к6"]);
  state().physicalPrompt!.submit(31);
  expect(rollEffects(state().lastRoll!).map(e=>e.total)).toEqual([undefined,undefined]);
  for(const markup of displays()){
    expect(markup.match(/data-total=/g)).toHaveLength(1);
    expect(markup).toContain('data-total="31"');
    expect(markup).toContain('data-formula="6к6"');
    expect(markup).not.toContain("undefined");
    expect(markup).not.toContain("dice-row");
  }
});

it.each(["heal","temp","other"] as const)("keeps the recorded %s kind without inventing damage",kind=>{
  useStore.setState({history:[],physicalDice:false});
  rollDamage("Эффект",add(dice(1,6),flat(2)),{effectKind:kind,maxDice:true});
  const [result,history]=displays();
  expect(result).toContain('data-mechanic="modifier"');
  expect(result).toContain(">+2<");
  for(const markup of [result,history]){
    expect(markup).toContain('data-effect="'+kind+'" data-formula="1к6 + 2"');
    expect(markup).toContain('data-total="8"');
    expect(markup).not.toContain("data-damage-type");
    if(kind!=="other") expect(markup).toContain('data-art="die:D6_Healing"');
  }
});

it("announces the rejected d20 once, only when the pair has landed",()=>{
  const roll={id:"save",at:1,label:"Ловкость",dice:"к20 с преимуществом",total:20,
    faces:[{v:4,d:20,dropped:true},{v:18,d:20}],parts:[{label:"к20",value:18},{label:"ЛОВ",value:2}]};
  const render=(landed:boolean)=>html(<RollOutcome roll={roll} landed={landed} animate={false} land={()=>{}}/>);
  expect(render(false)).not.toContain("Выпало");
  expect(render(true).match(/Итог 20\. Выпало 4 и 18, отброшено 4/g)).toHaveLength(1);
});

it("preserves a parenthesized repeated expression and a negative rider",()=>{
  const markup=html(<EffectsPreview parts={[{type:"force",times:2,formula:"1к10 + 4"},
    {kind:"other",formula:"−1к6",additive:true,label:"Горе"}]}/>);
  expect(markup).toContain("2 × (1к10 + 4)");
  expect(markup).toContain(">−1к6<");
  expect(markup).not.toContain("+−");
  expect(html(<EffectsPreview parts={[]}/>)).toBe("");
});

it.each([["fireball","sphere","Радиус 20 фт"],["fog-cloud","sphere","Радиус 60 фт"],
  ["thunderwave","cube","Ребро 15 фт"],["lightning-bolt","line","Ширина 5 фт"],
  ["fly","target","system:hand-stop"],["mage-hand","target","system:arrows-horizontal"],
  ["shield","target","system:user"],["fire-bolt","target","system:focus-2"]])(
  "uses actual range and area data for %s",(id,shape,text)=>{
    const c=blankCharacter();
    c.classes=[{classId:"wizard",subclassId:"divination",level:5,hpRolls:[]}];
    const spell=catalog.spells[id];
    const r=computeSpell(spell,c,derive(c),{slot:spell.level?3:0,classId:"wizard"});
    const markup=html(<SpellGeometry r={r}/>);
    expect(markup).toContain('data-shape="'+shape+'"');
    expect(markup).toContain(text);
    if(shape==="cube" || shape==="line") expect(markup).toContain('data-origin="true"');
  });

it("keeps separate measurement arrows and dimensions in stacked cards",()=>{
  const shapes=["sphere","cube","line","circle","square","wall","ring","cylinder","cone"];
  const markup=html(<>{shapes.map(type=><Geometry key={type} title={type} type={type}>10 фт</Geometry>)}</>);
  const ids=[...markup.matchAll(/id="(arrow[^"]+)"/g)].map(m=>m[1]);
  expect(new Set(ids).size).toBe(shapes.length);
  for(const id of ids)expect(markup).toContain('marker-end="url(#'+id+')"');
});
