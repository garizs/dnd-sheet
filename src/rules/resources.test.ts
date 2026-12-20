import { describe, it, expect } from "vitest";
import { afterRest } from "@garizs/dnd-core/resources";
import { ACTS } from "../data/acts";
import { catalog } from "../data/catalog";
import { resourceOwner } from "./resourceOwner";
import { actCards } from "./acts";
import { blankCharacter, type Character } from "./character";
import { derive } from "./derive";
import { newTurn } from "./turn";
import { resourceSlotPools } from "./resourcesSlot";
import { parseCharacterImport } from "../state/saves";
import { gearItem, removeGear, wandId } from "./itemGear";
import { performGearAction } from "./itemActions";
import {
  addPowerSurge, absorbWard, applyDivineIntervention, applyWizardCast, availableResourceSlots,
  INTERVENTION, interventionRemaining, spendResourceSlot, SURGE, usePowerSurge, WARD,
  repeatPayments, repeatUse, restoreInitiativeResources,
  adjustResource, applyBardInspiration, applyCuttingWords, applyRestResources,
  consumePreparedRoll, createSorcererSlot, normalizeChannelUses, normalizeResourceEffects,
  prepareRollResource, primaryResource, recordPortents, recordResourceChanges, recoverPsionicDie, spendResources,
} from "./resources";

const career = (classId: string, level: number, subclassId: string | null = null) =>
  ({ classId, level, subclassId, hpRolls: [] });
function hero(...classes: Character["classes"]): Character {
  const c = blankCharacter();
  c.name = "Тея";
  c.classes = classes;
  c.base.cha = 17;
  c.hp.current = 20;
  return c;
}
const resource = (c: Character, id: string) => derive(c).resources.find(r => r.id === id)!;
function rest(c: Character, kind: "short" | "long") {
  const sheet = derive(c);
  Object.assign(c, afterRest(c, sheet, kind));
  applyRestResources(c, sheet, kind);
  newTurn(c);
}

describe("Запас, цена и журнал", () => {
  it("связывает каждый полученный запас с владельцем во всех классах, расах и чертах", () => {
    const missing = new Set<string>();
    const check = (c: Character) => {
      const sheet = derive(c);
      for (const r of sheet.resources) if (!resourceOwner(c,sheet,r)?.trim()) missing.add(r.id);
    };
    for (const cls of Object.values(catalog.classes)) {
      for (const sub of [null,...cls.subclasses]) for (let level=1; level<=20; level++) {
        const c = hero(career(cls.id,level,sub));
        c.base.int=c.base.wis=c.base.cha=18;
        check(c);
      }
    }
    for (const race of Object.values(catalog.races)) for (const sub of [null,...race.subraces]) {
      const c = hero(career("fighter",5,"champion"));
      c.raceId=race.id;
      c.subraceId=sub;
      check(c);
    }
    for (const feat of Object.values(catalog.feats)) {
      const c = hero(career("fighter",5,"champion"));
      c.asi["fighter:4"]={kind:"feat",featId:feat.id};
      check(c);
    }
    expect([...missing]).toEqual([]);
  });
  it("фиксирует образ дыхания при расходе и сохраняет прежний рисунок после смены предка", () => {
    const before = hero(career("fighter", 3));
    before.raceId = "dragonborn";
    before.choices["draconic-ancestry"] = ["draconic-ancestry-red"];
    const after = structuredClone(before);
    after.used["breath-weapon"] = 1;
    recordResourceChanges(before, after);
    after.choices["draconic-ancestry"] = ["draconic-ancestry-black"];
    const [reopened] = parseCharacterImport(JSON.stringify(after)).characters;
    expect(derive(reopened).breath?.type).toBe("acid");
    expect(reopened.resourceHistory?.[0].changes).toEqual([
      expect.objectContaining({id:"breath-weapon", art:"resource:breath-weapon/fire/cone", from:1, to:0}),
    ]);
  });

  it("импортирует прежние записи без рисунка и ключи вариантов, отклоняет объект вместо ключа", () => {
    const c = hero(career("rogue", 5, "soulknife"));
    const old = {id:"whispers",name:"Психический шёпот",from:1,to:0};
    c.resourceHistory = [{label:"Применение", at:0, changes:[
      old, {...old,from:0,to:1,art:"feature:soulknife-psionic-power#2"},
    ]}];
    expect(parseCharacterImport(JSON.stringify(c)).characters[0].resourceHistory).toEqual(c.resourceHistory);
    const malformed = {...c,resourceHistory:[{label:"Применение",at:0,changes:[{...old,art:{key:"item:wand"}}]}]};
    expect(() => parseCharacterImport(JSON.stringify(malformed))).toThrow(/resourceHistory/);
  });

  it("RES-16 · пишет последний расход уничтоженной палочки с рисунком и отличает удаление вещи", () => {
    for (const left of [7,1]) {
      const c = hero(career("wizard", 6));
      const item = {...gearItem(null, wandId),equipped:true};
      c.inventory.push(item);
      const id = "gear:charges:" + item.uid;
      if (left < 7) c.used[id] = 7 - left;
      const removed = structuredClone(c);
      removeGear(removed,item.uid);
      recordResourceChanges(c,removed);
      expect(removed.resourceHistory ?? []).toHaveLength(0);
      const spent = structuredClone(c);
      expect(performGearAction(spent, item.uid, {kind:"missiles",level:left}, 3, 1).result).toContain("уничтожена");
      recordResourceChanges(c,spent);
      expect(spent.resourceHistory?.[0].changes).toEqual([
        expect.objectContaining({id,art:"item:wand-of-magic-missiles",from:left,to:0}),
      ]);
    }
  });
  it("RES-03 · сохраняет видимость пустых источников, но тратит только доступный и не восстанавливает временный", () => {
    const c=hero(career("sorcerer",3,"draconic"),career("warlock",3,"fiend"));
    c.slotsUsed[1]=2;
    c.pactUsed=2;
    c.resourceEffects={createdSlots:[0,1,0,0,0,0,0,0,0]};
    const pools=resourceSlotPools(c,derive(c),2);
    expect(pools).toEqual([
      {source:"spell",level:2,left:0,max:2},
      {source:"spell",level:2,left:1,max:1,created:true},
      {source:"pact",level:2,left:0,max:2},
    ]);
    expect(availableResourceSlots(c,derive(c),2)).toEqual([{source:"spell",level:2,left:1,created:true}]);
    expect(spendResourceSlot(c,derive(c),pools[0])).toBe(false);
    expect(spendResourceSlot(c,derive(c),pools[2])).toBe(false);
    expect(spendResourceSlot(c,derive(c),pools[1])).toBe(true);
    expect(resourceSlotPools(c,derive(c),2)).toEqual([pools[0],pools[2]]);
    rest(c,"short");
    expect(resourceSlotPools(c,derive(c),2)).toEqual([pools[0],{...pools[2],left:2}]);
  });
  it("RES-08 · монах 1–20, stale расход и ручная поправка", () => {
    for (let n = 1; n <= 20; n++) {
      const c = hero(career("monk", n, "open-hand"));
      expect(primaryResource(derive(c))).toBe(n === 1 ? undefined : "ki");
      if (n === 1) continue;
      const sheet = derive(c);
      expect(resource(c, "ki").max).toBe(n);
      expect(spendResources(c, sheet, { ki: n })).toBe(true);
      expect(adjustResource(c, sheet, "ki", -1)).toBe(false);
      expect(spendResources(c, derive(c), { ki: 1 })).toBe(false);
      expect(adjustResource(c, derive(c), "ki", -1)).toBe(true);
      expect(c.used.ki).toBe(n - 1);
    }
  });

  it("RES-01 · колебания кости барда и восстановления 1–20, выдача и запрет дубля", () => {
    for (let n = 1; n <= 20; n++) {
      const c = hero(career("bard", n, "lore"));
      const die = n >= 15 ? 12 : n >= 10 ? 10 : n >= 5 ? 8 : 6;
      expect(resource(c, "bardic-inspiration")).toMatchObject({ max: 4, die: "к" + die, reset: n < 5 ? "long" : "short" });
      c.used["bardic-inspiration"] = 3;
      expect(applyBardInspiration(c, derive(c), c.name)).toBe(false);
      expect(applyBardInspiration(c, derive(c), "Лев")).toBe(true);
      expect(c.resourceEffects?.granted).toMatchObject([{ die, target: "Лев" }]);
      expect(c.turn?.bonus).toBeTruthy();
      expect(c.turn?.reaction).toBeFalsy();
      expect(applyCuttingWords(c, derive(c), "attack", 3)).toBe(false);
      expect(c.used["bardic-inspiration"]).toBe(4);
      rest(c, "short");
      expect(resource(c, "bardic-inspiration").used).toBe(n < 5 ? 4 : 0);
      expect(c.resourceEffects?.granted).toBeUndefined();
    }
  });

  it("RES-02 · Острое словцо не уменьшает спасбросок, не принимает неправильную грань", () => {
    const c = hero(career("bard", 5, "lore"));
    c.used["bardic-inspiration"] = 3;
    expect(applyCuttingWords(c, derive(c), "save", 5)).toBe(false);
    expect(applyCuttingWords(c, derive(c), "attack", 9)).toBe(false);
    expect(c.turn).toBeUndefined();
    expect(applyCuttingWords(c, derive(c), "attack", 5)).toBe(true);
    expect(c.turn?.reaction).toContain("−5");
    expect(c.turn?.bonus).toBeFalsy();
    expect(c.used["bardic-inspiration"]).toBe(4);
  });

  it("RES-03/04 · договор от 1 до 20, арканумы, общие уровни, бард и журнал", () => {
    for (let n = 1; n <= 20; n++) {
      const c = hero(career("warlock", n, "fiend"));
      expect(derive(c).pact).toEqual({ count: n >= 17 ? 4 : n >= 11 ? 3 : n >= 2 ? 2 : 1, level: Math.min(5, Math.ceil(n / 2)) });
    }
    const c = hero(career("warlock", 13, "fiend"));
    c.pactUsed = 3;
    const arcanum = "act:mystic-arcanum-6th-level";
    expect(spendResources(c, derive(c), { [arcanum]: 1 })).toBe(true);
    rest(c, "short");
    expect(c.pactUsed).toBe(0);
    expect(spendResources(c, derive(c), { [arcanum]: 1 })).toBe(false);
    expect(resource(c, "act:mystic-arcanum-7th-level").used).toBe(0);

    const t = hero(career("bard", 5, "lore"), career("warlock", 3, "fiend"));
    t.slotsUsed[1] = 2;
    t.used["bardic-inspiration"] = 3;
    t.pactUsed = 1;
    const before = structuredClone(t);
    rest(t, "short");
    recordResourceChanges(before, t, "Короткий отдых");
    expect(t.slotsUsed[1]).toBe(2);
    expect(t.resourceHistory?.[0].changes).toMatchObject([
      { id: "bardic-inspiration", from: 1, to: 4 }, { id: "pact", from: 1, to: 2 },
    ]);
    const after = structuredClone(t);
    recordResourceChanges(after, t);
    expect(t.resourceHistory).toHaveLength(1);
  });

  it("RES-05 · MX-03 · у двух каналов одни и те же применения, включая старые сохранения", () => {
    const c = hero(career("cleric", 6, "life"), career("paladin", 4, "devotion"));
    const channel = "channel-divinity";
    const oath = "channel-divinity-paladin";
    c.used[oath] = 1;
    expect(resource(c, channel)).toMatchObject({ used: 1, max: 2 });
    expect(resource(c, oath)).toBeUndefined();
    normalizeChannelUses(c);
    expect(c.used).toEqual({ [channel]: 1 });
    const cards = () => actCards(c, derive(c), ACTS).filter(x => x.cost && "res" in x.cost && x.cost.res === channel);
    expect(cards().some(x => x.source.startsWith("Клятва"))).toBe(true);
    expect(cards().some(x => x.source.includes("Жрец") || x.source.includes("Домен"))).toBe(true);
    expect(spendResources(c, derive(c), { [channel]: 1 })).toBe(true);
    expect(spendResources(c, derive(c), { [channel]: 1 })).toBe(false);
    expect(cards().every(x => x.cost && "left" in x.cost && !x.cost.left)).toBe(true);
    rest(c, "short");
    expect(resource(c, channel).used).toBe(0);
    expect(resource(hero(career("paladin", 3, "devotion")), oath).max).toBe(1);
  });

  it("MX-11 · защита первого класса, второе умение нельзя получить", () => {
    const c = hero(career("barbarian", 3), career("monk", 2));
    c.base.con = 13;
    c.base.wis = 17;
    expect(derive(c).ac.value).toBe(12);
    c.classes.reverse();
    expect(derive(c).ac.value).toBe(14);
  });

  it("RES-06 · только классовые единицы обмениваются на ячейку, пара оплачивается атомарно", () => {
    const c = hero(career("sorcerer", 5));
    c.asi["sorcerer:4"] = { kind: "feat", featId: "metamagic-adept" };
    const cls = "sorcery-points";
    const feat = "metamagic-adept-points";
    c.used = { [cls]: 4, [feat]: 1 };
    const sheet = derive(c);
    expect(createSorcererSlot(c, sheet, 1)).toBe(false);
    expect(spendResources(c, sheet, { [cls]: 1, [feat]: 2 })).toBe(false);
    expect(c.used).toEqual({ [cls]: 4, [feat]: 1 });
    expect(spendResources(c, sheet, { [cls]: 1, [feat]: 1 })).toBe(true);
    rest(c, "long");
    expect(createSorcererSlot(c, derive(c), 3)).toBe(true);
    expect(derive(c).slots[2]).toBe(3);
    expect(resource(c, cls).used).toBe(5);
    rest(c, "short");
    expect(derive(c).slots[2]).toBe(3);
    const quote = derive(c);
    const choices = availableResourceSlots(c, quote, 3);
    expect(choices).toEqual([
      { source: "spell", level: 3, left: 2 },
      { source: "spell", level: 3, left: 1, created: true },
    ]);
    expect(spendResourceSlot(c, quote, choices[1])).toBe(true);
    expect(c.slotsUsed[2]).toBe(0);
    expect(derive(c).slots[2]).toBe(2);
    expect(spendResourceSlot(c, quote, choices[1])).toBe(false);
    rest(c, "long");
    expect(derive(c).slots[2]).toBe(2);
  });

  it("RES-11 · даже одинаковые ведомости разных героев не взаимозаменяемы", () => {
    const a = hero(career("monk", 5));
    const b = hero(career("monk", 5));
    expect(spendResources(b, derive(a), { ki: 1 })).toBe(false);
    for (const n of [-1, 0.2, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])
      expect(spendResources(b, derive(b), { ki: n })).toBe(false);
    expect(b.used).toEqual({});
  });

  it("RES-11 · две псионические кости одного размера, при изменении отменяется весь платёж", () => {
    const c = hero(career("fighter",5,"psi-warrior"), career("rogue",5,"soulknife"));
    const f = "psi-warrior-psionic-dice", r = "soulknife-psionic-dice";
    c.used = {[f]:1,[r]:1};
    const before=derive(c);
    expect(before.resources.find(k=>k.id===f)?.die).toBe(before.resources.find(k=>k.id===r)?.die);
    expect(spendResources(c,before,{[f]:1})).toBe(true);
    expect(spendResources(c,before,{[r]:1,[f]:1})).toBe(false);
    expect(c.used).toEqual({[f]:2,[r]:1});
    expect(recoverPsionicDie(c,before,f)).toBe(false);
    expect(c.turn?.bonus).toBeFalsy();
    expect(recoverPsionicDie(c,derive(c),f)).toBe(true);
    expect(c.used[r]).toBe(1);
  });

  it("При инициативе возвращается только установленное количество из пустого запаса", () => {
    for (const [classId, level, subclass, id, count] of [
      ["monk", 20, "open-hand", "ki", 4],
      ["bard", 20, "lore", "bardic-inspiration", 1],
      ["fighter", 15, "battle-master", "superiority-dice", 1],
      ["fighter", 15, "arcane-archer", "arcane-archer-arcane-shot", 1],
      ["fighter", 10, "samurai", "samurai-fighting-spirit", 1],
    ] as const) {
      for (const n of [level - 1, level]) {
        const c = hero(career(classId, n, subclass));
        const max = resource(c, id).max;
        c.used[id] = max;
        restoreInitiativeResources(c);
        expect(c.used[id]).toBe(n === level ? max - count : max);
        c.used[id] = max - 1;
        restoreInitiativeResources(c);
        expect(c.used[id]).toBe(max - 1);
      }
    }
  });

  it("Повторный Пси-прыжок оплачивается одной костью, за одно бонусное действие", () => {
    const c = hero(career("fighter", 7, "psi-warrior"));
    const id = "act:psi-warrior-telekinetic-adept";
    expect(repeatPayments(c, derive(c), id)).toEqual([]);
    c.used[id] = 1;
    const s = derive(c);
    const card = actCards(c, s, ACTS).find(a => a.cost && "res" in a.cost && a.cost.res === id)!;
    const choices = repeatPayments(c, s, id, card);
    expect(choices).toMatchObject([{id:"psi-warrior-psionic-dice", count:1}]);
    expect(repeatUse(c, s, card, choices[0])).toBe(true);
    expect(repeatUse(c, s, card, choices[0])).toBe(false);
    expect(c.turn?.bonus).toBeTruthy();
    expect(c.used["psi-warrior-psionic-dice"]).toBe(1);
    expect(c.used[id]).toBe(1);
  });

  it("Психический шёпот впервые после долгого отдыха не расходует кость", () => {
    const c = hero(career("rogue", 5, "soulknife"));
    const s = derive(c);
    const card = actCards(c, s, ACTS).find(a => a.id === "soulknife-psionic-power#2")!;
    const choices = () => repeatPayments(c, derive(c), "soulknife-psionic-dice", card);
    expect(choices()).toMatchObject([{id:"whispers", count:0}]);
    expect(repeatUse(c, s, card, choices()[0])).toBe(true);
    expect(resource(c, "soulknife-psionic-dice").used).toBe(0);
    rest(c, "short");
    expect(choices()).toEqual([]);
    rest(c, "long");
    expect(choices()).toHaveLength(1);
  });

  it("cleric-08 · границы к100, непрерывный срок 7 суток и автоматическая помощь", () => {
    const c = hero(career("cleric", 10, "life"));
    expect(applyDivineIntervention(c, derive(c), 11)).toBe("failed");
    expect(applyDivineIntervention(c, derive(c), 1)).toBe(false);
    rest(c, "long");
    expect(resource(c, INTERVENTION).used).toBe(0);
    expect(applyDivineIntervention(c, derive(c), 10)).toBe("success");
    rest(c, "long");
    expect(resource(c, INTERVENTION).used).toBe(1);
    c.vitals = { elapsed: 604799 };
    expect(interventionRemaining(c)).toBe(1);
    expect(applyDivineIntervention(c, derive(c), 1)).toBe(false);
    c.vitals.elapsed = 604800;
    expect(resource(c, INTERVENTION).used).toBe(0);
    expect(applyDivineIntervention(c, derive(c), 10)).toBe("success");
    const high = hero(career("cleric", 20, "life"));
    expect(applyDivineIntervention(high, derive(high), 100)).toBe("success");
  });

  it("wizard-14 · истощённая защита остаётся, только отдых позволяет создать новую", () => {
    const c = hero(career("wizard", 2, "abjuration"));
    c.base.int = 15;
    expect(resource(c, WARD)).toMatchObject({ max: 7, used: 7 });
    expect(applyWizardCast(c, derive(c), "magic-missile", 1)).toBe(false);
    expect(applyWizardCast(c, derive(c), "mage-armor", 1)).toBe(true);
    expect(resource(c, WARD).used).toBe(0);
    expect(absorbWard(c, derive(c), 9)).toBe(2);
    expect(resource(c, WARD).used).toBe(7);
    expect(applyWizardCast(c, derive(c), "shield", 1)).toBe(true);
    expect(resource(c, WARD).used).toBe(5);
    rest(c, "short");
    expect(resource(c, WARD).used).toBe(5);
    rest(c, "long");
    expect(c.resourceEffects?.ward).toBeUndefined();
    expect(resource(c, WARD).used).toBe(7);
  });

  it("Всплески мощи · восстановление к одному, накопление и расход раз за ход", () => {
    const c = hero(career("wizard", 7, "war-magic"));
    c.base.int = 15;
    expect(resource(c, SURGE)).toMatchObject({ max: 3, used: 2 });
    expect(addPowerSurge(c, derive(c))).toBe(true);
    expect(addPowerSurge(c, derive(c))).toBe(true);
    expect(addPowerSurge(c, derive(c))).toBe(false);
    expect(usePowerSurge(c, derive(c))).toBe(3);
    expect(usePowerSurge(c, derive(c))).toBe(0);
    rest(c, "short");
    expect(resource(c, SURGE).used).toBe(1);
    rest(c, "long");
    expect(resource(c, SURGE).used).toBe(2);
    expect(usePowerSurge(c, derive(c))).toBe(3);
    expect(resource(c, SURGE).used).toBe(3);
    rest(c, "short");
    expect(resource(c, SURGE).used).toBe(2);
  });

  it("RES-07/10 · друид и варвар 20, безлимитный расход без долга", () => {
    for (const [classId, id] of [["barbarian", "rage"], ["druid", "wild-shape"]]) {
      const c = hero(career(classId, 20));
      expect(resource(c, id).unlimited).toBe(true);
      expect(spendResources(c, derive(c), { [id]: 2 })).toBe(true);
      expect(c.used).toEqual({});
      expect(adjustResource(c, derive(c), id, 1)).toBe(false);
    }
    const c = hero(career("druid", 10, "moon"));
    c.used["wild-shape"] = 1;
    expect(spendResources(c, derive(c), { "wild-shape": 2 })).toBe(false);
  });

  it("RES-11/13 · MX-15 · разные псионические кости, право восстановления и устаревшая цена", () => {
    const c = hero(career("fighter", 5, "psi-warrior"), career("rogue", 3, "soulknife"));
    const fighter = "psi-warrior-psionic-dice", rogue = "soulknife-psionic-dice";
    const sheet = derive(c);
    expect(resource(c, fighter)).toMatchObject({ die: "к8", max: 6 });
    expect(resource(c, rogue)).toMatchObject({ die: "к6", max: 6 });
    expect(spendResources(c, sheet, { [fighter]: 1 })).toBe(true);
    expect(spendResources(c, sheet, { [fighter]: 1, [rogue]: 1 })).toBe(false);
    expect(resource(c, rogue).used).toBe(0);
    expect(recoverPsionicDie(c, derive(c), fighter)).toBe(true);
    expect(c.turn?.bonus).toBeTruthy();
    newTurn(c);
    expect(spendResources(c, derive(c), { [fighter]: 1 })).toBe(true);
    expect(recoverPsionicDie(c, derive(c), fighter)).toBe(false);
    rest(c, "short");
    expect(resource(c, fighter).used).toBe(1);
    expect(recoverPsionicDie(c, derive(c), fighter)).toBe(true);
    rest(c, "short");
    expect(recoverPsionicDie(c, derive(c), rogue)).toBe(false);
    expect(c.turn?.bonus).toBeFalsy();
  });

  it("RES-14/15 · две одинаковые грани, Знамение раз за ход и независимые кости союзников", () => {
    const c = hero(career("wizard", 5, "divination"));
    expect(recordPortents(c, derive(c), [16, 16])).toBe(true);
    expect(prepareRollResource(c, { index: 1, face: 16 })).toBe(true);
    expect(consumePreparedRoll(c)).toEqual({ index: 2, portent: 16 });
    expect(c.resourceEffects?.portents?.map(p => p.spent)).toEqual([false, true]);
    expect(prepareRollResource(c, { index: 0, face: 16 })).toBe(false);
    newTurn(c);
    expect(prepareRollResource(c, { index: 0, face: 16 })).toBe(true);
    expect(prepareRollResource(c, undefined)).toBe(true);
    c.inspiration = true;
    c.resourceEffects!.ally = { source: "Лев", die: 8, expires: Date.now() + 600_000 };
    expect(prepareRollResource(c, "inspiration")).toBe(true);
    c.resourceEffects = normalizeResourceEffects(c.resourceEffects);
    expect(consumePreparedRoll(c)).toEqual({ advantage: true });
    expect(c.inspiration).toBe(false);
    expect(c.resourceEffects?.ally?.die).toBe(8);
    rest(c, "long");
    expect(c.resourceEffects?.portents).toBeUndefined();
  });

  it("TCE/XGE · короткий отдых сохраняет суточные лимиты, долгий не меняет заряды вещей", () => {
    for (const [classId, sub, id] of [
      ["fighter", "psi-warrior", "act:psi-warrior-bulwark-of-force"],
      ["fighter", "psi-warrior", "act:psi-warrior-telekinetic-master"],
      ["ranger", "monster-slayer", "monster-slayer-hunters-sense"],
    ] as const) {
      const c = hero(career(classId, 20, sub));
      c.used[id] = 1;
      c.used["gear:charges:A"] = 4;
      expect(resource(c, id).reset).toBe("long");
      rest(c, "short");
      expect(c.used[id]).toBe(1);
      rest(c, "long");
      expect(resource(c, id).used).toBe(0);
      expect(c.used["gear:charges:A"]).toBe(4);
    }
  });

  it("Изобретатель · без предмета с записью старый расход не создаёт запас", () => {
    const c = hero(career("artificer", 11, "battle-smith"));
    c.used["spell-storing-item"] = 1;
    expect(resource(c, "spell-storing-item")).toBeUndefined();
    rest(c, "long");
    expect(resource(c, "spell-storing-item")).toBeUndefined();
  });
});
