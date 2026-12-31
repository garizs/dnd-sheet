import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { checkSources, receivedChoices } from "@garizs/dnd-core/engine/heroRead";
import { value, statSpeed } from "@garizs/dnd-core/engine/value";
import { advanceTime, isVitalState, markSpellEffect, setManualCondition } from "./vitals";
import { adjustCurrent, endReceived, heroEffects, receivedSeconds } from "./heroEffects";
import type { RollContext } from "./rollcontext";
import { adventurer, field, oldMark, take } from "../test/round";
import { gearItem } from "./itemGear";
import { useStore } from "../state/store";
import { readHeroFile, writeHeroFile } from "../table/heroFile";
import { rollCheck } from "../ui/roll";
import { installTableRolls, type TableRollResult } from "../table/rolls";
import { blankCharacter, type Character } from "./character";
import { heroProfile } from "../table/profile";
import { derive } from "./derive";

const state = useStore.getState, saved = useStore.getState();
/** A monk: no cleric level, no spells. */
function monk(change?: (c: Character) => void) {
  const c = blankCharacter();
  c.classes = [{ classId: "monk", subclassId: null, level: 5, hpRolls: [] }];
  c.created = true;
  c.hp.current = 30;
  change?.(c);
  useStore.setState({ chars: { [c.id]: c }, currentId: c.id, history: [], lastRoll: null, physicalPrompt: null, physicalDice: true, rollMode: "normal" });
  return c;
}
const hero = () => state().chars[state().currentId!]!;
const context = (kind: RollContext["kind"], more: Partial<RollContext> = {}): RollContext => ({ character: hero(), sheet: derive(hero()), kind, ...more });
const plus = (value: number) => ({ value, parts: [{ label: "Модификатор", value }] });
/** Enters the faces one prompt after another. */
const enter = (...faces: number[]) => faces.forEach(face => state().physicalPrompt!.submit(face));
const faces = (...list: number[]) => vi.spyOn(crypto, "getRandomValues").mockImplementation(a => {
  const [sides, face] = [list.shift()!, list.shift()!];
  (a as unknown as Uint32Array)[0] = Math.floor((face - .5) / sides * 2 ** 32);
  return a;
});

beforeEach(() => monk());
afterEach(() => { vi.restoreAllMocks(); useStore.setState({ ...saved, lastRoll: null, physicalPrompt: null }); });

/** Перенос чужой метки из файла v1, в том числе нескольких источников. */
function receiveEffect(c:Character,id:string,from="Мира",ability?:string) {
  const before=heroEffects(c);
  const list=(c.vitals??={}).active??=[];
  const mark=oldMark(id,id==="aid"?8*3600:60);
  list.push({...mark, key:id, from, on:c.id, uid:id+"/"+list.length, since:{round:Math.floor((c.vitals.elapsed??0)/6),turn:c.id,n:list.length},
    ...(ability && {chosen:{ability}})});
  adjustCurrent(c,before);
  return true;
}
it("3.20. Палящая кара ждёт попадания вблизи, Благоволение богов действует на оба удара", () => {
  const c=adventurer("paladin",9,"devotion",["searing-smite"]);
  const hand={...gearItem("dagger"),equipped:true};
  const blade={...gearItem("shortsword"),equipped:true};
  c.inventory=[hand,blade];
  receiveEffect(c,"divine-favor");
  const f=field(c);
  f.use("searing-smite",{slot:3},take());
  const hit=(part:number)=>f.use("strike",{part,weapon:part===1?hand.uid:blade.uid,targets:[f.other]},q=>{
    if(q.kind==="roll" && q.purpose==="attack")return q.count===2 ? [15,16] : [15];
    return take()(q);
  });
  const thrown=hit(1);
  expect(thrown.notices.filter(n=>n.kind==="damage").map(n=>n.damageType)).toEqual(["piercing","radiant"]);
  const close=hit(0);
  expect(close.rolls.some(q=>q.damageType==="fire" && q.count===3 && q.sides===6)).toBe(true);
  expect(close.notices.some(n=>n.damageType==="radiant")).toBe(true);
  expect(close.hero.focus).toBeTruthy();
});

describe("effects of others work on a hero of any class", () => {
  it("adds a new d4 of Bless to every attack and save, not to checks, initiative or damage", () => {
    monk(c => { receiveEffect(c, "bless", "Норин"); });
    rollCheck("Атака", plus(6), { context: context("attack", { ability: "dex" }) });
    expect(state().physicalPrompt).toMatchObject({ face: true, max: 20 });
    enter(12);
    expect(state().physicalPrompt).toMatchObject({ face: false, min: 1, max: 4, ask: "Благословение · к4" });
    enter(3);
    expect(state().lastRoll).toMatchObject({ total: 21, face: 12, crit: false, parts: [{ label: "к20", value: 12 }, { label: "Благословение · к4", value: 3 }, { label: "Модификатор", value: 6 }] });
    rollCheck("Спасбросок", plus(2), { context: context("save", { ability: "wis" }) });
    enter(9, 4);
    expect(state().lastRoll!.total).toBe(15);
    for (const options of [{ context: context("check", { ability: "wis" }) }, { context: context("check", { ability: "dex" }), initiative: true }]) {
      rollCheck("Проверка", plus(1), options);
      enter(10);
      expect(state().lastRoll!.total).toBe(11);
      expect(state().physicalPrompt === null || state().physicalPrompt!.face).toBe(true);
    }
    for (const purpose of ["death", "concentration"] as const) expect(checkSources({ ...context("save"), purpose }).dice).toHaveLength(1);
  });

  it("gives the same outcome from the same faces of the app, the player and the table", () => {
    monk(c => { receiveEffect(c, "bless", "Норин"); receiveEffect(c, "bane", "Ведьма"); });
    const options = { context: context("attack", { ability: "dex" }) };
    rollCheck("Атака", plus(6), options);
    enter(12, 3, 1);
    const byHand = state().lastRoll!;
    useStore.setState({ physicalDice: false });
    faces(20, 12, 4, 3, 4, 1);
    rollCheck("Атака", plus(6), options);
    const byApp = state().lastRoll!;
    let formula = "";
    const table = (result: (formula: string) => TableRollResult) => {
      const stop = installTableRolls({ request: (f, _, resolve) => { formula = f; resolve(result(f)); } });
      rollCheck("Атака", plus(6), options);
      stop();
      return state().lastRoll!;
    };
    const digital = table(f => ({ kind: "digital", formula: f, mode: "normal", total: 20, natural: 12, groups: [{ sign: 1, values: [12] }, { sign: 1, values: [3] }, { sign: -1, values: [1] }, { sign: 1, values: [6] }] }));
    expect(formula).toBe("1d20+1d4-1d4+6");
    const physical = table(() => ({ kind: "physical", total: 20, natural: 12 }));
    for (const roll of [byHand, byApp, digital, physical]) {
      expect(roll).toMatchObject({ total: 20, face: 12, crit: false, fumble: false });
      expect(roll.parts.reduce((n, p) => n + Number(p.value), 0)).toBe(20);
    }
    expect(byApp.faces).toEqual([{ d: 20, v: 12, dropped: false }, { d: 4, v: 3 }, { d: 4, v: 1, negative: true }]);
    expect(byHand.parts.slice(1, 3)).toEqual([{ label: "Благословение · к4", value: 3 }, { label: "Порча · −к4", value: -1 }]);
  });

  it("refuses a table answer which these dice cannot give", () => {
    monk(c => { receiveEffect(c, "bless", "Норин"); });
    const stop = installTableRolls({ request: (_, __, resolve) => resolve({ kind: "physical", total: 30, natural: 12 }) });
    rollCheck("Атака", plus(6), { context: context("attack") });
    stop();
    expect(state().lastRoll).toBeNull();
    expect(state().notice?.text).toContain("не на тот бросок");
  });

  it("asks for two d20 and one d4 with a disadvantage, and a single d4 contributes to the total", () => {
    monk(c => { receiveEffect(c, "bless", "Норин"); setManualCondition(c, "poisoned", true); });
    useStore.setState({ physicalDice: false });
    faces(20, 19, 20, 2, 4, 4);
    rollCheck("Атака", plus(6), { context: context("attack") });
    expect(state().lastRoll).toMatchObject({ total: 12, face: 2, faces: [{ v: 19, dropped: true }, { v: 2, dropped: false }, { d: 4, v: 4 }] });
    expect(state().lastRoll!.faces?.filter(x=>x.d===4).map(x=>x.v)).toEqual([4]);
  });

  it("keeps two casts of one spell, counts one and lets the second go on", () => {
    const c = monk(x => { receiveEffect(x, "bless", "Норин"); advanceTime(x, 30); receiveEffect(x, "bless", "Мира"); });
    expect(checkSources(context("save")).dice).toHaveLength(1);
    expect(isVitalState(c.vitals)).toBe(true);
    advanceTime(c, 30);
    expect(c.vitals!.active!.map(e => e.from)).toEqual(["Мира"]);
    expect(receivedSeconds(c, c.vitals!.active![0]!)).toBe(30);
    advanceTime(c, 30);
    expect(c.vitals!.active).toBeUndefined();
  });

  it("sends the spell to the table as an effect and keeps its bonus out of the numbers", () => {
    const c = monk(), before = heroProfile(c);
    receiveEffect(c, "shield-of-faith", "Норин");
    const after = heroProfile(c);
    expect(derive(c).ac.value).toBe(before.ac + 2);
    expect(after.ac).toBe(before.ac);
    expect(after.effects).toMatchObject([{ key: "shield-of-faith", from: "Норин", on: c.id, since: { round: 0 } }]);
    expect(after).not.toHaveProperty("effectLabels");
  });

  it("does not touch the hero's own concentration", () => {
    const c = monk(x => { x.concentration = "fly"; x.concentrationSlot = 3; markSpellEffect(x, "fly", 3); receiveEffect(x, "bless", "Норин"); });
    expect(derive(c).otherSpeeds.fly).toBe(60);
    endReceived(c, c.vitals!.active![0]!.uid);
    expect(c.concentration).toBe("fly");
    expect(derive(c).otherSpeeds.fly).toBe(60);
  });
});

describe("armor class and speed come from the same effects", () => {
  it("counts a received spell once, whoever else has cast it", () => {
    const c = monk(), ac = derive(c).ac.value, speed = derive(c).speed.value;
    receiveEffect(c, "shield-of-faith", "Норин");
    expect(derive(c).ac).toMatchObject({ value: ac + 2 });
    expect(derive(c).ac.parts.at(-1)).toEqual({ label: "Щит веры", value: 2 });
    markSpellEffect(c, "shield-of-faith", 1);
    expect(derive(c).ac.value).toBe(ac + 2);
    receiveEffect(c, "longstrider");
    receiveEffect(c, "haste", "Мира");
    expect(derive(c)).toMatchObject({ ac: { value: ac + 4 }, speed: { value: (speed + 10) * 2 } });
    expect(checkSources(context("save", { ability:"dex", character:c })).adv).toEqual(["Ускорение"]);
  });

  it("halves the bonus of Longstrider together with the speed of an exhausted hero (PHB 2014 p. 291)", () => {
    const c = monk(x => { x.exhaustion = 2; }), whole = derive(c).walkBeforeExhaustion;
    receiveEffect(c, "longstrider", "Мира");
    expect(derive(c).speed.value).toBe(Math.floor((whole + 10) / 2));
  });

  it("leaves the hero exhausted after Haste until the end of the next turn", () => {
    const c = monk(x => { receiveEffect(x, "haste", "Мира"); }), speed = derive(c).speed.value / 2;
    const f=field(c);
    const key=f.world.state.active.find(a=>a.ref==="effect:haste")!.key;
    f.act({type:"manual",actor:f.self,change:{op:"end",keys:[key]}});
    const walk=()=>value(f.world,statSpeed("walk"),f.self).value;
    expect(walk()).toBe(0);
    expect(f.menu().some(k=>k.art==="strike" && !k.reason)).toBe(false);
    expect(f.world.state.actors.self!.turn.reaction).toBe(1);
    f.act({type:"next",actor:f.self});
    expect(walk()).toBe(0);
    f.act({type:"next",actor:f.other});
    f.act({type:"next",actor:f.self});
    expect(walk()).toBe(speed);
  });

  it("uses the better base without armor and the lower limit of Barkskin", () => {
    const c = monk(x => { x.base.wis = 8; receiveEffect(x, "mage-armor", "Мира"); });
    expect(derive(c).ac.value).toBe(13);
    receiveEffect(c, "barkskin", "Друид");
    expect(derive(c).ac.value).toBe(16);
  });
});

describe("one-time dice and choices", () => {
  it("offers Guidance to a check only and spends it once", () => {
    const c = monk(x => { receiveEffect(x, "guidance", "Норин"); });
    const f=field(c);
    const check=()=>f.act({type:"manual",actor:f.self,change:{op:"check",targets:[f.self],skill:"perception"}},q=>{
      if(q.kind==="reaction" && q.title==="Указание") return q.options[0].id;
      if(q.kind==="roll") return q.sides===20 ? [8] : [4];
    });
    const first=check();
    expect(first.rolls.some(q=>q.sides===4)).toBe(true);
    expect(first.notices.find(n=>n.kind==="check")?.total).toBe(12);
    expect(check().rolls.some(q=>q.sides===4)).toBe(false);
    expect(f.world.state.active.some(a=>a.ref==="effect:guidance")).toBe(false);
  });
  it("Сглаз при получении требует характеристики. Помеха проверкам, но не спасброскам", () => {
    const c=monk();
    const rows=receivedChoices(derive(c)).filter(k=>k.art==="spell:hex");
    expect(rows).toHaveLength(6);
    const f=field(c);
    const row=rows.find(x=>x.key.endsWith("/str"))!;
    f.act({type:"manual",actor:f.self,change:row.op});
    receiveEffect(c,"hex","Ведьма","str");
    const list=(kind:RollContext["kind"], ability:"str"|"dex")=>checkSources(context(kind,{ability})).dis;
    expect(list("check","str")).toEqual(["Сглаз"]);
    expect([list("save","str"),list("attack","str"),list("check","dex")]).toEqual([[],[],[]]);
  });

  it("7.20 и 6.8: Подмога повышает текущие хиты и предел на срок, входит в профиль ровно раз", () => {
    const c = monk(x => { x.hp.maxOverride = 30; x.hp.current = 26; });
    expect(receiveEffect(c, "aid", "Норин")).toBe(true);
    expect([derive(c).hpMax.value, c.hp.current]).toEqual([35, 31]);
    markSpellEffect(c, "aid", 3);
    expect([derive(c).hpMax.value, c.hp.current]).toEqual([40, 36]);
    expect(heroProfile(c).hp).toMatchObject({ max: 40, current: 36 });
    advanceTime(c, 8 * 3600);
    expect([derive(c).hpMax.value, c.hp.current]).toEqual([30, 26]);
  });

  const incoming = ["aid", "bane", "barkskin", "beacon-of-hope", "bestow-curse", "bless", "blink", "blur", "calm-emotions", "charm-monster", "charm-person", "compelled-duel", "darkvision", "death-ward", "divine-favor", "earthbind", "elemental-bane", "elemental-weapon", "enhance-ability", "enlarge-reduce", "enthrall", "faerie-fire", "feign-death", "flame-arrows", "fly", "freedom-of-movement", "gaseous-form", "greater-invisibility", "guardian-of-nature", "guidance", "haste", "heroes-feast", "hex", "hunters-mark", "intellect-fortress", "invisibility", "irresistible-dance", "jump", "light", "longstrider", "mage-armor", "magic-weapon", "mass-suggestion", "mind-spike", "mirror-image", "mislead", "modify-memory", "primordial-ward", "protection-from-energy", "protection-from-evil-and-good", "protection-from-poison", "raise-dead", "resistance", "sanctuary", "see-invisibility", "seeming", "shield-of-faith", "shillelagh", "skill-empowerment", "spider-climb", "stoneskin", "suggestion", "tashas-caustic-brew", "tashas-otherworldly-guise", "tree-stride", "true-seeing", "warding-bond", "water-walk", "word-of-recall", "zephyr-strike"];
  it("Прежние наложения узнаются после переноса описи", () => {
    const current=receivedChoices(derive(monk()));
    expect(new Set(current.map(k=>k.key)).size).toBe(current.length);
    for(const key of ["bless","guidance","aid","haste","hex"]) expect(current.some(k=>k.art==="spell:"+key),key).toBe(true);
  });
  it.each(incoming)("6.8. Перенос, срок и ручное снятие %s на чужом листе", id=>{
    const c=monk(x=>{receiveEffect(x,id,"Норин");});
    expect(isVitalState(c.vitals)).toBe(true);
    // An import is a copy with a new id. The effect goes on, and it can still end.
    const { hero: copy } = readHeroFile(writeHeroFile(c));
    expect(copy.vitals!.active).toHaveLength(1);
    copy.id = "copy-" + id;
    expect(heroEffects(copy).map(e => e.on)).toEqual([copy.id]);
    advanceTime(copy, 48 * 3600);
    // Слабость воскрешённого снимают долгие отдыхи, а не время: PHB RU, с. 249. Из убежища возвращает мастер, с. 277.
    expect(heroEffects(copy).filter(e => e.key !== "lethargy" && !e.wanes && !e.until.some(u => "manual" in u))).toEqual([]);
    endReceived(c, c.vitals!.active![0]!.uid);
    expect(heroEffects(c).filter(e => e.key !== "lethargy")).toEqual([]);
  });
});

describe("conditions in rolls", () => {
  it.each([["blinded", "attack", "dis"], ["prone", "attack", "dis"], ["restrained", "attack", "dis"], ["restrained", "save", "dis"], ["invisible", "attack", "adv"], ["poisoned", "check", "dis"]] as const)("%s changes %s", (id, kind, mode) => {
    const c = monk(x => setManualCondition(x, id, true)), own = context(kind, { ability: "dex", character: c });
    const modifiers=checkSources(own);
    expect([modifiers.adv.length,modifiers.dis.length]).toEqual(mode==="adv"?[1,0]:[0,1]);
  });
  it("Паралич. Спасбросок Ловкости провален без кости",()=>{
    const c=monk(x=>setManualCondition(x,"paralyzed",true));
    const f=field(c);
    const out=f.act({type:"manual",actor:f.self,change:{op:"check",save:"dex",targets:[f.self],dc:1}});
    expect(out.rolls).toHaveLength(0);
    expect(out.notices.some(n=>n.kind==="save" && !n.pass)).toBe(true);
  });
});
it("6.8. Ускорение даёт один дополнительный удар, без нового действия Атака",()=>{
  const c=monk(x=>{receiveEffect(x,"haste","Мира");});
  const f=field(c);
  for(let i=0;i<2;i++) f.use("strike",{weapon:"unarmed-strike",targets:[f.other]},take());
  const extra=f.menu().find(k=>k.command.active && !k.reason && k.name==="Ускорение")!;
  const out=f.act(extra.command,take());
  expect(out.rolls.filter(q=>q.purpose==="attack")).toHaveLength(1);
  expect(f.menu().some(k=>k.id===extra.id && !k.reason)).toBe(false);
});
