import { describe, expect, it, vi } from "vitest";
import { answer, installPage, send, walk } from "../../tools/snapshot/dom";
import { blankCharacter, type Character } from "./character";
import { derive } from "./derive";
import { blockedTurn, heldSpells, advanceTime, endSpellEffect, markSpellEffect, setManualCondition } from "./vitals";
import { hitDieRoll, newGameDay, planRest, tableRestPlan, projectRest, restProblem, reviewDraft, slotsCost, spendHitDie } from "./rest";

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

  it("rest-08 · у Полёта одна цель, прочие эффекты остаются", () => {
    const c = mira();
    endSpellEffect(c, "web");
    c.concentration = "fly";
    markSpellEffect(c, "fly", 3, "other");
    expect(heldSpells(c)).toHaveLength(1);
    expect(derive(c).otherSpeeds.fly).toBeUndefined();
    markSpellEffect(c, "fly", 3);
    expect(derive(c).otherSpeeds.fly).toBe(60);
    advanceTime(c, 600);
    expect(c.concentration).toBeNull();
    expect(derive(c).otherSpeeds.fly).toBeUndefined();
  });
});

// Хиты за столом меняет сервер: он сам снимает и ставит состояния. Лист только просит.
describe("Хиты за столом", () => {
  it.each([["Урон", { op: "damage", n: 10, damageType: undefined, critical: false }], ["Лечение", { op: "heal", n: 10 }], ["Временные", { op: "temp", n: 10 }]])(
    "%s уходит столу, сам герой не меняется", async (name, sent) => {
      // React looks for a page while it is being loaded.
      installPage();
      const [{ createElement }, { flushSync }, { createRoot }, { useStore }, { TableProvider }, { VitalsEditor }] = await Promise.all([
        import("react"), import("react-dom"), import("react-dom/client"), import("../state/store"), import("../table/bridge"), import("../ui/VitalsEditor"),
      ]);
      const c = mira(), before = structuredClone(c), manual = vi.fn(async () => true);
      c.hp.current = before.hp.current = 3;
      useStore.setState({ chars: { [c.id]: c }, seated: { id: c.id }, currentId: c.id, notice: null });
      const box = document.createElement("div");
      document.body.appendChild(box);
      const root = createRoot(box), page = document.body as unknown as Parameters<typeof walk>[0];
      flushSync(() => root.render(createElement(TableProvider, { value: { seated: true, manual } }, createElement(VitalsEditor, { c }))));
      const input = walk(page).find(e => e.nodeName === "INPUT" && e.getAttribute("inputmode") === "numeric")!;
      const press = () => flushSync(() => send("click", walk(page).find(e => e.nodeName === "BUTTON" && e.textContent.startsWith(name))!));
      flushSync(() => answer(input, "0"));
      press();
      expect(manual).not.toHaveBeenCalled();
      flushSync(() => answer(input, "10"));
      press();
      expect(manual.mock.calls).toEqual([[sent]]);
      expect(useStore.getState().chars[c.id]).toEqual(before);
      flushSync(() => root.unmount());
      box.remove();
    });
});

const ARCANE = "arcane-recovery";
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

  it.each([["elf", 240, 240], ["human", 480, 360]] as const)(
    "13.2 · %s — сон и транс на границе минуты, дома и за столом", (race, minutes, sleep) => {
      const c = mira();
      c.raceId = race;
      const sheet = derive(c), home = planRest(c, sheet, "long"), table = tableRestPlan(c, sheet, "long");
      expect(home).toMatchObject({ minutes, sleep });
      expect(table).toMatchObject({ minutes: 480, sleep });
      expect(restProblem(c, sheet, { ...home, minutes: minutes - 1 })).toContain("Нужно от");
      for (const plan of [home, table]) {
        expect(restProblem(c, sheet, { ...plan, sleep: sleep - 1 })).toMatch(/транса|сна/);
        expect(restProblem(c, sheet, plan)).toBeNull();
        expect(projectRest(c, sheet, plan).next.concentration).toBeFalsy();
        expect(c.concentration).toBe("web");
      }
    },
  );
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
    expect(heldSpells(n)[0].remaining).toBe(1800);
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

  it("13.2 · rest-19 · выбрать размеры костей в пределах общего лимита", () => {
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
});
