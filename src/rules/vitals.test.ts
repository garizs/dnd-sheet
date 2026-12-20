import { describe, expect, it } from "vitest";
import { blankCharacter, type Character } from "./character";
import { derive } from "./derive";
import { isStable, recordHit, deathRoll, setExhaustion, damagePreview, incomingDamage, positiveAmount } from "./combat";
import { blockedTurn, dead, healCharacter, activeEffects, advanceTime, endMageArmor, endSpellEffect,
  getSpellEffect, isVitalState, markSpellEffect, setManualCondition, startOwnTurnEffects } from "./vitals";
import { ARCANE, hitDieRoll, newGameDay, planRest, projectRest, restProblem, reviewDraft, slotsCost, spendHitDie } from "./rest";

function klass(classId: string, level = 5, subclassId: string | null = null) {
  return { classId, level, subclassId, hpRolls: [] };
}

function mira(): Character {
  const c = blankCharacter();
  c.name = "Мира";
  c.classes = [klass("wizard", 5, "evocation")];
  c.hp.current = 21;
  c.base = { str: 7, dex: 15, con: 11, int: 17, wis: 11, cha: 9 };
  c.concentration = "web";
  c.concentrationSlot = 2;
  c.slotsUsed.splice(0, 3, 1, 1, 1);
  return c;
}

function leo(): Character {
  const c = blankCharacter();
  c.classes = [klass("monk", 5, "open-hand")];
  c.base = { str: 11, dex: 13, con: 13, int: 9, wis: 15, cha: 9 };
  c.asi = { "monk:4": { kind: "asi", abilities: { dex: 2 } } };
  c.hp.current = 27;
  c.used.ki = 2;
  return c;
}

describe("Боевые события", () => {
  it("rest-02,05 · ввод, поглощение и единый спасбросок", () => {
    const c = mira(), s = derive(c);
    expect(s.hpMax.value).toBe(27);
    for (const n of ["0", "-4", "1,2", "2.5", "1e2", "", " "]) expect(positiveAmount(n)).toBe(0);
    c.hp.temp = 5;
    expect(recordHit(c, s, 8)).toBe(10);
    expect(c.hp).toMatchObject({ current: 18, temp: 0 });
    expect(healCharacter(c, s, 12)).toBe(9);
    expect(recordHit(c, s, 23)).toBe(11);
    expect(c.hp.current).toBe(4);
    c.hp.temp = 3;
    expect(recordHit(c, s, 3)).toBe(10);
    expect(c.hp.current).toBe(4);
  });

  it("rest-03 · одна проверка за ход, граница мгновенной смерти", () => {
    const c = mira(), s = derive(c);
    c.hp.current = 5;
    recordHit(c, s, 31);
    expect(c.concentration).toBeNull();
    expect(c.deathSaves.fail).toBe(0);
    deathRoll(c, 1, 11);
    expect(c.deathSaves.fail).toBe(2);
    deathRoll(c, 20, 20);
    expect(c.hp.current).toBe(0);
    startOwnTurnEffects(c);
    deathRoll(c, 20, 20);
    expect(c.hp.current).toBe(1);
    expect(c.deathSaves).toEqual({ ok: 0, fail: 0 });
    c.hp.current = 5;
    recordHit(c, s, 32);
    expect(dead(c)).toBe(true);
  });

  it("rest-04 · крит при нуле даже с временными хитами", () => {
    const c = mira(), s = derive(c);
    c.hp.current = 0;
    c.deathSaves = { ok: 2, fail: 1 };
    deathRoll(c, 8, 10);
    expect(isStable(c)).toBe(true);
    c.hp.temp = 3;
    recordHit(c, s, 2, true);
    expect(isStable(c)).toBe(false);
    expect(c.deathSaves.fail).toBe(2);
    recordHit(c, s, 1);
    expect(dead(c)).toBe(true);
    expect(healCharacter(c, s, 11)).toBe(0);
  });

  it("rest-06 · DMG-03,04 · две независимые причины неподвижности", () => {
    const c = mira();
    setManualCondition(c, "grappled", true);
    setManualCondition(c, "restrained", true);
    setManualCondition(c, "grappled", false);
    expect(derive(c).speed.value).toBe(0);
    expect(blockedTurn(c)).toBeNull();
    expect(c.concentration).toBe("web");
    setManualCondition(c, "restrained", false);
    expect(derive(c).speed.value).toBe(30);
    setManualCondition(c, "stunned", true);
    expect(blockedTurn(c)).toBeTruthy();
    expect(c.concentration).toBeNull();
    setManualCondition(c, "stunned", false);
    expect(c.concentration).toBeNull();
  });

  it("rest-07 · REF-09 · разные цели и сроки у Доспехов мага и Щита", () => {
    const c = mira();
    expect(derive(c).ac.value).toBe(13);
    markSpellEffect(c, "mage-armor", 1, "other");
    expect(derive(c).ac.value).toBe(13);
    markSpellEffect(c, "mage-armor", 1);
    expect(derive(c).ac.value).toBe(16);
    markSpellEffect(c, "shield", 1);
    expect(derive(c).ac.value).toBe(21);
    expect(isVitalState(c.vitals)).toBe(true);
    const saved: Character = JSON.parse(JSON.stringify(c));
    startOwnTurnEffects(saved);
    expect(derive(saved).ac.value).toBe(16);
    expect(getSpellEffect(saved, "mage-armor")?.remaining).toBe(28794);
    endMageArmor(saved);
    expect(derive(saved).ac.value).toBe(13);
    expect(saved.concentration).toBe("web");
  });

  it("rest-08 · у Полёта одна цель, прочие эффекты остаются", () => {
    const c = mira();
    endSpellEffect(c, "web");
    c.concentration = "fly";
    markSpellEffect(c, "fly", 3, "other");
    expect(activeEffects(c)).toHaveLength(1);
    expect(derive(c).otherSpeeds.fly).toBeUndefined();
    markSpellEffect(c, "fly", 3);
    expect(derive(c).otherSpeeds.fly).toBe(60);
    advanceTime(c, 600);
    expect(c.concentration).toBeNull();
    expect(derive(c).otherSpeeds.fly).toBeUndefined();
  });
});

describe("Выбор до подтверждения", () => {
  it("rest-09,10,20 · REF-11 · цена набора, разовый расход и изменение источника", () => {
    const c = mira(), s = derive(c);
    c.slotsUsed[0] = 3;
    const draft = planRest(c, s, "short");
    for (const slots of [[3], [1, 1], [0, 0, 1]]) {
      expect(slotsCost(slots)).toBe(3);
      expect(restProblem(c, s, { ...draft, slots })).toBeNull();
    }
    expect(restProblem(c, s, { ...draft, slots: [2, 0, 1] })).toBeTruthy();
    expect(c.concentration).toBe("web");
    draft.slots = [1, 1];
    const { next, ended } = projectRest(c, s, draft);
    expect(ended).toContain("Паутина");
    expect(next.concentration).toBeNull();
    expect(next.slotsUsed.slice(0, 3)).toEqual([2, 0, 1]);
    expect(next.used[ARCANE]).toBe(1);
    expect(c.used[ARCANE]).toBeUndefined();
    c.slotsUsed[1] = 0;
    expect(reviewDraft(c, s, draft).slots).toEqual([1, 0]);
    const recovered = projectRest(next, derive(next), planRest(next, derive(next), "long")).next;
    expect(recovered.used[ARCANE]).toBe(1);
    newGameDay(recovered);
    expect(recovered.used[ARCANE]).toBeUndefined();
    expect(projectRest(c, s, planRest(c, s, "short")).next.used[ARCANE]).toBeUndefined();
  });

  it("rest-11 · Лев, лечение после подтверждения, медитация 29 и 30 минут", () => {
    const c = leo(), s = derive(c);
    expect(s.hpMax.value).toBe(38);
    const draft = planRest(c, s, "short");
    expect(projectRest(c, s, { ...draft, meditation: 29 }).next.used.ki).toBe(2);
    const { next } = projectRest(c, s, draft);
    expect(next.used.ki ?? 0).toBe(0);
    expect(next.hitDiceUsed).toEqual({});
    expect(spendHitDie(next, s, 8, 4)).toBe(6);
    expect(next.hp.current).toBe(33);
    expect(next.hitDiceUsed[8]).toBe(1);
    expect(c.hp.current).toBe(27);
    expect(c.hitDiceUsed).toEqual({});
  });

  it("rest-11 · модификатор броска не зависит от предела хитов, Песнь идёт после минимума",()=>{
    const c=leo(), sheet=derive(c);
    c.hp.current=37;
    expect(hitDieRoll(4,sheet.mods.con)).toEqual({raw:6,total:6,healing:6});
    expect(spendHitDie(c,sheet,8,4)).toBe(1);
    c.base.con=5;
    c.hp.current=4;
    const weakened=derive(c);
    expect(weakened.mods.con).toBe(-2);
    expect(hitDieRoll(1,-2,4)).toEqual({raw:-1,total:3,healing:4});
    expect(spendHitDie(c,weakened,8,1)).toBe(0);
    expect(c.hp.current).toBe(4);
    expect(spendHitDie(c,weakened,8,1,4)).toBe(4);
    expect(c.hp.current).toBe(8);
    expect(c.hitDiceUsed[8]).toBe(3);
  });

  it("rest-13,14 · еда, потолок хитов и 24 часа", () => {
    const c = mira();
    c.hitDiceUsed[6] = 3;
    setExhaustion(c, derive(c), 4);
    expect(c.hp.current).toBe(13);
    setExhaustion(c, derive(c), 3);
    expect(c.hp.current).toBe(13);
    setExhaustion(c, derive(c), 4);
    const s = derive(c), d = planRest(c, s, "long");
    const next = projectRest(c, s, d).next;
    expect(next.hp.current).toBe(27);
    expect(next.hitDiceUsed[6]).toBe(1);
    expect(next.exhaustion).toBe(3);
    expect(next.slotsUsed.every(n => n === 0)).toBe(true);
    expect(restProblem(next, derive(next), d)).toContain("24 ч");
    expect(projectRest(c, s, { ...d, fed: false }).next.hp.current).toBe(13);
    c.hp.current = 0;
    expect(restProblem(c, s, d)).toContain("1 хит");
  });
});

describe("Совместимые источники", () => {
  it("rest-12 · остаток метки через два отдыха", () => {
    const c = mira();
    c.concentration = "hunters-mark";
    c.concentrationSlot = 3;
    markSpellEffect(c, "hunters-mark", 3, "other");
    advanceTime(c, 390 * 60);
    const short = (x: Character) => projectRest(x, derive(x), planRest(x, derive(x), "short")).next;
    const n = short(c);
    expect(activeEffects(n)[0].remaining).toBe(1800);
    expect(short(n).concentration).toBeNull();
    markSpellEffect(c, "hunters-mark", 1, "other");
    expect(short(c).concentration).toBeNull();
  });

  it("rest-15,18 · договор и уровень барда", () => {
    for (const level of [4, 5]) {
      const c = blankCharacter();
      c.classes = [klass("bard", level, "lore"), klass("warlock", 3, "fiend")];
      c.hp.current = 16;
      c.base.cha = 17;
      c.used["bardic-inspiration"] = 3;
      c.pactUsed = c.slotsUsed[1] = 1;
      const s = derive(c);
      const n = projectRest(c, s, planRest(c, s, "short")).next;
      expect(n.slotsUsed[1]).toBe(1);
      expect(n.pactUsed).toBe(0);
      expect(n.used["bardic-inspiration"] ?? 0).toBe(level === 4 ? 3 : 0);
      expect(c.pactUsed).toBe(1);
      expect(projectRest(n, derive(n), planRest(n, derive(n), "long")).next.slotsUsed[1]).toBe(0);
    }
  });

  it("rest-16,21 · сгруппировать равные типы до округления, применить итог один раз", () => {
    const c = blankCharacter();
    c.classes = [klass("barbarian")];
    c.hp = { current: 55, maxOverride: 55, temp: 0 };
    c.toggles.rage = true;
    const s = derive(c);
    const result = incomingDamage(c, s, [{ type: "slashing", amount: 5 }, { type: "slashing", amount: 4 }, { type: "fire", amount: 5 }]);
    expect(result.total).toBe(9);
    expect(result.amounts).toHaveLength(2);
    recordHit(c, s, 9);
    expect(c.hp.current).toBe(46);
    c.toggles.rage = false;
    c.concentration = "web";
    c.hp.current = 50;
    expect(recordHit(c, s, incomingDamage(c, s, [{ type: "fire", amount: 6 }, { type: "force", amount: 7 }]).total)).toBe(10);
    expect(recordHit(c, s, 24)).toBe(12);
    expect(c.hp.current).toBe(13);
  });

  it("rest-17 · избыток урона у друида, рост сложности у варвара", () => {
    const c = blankCharacter();
    c.classes = [klass("druid")];
    c.hp.current = 23;
    c.vitals = { form: { name: "Волк", remaining: 3600, current: 4, max: 11, ac: 13 } };
    recordHit(c, derive(c), 9);
    expect(c.vitals.form).toBeUndefined();
    expect(c.hp.current).toBe(18);
    c.classes = [klass("barbarian", 11)];
    c.toggles.rage = true;
    c.hp.current = 3;
    expect(damagePreview(c, derive(c), 4).dc).toBe(10);
    recordHit(c, derive(c), 4, false, { relentlessRoll: 10 });
    expect(c.hp.current).toBe(1);
    expect(damagePreview(c, derive(c), 2).dc).toBe(15);
    recordHit(c, derive(c), 2, false, { relentlessRoll: 14 });
    expect(c.hp.current).toBe(0);
    expect(c.toggles.rage).toBeFalsy();
  });

  it("rest-19 · выбрать размеры костей в пределах общего лимита", () => {
    const c = blankCharacter();
    c.classes = [klass("fighter", 3), klass("wizard", 2)];
    c.hp.current = 17;
    c.hitDiceUsed = { 6: 2, 10: 3 };
    const s = derive(c), d = planRest(c, s, "long");
    d.regain = { 6: 1, 10: 2 };
    expect(restProblem(c, s, d)).toContain("предел");
    d.regain[10] = 1;
    expect(restProblem(c, s, d)).toBeNull();
    expect(projectRest(c, s, d).next.hitDiceUsed).toEqual({ 6: 1, 10: 2 });
    expect(c.hitDiceUsed).toEqual({ 6: 2, 10: 3 });
  });

  it("DMG-01,02 · смешанный тип и иммунитет", () => {
    const c = leo();
    const s = derive(c);
    const parts = [{ type: "piercing", amount: 7 }, { type: "psychic", amount: 12 }];
    expect(incomingDamage(c, s, parts).total).toBe(19);
    expect(incomingDamage(c, s, parts, { psychic: { resistant: true } }).total).toBe(13);
    expect(incomingDamage(c, s, parts, { psychic: { immune: true } }).total).toBe(7);
    expect(parts[1].amount).toBe(12);
  });
});
