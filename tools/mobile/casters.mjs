// Run with the local Vite server. Each profile opens a new phone and writes its own before/after evidence.
import { chromium, expect } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { seedCharacter, watchErrors, expectNoGarbage, expectNoOverflow } from "../../e2e/helpers.ts";
import { mira, bard, warlock, thea } from "./profiles.mjs";

const root = resolve("test-results/mobile/casters");
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const scenarios = process.argv.slice(2);
const results = [];
const career = (classId, subclassId, level) => ({classId, subclassId, level, hpRolls:[]});
const ready = (classId, ...ids) => ids.map(id=>({ id, classId, prepared:true }));
const slots = (...ns) => [...ns,...Array(9-ns.length).fill(0)];
const sorcery = "sorcery-points", adept = "metamagic-adept-points";
const metamagic = (...m) => ({ "metamagic-1": m.map(t=>"metamagic-" + t + "-spell") });
const spellsOf = (...ids) => ready("wizard", ...ids);
const wizard = (subclassId, level, extra={}) => ({ ...mira, concentration:null, concentrationSlot:undefined,
  classes:[career("wizard",subclassId,level)], hp:{current: Math.min(21, 5*level+2),temp:0,maxOverride:null},
  slotsUsed:slots(), spells:spellsOf("fire-bolt","mage-hand","light","shield","mage-armor","magic-missile","sleep",
    ...(level>=3?["web","invisibility"]:[]),...(level>=5?["fireball","fly"]:[])), ...extra });
const sorc = (subclassId, level, extra={}) => ({ ...mira, id:"sorc", name:"Нара", base:{str:9,dex:13,con:13,int:9,wis:11,cha:17},
  classes:[career("sorcerer",subclassId,level)], hp:{current:Math.min(37, level*6 + 2 + (subclassId==="draconic"?level:0)),temp:0,maxOverride:null},
  concentration:null, concentrationSlot:undefined, slotsUsed:slots(),
  spells:ready("sorcerer","fire-bolt","ray-of-frost","light","mage-hand","magic-missile","shield",...(level>=3?["web","misty-step"]:[]),...(level>=4?["minor-illusion"]:[]),...(level>=5?["fireball","fly"]:[])),
  choices:{ ...(subclassId==="draconic" ? {"dragon-ancestor":["dragon-ancestor-red---fire-damage"]} : {}), ...(level>=3 ? metamagic("quickened","empowered"):{}) }, ...extra });
const nara = {...sorc("draconic",5), concentration:"web", concentrationSlot:2};
const nextTurn = async tap => { await tap("Завершить ход"); await tap("Следующий ход"); };
const learn = (hero, school, ...ids) => ({ ...hero, spells:[...hero.spells, ...ready(school,...ids)] });
const dialog = page => page.locator("dialog[open]").last();
const primary = page => dialog(page).locator(".sheet-footer .primary").last();
const action = (page, key) => page.locator('[data-act="'+key+'"] .game-row-main').first();

async function check(name, ids, hero, fn, { width = 430, height = 932, record = false } = {}) {
  if (scenarios.length && !scenarios.includes(name) && !ids.some(id=>scenarios.includes(id))) return;
  const dir = resolve(root, name);
  await mkdir(dir, { recursive: true });
  const ctx = await browser.newContext({ baseURL: process.env.MOBILE_URL || "http://127.0.0.1:5374", locale: "ru-RU",
    viewport: { width, height }, hasTouch: true, isMobile: true, reducedMotion: "reduce",
    ...(record && process.env.RECORD_VIDEO ? { recordVideo: { dir, size: { width, height } } } : {}) });
  const page = await ctx.newPage();
  page.setDefaultTimeout(4200);
  page.setDefaultNavigationTimeout(25000);
  const errors = watchErrors(page);
  const report = { name, ids, hero:hero.name, viewport: [width, height], browser: browser.version(), classes: hero.classes, errors, observations: [], actions: [] };
  const loc = s => page.locator(s);
  const btn = name => page.getByRole("button", { name, exact: typeof name === "string" });
  const row = id => loc('.game-row-main:has([data-art="spell:' + id + '"])').first();
  const tap = async t => {
    const b = typeof t === "string" ? btn(t) : t;
    report.actions.push(await b.getAttribute("aria-label") || await b.innerText());
    await b.tap();
  };
  const tab = name => tap(loc(".bottomnav").getByRole("button", { name, exact:true }));
  const close = () => tap(loc("dialog[open] .sheet-close").last());
  const state = () => page.evaluate(() => {
    const { state: x } = JSON.parse(localStorage.getItem("dnd-sheet-v1"));
    const { classes, choices, profiles, toggles, money, resourceEffects, hitDiceUsed, hp, slotsUsed, pactUsed, used, spells, concentration, concentrationSlot, turn, vitals, pendingSpell, resourceHistory } = x.chars[x.currentId];
    return { classes, choices, profiles, toggles, money, resourceEffects, hitDiceUsed, hp, slotsUsed, pactUsed, used, spells, concentration, concentrationSlot, turn, vitals, pendingSpell, resourceHistory, history:x.history };
  });
  const snap = async (tag, note = "") => {
    await page.evaluate(async () => { await document.fonts.ready; await Promise.allSettled([...document.images].map(i => i.decode())); });
    await page.screenshot({ path: resolve(dir, tag + ".png") });
    const data = await state();
    report.observations.push({ tag, note, data, steps: report.actions.length });
    await expectNoOverflow(page, tag);
    await expectNoGarbage(page, tag);
    return data;
  };
  const faces = values => page.evaluate(values => {
    const random = crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues = a => {
      if (a instanceof Uint32Array && a.length === 1 && values.length) {
        const [sides, face] = values.shift();
        a[0] = Math.floor((face - .5) / sides * 2 ** 32);
        return a;
      }
      return random(a);
    };
  }, values);
  const reload = async (which = "Бой") => { await page.reload(); await tab(which); };
  const hold = async target => {
    await target.scrollIntoViewIfNeeded();
    const r = await target.boundingBox();
    const touch = await ctx.newCDPSession(page);
    await touch.send("Input.dispatchTouchEvent", {type:"touchStart",touchPoints:[{ x:r.x+10,y:r.y+r.height/2 }]});
    await page.waitForTimeout(530);
    await touch.send("Input.dispatchTouchEvent", {type:"touchEnd",touchPoints:[]});
    await touch.detach();
  };
  try {
    await seedCharacter(page, hero);
    await tab("Бой");
    await fn({ page, loc, btn, row, tap, tab, close, state, snap, faces, reload, hold, report });
    expect(errors).toEqual([]);
    report.status = "passed";
    console.log(name, "OK", ids.join(" "));
  } catch (e) {
    report.status = "failed";
    report.message = String(e.stack || e);
    console.error(name, "FAILED", report.message.slice(0, 680), errors.slice(0, 2));
    await writeFile(resolve(dir, "failure.txt"), await page.locator("body").ariaSnapshot().catch(()=>""));
    await page.screenshot({ path: resolve(dir, "failure.png") }).catch(() => {});
  } finally {
    await ctx.close();
    await writeFile(resolve(dir, "observations.json"), JSON.stringify(report,null,2));
    results.push({ name, ids, status:report.status });
  }
}

try {
  await check("wizard", ["REF-06","wizard-01"], mira, async ({loc, row, tap, close, snap, tab, reload}) => {
    await snap("combat");
    await tap("Показатели магии");
    await expect(loc("dialog[open]")).toContainText("8 + 3 + 4 = 15");
    await snap("stats");
    await close();
    await tap(row("fireball"));
    const fire = await snap("fire");
    expect(fire.slotsUsed[2]).toBe(1);
    await close();
    await tap(row("fly"));
    await snap("fly");
    await close();
    await tab("Магия");
    await snap("book");
    await tap("Подготовка");
    await snap("prep");
    await close();
    await reload();
    expect((await snap("reopen")).concentration).toBe("web");
  });
  await check("fire", ["REF-07","magic-02","UI-04"], mira, async ({loc,row,tap,close,faces,snap,reload}) => {
    await tap(row("fireball"));
    await close();
    await tap(row("fireball"));
    await faces(Array(8).fill([6,4]));
    await tap("Наложить и бросить 8к6");
    const result = await snap("result");
    expect(result.slotsUsed[2]).toBe(2);
    expect(result.history).toHaveLength(1);
    expect(result.history[0].total).toBe(32);
    expect(result.history[0].verdict).toMatch(/16/);
    expect(result.concentration).toBe("web");
    expect(result.turn.action).toBe("Огненный шар");
    await reload();
    await tap("III");
    expect((await snap("spent")).slotsUsed[2]).toBe(2);
    await expect(loc('[data-spell-level="3"] .game-row[data-muted]')).toHaveCount(2);
  });
  await check("fire-odd", ["REF-07","wizard-03","UI-04","magic-02"], mira, async ({btn,row,tap,faces,snap,reload}) => {
    await tap(row("fireball"));
    await faces([6,5,4,3,3,2,2,2].map(face => [6,face]));
    const b = btn("Наложить и бросить 8к6");
    const rect = await b.boundingBox();
    await tap(b);
    await b.page().touchscreen.tap(rect.x + 12, rect.y + rect.height / 2);
    const result = await snap("odd");
    expect(result.history).toHaveLength(1);
    expect(result.history[0].total).toBe(27);
    expect(result.history[0].verdict).toMatch(/13/);
    expect(result.slotsUsed[2]).toBe(2);
    expect(result.history[0].faces).toHaveLength(8);
    await reload();
    expect((await snap("spent")).turn.action).toBe("Огненный шар");
  }, { record:true });
  for (const target of ["other","self"]) await check("flight-" + target, ["REF-08","magic-03","wizard-05"], mira, async ({row,tap,close,snap,reload,tab}) => {
    await tap(row("fly"));
    await close();
    const before = await snap("cancel");
    expect(before.concentration).toBe("web");
    expect(before.slotsUsed[2]).toBe(1);
    await tap(row("fly"));
    await tap(target === "self" ? "На себя" : "На союзника");
    await tap("Наложить «Полёт»");
    const cast = await snap("flying");
    expect(cast.concentration).toBe("fly");
    expect(cast.slotsUsed[2]).toBe(2);
    expect(cast.vitals.effects).toContainEqual(expect.objectContaining({ id:"fly", remaining:600, target }));
    await tab("Лист");
    await snap("movement");
    await reload();
    expect((await snap("reopen")).concentration).toBe("fly");
  });
  await check("bolt", ["REF-08","magic-04","wizard-02"], mira, async ({loc,row,tap,close,snap,reload,faces}) => {
    await tap(row("fire-bolt"));
    await snap("bolt");
    await faces([[20,11],[10,6],[10,6]]);
    await tap("Наложить и бросить к20");
    expect((await snap("attack")).history[0].total).toBe(18);
    await tap(loc(".roll-info"));
    await snap("help");
    await close();
    expect((await snap("return")).history).toHaveLength(1);
    await tap(loc(".roll .hit"));
    const hit = await snap("damage");
    expect(hit.history[0].total).toBe(12);
    expect(hit.history[0].faces.map(f=>f.d)).toEqual([10,10]);
    expect(hit.turn.action).toBe("Огненный снаряд");
    expect(hit.slotsUsed).toEqual(mira.slotsUsed);
    await reload();
    expect((await snap("spent")).history).toHaveLength(2);
  }, {record:true});
  await check("miss", ["REF-08","magic-04","wizard-02"], mira, async ({row,tap,snap,reload}) => {
    await tap(row("fire-bolt"));
    await tap("Наложить и бросить к20");
    await tap("Промах");
    await reload();
    const spent = await snap("missed");
    expect(spent.history).toHaveLength(1);
    expect(spent.pendingSpell).toBeUndefined();
  });
  for (const slot of [1,2]) await check("missile-" + slot, ["REF-08","magic-05","wizard-04"], mira, async ({row,tap,faces,snap,reload,close,loc}) => {
    await tap(row("magic-missile"));
    if (slot === 2) await tap("Обычная II 2/3");
    await snap("selected");
    await close();
    expect((await snap("untouched")).slotsUsed).toEqual(mira.slotsUsed);
    await tap(row("magic-missile"));
    if (slot === 2) await tap("Обычная II 2/3");
    await faces([[4,3]]);
    await tap("Наложить и бросить 1к4 + 1");
    const exp = [...mira.slotsUsed]; exp[slot-1]++;
    const result = await snap("dart");
    expect(result.history).toHaveLength(1);
    expect(result.history[0].total).toBe(4);
    expect(result.history[0].faces).toHaveLength(1);
    await expect(loc(".roll-verdict")).toContainText(slot === 1 ? "12" : "16");
    await reload();
    expect((await snap("spent")).slotsUsed).toEqual(exp);
  });
  await check("prepared", ["REF-10","magic-01","UI-01","ART-02","wizard-09"], mira, async ({page,row,tap,tab,snap,reload,close,loc}) => {
    const fire = row("fireball");
    const src = await fire.locator("img").first().getAttribute("src");
    await tab("Магия");
    await snap("book");
    expect(await fire.locator("img").first().getAttribute("src")).toBe(src);
    await tap(fire);
    await snap("read");
    await close();
    const prepare = async () => {
      await tap("Подготовка");
      const button=loc(".rest-book .rest-die[aria-expanded=false]");
      if(await button.count()) await tap(button);
    };
    await prepare();
    const selected = loc('.rest-modal .game-row-main:has([data-art="spell:fireball"])');
    expect(await selected.locator("img").first().getAttribute("src")).toBe(src);
    await tap(selected);
    await snap("preview");
    await tap("Снять с подготовки");
    await expect(loc(".rest-modal .sheet-footer")).toContainText("8/9");
    await expect(loc(".rest-modal .sheet-footer")).toContainText("13 мин");
    await snap("draft");
    await close();
    expect((await snap("cancel")).spells.find(s=>s.id==="fireball").prepared).toBe(true);
    await prepare();
    await tap(page.getByRole("checkbox",{name:"Подготовка · Огненный шар"}));
    await tap("Завершить отдых и подготовить");
    const after = await snap("rest");
    expect(after.spells.find(s=>s.id==="fireball").prepared).toBe(false);
    expect(after.hp.current).toBe(27);
    await reload();
    await tap("III");
    await snap("battle");
    expect(await fire.count()).toBe(0);
    await expect(row("fly")).toBeVisible();
    await tab("Магия");
    await snap("after");
    await expect(fire).toBeVisible();
  });
  await check("shield", ["REF-09","magic-09","wizard-06"], mira, async ({row,tap,snap,reload,tab}) => {
    await tap("Завершить ход");
    await tap(row("shield"));
    await snap("reaction");
    await tap("Наложить «Щит»");
    const cast = await snap("active");
    expect(cast.turn.reaction).toBe("Щит");
    expect(cast.slotsUsed[0]).toBe(2);
    expect(cast.concentration).toBe("web");
    await tab("Лист"); await snap("stats");
    await reload();
    await tap("Следующий ход");
    const next = await snap("expired");
    expect(next.vitals.effects.find(e=>e.id==="shield")).toBeUndefined();
  });
  await check("ritual", ["magic-08","wizard-10"], mira, async ({page,row,tap,tab,snap,loc,reload}) => {
    const begin = async () => {
      await tap(row("alarm"));
      await tap("Ритуал · без ячейки");
      await snap("ritual");
      await tap("Начать ритуал · 11 мин");
    };
    await tab("Магия"); await tap(loc('[data-spell-level="1"] > button[aria-expanded]'));
    await begin();
    const begun = await snap("casting");
    expect(begun.concentration).toBe("alarm");
    expect(begun.slotsUsed).toEqual(mira.slotsUsed);
    await tap("Прервать");
    const stop = await snap("interrupted");
    expect(stop.concentration).toBeNull();
    expect(stop.pendingSpell).toBeUndefined();
    await tab("Бой"); await tap("Завершить ход"); await tap("Следующий ход"); await tab("Магия");
    await tap(loc('[data-spell-level="1"] > button[aria-expanded]'));
    await begin();
    await tap(page.getByRole("checkbox",{name:/Прошло/}));
    await tap("Завершить ритуал");
    await reload();
    const done = await snap("alarm");
    expect(done.slotsUsed).toEqual(mira.slotsUsed);
    expect(done.vitals.effects).toContainEqual(expect.objectContaining({id:"alarm", remaining:28800}));
    expect(done.concentration).toBeNull();
  });
  await check("recovery", ["magic-13","wizard-07"], {...mira, slotsUsed:[3,1,1,0,0,0,0,0,0]}, async ({row,tap,tab,snap,btn,close,reload,loc}) => {
    await tab("Магия");
    const choose = async () => {
      await tap("Короткий отдых и восстановление");
      await tap("II · ячейка 1"); await tap("I · ячейка 1");
    };
    await choose();
    await expect(btn("III · ячейка 1")).toBeDisabled();
    expect((await snap("draft")).concentration).toBe("web");
    await close();
    expect((await snap("cancel")).slotsUsed.slice(0,3)).toEqual([3,1,1]);
    await choose();
    await tap("Завершить отдых и восстановить");
    const result = await snap("result");
    expect(result.concentration).toBeNull();
    expect(result.slotsUsed.slice(0,3)).toEqual([2,0,1]);
    await reload("Магия");
    await tap(row("arcane-recovery").or(loc('[data-art="resource:arcane-recovery"]').first().locator("..")).first());
    await expect(loc(".rest-recover")).toContainText("Сегодня уже использовано");
    await snap("spent");
  });
  await check("prepared-limit", ["magic-01","REF-10"], mira, async ({page,tap,tab,snap,loc,close}) => {
    await tab("Магия"); await tap("Подготовка");
    await tap(loc('.rest-modal [data-spell-level="1"] > button[aria-expanded]'));
    await tap(page.getByRole("checkbox",{name:"Подготовка · Сигнал тревоги"}));
    await expect(loc(".rest-modal [role=alert]")).toContainText("лимит");
    await expect(loc(".rest-modal .sheet-footer")).toContainText("9/9");
    await snap("limit");
    await close();
  });
  await check("spell-ready", ["combat-15"], {...mira,slotsUsed:[3,1,1,0,0,0,0,0,0]}, async ({page,tap,row,snap,loc,reload}) => {
    await tap(row("magic-missile"));
    await tap(loc("summary").filter({hasText:"Подготовить действие"}));
    await tap(page.getByRole("checkbox",{name:/Выпустить/}));
    await page.getByLabel("Событие").fill("Враг вышел из укрытия");
    await snap("trigger");
    await tap("Подготовить «Волшебная стрела»");
    const pending = await snap("pending");
    expect(pending.slotsUsed[0]).toBe(4);
    expect(pending.concentration).toBe("magic-missile");
    expect(pending.turn.action).toBe("Волшебная стрела");
    await tap("Завершить ход");
    await tap("◆ Выпустить по событию");
    const fired = await snap("fired");
    expect(fired.turn.reaction).toBe("Волшебная стрела");
    expect(fired.history).toHaveLength(1);
    expect(fired.concentration).toBeNull();
    await reload();
    expect((await snap("spent")).slotsUsed[0]).toBe(4);
  });
  const replaced = (hero, spells, extra = {}) => ({ ...hero, ...extra, spells: spells.map(id => ({id,classId:hero.classes[0].classId,prepared:true})) });
  const leveled = (hero, level) => ({...hero, classes:[{...hero.classes[0],level}]});
  for (const level of [5,6]) await check("acid-" + level, ["growth-09"], replaced(leveled(mira,level), ["acid-splash"]), async ({loc,row,tap,faces,snap,close,reload}) => {
    await tap(row("acid-splash"));
    await snap("spell");
    await faces([[6,4],[6,5]]);
    await tap("Наложить и бросить 2к6");
    const result = await snap("result");
    expect(result.history[0].total).toBe(9);
    await expect(loc(".roll-verdict")).toContainText(level===5 ? "без эффекта" : "4");
    await tap(loc(".roll-info"));
    await snap("info");
    await close();
    expect((await snap("return")).history[0].total).toBe(9);
    await reload();
    expect((await snap("reopen")).history).toHaveLength(1);
  });
  await check("bard", ["REF-14"], bard, async ({row,tab,tap,snap,reload}) => {
    await snap("combat");
    await tab("Магия"); await snap("known"); await tab("Бой");
    await tap(row("healing-word"));
    await snap("price");
    await tap("Наложить и бросить 1к4 + 4");
    await snap("heal");
    await reload();
    const data = await snap("spent");
    expect(data.used["bardic-inspiration"]).toBe(3);
    expect(data.slotsUsed[0]).toBe(1);
  });
  await check("pact", ["REF-14","MX-01","magic-10","bard-07","warlock-07"], thea, async ({row,tab,tap,snap,reload,faces}) => {
    await snap("both");
    await tab("Магия"); await snap("mixed-book"); await tab("Бой");
    await tap(row("healing-word"));
    await tap("Договор II 2/2"); await snap("selection");
    await faces([[4,2],[4,3]]);
    await tap("Наложить и бросить 2к4 + 4");
    const heal = await snap("healed");
    expect(heal.history[0].total).toBe(9);
    expect(heal.pactUsed).toBe(1);
    expect(heal.slotsUsed[1]).toBe(0);
    await tap("Готово");
    await tap("Завершить ход");
    await tap(row("hellish-rebuke"));
    await tap("Обычная III 2/2"); await snap("reaction");
    await tap("Наложить и бросить 4к10");
    const blast = await snap("rebuke");
    expect(blast.slotsUsed[2]).toBe(1);
    expect(blast.pactUsed).toBe(1);
    await tap("Готово");
    await tab("Магия");
    await tap("Короткий отдых");
    await tap("Завершить короткий отдых");
    await reload("Магия");
    const data = await snap("rested");
    expect(data.pactUsed).toBe(0);
    expect(data.slotsUsed[2]).toBe(1);
    expect(data.used["bardic-inspiration"] || 0).toBe(0);
  });
  await check("warlock", ["REF-14","magic-17"], leveled(warlock,5), async ({page,loc,row,tap,snap,reload,faces,close}) => {
    await tap(row("hex"));
    await page.getByPlaceholder("Имя или метка").fill("Тролль");
    await snap("mark");
    await tap("Наложить «Сглаз»");
    await tap(row("eldritch-blast"));
    await tap(loc("summary").filter({hasText:"Цели"}));
    await page.getByPlaceholder("Имя или метка").nth(0).fill("Тролль");
    await page.getByPlaceholder("Имя или метка").nth(1).fill("Орк");
    await snap("beams");
    await faces([[20,13],[10,6],[6,4],[20,12],[10,7]]);
    await tap("Наложить и бросить к20");
    await snap("check-1");
    await tap(loc(".roll button").filter({hasText:"Отмеченная цель"}));
    await tap(loc(".roll .hit"));
    const first = await snap("damage-1");
    expect(first.history[0].total).toBe(10);
    await close();
    await reload();
    await tap("Продолжить · 1");
    await snap("same");
    await faces([[20,12],[10,7]]);
    await tap("Следующий луч");
    await expect(loc(".roll")).not.toContainText("Отмеченная цель");
    await tap(loc(".roll .hit"));
    const last = await snap("damage-2");
    expect(last.history[0].total).toBe(7);
    expect(last.history).toHaveLength(4);
    expect(last.pactUsed).toBe(1);
    expect(last.turn.action).toBe("Мистический заряд");
    expect(last.turn.bonus).toBe("Сглаз");
  });
  await check("quick",["sorcerer-01","sorcerer-02"], nara, async({page,loc,row,tap,snap,faces,close,reload})=>{
    await snap("start");
    await tap(row("fireball"));
    await tap(loc('button:has([data-art="feature:metamagic-quickened-spell"])').first());
    await snap("selected");
    await faces([1,2,4,5,3,4,4,4,4,6].map(n=>[6,n]));
    await tap("Наложить и бросить 8к6");
    const initial = await snap("rolled");
    expect(initial.history[0].total).toBe(27);
    expect(initial.used[sorcery]).toBe(2);
    expect(initial.turn.action).toBeFalsy();
    expect(initial.turn.bonus).toBe("Огненный шар");
    expect(initial.concentration).toBe("web");
    await tap(loc(".roll summary").filter({hasText:"Усиленное"}));
    const group = loc(".roll details[open] button[aria-pressed]");
    for(let i=0;i<4;i++) await tap(group.nth(i));
    await expect(group.nth(4)).toBeDisabled();
    await tap(group.nth(2)); await tap(group.nth(3));
    await snap("reroll");
    await tap("Перебросить · 1 единица");
    const updated=await snap("changed");
    expect(updated.history[0].total).toBe(34);
    expect(updated.history[0].verdict).toContain("17");
    expect(updated.history).toHaveLength(1);
    expect(updated.used[sorcery]).toBe(3);
    await close(); await reload();
    await tap(row("fireball")); await expect(dialog(page)).toContainText("доступен только заговор"); await expect(primary(page)).toHaveCount(0); await close();
    await tap(row("fire-bolt")); await expect(primary(page)).toBeEnabled();
    expect((await snap("reopen")).slotsUsed[2]).toBe(1);
  });
  await check("create",["sorcerer-04"],nara,async({page,loc,row,tap,btn,snap,close,reload})=>{
    await tap("Создать ячейку");
    await tap(dialog(page).getByRole("button",{name:/^III /}));
    await snap("preview");
    await close();
    expect((await snap("cancel")).used[sorcery]).toBeUndefined();
    await tap("Создать ячейку");
    await tap(dialog(page).getByRole("button",{name:/^III /}));
    await tap(primary(page));
    const created=await snap("created");
    expect(created.used[sorcery]).toBe(5);
    expect(created.resourceEffects.createdSlots[2]).toBe(1);
    await tap(row("fireball"));
    await tap("Создана III 1/1");
    await expect(loc('button:has([data-art="feature:metamagic-quickened-spell"])')).toBeDisabled();
    await snap("price");
    await tap(primary(page));
    await snap("rolled"); await close(); await reload();
    const end=await snap("reopen");
    expect(end.resourceEffects.createdSlots[2]).toBe(0);
    expect(end.slotsUsed[2]).toBe(0);
  });
  for (const spent of [3,1]) await check("convert-"+spent,["sorcerer-05"],{...nara,slotsUsed:slots(0,1),used:{[sorcery]:spent}},async({page,loc,tap,snap,close,reload})=>{
    await tap("Получить единицы");
    await tap(dialog(page).getByRole("button",{name:/Обычная II /}));
    const before=await snap("price");
    expect(before.used[sorcery]).toBe(spent);
    if(spent===1)await expect(dialog(page)).toContainText("Потеря при обмене · 1");
    await tap(primary(page)); await reload();
    const paid=await snap("reopen");
    expect(paid.used[sorcery]??0).toBe(Math.max(0,spent-2));expect(paid.slotsUsed[1]).toBe(2);
    await tap("Получить единицы"); await expect(primary(page)).toBeDisabled(); await snap("blocked");
  });
  await check("twinned",["sorcerer-03"],{...sorc("draconic",7),concentration:"web",concentrationSlot:2,choices:metamagic("twinned","empowered")},async({page,loc,tap,row,snap,btn,close,reload})=>{
    const twin=loc('button:has([data-art="feature:metamagic-twinned-spell"])');
    await tap(row("fly")); await tap(twin);
    await tap("Обычная IV 1/1");
    await expect(primary(page)).toBeDisabled();
    await snap("blocked"); await close();
    expect((await snap("cancel")).concentration).toBe("web");
    await tap(row("fly")); await tap(twin);
    for(const [i,name] of ["Лев","Мира"].entries()) await page.getByPlaceholder("Имя или метка").nth(i).fill(name);
    await snap("targets"); await tap(primary(page)); await reload();
    const paid=await snap("reopen");expect(paid.concentration).toBe("fly");
    expect(paid.vitals.effects).toContainEqual(expect.objectContaining({id:"fly",targetName:"Лев, Мира"}));
    expect(paid.used[sorcery]).toBe(3);
    expect(paid.slotsUsed[2]).toBe(1);
  });
  await check("adept",["sorcerer-10","RES-06"],{...nara,used:{[sorcery]:4,[adept]:1},asi:{"sorcerer:4":{kind:"feat",featId:"metamagic-adept"}}},async({page,loc,tap,row,snap,close,reload})=>{
    await snap("before");
    await tap("Создать ячейку");await expect(primary(page)).toBeDisabled();await close();
    await tap(row("fire-bolt"));
    await tap(loc('button:has([data-art="feature:metamagic-quickened-spell"])'));
    await snap("mixed");
    await tap(primary(page));
    const after=await snap("spent");
    expect(after.used[sorcery]).toBe(5);expect(after.used[adept]).toBe(2);
    expect(after.turn.bonus).toBe("Огненный снаряд");
    await close(); await reload(); expect((await snap("reopen")).used[adept]).toBe(2);
  });
  const attackMage=wizard("evocation",5,{spells:spellsOf("scorching-ray","ice-knife")});
  await check("rays",["magic-06"],attackMage,async({page,loc,faces,tap,row,snap,reload})=>{
    await tap(row("scorching-ray")); await snap("start");
    await faces([[20,13],[6,3],[6,4],[20,20],[6,5],[6,2],[6,1],[6,4],[20,4]]);
    await tap(primary(page)); await snap("first"); await tap(loc(".roll .hit"));
    expect((await snap("damage")).history[0].total).toBe(7);
    await tap("Следующий луч"); await snap("crit"); await tap(loc(".roll .hit"));
    const r=await snap("critical"); expect(r.history[0].faces).toHaveLength(4);
    await tap("Следующий луч"); await tap("Промах");
    await reload(); const end=await snap("reopen");
    expect(end.slotsUsed[1]).toBe(1); expect(end.history).toHaveLength(5);
    expect(end.history.filter(r=>r.faces?.[0]?.d===20)).toHaveLength(3);
    expect(end.pendingSpell).toBeUndefined();
  });
  await check("knife",["magic-06"],attackMage,async({page,loc,faces,tap,row,snap,reload})=>{
    await tap(row("ice-knife")); await snap("start");
    await faces([[20,4],[6,4],[6,5]]);
    await tap(primary(page)); await snap("miss"); await tap("Промах");
    await expect(loc(".roll")).toContainText("Сл 15");
    await expect(loc(".roll")).toContainText("5 фт");
    const r=await snap("explode"); expect(r.history[0].total).toBe(9);expect(r.history[0].faces.map(f=>f.d)).toEqual([6,6]);
    await reload(); const end=await snap("reopen"); expect(end.history).toHaveLength(2);expect(end.slotsUsed[0]).toBe(1);
  });
  const geometry={
    "shield":["На себя"],"light":["Касание","Один предмет"],"fly":["Согласная цель","Касание"],"ray-of-frost":["Дальняя атака","60 фт"],
    "fire-bolt":["Дальняя атака","120 фт"], "thorn-whip":["Рукопашная атака","30 фт"],
    "acid-splash":["60 фт","5 фт"], "magic-missile":["120 фт"],
    "fireball":["Радиус 20 фт","150 фт"], "sleep":["Радиус 20 фт","90 фт"],
    "detect-magic":["Радиус 30 фт","От вас"], "web":["Ребро 20 фт","60 фт"], "alarm":["Ребро до 20 фт","30 фт"],
    "burning-hands":["Длина 15 фт"],"lightning-bolt":["Длина 100 фт","Ширина 5 фт"],"gust-of-wind":["Длина 60 фт","Ширина 10 фт"],
    "ice-storm":["Радиус 20 фт","Высота 40 фт","300 фт"],"wall-of-fire":["Длина до 60 фт","Высота 20 фт"],"entangle":["Квадрат","Сторона 20 фт"],
    "fog-cloud":["Радиус 20 фт","120 фт"],
  };
  const geometryHero=wizard("evocation",9,{classes:[career("wizard","evocation",9),career("druid","moon",1)],
    spells:[...spellsOf(...Object.keys(geometry).filter(id=>!["thorn-whip","entangle"].includes(id))),...ready("druid","thorn-whip","entangle")]});
  for(const width of [430,320])await check("geometry-"+width,["magic-07"],geometryHero, async({page,loc,tap,row,snap,tab,close,reload})=>{
    for(const [id,labels] of Object.entries(geometry)){
      if(id==="alarm"){
        await tab("Магия");
        const plus=loc('[data-spell-level="1"] > button[aria-expanded=false]');if(await plus.count())await tap(plus.first());
      }
      await tap(row(id));await snap(id);
      const card=dialog(page);for(const token of labels)await expect(card).toContainText(token);
      if(id==="wall-of-fire"){
        await tap("Кольцо"); await expect(card).toContainText("Диаметр до 20 фт"); await snap("ring");
      }
      if(id==="fog-cloud"){
        await tap(card.getByRole("button",{name:/Обычная II /}));await expect(card).toContainText("Радиус 40 фт");await expect(card).toContainText("120 фт");await snap("fog-2");
      }
      await close();
      if(id==="alarm")await tab("Бой");
    }
    await reload();const end=await snap("no-payment"); expect(end.slotsUsed).toEqual(slots());expect(end.history).toHaveLength(0);
  },{width,height:width===320?690:932});
  for (const first of ["fireball","misty-step"])await check("pair-"+first,["magic-09"],mira,async({page,row,tap,close,snap,reload})=>{
    await tap(row(first)); await tap(primary(page)); if(first==="fireball")await close();
    const before=await snap("paid");
    await tap(row(first==="fireball"?"misty-step":"fireball"));
    await expect(dialog(page)).toContainText(/заговор|заклинани/); await expect(primary(page)).toHaveCount(0);
    expect((await snap("blocked")).slotsUsed).toEqual(before.slotsUsed);
    await close();
    if(first==="misty-step"){
      await tap(row("fire-bolt"));await tap(primary(page));await snap("attack");await tap("Промах");
    }
    await reload();const end=await snap("reopen");expect(end.slotsUsed).toEqual(before.slotsUsed);
    if(first==="misty-step"){expect(end.turn.action).toBe("Огненный снаряд");expect(end.turn.bonus).toBe("Туманный шаг");}
  });
  await check("curse",["magic-11"],learn(leveled(mira,9),"wizard","bestow-curse"),async({page,tap,row,snap,close,reload})=>{
    await tap(row("bestow-curse")); await tap("Обычная IV 3/3");
    await expect(dialog(page)).toContainText("10 минут");await expect(dialog(page)).toContainText("Прервёт концентрацию");await snap("iv");
    await tap("Обычная V 1/1");await expect(dialog(page)).toContainText("8 часов");await expect(dialog(page)).not.toContainText("Прервёт концентрацию");
    await snap("v"); await close(); await reload();const end=await snap("reopen");expect(end.concentration).toBe("web");expect(end.slotsUsed).toEqual(mira.slotsUsed);
  });
  for (const level of [2,3]) await check("source-"+level,[level===2?"sorcerer-08":"magic-14"],{...sorc("draconic",3),base:{...nara.base,int:13},classes:[career("sorcerer","draconic",3),career("wizard","evocation",level)],
    spells:[...ready("sorcerer","fire-bolt"),...spellsOf("fire-bolt")]},async({page,loc,row,tap,faces,snap,close,reload})=>{
    await expect(loc('.game-row-main:has([data-art="spell:fire-bolt"])')).toHaveCount(1);
    await tap(row("fire-bolt")); await expect(dialog(page)).toContainText("+7"); await snap("sorcerer");
    await tap("Волшебник · ИНТ"); await expect(dialog(page)).toContainText("+5");await snap("wizard");await close();
    expect((await snap("cancel")).history).toHaveLength(0);
    await tap(row("fire-bolt"));await tap("Волшебник · ИНТ");
    if(level===2)await tap(loc('button:has([data-art="feature:metamagic-quickened-spell"])'));
    await faces([[20,11],[10,4],[10,5]]);await tap(primary(page));
    const attack=await snap("attack");expect(attack.history[0].total).toBe(16);
    await tap(loc(".roll .hit"));const hit=await snap("damage");expect(hit.history[0].faces.map(x=>x.d)).toEqual([10,10]);await reload();
    const end=await snap("reopen");expect(end.slotsUsed).toEqual(slots());if(level===2)expect(end.used[sorcery]).toBe(2);else expect(end.turn.action).toBe("Огненный снаряд");
  });
  await check("sculpt",["wizard-03","wizard-13"],mira,async({page,row,tap,snap,loc,btn,faces,reload})=>{
    await tap(row("fireball")); await tap(loc("summary").filter({hasText:"Построение заклинаний"}));
    const input = page.getByLabel("Защита",{exact:true});
    await input.fill("Мира"); await expect(btn("Добавить цель")).toBeDisabled(); await snap("self");
    for(const name of ["Лев","Тея","Ина","Лира"]){await input.fill(name);await tap("Добавить цель");}
    await input.fill("Пятый");await expect(btn("Добавить цель")).toBeDisabled();await snap("four");
    await faces([6,5,4,3,3,2,2,4].map(n=>[6,n]));
    const box=await primary(page).boundingBox();
    for(let i=0;i<2;i++) await page.touchscreen.tap(box.x+14,box.y+box.height/2);
    const event=await snap("rolled");expect(event.history).toHaveLength(1);
    expect(event.history[0].total).toBe(29);expect(event.history[0].verdict).toMatch(/14.*Лев, Тея, Ина, Лира.*0 урона/);
    await reload();await tap("III");const result=await snap("reopen");
    expect(result.history).toHaveLength(1);expect(result.slotsUsed[2]).toBe(2);
  });
  await check("level",["wizard-11","magic-12"],mira,async({page,tap,loc,btn,snap,reload})=>{
    const modal=dialog(page);
    const begin=async()=>{
      await tap("Меню");await tap(modal.getByRole("button",{name:/Повысить уровень/}));await tap(modal.getByRole("button",{name:"Далее"}));
      await expect(modal).toContainText("Выбрано 0 из 2");
    };
    const search=async q=>await modal.getByLabel("Поиск заклинаний").fill(q);
    await begin();await search("Щит");await expect(modal).toContainText("Ничего не найдено");await snap("prior");
    await search("Lightning Bolt");await tap("Выбрать: Молния");await expect(btn("К итогам")).toBeDisabled();await snap("one");
    await tap("Назад"); await tap("Отмена");expect((await snap("cancel")).spells).toHaveLength(18);
    await begin();await search("Молния");await tap("Выбрать: Молния");await search("Counterspell");await tap("Выбрать: Контрзаклинание");
    await expect(modal).toContainText("Выбрано 2 из 2");await search("Отражения");await expect(btn("Выбрать: Отражения")).toBeDisabled();await snap("two");
    await tap("К итогам");await snap("confirm");await tap(modal.getByRole("button",{name:"Повысить уровень",exact:true}));
    await reload("Магия");const result=await snap("reopen");
    expect(result.classes[0].level).toBe(6);expect(result.spells).toHaveLength(20);expect(result.spells.filter(s=>s.prepared)).toHaveLength(13);
    expect(result.spells.map(s=>s.id)).toEqual(expect.arrayContaining(["lightning-bolt","counterspell"]));
  });
  await check("wizard-bard",["wizard-12"],{...wizard("evocation",3),classes:[career("wizard","evocation",3),career("bard","lore",2)],
    spells:[...spellsOf("magic-missile"),...ready("bard","healing-word")]},async({page,tap,row,snap,reload,faces,btn,close})=>{
    await tap(row("magic-missile"));await tap("Обычная III 2/2");await snap("five");await faces([[4,3]]);
    await tap(primary(page));const shot=await snap("total");expect(shot.history[0].verdict).toContain("5 × 4 = 20");await close();
    await tap(row("healing-word"));await expect(btn("Обычная III 1/2")).toBeVisible();await snap("bard");await close();
    await reload("Магия");const end=await snap("reopen");expect(end.slotsUsed[2]).toBe(1);
    await tap(btn(/Добавить заклинания · Волшебник/));await page.getByLabel("Поиск заклинаний").fill("Огненный шар");await expect(dialog(page)).toContainText("Ничего не найдено"); await snap("no-study");
  });
  await check("blink",["wizard-15"],wizard("conjuration",6),async({page,tap,row,snap,reload,close,btn})=>{
    const key="conjuration-benign-transposition";
    await tap(action(page,key)); await expect(primary(page)).toBeDisabled();
    await tap(dialog(page).getByRole("checkbox"));await snap("confirm");await tap(primary(page));await reload();
    expect((await snap("spent")).used[key]).toBe(1);
    await nextTurn(tap);await tap(row("mage-hand"));await tap(primary(page));
    expect((await snap("cantrip")).used[key]).toBe(1);
    await nextTurn(tap);await tap(row("web"));await tap(primary(page));await reload();
    expect((await snap("restored")).used[key]??0).toBe(0);
  });
  const blade=wizard("bladesinging",2,{base:{...mira.base,int:15},inventory:[{uid:"bow",baseId:"longbow",qty:1,equipped:true,magicId:null,custom:null,attuned:false}]});
  await check("blade",["wizard-22"],blade,async({page,tap,snap,reload,btn,loc})=>{
    const key="bladesinging-bladesong";
    await expect(btn("КД 13")).toBeVisible();await snap("before");
    await tap(action(page,key));await snap("price");await tap(primary(page));await reload();
    await expect(btn("КД 16")).toBeVisible();await expect(btn(/Скорость 40 фт/)).toBeAttached();
    const active=await snap("active");expect(active.toggles.bladesong).toBe(true);expect(active.used[key]).toBe(1);
    await tap(btn(/Атака Длинный лук/).first());await snap("attack");await tap("Промах");await reload();
    await expect(btn("КД 13")).toBeVisible();expect((await snap("ended")).toggles.bladesong).toBeFalsy();
  });
  await check("blade-shield",["wizard-22"],{...blade,inventory:[{...blade.inventory[0],uid:"shield",baseId:"shield"}]},async({page,tap,snap,reload,btn,loc})=>{
    const key="bladesinging-bladesong";
    await tap(action(page,key)); await expect(dialog(page)).toContainText("Снимите щит");await snap("blocked"); await reload();
    expect((await snap("reopen")).used[key]).toBeUndefined();
  });
  await check("gaze",["wizard-17"],wizard("enchantment",2),async({page,tap,snap,reload,btn,loc})=>{
    const key="enchantment-hypnotic-gaze";
    const apply=async first=>{
      await tap(action(page,key));
      if(first) await page.getByLabel("Цель взгляда").fill("Тролль");
      await tap(dialog(page).getByRole("checkbox"));await snap(first?"first":"renew");await tap(primary(page));
    };
    await apply(true);await nextTurn(tap);await reload();
    expect((await snap("active")).profiles.arcana.gaze).toBe("Тролль");
    await apply(false);await tap("Урон · завершить");await nextTurn(tap);await reload();
    await tap(action(page,key));await page.getByLabel("Цель взгляда").fill("Тролль");await tap(dialog(page).getByRole("checkbox"));
    await expect(primary(page)).toBeDisabled();expect((await snap("unavailable")).profiles.arcana.gaze).toBeUndefined();
  });
  await check("scribe",["wizard-21"],{...wizard("scribes",2),spells:[...spellsOf("mage-hand"),{id:"alarm",classId:"wizard",prepared:false}]},async({page,tap,snap,reload,row,tab,loc,btn})=>{
    const key="scribes-awakened-spellbook";
    const enter=async()=>{
      if (!(await row("alarm").count())) await tap(loc('[data-spell-level="1"] > button[aria-expanded]'));
      await tap(row("alarm"));await tap("Ритуал · без ячейки");
    };
    await tab("Магия"); await enter();await snap("normal");await tap(dialog(page).getByRole("checkbox",{name:/Пробуждённая/}));
    await snap("short"); await tap("Начать ритуал · 1 мин");
    await tap(page.getByRole("checkbox",{name:/Прошло/}));await tap("Завершить ритуал");await reload("Магия");
    const done=await snap("applied"); expect(done.used[key]).toBe(1); expect(done.vitals.elapsed).toBe(60);
    await enter();await expect(btn("Начать ритуал · 11 мин")).toBeVisible();await expect(dialog(page).getByRole("checkbox",{name:/Пробуждённая/})).toBeDisabled();await snap("reopen");
  });
} finally {
  await browser.close();
  if (results.some(r => r.status !== "passed")) process.exitCode = 1;
}
