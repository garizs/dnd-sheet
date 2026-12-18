// Ability-card markup checks: every key points at something real, every template computes,
// every resource exists, and nothing reads like an untranslated stub.
import { describe, expect, it } from "vitest";
import { catalog } from "../data/catalog";
import { ACT_BATCHES, ACTS } from "../data/acts";
import { actCards, BASE_ACTIONS, fill, fillDice, spellEconomy, type ActDef } from "./acts";
import { blankCharacter, type Character } from "./character";
import { derive } from "./derive";
import { evalExpr, type Effect } from "./effects";

const BUILTIN_RES = [
  "rage", "bardic-inspiration", "channel-divinity", "channel-divinity-paladin", "wild-shape", "second-wind",
  "action-surge", "indomitable", "ki", "divine-sense", "lay-on-hands", "sorcery-points", "arcane-recovery",
  "breath-weapon", "relentless-endurance",
];

/** resource ids declared by book effects anywhere in the catalog */
function bookResources(): Set<string> {
  const out = new Set<string>();
  const scan = (effs?: Effect[]) => effs?.forEach((e) => e.k === "resource" && out.add(e.id));
  for (const f of Object.values(catalog.features)) scan((f as { effects?: Effect[] }).effects);
  for (const t of Object.values(catalog.traits)) scan((t as { effects?: Effect[] }).effects);
  for (const f of Object.values(catalog.feats)) scan((f as { effects?: Effect[] }).effects);
  for (const t of Object.values(catalog.traits)) {
    const rs = (t as { spells?: { resourceId?: string }[] }).spells;
    rs?.forEach((s) => s.resourceId && out.add(s.resourceId));
  }
  return out;
}

/** every variable a template may use, at class level 20 for every class */
function sampleVars(): Record<string, number> {
  const v: Record<string, number> = { prof: 6, level: 20, clevel: 20, martial: 10, attacks: 2, walk: 30 };
  for (const a of ["str", "dex", "con", "int", "wis", "cha"]) {
    v[`mod.${a}`] = 3;
    v[`score.${a}`] = 16;
  }
  for (const cl of catalog.classList) {
    v[`lvl.${cl.id}`] = 20;
    const flat = (o: unknown, path: string) => {
      if (typeof o === "number") v[path] = o;
      else if (typeof o === "boolean") v[path] = o ? 1 : 0;
      else if (o && typeof o === "object" && !Array.isArray(o)) for (const [k, x] of Object.entries(o)) if (!/\d/.test(k)) flat(x, `${path}.${k}`);
    };
    flat(cl.levels[19]?.cs ?? {}, `cs.${cl.id}`);
  }
  return v;
}

const defs = (k: string): ActDef[] => {
  const d = ACTS[k];
  return Array.isArray(d) ? d : [d];
};

describe("ability-card markup", () => {
  const vars = sampleVars();
  const resIds = new Set([...BUILTIN_RES, ...bookResources()]);
  const baseIds = new Set(BASE_ACTIONS.map((b) => b.id));

  it("no key is defined in two batches", () => {
    const seen = new Map<string, string>();
    const dup: string[] = [];
    for (const [batch, map] of Object.entries(ACT_BATCHES))
      for (const k of Object.keys(map)) {
        if (seen.has(k)) dup.push(`${k} (${seen.get(k)} и ${batch})`);
        seen.set(k, batch);
      }
    expect(dup).toEqual([]);
  });

  it("every key points at a real feature / trait / feat / basic action", () => {
    const bad = Object.keys(ACTS).filter((k) => {
      if (k.startsWith("trait:")) return !catalog.traits[k.slice(6)];
      if (k.startsWith("feat:")) return !catalog.feats[k.slice(5)];
      if (k.startsWith("base:")) return !baseIds.has(k.slice(5));
      return !catalog.features[k];
    });
    expect(bad).toEqual([]);
  });

  it("every template computes and every resource exists", () => {
    const problems: string[] = [];
    const tpl = (k: string, what: string, s?: string) => {
      if (!s) return;
      if (/[{}]/.test(fill(s, vars)) || fill(s, vars).includes("?")) problems.push(`${k}: ${what} «${s}» → «${fill(s, vars)}»`);
    };
    const ex = (k: string, what: string, e?: string | number) => {
      if (e == null) return;
      try {
        const n = evalExpr(e, vars);
        if (!Number.isFinite(n)) problems.push(`${k}: ${what} ${e} = ${n}`);
      } catch (err) {
        problems.push(`${k}: ${what} ${(err as Error).message}`);
      }
    };
    for (const k of Object.keys(ACTS))
      defs(k).forEach((d, i) => {
        const id = `${k}#${i}`;
        if (!d.summary?.trim()) problems.push(`${id}: пустое описание`);
        if (d.summary && d.summary.length > 330) problems.push(`${id}: описание длиннее 330 символов — это пересказ книги, а не карточка`);
        if ((d.stats?.length ?? 0) > 3) problems.push(`${id}: больше трёх чисел`);
        if (/[a-zA-Z]{4,}/.test(d.summary.replace(/\{[^}]*\}/g, ""))) problems.push(`${id}: латиница в описании`);
        tpl(id, "summary", d.summary);
        tpl(id, "when", d.when);
        tpl(id, "range", d.range);
        tpl(id, "area", d.area);
        d.stats?.forEach((s) => (tpl(id, "stat", s.value), tpl(id, "stat label", s.label)));
        if (d.dice) {
          tpl(id, "dice", d.dice.expr);
          if (!fillDice(d.dice.expr, vars)) problems.push(`${id}: кости не разбираются «${d.dice.expr}»`);
        }
        if (d.save) ex(id, "save.dc", d.save.dc);
        if (d.uses) ex(id, "uses.max", d.uses.max);
        if (d.cost && "res" in d.cost) {
          ex(id, "cost.n", d.cost.n);
          const r = d.cost.res;
          if (r.startsWith("act:")) {
            const [owner, idx] = r.slice(4).split("#");
            const target = ACTS[owner] && defs(owner)[Number(idx ?? 0)];
            if (!target?.uses) problems.push(`${id}: ${r} — у этой карточки нет uses`);
          } else if (!resIds.has(r)) problems.push(`${id}: неизвестный ресурс «${r}»`);
        }
        if (d.uses && d.cost) problems.push(`${id}: и uses, и cost — выберите одно`);
      });
    expect(problems).toEqual([]);
  });

  it("cards don't contradict themselves (one save for several effects, bare DC, a button with nothing to do)", () => {
    const SAVE_RU: Record<string, RegExp> = {
      // one save named: "спасбросок Ловкости", "спасброска Силы" (not "в спасбросках Силы" — that is about your own saves)
      str: /спасброс(ок|ка|ку)\s+Сил/i, dex: /спасброс(ок|ка|ку)\s+Ловк/i, con: /спасброс(ок|ка|ку)\s+Телосл/i, int: /спасброс(ок|ка|ку)\s+Интелл/i, wis: /спасброс(ок|ка|ку)\s+Мудр/i, cha: /спасброс(ок|ка|ку)\s+Харизм/i,
    };
    const problems: string[] = [];
    for (const k of Object.keys(ACTS))
      defs(k).forEach((d, i) => {
        const id = `${k}#${i}${d.name ? ` (${d.name})` : ""}`;
        const text = `${d.summary} ${d.when ?? ""} ${d.save?.effect ?? ""}`;
        const named = Object.keys(SAVE_RU).filter((a) => SAVE_RU[a].test(text));
        // "Ловкости или ничком; Силы или толчок": several saves → several cards, one save each
        if (d.save && named.length > 1) problems.push(`${id}: один save (${d.save.ability}), а в тексте спасброски ${named.join("+")} — разбить на карточки`);
        if (d.save && named.length === 1 && named[0] !== d.save.ability) problems.push(`${id}: save ${d.save.ability}, а в тексте ${named[0]}`);
        if (!d.save && named.length > 1 && d.economy !== "passive") problems.push(`${id}: в тексте спасброски ${named.join("+")} — разбить на карточки по одному спасброску`);
        // a DC number with no save: say which save or which DC it is
        if (!d.save && d.stats?.some((s) => /^Сл$/.test(s.label.trim()))) problems.push(`${id}: стат «Сл» без save — укажите save или подпись («Сл · спас ТЕЛ», «Сл заклинаний»)`);
      });
    expect(problems).toEqual([]);
  });
  it("monk 5 gets real numbers on its cards", () => {
    const c: Character = {
      ...blankCharacter(),
      raceId: "human",
      base: { str: 10, dex: 16, con: 13, int: 8, wis: 15, cha: 10 },
      classes: [{ classId: "monk", subclassId: "open-hand", level: 5, hpRolls: [] }],
    };
    const sheet = derive(c);
    expect(sheet.attacksPerAction).toBe(2);
    const cards = actCards(c, sheet, ACTS);
    const flurry = cards.find((x) => x.key === "flurry-of-blows")!;
    expect(flurry.economy).toBe("bonus");
    expect(flurry.cost).toMatchObject({ res: "ki", n: 1, label: "1 ци", left: 5, max: 5 });
    expect(flurry.stats.map((s) => s.value)).toEqual(["2", "+6", "1к6 + 3"]);
    const stun = cards.find((x) => x.key === "stunning-strike")!;
    expect(stun.save).toMatchObject({ ability: "con", dc: 14 }); // human +1: МДР 16
    const deflect = cards.find((x) => x.key === "deflect-missiles")!;
    expect(deflect.dice?.text).toBe("1к10 + 8");
    const whole = cards.find((x) => x.key === "wholeness-of-body");
    expect(whole).toBeUndefined(); // level 6
    expect(cards.some((x) => x.key === "base:dash")).toBe(true);
  });

  it("own uses become counters", () => {
    const c: Character = { ...blankCharacter(), raceId: "human", classes: [{ classId: "monk", subclassId: "open-hand", level: 6, hpRolls: [] }] };
    const sheet = derive(c);
    const r = sheet.resources.find((x) => x.id === "act:wholeness-of-body");
    expect(r).toMatchObject({ max: 1, reset: "long" });
    const card = actCards(c, sheet, ACTS).find((x) => x.key === "wholeness-of-body")!;
    expect(card.cost).toMatchObject({ res: "act:wholeness-of-body", left: 1 });
  });

  it("spells sort by casting time", () => {
    expect(spellEconomy("1 бонусное действие").economy).toBe("bonus");
    expect(spellEconomy("1 действие").economy).toBe("action");
    const r = spellEconomy("1 реакция, которую вы совершаете, когда получаете урон");
    expect(r.economy).toBe("reaction");
    expect(r.when).toMatch(/^когда получаете урон/);
  });
});

// Not a failure: what is still unmarked, by book (printed so the gap is visible in CI logs)
describe("markup coverage", () => {
  it("lists unmarked features", () => {
    const missing: Record<string, string[]> = {};
    for (const f of Object.values(catalog.features)) {
      if (ACTS[f.id]) continue;
      if (/ability-score-improvement|^.*-(archetype|tradition|path|domain|circle|oath|college|origin|patron|school|conclave|specialist)(-improvement-\d)?$/.test(f.id)) continue;
      const book = (f.src ?? "").split(":")[0] || "?";
      (missing[book] ??= []).push(f.id);
    }
    const traits = Object.keys(catalog.traits).filter((id) => !ACTS[`trait:${id}`]);
    const feats = Object.keys(catalog.feats).filter((id) => !ACTS[`feat:${id}`]);
    console.log(
      "Без разметки:",
      Object.entries(missing).map(([b, l]) => `${b} ${l.length}`).join(", "),
      `· расовые черты ${traits.length} · черты ${feats.length}`,
    );
    expect(Object.keys(ACTS).length).toBeGreaterThan(80);
  });
});
