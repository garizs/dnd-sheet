import { afterEach, expect, it, vi } from "vitest";
import { blankCharacter, type Character } from "../../rules/character";
import { derive } from "../../rules/derive";
import { useStore } from "../../state/store";
import { normalizeCharacter, parseCharacterImport } from "../../state/saves";
import { personalAttack } from "./useWeaponAttack";

const initial = useStore.getState();
afterEach(() => {
  vi.restoreAllMocks();
  useStore.setState(initial);
});
const state = () => useStore.getState();
const actor = () => state().chars[state().currentId!];
const latest = () => state().lastRoll!;
const stun = "stunning-strike#0";

function setup(change?: (c: Character) => void, ...rolls: number[]) {
  const c = blankCharacter();
  c.classes = [{ classId:"monk",subclassId:"open-hand",level:5,hpRolls:[] }];
  c.base.dex = c.base.wis = 15;
  c.hp.current = 27;
  c.used.ki = 2;
  c.inventory.push({
    baseId:"dagger",uid:"psy",magicId:null,equipped:true,attuned:false,custom:null,qty:1,
    stats:{name:"Психический кинжал",extraDamage:[{dice:"3d6",type:"psychic"}]},
  });
  change?.(c);
  useStore.setState({ chars: { [c.id]:c }, currentId:c.id, history:[], rollMode:"normal" });
  vi.spyOn(crypto, "getRandomValues").mockImplementation(a => {
    if (a instanceof Uint32Array) a.fill(Math.floor((rolls.shift() ?? .51) * 2 ** 32));
    return a;
  });
  const sheet = derive(c);
  return { ...personalAttack(c, sheet), dagger: sheet.attacks[0], punch: sheet.attacks[1] };
}

it("combat-03/04: allows reading and restoring the exact die, then charges once for a confirmed hit", () => {
  const { shoot, dagger } = setup();
  shoot(dagger);
  const roll = latest();
  expect(roll.total).toBe(17);
  expect(roll.riders?.map(k => k.id)).toContain(stun);
  roll.onDismiss!(roll, [stun]);
  state().clearRoll();
  const resumed = personalAttack(actor(), derive(actor()));
  resumed.resume();
  expect(latest()).toMatchObject({ id: roll.id, total: 17, picked:[stun], contextKind:"attack" });
  expect(state().history).toHaveLength(1);
  expect(actor().turn!.attacks).toBe(1);
  expect(actor().used.ki).toBe(2);
  const hit = latest().followUp!;
  hit.run(false, [stun]);
  hit.run(false, [stun]);
  expect(actor().used.ki).toBe(3);
  expect(actor().turn!.attacks).toBe(1);
  expect(actor().pendingAttack).toBeUndefined();
  expect(state().history).toHaveLength(2);
  expect(latest().total).toBe(19);
  expect(latest().note).toContain("ТЕЛ против Сл 14");
});

it("restores a named technique from a save and never charges a stale callback or a second tap", () => {
  const { shoot, punch } = setup(c => { c.classes[0].level = 17; c.used.ki = 14; });
  shoot(punch);
  const palm = "quivering-palm#0";
  const roll = latest();
  expect(roll.riders?.map(k => k.id)).toContain(palm);
  roll.onDismiss!(roll, [palm]);
  const old = actor();
  expect(parseCharacterImport(JSON.stringify(old)).characters[0].pendingAttack?.inputs).toBeUndefined();
  const stored = { ...old, pendingAttack: { ...old.pendingAttack!, inputs: { palmTarget: "Огр" } } };
  const hero = parseCharacterImport(JSON.stringify(stored)).characters[0];
  useStore.setState({ chars: { [hero.id]:hero }, lastRoll:null });
  personalAttack(hero, derive(hero)).resume();
  expect(latest()).toMatchObject({ id:roll.id, total:roll.total, picked:[palm] });
  expect(roll.onMiss!()).toBe(false);
  expect(roll.followUp!.run(false,[palm])).toBe(false);
  expect(actor().used.ki).toBe(14);
  const confirm = latest().followUp!;
  confirm.run(false,[palm]);
  expect(confirm.run(false,[palm])).toBe(false);
  expect(actor().used.ki).toBe(17);
  expect(actor().vitals?.features?.filter(f=>f.id==="quivering-palm")).toMatchObject([{ detail:"Огр" }]);
  expect(actor().turn!.attacks).toBe(1);
  expect(actor().pendingAttack).toBeUndefined();
  expect(state().history).toHaveLength(2);
});

it("rejects invalid saved inputs at import and on storage load, including invalid payment sources", () => {
  const { shoot, dagger } = setup();
  shoot(dagger);
  const flourish = { type:1, master:false, other:"Орк", manual:"4", follow:false };
  const smite = { source:"spell", level:2, undead:false };
  const record = (patch:object) => ({ ...actor(), pendingAttack:{ ...actor().pendingAttack!, ...patch } });
  const inputs = { flourish, huge:true, mark:"Зомби", firstFey:true, swarmSave:"passed", valor:"" };
  const saved = JSON.stringify(record({ inputs, smite }));
  expect(parseCharacterImport(saved).characters[0].pendingAttack).toMatchObject({ inputs, smite });
  const invalidInputs = [
    null, [], { notAField:true }, { huge:"true" }, { mark:7 }, { foe:"я".repeat(91) },
    { sneakTarget:"я".repeat(49) }, { ancestor:"я".repeat(81) }, { valor:"123456" },
    { replaceConcentration:1 }, { firstFey:0 }, { swarmSave:"auto" }, { flourish:[] },
    ...[{ type:3 }, { type:.5 }, { master:1 }, { other:[] }, { follow:"yes" }, { manual:7 }, { extra:1 }]
      .map(update => ({ flourish:{ ...flourish, ...update } })),
  ];
  const invalid = [
    ...invalidInputs.map(inputs => ({ inputs })),
    ...[{ source:"other" }, { level:0 }, { source:"pact", created:true }, { source:"pact", level:6 },
      { created:true, level:6 }, { created:"false" }].map(s=>({ smite:{ ...smite, ...s } })),
  ];
  for (const patch of invalid) {
    expect(()=>normalizeCharacter(record(patch))).toThrow(/pendingAttack/);
    expect(()=>parseCharacterImport(JSON.stringify(record(patch)))).toThrow(/pendingAttack/);
  }
  expect(actor().turn?.attacks).toBe(1);
  expect(actor().used.ki).toBe(2);
});

it.each(["ordinary","created","pact"] as const)("combat-18: never substitutes another equal %s slot on re-entry or a missed payment", source => {
  const {shoot,dagger}=setup(c=>{
    c.classes=[
      {classId:"paladin",subclassId:"devotion",level:5,hpRolls:[]},
      {classId:"warlock",subclassId:"fiend",level:3,hpRolls:[]},
      {classId:"sorcerer",subclassId:"draconic",level:3,hpRolls:[]},
    ];
    c.base.cha=c.base.str=15;
    c.slotsUsed[1]=2;
    c.pactUsed=1;
    c.resourceEffects={createdSlots:[0,1,0,0,0,0,0,0,0]};
  });
  shoot(dagger);
  const roll=latest();
  const picked=["divine-smite#0"];
  expect(roll.riders?.map(k=>k.id)).toContain(picked[0]);
  roll.onDismiss!(roll,picked);
  const saved=actor();
  const smite={source:source==="pact"?"pact":"spell",level:2,created:source==="created",undead:false};
  const hero=parseCharacterImport(JSON.stringify({...saved,pendingAttack:{...saved.pendingAttack,smite}})).characters[0];
  useStore.setState({chars:{[hero.id]:hero},lastRoll:null});
  personalAttack(hero,derive(hero)).resume();
  const paid=[2,1,1];
  if(source==="ordinary")paid[0]++;
  if(source==="created")paid[1]--;
  if(source==="pact")paid[2]++;
  const amounts=()=>[actor().slotsUsed[1],actor().resourceEffects?.createdSlots?.[1]??0,actor().pactUsed];
  const change=(value:number[])=>state().update(hero.id,x=>{
    x.slotsUsed[1]=value[0];x.resourceEffects!.createdSlots![1]=value[1];x.pactUsed=value[2];
  });
  const hit=latest().followUp!;
  change(paid);
  expect(hit.run(false,picked)).toBe(false);
  expect(amounts()).toEqual(paid);
  expect(state().history).toHaveLength(1);
  change([2,1,1]);
  hit.run(false,picked);
  expect(hit.run(false,picked)).toBe(false);
  expect(amounts()).toEqual(paid);
  expect(state().history).toHaveLength(2);
  expect(latest().groups?.find(g=>g.type==="radiant")?.count).toBe(3);
});

it("combat-04: discards unpaid choices on a miss and rejects a delayed success", () => {
  const { shoot, dagger } = setup();
  shoot(dagger);
  const roll = latest();
  roll.onMiss!();
  roll.followUp!.run(false,[stun]);
  expect(actor().used.ki).toBe(2);
  expect(actor().turn!.attacks).toBe(1);
  expect(state().history).toHaveLength(1);
});

it("combat-09: does not move a pending Hex choice to a different target", () => {
  const { shoot, dagger, resume } = setup(c => {
    c.concentration = "hex";
    c.vitals = { effects:[{ id:"hex", slot:1, target:"other", targetName:"Огр", concentration:true }] };
  });
  shoot(dagger);
  const hit = latest();
  const choice = hit.riders!.find(x => x.art === "spell:hex")!;
  expect(choice.label).toContain("Огр");
  hit.onDismiss!(hit,[choice.id]);
  state().update(actor().id, x => { x.vitals!.effects![0].targetName = "Тролль"; });
  resume();
  const fresh = latest().riders!.find(x => x.art === "spell:hex")!;
  expect(fresh.label).toContain("Тролль");
  expect(fresh.id).not.toBe(choice.id);
  expect(latest().followUp!.run(false,[choice.id])).toBe(false);
  expect(state().history).toHaveLength(1);
  latest().followUp!.run(false,[]);
  expect(latest().total).toBe(19);
});

it("combat-09: rejects a stale price without consuming another attempt", () => {
  const { shoot, dagger } = setup(c => { c.used.ki = 4; });
  shoot(dagger);
  const hit = latest();
  state().update(actor().id, x => { x.used.ki = 5; });
  expect(hit.followUp!.run(false, [stun])).toBe(false);
  expect(latest().total).toBe(17);
  expect(actor().pendingAttack?.last.total).toBe(17);
  expect(actor().used.ki).toBe(5);
  hit.followUp!.run(false, []);
  expect(latest().total).toBe(19);
  expect(actor().turn!.attacks).toBe(1);
  expect(actor().used.ki).toBe(5);
});

it("combat-10: a physical attack waits for the face, and the paid damage is resumable", () => {
  const { shoot, dagger, resume } = setup();
  useStore.setState({ physicalDice:true });
  shoot(dagger);
  expect(actor().turn).toBeUndefined();
  expect(state().physicalPrompt).toMatchObject({ min:1,max:20 });
  state().physicalPrompt!.submit(11);
  expect(actor().turn!.attacks).toBe(1);
  expect(latest().total).toBe(17);
  latest().followUp!.run(false, [stun]);
  expect(state().physicalPrompt).toMatchObject({ min:7,max:27 });
  useStore.setState({ physicalPrompt:null, lastRoll:null });
  expect(actor().pendingAttack?.damage?.name).toBe("Психический кинжал");
  resume();
  const submit = state().physicalPrompt!.submit;
  submit(19);
  submit(19);
  expect(state().history).toHaveLength(2);
  expect(actor().used.ki).toBe(3);
  expect(latest().total).toBe(19);
  expect(latest().faces).toBeUndefined();
  expect(latest().parts).toEqual([]);
});

it("combat-06: throws without a stun, then grants techniques only on a real Flurry", () => {
  const { shoot, dagger, punch } = setup();
  shoot(dagger, "attack", true, true);
  expect(latest().riders?.map(k => k.id) ?? []).not.toContain(stun);
  expect(latest().faces).toHaveLength(2);
  latest().onMiss!();
  state().update(actor().id, c => {
    c.turn = {action:"Атака",attacks:2,bonus:"Шквал ударов",pool:{label:"Шквал ударов",left:2,kind:"unarmed"}};
    c.used.ki = 5;
  });
  shoot(punch);
  expect(latest().riders?.filter(k=>k.choice)).toHaveLength(3);
  expect(latest().riders?.find(k=>k.id === stun)?.disabled).toBe(true);
  latest().onMiss!();
  expect(actor().turn?.pool?.left).toBe(1);
  shoot(punch);
  latest().followUp!.run(false, ["open-hand-technique#1"]);
  expect(latest().note).toContain("СИЛ");
  expect(latest().note).not.toContain("ЛОВ");
  expect(actor().turn?.pool).toBeNull();
  const before = state().history.length;
  shoot(punch);
  expect(state().history).toHaveLength(before);
});
