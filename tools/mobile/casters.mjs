// MOBILE_URL points to the personal build, including the concurrent slot editor.
import { phones, phone, referencePhone, smallest, largest } from "./viewports.mjs";
import { phoneFrame } from "./frame.mjs";
import { chromium, expect } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { seedCharacter, watchErrors, expectNoGarbage, expectNoOverflow } from "../../e2e/helpers.ts";
import { mira, bard, warlock, thea } from "./profiles.mjs";

const root = resolve(process.env.CASTER_TEST_RESULTS || "test-results/mobile/casters");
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

async function check(name, ids, hero, fn, { width = referencePhone.width, record = false } = {}) {
  if (scenarios.length && !scenarios.includes(name) && !ids.some(id=>scenarios.includes(id))) return;
  const {height}=phone(width);
  const dir = resolve(root, name);
  await mkdir(dir, { recursive: true });
  const baseURL = process.env.MOBILE_URL || "http://localhost:5174";
  const ctx = await browser.newContext({ baseURL, locale: "ru-RU",
    viewport: { width, height }, hasTouch: true, isMobile: true, reducedMotion: "reduce",
    ...(record && process.env.RECORD_VIDEO ? { recordVideo: { dir, size: { width, height } } } : {}) });
  const page = await ctx.newPage();
  page.setDefaultTimeout(4200);
  page.setDefaultNavigationTimeout(25000);
  const errors = watchErrors(page);
  const report = { name, ids, baseURL, startedAt:new Date().toISOString(), hero:hero.name, viewport: [width, height], font:100, browser: browser.version(), classes: hero.classes, errors, observations: [], actions: [] };
  const loc = s => page.locator(s);
  const btn = name => page.getByRole("button", { name, exact: typeof name === "string" });
  const row = id => loc('[data-kind="spell"] > .game-row-main:has([data-art="spell:' + id + '"])').first();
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
    expect(report.observations.map(o=>o.tag)).not.toContain(tag);
    await page.evaluate(async () => { await document.fonts.ready; await Promise.allSettled([...document.images].map(i => i.decode())); });
    const viewport=page.viewportSize();
    expect(viewport).toEqual(phone(viewport.width));
    await phoneFrame(page,{ path: resolve(dir, tag + ".png") });
    const data = await state();
    report.observations.push({ tag, note, data, viewport, steps: report.actions.length });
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
  const harm = async (n, critical=false) => {
    if (!await loc("#vital-amount").count()) await tap(loc(".vital-hp"));
    await loc("#vital-amount").fill(String(n));
    if (critical) await tap(page.getByLabel("Критическое попадание"));
    await tap(loc(".vital-entry button").filter({hasText:"Урон"}));
  };
  const rest = async (kind="short")=>{
    await tap("Отдых");
    if(kind==="long")await tap("Продолжительный");
    await snap(kind+"-preview");
    await tap(loc(".rest-modal .sheet-footer button.primary"));
  };
  const reload = async (which = "Бой") => { await page.reload(); await tab(which); };
  const hold = async (target, move = 0) => {
    await target.scrollIntoViewIfNeeded();
    const r = await target.boundingBox();
    const touch = await ctx.newCDPSession(page);
    await touch.send("Input.dispatchTouchEvent", {type:"touchStart",touchPoints:[{ x:r.x+10,y:r.y+r.height/2 }]});
    if (move) await touch.send("Input.dispatchTouchEvent", {type:"touchMove",touchPoints:[{ x:r.x+10,y:r.y+r.height/2 + move }]});
    await page.waitForTimeout(530);
    await touch.send("Input.dispatchTouchEvent", {type:"touchEnd",touchPoints:[]});
    await touch.detach();
  };
  try {
    await seedCharacter(page, hero);
    report.entry = await page.evaluate(()=> [...document.scripts].find(s=>s.type==="module" && s.src && !s.src.includes("@vite"))?.src);
    await tab("Бой");
    await fn({ page, harm, rest, loc, btn, row, tap, tab, close, state, snap, faces, reload, hold, report });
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
    const video = page.video();
    await ctx.close();
    if (video) { await video.saveAs(resolve(dir,"run.webm")); await video.delete(); }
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
    expect((await snap("cancel")).slotsUsed[2]).toBe(1);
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
    await tap(row("fireball"));
    await expect(loc("dialog[open]")).toContainText("Нет доступной ячейки");
    await expect(loc("dialog[open] .sheet-footer .primary")).toBeDisabled();
    expect((await snap("read")).history).toHaveLength(1);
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
    await tap("Прервать концентрацию · Полёт");
    await tab("Лист");
    expect((await snap("end")).concentration).toBeFalsy();
  });
  for (const {width} of phones) await check("flame-"+width, ["magic-04"], {
    ...mira, id:"flame",name:"Сова",classes:[career("druid","wildfire",6),career("warlock","fiend",1)],
    base:{str:8,dex:13,con:12,int:10,wis:18,cha:14},slotsUsed:slots(),pactUsed:1,
    spells:[...ready("druid","produce-flame"),...ready("warlock","hex")],concentration:"hex",concentrationSlot:1,
    vitals:{cast:1,elapsed:0,effects:[{id:"hex",slot:1,cast:1,remaining:3400,target:"other",targetName:"Огр",hexAbility:"str",concentration:true}]},
  }, async ({page,loc,row,tap,btn,snap,close,reload,faces,state}) => {
    const id = "produce-flame", held = s => s.vitals.effects.find(e => e.id===id);
    const active = loc('[data-kind="effect"] > .game-row-main:has([data-art="spell:produce-flame"])');
    const read = async (name,blocked) => {
      const before = await state();
      await tap(name==="blocked-main" ? row(id) : btn("Описание. Сотворение пламени"));
      await expect(dialog(page)).toContainText("Сотворение пламени");
      if(blocked) await expect(dialog(page)).toContainText(/действие уже/i);
      if (name==="blocked-main") await expect(primary(page)).toBeDisabled();
      else await expect(primary(page)).toHaveCount(0);
      await snap(name);
      await close();
      expect(await state()).toEqual(before);
    };
    await read("info",false);
    await tap(row(id));
    await expect(btn("Оставить в руке")).toHaveAttribute("aria-pressed","true");
    await tap("Наложить «Сотворение пламени»");
    const light=await snap("light");
    expect(held(light)).toMatchObject({remaining:600,classId:"druid",target:"self"});
    expect(light.history).toHaveLength(0);
    await read("blocked-info",true);
    await read("blocked-main",true);
    await reload();
    await nextTurn(tap);
    await tap(active);
    await snap("throw-later");
    await faces([[20,1]]);
    await tap("Метнуть пламя · к20");
    const missed = await snap("one");
    expect(held(missed)).toBeUndefined();
    expect(missed.turn.action).toBe("Метнуть пламя");
    expect(missed.turn.spells).toBeUndefined();
    expect(missed.history[0].faces[0].v).toBe(1);
    await close(); await reload();
    await tap("Продолжить · 1");
    const resumed = await snap("resumed");
    expect(resumed.history).toEqual(missed.history);
    await tap("Промах");
    expect((await state()).pendingSpell).toBeUndefined();
    await nextTurn(tap);
    await tap(row(id)); await tap("Метнуть сразу");
    await expect(dialog(page)).toContainText("30 фт");
    await snap("throw-now");
    await faces([[20,13],[8,5],[8,4],[6,3]]);
    await tap("Наложить и бросить к20");
    await tap(btn(/^Отмеченная цель/));
    await tap(loc(".roll .hit"));
    const hit=await snap("damage");
    expect(held(hit)).toBeUndefined();
    expect(hit.history[0].total).toBe(12);
    expect(hit.history[0].groups.map(g=>g.type)).toEqual(["fire","necrotic"]);
    expect(hit.history).toHaveLength(3);
    await close(); await nextTurn(tap);
    await tap(row(id)); await tap("Наложить «Сотворение пламени»");
    await nextTurn(tap);
    await tap(active); await tap("Развеять");
    await snap("dismiss");
    await tap("Развеять пламя");
    const done = await snap("extinguished");
    expect(held(done)).toBeUndefined();
    expect(done.turn.action).toBe("Развеять пламя");
    expect(done.history).toEqual(hit.history);
    expect(done.pactUsed).toBe(1);
    expect(done.slotsUsed).toEqual(slots());
    expect(done.concentration).toBe("hex");
  }, {width});
  await check("bolt", ["REF-08","magic-04","wizard-02"], mira, async ({page,loc,row,tap,close,snap,reload,faces,hold}) => {
    await tap(row("fire-bolt"));
    await snap("bolt");
    await faces([[20,11],[10,6],[10,6]]);
    await tap("Наложить и бросить к20");
    expect((await snap("attack")).history[0].total).toBe(18);
    const title = loc(".roll .sheet-caption");
    await hold(title, 29);
    await expect(loc("dialog[open]")).toHaveCount(1);
    await title.tap({position:{x:24,y:18}});
    await expect(loc("dialog[open]")).toHaveCount(1);
    await hold(title);
    await expect(loc("dialog[open]")).toHaveCount(2);
    await snap("help-held");
    await close();
    await expect(dialog(page).locator(".total")).toHaveText("18");
    await tap(loc(".roll-info"));
    await expect(loc("dialog[open]")).toHaveCount(2);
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
    const selected = loc('.rest-modal [data-kind="spell"] > .game-row-main:has([data-art="spell:fireball"])');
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
    const begin = async tag => {
      await tap(row("alarm"));
      await tap("Ритуал · без ячейки");
      await snap(tag);
      await tap("Начать ритуал · 11 мин");
    };
    await tab("Магия"); await tap(loc('[data-spell-level="1"] > button[aria-expanded]'));
    await begin("ritual");
    const begun = await snap("casting");
    expect(begun.concentration).toBe("alarm");
    expect(begun.slotsUsed).toEqual(mira.slotsUsed);
    await tap("Прервать");
    const stop = await snap("interrupted");
    expect(stop.concentration).toBeNull();
    expect(stop.pendingSpell).toBeUndefined();
    await tab("Бой"); await tap("Завершить ход"); await tap("Следующий ход"); await tab("Магия");
    await tap(loc('[data-spell-level="1"] > button[aria-expanded]'));
    await begin("ritual-restart");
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
  await check("warlock", ["magic-17"], leveled(warlock,5), async ({page,loc,row,tap,snap,reload,faces,close}) => {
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
  const combatNara = { ...nara, hp:{...nara.hp, current:31}, slotsUsed:slots(0,1),
    inventory:[{uid:"dagger",baseId:"dagger",magicId:null,custom:null,qty:1,equipped:true,attuned:false}] };
  await check("quick",["sorcerer-01","sorcerer-02"], combatNara, async({page,loc,row,tap,snap,faces,close,reload,hold})=>{
    await tap("III");const start=await snap("start");
    expect(start.hp.current).toBe(31);expect(start.slotsUsed).toEqual(slots(0,1));
    const bottom=await loc(".bottomnav").boundingBox();
    for(const target of [row("fireball"),row("fly"),row("shield"),page.getByRole("button",{name:"Создать ячейку",exact:true}),page.getByRole("button",{name:"Получить единицы",exact:true})]){
      const rect=await target.boundingBox();expect(rect.y).toBeGreaterThan(0);expect(rect.y+rect.height).toBeLessThanOrEqual(bottom.y);
    }
    await expect(loc("#combat-reactions")).toContainText("Кинжал");
    await tap(row("fireball"));
    await tap(loc('button:has([data-art="feature:metamagic-quickened-spell"])').first());
    await snap("selected");
    await faces([1,2,4,5,3,4,4,4,4,6].map(n=>[6,n]));
    const quickRect=await primary(page).boundingBox();
    await tap("Наложить и бросить 8к6");
    await page.touchscreen.tap(quickRect.x+4,quickRect.y+quickRect.height/2);
    const initial = await snap("rolled");
    expect(initial.history[0].total).toBe(27);
    expect(initial.used[sorcery]).toBe(2);
    expect(initial.turn.action).toBeFalsy();
    expect(initial.turn.bonus).toBe("Огненный шар");
    expect(initial.concentration).toBe("web");
    const empower = loc('.roll button:has([data-art="feature:metamagic-empowered-spell"])');
    await tap(empower);
    const group = loc(".roll [data-reroll] button[aria-pressed]");
    await tap(group.first()); await tap("Отменить переброс");
    const canceled=await snap("canceled");
    expect(canceled.history[0].total).toBe(27);expect(canceled.used[sorcery]).toBe(2);
    await tap(empower);
    for(let i=0;i<4;i++) await tap(group.nth(i));
    await expect(group.nth(4)).toBeDisabled();
    await tap(group.nth(2)); await tap(group.nth(3));
    await hold(empower);
    await expect(dialog(page)).toContainText("Метамагия");
    await snap("empower-help");
    await close();
    await expect(group.first()).toHaveAttribute("aria-pressed","true");
    await expect(group.nth(1)).toHaveAttribute("aria-pressed","true");
    await snap("reroll");
    await tap("Перебросить · 1 единица");
    const updated=await snap("changed");
    expect(updated.history[0].total).toBe(34);
    expect(updated.history[0].verdict).toContain("17");
    expect(updated.history).toHaveLength(1);
    expect(updated.used[sorcery]).toBe(3);
    await close(); await reload();
    await tap(row("fireball")); await expect(dialog(page)).toContainText("доступен только заговор"); await expect(primary(page)).toBeDisabled(); await close();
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
    for(const area of [dialog(page).locator(".mechanic-summary").first(),loc('button:has([data-art="feature:metamagic-quickened-spell"])')]) {
      await expect(area.locator('.res-price[data-resource="sorcery-points"]')).toHaveText("1");
      await expect(area.locator('.res-price[data-resource="metamagic-adept-points"]')).toHaveText("1");
    }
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
  for(const {width} of phones)await check("geometry-"+width,["magic-07"],geometryHero, async({page,loc,tap,row,snap,tab,close,reload})=>{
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
  },{width});
  for (const first of ["fireball","misty-step"])await check("pair-"+first,["magic-09"],mira,async({page,row,tap,close,snap,reload})=>{
    await tap(row(first)); await tap(primary(page)); if(first==="fireball")await close();
    const before=await snap("paid");
    await tap(row(first==="fireball"?"misty-step":"fireball"));
    await expect(dialog(page)).toContainText(/заговор|заклинани/); await expect(primary(page)).toBeDisabled();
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
    spells:[...ready("sorcerer","fire-bolt"),...spellsOf("fire-bolt")]},async({page,loc,row,tap,faces,snap,close,reload,tab})=>{
    await expect(loc('[data-kind="spell"] > .game-row-main:has([data-art="spell:fire-bolt"])')).toHaveCount(1);
    const stats=page.getByRole("button",{name:"Показатели магии"});
    await expect(stats).toContainText("Чародей · ХАР");await expect(stats).toContainText("+7");
    await expect(row("fire-bolt")).toContainText("Чародей · ХАР");await expect(row("fire-bolt")).toContainText("+7");
    await tap(stats);await tap(dialog(page).getByRole("button",{name:"Сводка · Волшебник · ИНТ"}));await tap("Готово");
    await expect(stats).toContainText("Волшебник · ИНТ");await expect(stats).toContainText("+5");
    await expect(stats).toHaveAccessibleDescription(/Волшебник · ИНТ.*13.*\+5/);
    await tab("Магия");await expect(stats).toContainText("Волшебник · ИНТ");await snap("stats-book");
    await tab("Бой");await expect(stats).toContainText("Волшебник · ИНТ");
    await expect(row("fire-bolt")).toContainText("Чародей · ХАР");await expect(row("fire-bolt")).toContainText("+7");await snap("stats-wizard");
    await tap(row("fire-bolt")); await expect(dialog(page)).toContainText("+7"); await snap("sorcerer");
    await tap("Волшебник · ИНТ"); await expect(dialog(page)).toContainText("+5");await snap("wizard");await close();
    expect((await snap("cancel")).history).toHaveLength(0);
    await tap(row("fire-bolt"));await tap("Волшебник · ИНТ");
    if(level===2)await tap(loc('button:has([data-art="feature:metamagic-quickened-spell"])'));
    await faces([[20,11],[10,4],[10,5]]);await tap(primary(page));
    const attack=await snap("attack");expect(attack.history[0].total).toBe(16);
    await tap(loc(".roll .hit"));const hit=await snap("damage");expect(hit.history[0].faces.map(x=>x.d)).toEqual([10,10]);await reload();
    const end=await snap("reopen");expect(end.slotsUsed).toEqual(slots());if(level===2)expect(end.used[sorcery]).toBe(2);else expect(end.turn.action).toBe("Огненный снаряд");
    await reload("Магия");
    for(const name of ["Волшебник","Чародей"]){
      await tap(page.getByRole("button",{name:"Добавить заклинания · "+name}));
      await dialog(page).getByLabel("Поиск заклинаний").fill("Огненный шар");
      await expect(dialog(page)).toContainText("Ничего не найдено");await snap(name==="Волшебник"?"wizard-limit":"sorcerer-limit");await close();
    }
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
  await check("wizard-bard",["wizard-12"],{...wizard("evocation",3),base:{...mira.base,dex:13,cha:13},classes:[career("wizard","evocation",3),career("bard",null,2)],
    spells:[...spellsOf("fire-bolt","light","mage-hand","magic-missile","shield","mage-armor","sleep","detect-magic","web","misty-step"),
      ...spellsOf("alarm","identify","find-familiar").map(s=>({...s,prepared:false})),
      ...ready("bard","vicious-mockery","minor-illusion","healing-word","faerie-fire","dissonant-whispers","thunderwave","heroism")]},async({page,tap,row,snap,reload,faces,btn,close})=>{
    await tap(row("magic-missile"));await tap("Обычная III 2/2");await snap("five");await faces([[4,3]]);
    await tap(primary(page));const shot=await snap("total");expect(shot.history[0].verdict).toContain("5 × 4 = 20");await close();
    await tap(row("healing-word"));await expect(btn("Обычная III 1/2")).toBeVisible();await snap("bard");await close();
    await reload("Магия");const end=await snap("reopen");expect(end.slotsUsed[2]).toBe(1);
    await expect(page.getByText("Подготовлено 7/7",{exact:true})).toBeVisible();await expect(page.getByText("Известно 5/5",{exact:true})).toBeVisible();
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
  const blade=wizard("bladesinging",2,{base:{...mira.base,int:15},inventory:[{uid:"greatsword",baseId:"greatsword",qty:1,equipped:true,magicId:null,custom:null,attuned:false}]});
  await check("blade",["wizard-22"],blade,async({page,tap,snap,reload,btn,loc})=>{
    const key="bladesinging-bladesong";
    await expect(btn("КД 13")).toBeVisible();await snap("before");
    await tap(action(page,key));await snap("price");await tap(primary(page));await reload();
    await expect(btn("КД 16")).toBeVisible();await expect(btn(/^Скорость, фт\s*40$/)).toBeAttached();
    const active=await snap("active");expect(active.toggles.bladesong).toBe(true);expect(active.used[key]).toBe(1);
    await tap(btn(/Атака Двуручный меч/).first());await snap("attack");await tap("Промах");await reload();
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
  await check("con-check",["magic-11"],{...mira,hp:{current:40,temp:0,maxOverride:40}},async({harm,faces,snap,reload,close})=>{
    await faces([[20,14],[20,4]]);
    await harm(24);const first=await snap("first");expect(first.history[0].label).toContain("Сл 12");
    expect(first.concentration).toBe("web");await close();
    await harm(6);const second=await snap("second"); expect(second.history[0].label).toContain("Сл 10");
    await reload();const end=await snap("reopen");expect(end.concentration).toBeNull();expect(end.hp.current).toBe(10);
    expect(end.history).toHaveLength(2);
  });
  const cleric={...wizard(null,5),classes:[career("cleric","life",5)],base:{...mira.base,wis:17},spells:ready("cleric","spiritual-weapon","revivify")};
  await check("spiritual",["magic-15"],cleric,async({page,row,tap,loc,snap,close,reload,faces,rest})=>{
    await tap(row("spiritual-weapon"));await snap("card");await faces([[20,11],[8,4]]);
    await tap(primary(page));const first=await snap("attack");expect(first.history[0].total).toBe(18);await tap(loc(".roll .hit"));
    const damage=await snap("hit");expect(damage.history[0].total).toBe(8);expect(damage.slotsUsed[1]).toBe(1);
    await close();await nextTurn(tap);await reload();
    await tap(loc('.effect-read:has([data-art="spell:spiritual-weapon"])'));await snap("repeat"); await tap("Атаковать снова · к20");await tap("Промах");
    const after=await snap("second");expect(after.slotsUsed[1]).toBe(1);expect(after.turn.action).toBeFalsy();expect(after.turn.bonus).toBeTruthy();
    await rest();await reload();expect((await snap("expired")).slotsUsed[1]).toBe(1);await expect(loc('.effect-read:has([data-art="spell:spiritual-weapon"])')).toHaveCount(0);
  });
  await check("revive",["magic-16"],{...cleric,inventory:[{uid:"holy",baseId:"amulet",qty:1,equipped:true,custom:null,magicId:null,attuned:false}]},async({page,row,tap,snap,close,reload})=>{
    await tap(row("revivify"));await expect(primary(page)).toBeDisabled();await expect(dialog(page)).toContainText("300 зм");const before=await snap("blocked");
    await close();await tap(row("revivify"));await tap(page.getByRole("checkbox",{name:/Алмазы/}));await snap("confirmed");
    await tap(primary(page));await reload();const end=await snap("reopen");expect(end.slotsUsed[2]).toBe(1);expect(end.money).toEqual(before.money);
  });
  await check("surge",["magic-18"],{...mira,classes:[...mira.classes,career("fighter",null,2)],slotsUsed:slots()},async({page,row,tap,loc,snap,close,reload})=>{
    const cast=async()=>{await tap(row("fireball"));await tap(primary(page));await close();};
    await cast();await tap(row("fireball"));await expect(primary(page)).toBeDisabled();expect((await snap("blocked")).slotsUsed[2]).toBe(1);await close();
    await tap(action(page,"action-surge-1-use"));await tap("Получить +1 действие");expect((await snap("extra")).turn.extraActions).toBe(1);
    await cast();await reload();const paid=await snap("reopen");expect(paid.history).toHaveLength(2);expect(paid.slotsUsed[2]).toBe(2);
    expect(paid.used["action-surge"]).toBe(1);expect(paid.turn.extraActions).toBe(0);
  });
  const secrets="eldritch-invocation-book-of-ancient-secrets";
  await check("secrets",["magic-19","magic-08"],{...warlock,classes:[...warlock.classes,career("cleric","life",3)],spells:ready("cleric","detect-magic"),
    choices:{"pact-boon":["pact-of-the-tome"],"pact-of-the-tome":["light","ray-of-frost","mage-hand"],"eldritch-invocations":[secrets],[secrets]:["alarm","detect-magic"]}},
    async({page,row,loc,btn,tap,snap,tab,close,reload})=>{
      const unprepare=async()=>{
        await tap("Подготовка");
        const cb = page.getByRole("checkbox",{name:"Подготовка · Обнаружение магии"});
        if(!await cb.count())await tap(loc('.rest-modal [data-spell-level="1"] > button[aria-expanded]'));
        await tap(cb);
      };
      await expect(row("detect-magic")).toBeAttached();await tab("Магия");await tap("Ритуалы");await tap(row("detect-magic"));await snap("both");await close();
      await unprepare();await close();expect((await snap("cancel")).spells[0].prepared).toBe(true);
      await unprepare();await tap(loc(".rest-modal .sheet-footer button.primary"));await reload();
      expect((await snap("removed")).spells[0].prepared).toBe(false);await expect(row("detect-magic")).toHaveCount(0);
      await tab("Магия");await tap("Ритуалы");await tap(row("detect-magic"));await expect(btn("К применению")).toHaveCount(0);
      await tap("Ритуал · без ячейки");await snap("ten");await tap(primary(page));await tap(page.getByRole("checkbox",{name:/Прошло/}));await tap("Завершить ритуал");
      await reload();const end=await snap("ritual");expect(end.concentration).toBe("detect-magic");expect(end.pactUsed).toBe(0);expect(end.slotsUsed).toEqual(slots());
    });
  await check("ward",["wizard-14"],wizard("abjuration",2,{base:{...mira.base,int:15}}),async({page,row,tap,snap,loc,reload,harm,close,btn})=>{
    await tap(row("mage-armor")); await tap("На себя"); await tap(primary(page));await reload();
    const ward=await snap("ward");expect(ward.resourceEffects.ward).toBeTruthy();
    await tap(loc(".vital-hp"));await tap(page.getByRole("checkbox",{name:/Сначала принять/}));await harm(9);
    const hit=await snap("hurt");expect(hit.hp.current).toBe(ward.hp.current-2);await reload();
    await tap(row("shield"));await tap(primary(page));await reload();
    const restored=await snap("partial");expect(restored.hp.current).toBe(hit.hp.current);
    expect(restored.used["abjuration-arcane-ward"]).toBe(5);
  });
  await check("stone",["wizard-20"],wizard("transmutation",6),async({page,tap,btn,loc,snap,tab,reload,close})=>{
    const enter=async()=>{await tab("Умения");await tap(btn(/^Камень преобразования (Создание|Владение)/).first());};
    await enter();await snap("create");await tap("Создать за 8 часов");
    await reload("Лист");await expect(loc(".main-check").nth(2)).toContainText("+4");const held=await snap("held");expect(held.profiles.arcana.stoneHeld).toBe(true);expect(held.vitals.elapsed).toBe(28800);
    await enter();await tap("Передать союзнику");await reload("Лист");await expect(loc(".main-check").nth(2)).toContainText("+1");expect((await snap("ally")).profiles.arcana.stoneHeld).toBe(false);
  });
  await check("overload",["wizard-25"],wizard("evocation",14,{hp:{current:72,temp:0,maxOverride:null}}),async({page,row,tap,faces,snap,close,reload})=>{
    const choose=async()=>{
      await tap(row("fireball"));await tap(page.getByLabel(/Усиленное воплощение/));await tap(page.getByLabel(/Перегрузка/));
    };
    await choose();await snap("first");await tap(primary(page));const first=await snap("maximum");expect(first.history[0].total).toBe(48);expect(first.hp.current).toBe(72);await close();
    await nextTurn(tap);await choose();await expect(dialog(page)).toContainText("6к12");await snap("warning");await close();
    const before=await snap("cancel");expect(before.profiles.arcana.overloads).toBe(1);expect(before.hp.current).toBe(72);
    await choose();await faces(Array(6).fill([12,4]));await tap(primary(page));const second=await snap("second");expect(second.history[0].total).toBe(48);await reload();
    const end=await snap("reopen");expect(end.hp.current).toBe(48);expect(end.slotsUsed[2]).toBe(2);expect(end.profiles.arcana.overloads).toBe(2);
  });
  const necromancer=wizard("necromancy",2,{hp:{current:6,temp:0,maxOverride:10},spells:spellsOf("ray-of-sickness")});
  await check("harvest-miss",["wizard-19"],necromancer,async({page,row,tap,loc,btn,snap,reload,faces,close})=>{
    await tap(row("ray-of-sickness"));await faces([[20,1]]);await tap(primary(page));
    await expect(dialog(page)).toContainText("Естественная 1");
    await expect(loc(".roll .hit")).toHaveCount(0);
    const attack=await snap("natural","Задана естественная 1. Бросок урона недоступен.");
    expect(attack.history[0].face).toBe(1);
    await tap("Промах");
    const afterMiss=await snap("miss");
    const offered=await btn(/^Мрачная жатва/).count();
    await reload();
    const afterReload=await snap("reopen");
    for(const entry of [afterMiss,afterReload]){
      expect(entry.history).toHaveLength(1);expect(entry.hp.current).toBe(6);
      expect(entry.turn?.once?.["necromancy-grim-harvest"]??0).toBe(0);
      expect(entry.slotsUsed).toEqual(slots(1));
    }
    expect(offered).toBe(0);
    await expect(btn(/^Мрачная жатва/)).toHaveCount(0);
    await nextTurn(tap);
    await tap(row("ray-of-sickness"));await faces([[20,13]]);await tap(primary(page));await close();
    await reload();const pending=await snap("deferred","Закрыт бросок атаки до выбора попадания.");
    expect(pending.pendingSpell.stage).toBe("attack");expect(pending.pendingSpell.last.face).toBe(13);
    await expect(btn(/^Мрачная жатва/)).toHaveCount(0);
    await tap("Завершить серию");await reload();
    const skipped=await snap("skipped");expect(skipped.pendingSpell).toBeUndefined();
    expect(skipped.slotsUsed).toEqual(slots(2));expect(skipped.hp.current).toBe(6);
    await expect(btn(/^Мрачная жатва/)).toHaveCount(0);
  });
  await check("harvest",["wizard-19"],necromancer,async({page,row,tap,loc,btn,snap,close,reload,faces})=>{
    // The trigger needs a lethal hit. A natural 1 correctly prevents rolling damage.
    await tap(row("ray-of-sickness"));await faces([[20,13],[8,5],[8,6]]);await tap(primary(page));
    await tap(loc(".roll .hit"));const hit=await snap("rolled","Заданы грани 13 на атаке и 5, 6 на уроне.");
    expect(hit.history[1].face).toBe(13);expect(hit.history[0].total).toBe(11);await close();
    await tap(btn(/^Мрачная жатва/).first());await expect(primary(page)).toBeDisabled();await tap(dialog(page).getByRole("checkbox"));await snap("eligible");
    await tap(primary(page));await reload();const end=await snap("reopen");expect(end.hp.current).toBe(9);
    expect(end.turn.once["necromancy-grim-harvest"]).toBe(1);
  });
  await check("portent",["wizard-16"],wizard("divination",2),async({page,faces,tap,snap,loc,tab,row,btn,reload,close,rest})=>{
    await rest("long");await reload("Умения");
    const bar=loc('.res-bar[data-resource="divination-portent"]').first();
    await tap(bar);const modal=dialog(page);
    await modal.getByLabel("к20 №1").fill("16");await modal.getByLabel("к20 №2").fill("5");await tap("Записать грани");await tap("№1 · 16");await snap("before");await close();
    await tab("Бой");await tap(row("fire-bolt"));await tap(primary(page));
    const roll=await snap("attack");expect(roll.history[0].total).toBe(22);expect(roll.used["divination-portent"]).toBe(1);await tap("Промах");await reload("Умения");
    await tap(bar);await expect(btn("№2 · 5")).toBeDisabled();expect((await snap("blocked")).resourceEffects.portents[1].spent).toBe(false);await close();
    await tab("Бой");await nextTurn(tap);await tab("Умения");await tap(bar);await expect(btn("№2 · 5")).toBeEnabled();await snap("next");await close();
    await tab("Бой");await tap(row("fire-bolt"));await faces([[20,11]]);await tap(primary(page));
    const ordinary=await snap("after-roll");expect(ordinary.history[0].total).toBe(17);await expect(dialog(page).getByRole("button",{name:/Знамение|№2 · 5/})).toHaveCount(0);
    expect(ordinary.resourceEffects.portents[1].spent).toBe(false);expect(ordinary.used["divination-portent"]).toBe(1);
  });
  const save = page=>page.locator(".main-panel").filter({hasText:"Спасброски от смерти"}).locator(".main-check").nth(2);
  await check("deflect",["wizard-23"],wizard("war-magic",2),async({page,btn,tap,snap,loc,tab,row,faces,reload,close})=>{
    await tab("Лист");await faces([[20,11]]);await tap(save(page));expect((await snap("twelve")).history[0].total).toBe(12);
    await tap(btn(/^Магическое отражение/).first());await tap(btn(/Подтвердить провал/));
    const after=await snap("sixteen");expect(after.history[0].total).toBe(16);expect(after.turn.reaction).toBeTruthy();await close();
    await reload();await tap(row("magic-missile"));await expect(dialog(page)).toContainText("заговоры");await snap("blocked");await close();
    await tap(row("fire-bolt"));await expect(primary(page)).toBeEnabled();await close();
    await nextTurn(tap);await reload();await expect(loc("body")).toContainText("только заговоры");await snap("next");await nextTurn(tap);
    await tap(row("magic-missile"));await expect(primary(page)).toBeEnabled();await snap("ended");
  });
  await check("deflect-ac",["wizard-23"],wizard("war-magic",2),async({page,btn,tap,snap,reload})=>{
    await tap(action(page,"war-magic-arcane-deflection"));await expect(primary(page)).toContainText("13 → 15");await snap("prior");await tap(primary(page));await reload();
    await expect(btn("КД 13")).toBeVisible();expect((await snap("single")).turn.reaction).toBeTruthy();
  });
  await check("illusion",["wizard-18"],wizard("illusion",2,{spells:spellsOf("light","fire-bolt","minor-illusion","magic-missile")}),async({page,btn,row,tap,tab,loc,snap,reload,close})=>{
    await expect(loc('[data-kind="spell"] > .game-row-main:has([data-art="spell:minor-illusion"])')).toHaveCount(1);
    await tab("Магия");await tap("Добавить заклинания");await page.getByLabel("Поиск заклинаний").fill("Луч холода");
    await expect(dialog(page)).toContainText("Заговоры 2/3");await snap("choice");await tap("Выбрать: Луч холода");
    await expect(dialog(page)).toContainText("Заговоры 3/3");await snap("plus");await close();await reload();
    await tap(row("minor-illusion"));await expect(dialog(page)).toContainText("звук и образ");await snap("both");await tap(primary(page));
    await reload();const end=await snap("reopen");expect(end.turn.action).toBe("Малая иллюзия");expect(end.spells.filter(s=>s.id==="minor-illusion")).toHaveLength(1);
    await expect(row("ray-of-frost")).toBeAttached();
  });
  await check("potent",["wizard-24"],wizard("evocation",6,{spells:spellsOf("acid-splash","fire-bolt")}),async({page,row,tap,snap,reload,faces,close})=>{
    await faces([[6,3],[6,4]]);await tap(row("acid-splash"));await tap(primary(page));const acid=await snap("half");
    expect(acid.history[0].total).toBe(7);expect(acid.history[0].verdict).toContain("3");await close();await nextTurn(tap);
    await tap(row("fire-bolt"));await tap(primary(page));await tap("Промах");await reload();expect((await snap("miss")).history).toHaveLength(2);
  });
  await check("mastery",["wizard-26"],wizard("divination",18,{choices:{"spell-mastery#1":["magic-missile"],"spell-mastery#2":["web"]}}),async({page,tap,tab,row,btn,loc,snap,reload,close})=>{
    await tap(row("magic-missile"));await expect(dialog(page)).toContainText("Мастерство");await snap("free");await tap(primary(page));const base=await snap("three");
    expect(base.history[0].verdict).toMatch(/3 ×/);expect(base.slotsUsed).toEqual(slots());await close();await nextTurn(tap);
    await tap(row("magic-missile"));await tap("Обычная II 3/3");await snap("paid");await tap(primary(page));const up=await snap("four");
    expect(up.history[0].verdict).toMatch(/4 ×/);expect(up.slotsUsed[1]).toBe(1);await close();await tab("Магия");await tap("Подготовка");
    await tap(loc('.rest-modal [data-spell-level="1"] > button[aria-expanded]'));await tap(page.getByRole("checkbox",{name:"Подготовка · Волшебная стрела"}));
    await tap(loc(".rest-modal .sheet-footer button.primary"));await reload();await expect(row("magic-missile")).toHaveCount(0);await snap("removed");
  });
  const sig="signature-spell:";
  await check("signature",["wizard-27"],learn(wizard("divination",20,{choices:{"signature-spell":["fireball","counterspell"]},slotsUsed:slots(0,0,3)}),"wizard","counterspell"),async({page,row,tap,snap,reload,close,rest,btn})=>{
    await tap(row("fireball"));await expect(btn("Фирменное III 1/1")).toBeVisible();await snap("free");await tap(primary(page));await close();await nextTurn(tap);
    await tap(row("fireball"));await expect(btn("Фирменное III 0/1")).toBeDisabled();const after=await snap("spent");expect(after.used[sig+"fireball"]).toBe(1);
    expect(after.used[sig+"counterspell"]??0).toBe(0);await close();await tap(row("counterspell"));await expect(btn("Фирменное III 1/1")).toBeVisible();await snap("separate");await close();
    await rest();await reload();const end=await snap("restored");expect(end.used[sig+"fireball"]??0).toBe(0);expect(end.slotsUsed[2]).toBe(3);
  });
  await check("recover-empty",["wizard-07","wizard-08"],mira,async({page,tap,loc,btn,snap,close,reload,rest})=>{
    await tap("Отдых");await tap("III · ячейка 1");await snap("draft");await close();
    expect((await snap("cancel")).slotsUsed[2]).toBe(1);
    // The close icon and the underlying Rest button share the same coordinates.
    // Reopening is a separate interaction, after Sheet's 270 ms double-tap guard.
    await page.waitForTimeout(300);
    await rest();await reload();const left=await snap("unspent");expect(left.used["arcane-recovery"]??0).toBe(0);expect(left.slotsUsed[2]).toBe(1);
    await tap("Отдых");await tap("I · ячейка 1");await tap("II · ячейка 1");await expect(btn("III · ячейка 1")).toBeDisabled();await tap(primary(page));
    await reload();const end=await snap("restored");expect(end.slotsUsed.slice(0,3)).toEqual([0,0,1]);expect(end.used["arcane-recovery"]).toBe(1);
  });
  await check("recover-six",["wizard-08"],wizard("evocation",11,{slotsUsed:slots(1,0,0,0,1,1)}),async({page,btn,tap,snap,close,reload})=>{
    await tap("Отдых");await expect(dialog(page)).toContainText("Осталось уровней — 6");
    const sixth=btn("VI · ячейка 1"); if(await sixth.count())await expect(sixth).toBeDisabled();await snap("sixth");await tap("V · ячейка 1");await tap("I · ячейка 1");await tap(primary(page));
    await reload();expect((await snap("restored")).slotsUsed[5]).toBe(1);
  });
  await check("sorc-rest",["sorcerer-06"],{ ...nara,slotsUsed:slots(1,0,0),used:{[sorcery]:5},resourceEffects:{createdSlots:slots(0,0,1)} },async({rest,tap,snap,reload})=>{
    await snap("before");await rest();await reload();
    const after=await snap("short");expect(after.used[sorcery]).toBe(5);expect(after.slotsUsed[0]).toBe(1);expect(after.resourceEffects.createdSlots[2]).toBe(1);
    await rest("long");await reload();const end=await snap("long");expect(end.used[sorcery]??0).toBe(0);expect(end.slotsUsed[0]).toBe(0);expect(end.resourceEffects?.createdSlots).toBeUndefined();
  });
  for(const [level,before] of [[19,13],[20,13],[20,18],[20,19]])await check("restore-"+level+"-"+before,["sorcerer-06","sorcerer-20"],sorc("draconic",level,{slotsUsed:slots(1),used:{[sorcery]:level-before,[adept]:1},
    asi:{"sorcerer:4":{kind:"feat",featId:"metamagic-adept"}}}),async({rest,snap,reload})=>{
    await snap("before");await rest();await reload();const end=await snap("short");expect(end.slotsUsed[0]).toBe(1);
    expect(end.used[sorcery]??0).toBe(level===19?6:Math.max(level-before-4,0));expect(end.used[adept]).toBe(1);
  });
  await check("sorc-growth",["sorcerer-07"],learn(sorc("draconic",2),"sorcerer","sleep"),async({page,btn,loc,tap,snap,reload,close})=>{
    const modal=dialog(page);
    const begin=async()=>{await tap("Меню");await tap(modal.getByRole("button",{name:/Повысить уровень/}));await tap("Далее");};
    await begin();await snap("level");
    await tap(modal.getByRole("checkbox",{name:/Ускоренное/}).first());await expect(modal.getByRole("button",{name:"Далее"})).toBeDisabled();await snap("one");
    await tap("Назад");await tap("Отмена");expect((await snap("cancel")).classes[0].level).toBe(2);
    await begin();await tap(modal.getByRole("checkbox",{name:/Ускоренное/}).first());await tap(modal.getByRole("checkbox",{name:/Усиленное/}).first());
    await snap("two");await tap("Далее");await page.getByLabel("Поиск заклинаний").fill("Паутина");await tap("Выбрать: Паутина");await snap("known");
    await tap("К итогам");await tap("Повысить уровень");await reload();
    const end=await snap("reopen");expect(end.classes[0].level).toBe(3);expect(end.spells).toHaveLength(8);expect(end.choices["metamagic-1"]).toHaveLength(2);
  });
  await check("sorc-pact",["sorcerer-09"],{...sorc("draconic",3),classes:[career("sorcerer","draconic",3),career("warlock","fiend",3)],used:{[sorcery]:2}},async({page,row,tap,snap,rest,reload})=>{
    await tap(row("web"));await tap("Договор II 2/2");await snap("contract");await tap(primary(page));const spent=await snap("spent");
    expect(spent.pactUsed).toBe(1);expect(spent.slotsUsed[1]).toBe(0);await nextTurn(tap);
    await tap("Получить единицы");await tap(dialog(page).getByRole("button",{name:/Обычная II /}));await snap("exchange");await tap(primary(page));
    const after=await snap("paid");expect(after.slotsUsed[1]).toBe(1);expect(after.used[sorcery]??0).toBe(0);
    await rest();await reload();const end=await snap("restored");expect(end.pactUsed).toBe(0);expect(end.slotsUsed[1]).toBe(1);expect(end.used[sorcery]??0).toBe(0);
  });
  for(const pick of [true,false])await check("affinity-"+pick,["sorcerer-11"],sorc("draconic",6),async({page,tap,row,snap,faces,close,reload})=>{
    await tap(row("ray-of-frost"));await expect(dialog(page)).not.toContainText("сопротивление урону");await snap("cold");await close();
    await tap(row("fireball"));if(pick)await tap(dialog(page).getByRole("checkbox",{name:/Родство со стихией/}));
    await expect(dialog(page)).toContainText("8к6 + 4");await snap("fire");await faces(Array(8).fill([6,3]));await tap(primary(page));
    const after=await snap("damage");expect(after.history[0].total).toBe(28);await reload();
    const end=await snap("reopen");expect(end.used[sorcery]??0).toBe(pick?1:0);
    expect(end.vitals?.features?.some(f=>f.id==="draconic-resistance:fire"&&f.remaining===3600)??false).toBe(pick);
  });
  await check("wild",["sorcerer-12"],sorc("wild-magic",1),async({page,tap,row,loc,btn,snap,faces,close,reload})=>{
    await tap(row("fire-bolt"));await tap(primary(page));await tap("Промах");await expect(btn(/^Волна дикой магии/)).toHaveCount(0);
    await snap("none");await nextTurn(tap);await tap(row("magic-missile"));await tap(primary(page));await close();
    expect((await snap("ask")).history).toHaveLength(2);await tap(btn(/^Волна дикой магии/).first());await faces([[20,1],[100,43]]);
    await tap("По просьбе Мастера · к20");expect((await snap("check")).history[0].total).toBe(1);await close();
    await tap(btn(/^Волна дикой магии/).first());await tap("Определить эффект · к100");const event=await snap("surge");expect(event.history[0].total).toBe(43);expect(event.history[0].verdict).toContain("20 футов");await close();
    await tap(btn(/^Волна дикой магии/).first());await page.getByLabel("Эффект Волны").fill("1 минуту могу телепортироваться на 20 футов за бонусное действие");await tap("Записать эффект");
    await reload();const end=await snap("reopen");expect(end.profiles.arcana.wildSurge.face).toBe(43);expect(end.history).toHaveLength(4);expect(end.turn.once["wild-magic-wild-magic-surge"]).toBe(1);
    await tap(btn(/^Волна дикой магии/).first());await expect(dialog(page)).toContainText("без метамагии и без концентрации");
    await expect(btn("По просьбе Мастера · к20")).toHaveCount(0);await expect(btn("Определить эффект · к100")).toHaveCount(0);
    await expect(dialog(page).locator('[data-art*="metamagic-"]')).toHaveCount(0);await snap("blocked");await close();
    await nextTurn(tap);await tap(row("magic-missile"));await tap(primary(page));await close();
    await tap(btn(/^Волна дикой магии/).first());await expect(btn("По просьбе Мастера · к20")).toBeEnabled();
    await faces([[20,1],[100,7]]);await tap("По просьбе Мастера · к20");await close();
    await tap(btn(/^Волна дикой магии/).first());await tap("Определить эффект · к100");await expect(dialog(page)).toContainText("огненный шар");
    await expect(dialog(page).locator('[data-art*="metamagic-"]')).toHaveCount(0);
    const spell=await snap("next");expect(spell.history[0].total).toBe(7);expect(spell.slotsUsed).toEqual(slots(2));await close();
    await tap(btn(/^Волна дикой магии/).first());await expect(dialog(page)).toContainText("огненный шар");
    await expect(dialog(page)).toContainText("без метамагии");await snap("wild-spell");
  });
  await check("psychic",["sorcerer-13"],sorc("aberrant-mind",6),async({page,tap,row,loc,snap,btn,close,reload})=>{
    await tap(row("detect-thoughts"));await tap(loc("summary").filter({hasText:"Правила и компоненты"}));await expect(dialog(page)).toContainText("Медная монета");await snap("regular");
    await tap(dialog(page).getByRole("button",{name:/^Псионическое чародейство/}).first());await expect(dialog(page)).toContainText("Без компонентов");await snap("points");await tap(primary(page));
    await reload();const after=await snap("reopen");expect(after.used[sorcery]).toBe(2);expect(after.slotsUsed).toEqual(slots());expect(after.concentration).toBe("detect-thoughts");
  });
  await check("balance",["sorcerer-14"],sorc("clockwork-soul",1),async({page,snap,tap,loc,btn,reload,rest})=>{
    const key="clockwork-soul-restore-balance";
    await tap(action(page,key));await expect(primary(page)).toBeDisabled();await tap(dialog(page).getByRole("checkbox"));await snap("visible");await tap(primary(page));await reload();
    const end=await snap("spent");expect(end.used[key]).toBe(1);expect(end.turn.reaction).toBeTruthy();
    await tap(action(page,key));await snap("blocked");await expect(dialog(page)).toContainText(/реакция|Реакция/);await reload();
    await rest("long");await reload();expect((await snap("restored")).used[key]??0).toBe(0);
  });
  await check("favored",["sorcerer-15"],sorc("divine-soul",1),async({page,tap,loc,btn,snap,tab,close,reload,faces,rest})=>{
    const key = "divine-soul-favored-by-the-gods";
    await tab("Лист");await tap(loc(".main-skill-group .main-check").first());await expect(btn(/^Любимчик богов/)).toHaveCount(0);await snap("skill");await close();
    await faces([[20,7],[4,2],[4,3]]);await tap(save(page));expect((await snap("failed")).history[0].total).toBe(11);
    await tap(btn(/^Любимчик богов/).first());await tap(btn(/Подтвердить неудачу/));const win=await snap("win");expect(win.history[0].total).toBe(16);expect(win.used[key]).toBe(1);await close();
    await tab("Бой");await rest();await reload();expect((await snap("restored")).used[key]??0).toBe(0);
  });
  for(const use of [true,false])await check("eyes-"+use,["sorcerer-16"],sorc("shadow-magic",3),async({page,row,tap,btn,snap,close,reload})=>{
    await tap(row("darkness"));if(use)await tap(dialog(page).getByRole("button",{name:/^Глаза тьмы/}).first());await snap("price");
    await tap(primary(page));await reload();const end=await snap("reopen");expect(end.concentration).toBe("darkness");expect(end.slotsUsed[1]).toBe(use?0:1);
    expect(end.used[sorcery]??0).toBe(use?2:0);expect(end.vitals.effects.find(e=>e.id==="darkness").detail).toBe(use?"Вижу сквозь свою тьму":undefined);
  });
  await check("tempest",["sorcerer-17"],sorc("storm-sorcery",3),async({page,tap,row,snap,btn,close,reload,loc})=>{
    await tap(row("fire-bolt"));await expect(dialog(page)).not.toContainText("Бурная магия");await close();
    await tap(row("magic-missile"));await tap(loc('button:has([data-art="feature:metamagic-quickened-spell"])'));await expect(btn("5 фт")).toBeDisabled();await snap("blocked");await close();
    await tap(row("magic-missile"));await tap("5 фт");await snap("fly");await tap(primary(page));await close();await reload();
    const end=await snap("reopen");expect(end.turn.bonus).toContain("Бурная магия");expect(end.vitals.features[0].detail).toContain("5 фт");
    await nextTurn(tap);await reload("Лист");await snap("ended");
  });
  await check("bastion",["sorcerer-18"],sorc("clockwork-soul",6,{used:{[sorcery]:2}}),async({page,tap,harm,faces,snap,btn,close,loc,reload})=>{
    const key="clockwork-soul-bastion-of-law";
    await tap(action(page,key));await tap("3к8");await snap("protect");await tap(primary(page));await reload();
    const paid=await snap("paid");expect(paid.used[sorcery]).toBe(5);expect(paid.profiles.arcana.bastion.dice).toBe(3);
    await harm(11);await close();await reload();expect((await snap("cancel")).profiles.arcana.bastion.dice).toBe(3);
    await harm(11);await tap(dialog(page).locator("summary").filter({hasText:"Бастион закона"}));await tap("2к8");await snap("choose");
    await faces([[8,3],[8,5]]);await tap("Потратить 2к8 и бросить");const hit=await snap("hit");
    expect(hit.hp.current).toBe(paid.hp.current-3);expect(hit.profiles.arcana.bastion.dice).toBe(1);await reload();
    expect((await snap("reopen")).profiles.arcana.bastion.dice).toBe(1);
  });
  for(const result of [12,13,"crit","radiant"])await check("grave-"+result,["sorcerer-19"],sorc("shadow-magic",5,{hp:{current:8,temp:0,maxOverride:null}}),async({page,loc,tap,harm,snap,btn,reload})=>{
    const key="shadow-magic-strength-of-the-grave";
    await harm(8,result==="crit");
    if(result==="radiant"){
      await tap(page.getByLabel("Урон излучением"));await expect(dialog(page)).not.toContainText("Сила могилы");await snap("excluded");await tap("Принять урон");
    } else if(result==="crit"){
      await expect(loc("dialog summary").filter({hasText:"Сила могилы"})).toHaveCount(0);
    } else {
      await tap(dialog(page).locator("summary").filter({hasText:"Сила могилы"}));
      await page.getByLabel(/Итог спасброска ХАР/).fill(String(result));await snap("preview");await tap("Применить итог");
    }
    await snap("outcome");await reload();const end=await snap("reopen");expect(end.hp.current).toBe(result===13?1:0);expect(end.used[key]??0).toBe(result===13?1:0);
  });
  const levels = [
    ["wizard","evocation","sculpt-spells",2,13],["wizard","abjuration","abjuration-arcane-ward",2,14],
    ["wizard","conjuration","conjuration-benign-transposition",6,15],["wizard","divination","divination-portent",2,16],
    ["wizard","enchantment","enchantment-hypnotic-gaze",2,17],["wizard","illusion","illusion-improved-minor-illusion",2,18],
    ["wizard","necromancy","necromancy-grim-harvest",2,19],["wizard","transmutation","transmutation-transmuters-stone",6,20],
    ["wizard","scribes","scribes-awakened-spellbook",2,21],["wizard","bladesinging","bladesinging-bladesong",2,22],
    ["wizard","war-magic","war-magic-arcane-deflection",2,23],["wizard","evocation","potent-cantrip",6,24],
    ["wizard","evocation","overchannel",14,25],["wizard","evocation","spell-mastery",18,26],
    ["wizard","evocation","signature-spell",20,27],["sorcerer","draconic","elemental-affinity",6,11],
    ["sorcerer","wild-magic","wild-magic-wild-magic-surge",1,12],["sorcerer","aberrant-mind","aberrant-mind-psionic-sorcery",6,13],
    ["sorcerer","clockwork-soul","clockwork-soul-restore-balance",1,14],["sorcerer","divine-soul","divine-soul-favored-by-the-gods",1,15],
    ["sorcerer","shadow-magic","shadow-magic-eyes-of-the-dark",1,16],["sorcerer","storm-sorcery","storm-sorcery-tempestuous-magic",1,17],
    ["sorcerer","clockwork-soul","clockwork-soul-bastion-of-law",6,18],["sorcerer","shadow-magic","shadow-magic-strength-of-the-grave",1,19],
    ["sorcerer","draconic","sorcerous-restoration",20,20],
  ];
  for(const [classId, sub, feature, level, n] of levels) {
    const fn=classId==="wizard"?wizard:sorc;
    const before=fn(level===(classId==="wizard"?2:1)?null:sub,Math.max(1,level-1));
    const after=fn(sub,level);
    const id=classId+"-"+n;
    await check("unlock-"+id,[id,"unlocks"],before,async({page,loc,tab,snap,tap,close,reload,report})=>{
      report.hero=after.name+" · "+classId+" "+level+" · "+sub;
      report.key=feature;
      const entry=loc('[data-ability="'+feature+'"]').first();
      await tab("Умения");await expect(entry).toHaveCount(0);await snap("before",level===1?"До выбора происхождения":"За уровень до получения");
      // Two explicit level fixtures isolate the exact unlock from the wizard's other choices.
      await seedCharacter(page,after);await tab("Умения");
      const badge=loc('[data-art="badge:'+sub+'"] img').first();await expect(badge).toBeVisible();await badge.evaluate(async img=>await img.decode());
      await entry.scrollIntoViewIfNeeded();await expect(entry).toBeVisible();
      await snap("earned","На уровне получения видны эмблема и умение");
      const target=entry.locator(".game-row-main");await tap(await target.count()?target.first():entry);
      await expect(dialog(page)).toBeVisible();await snap("rule","Открыто правило полученного умения");
      await close();await reload("Умения");await expect(entry).toBeAttached();await entry.scrollIntoViewIfNeeded();await snap("saved");
    });
  }
  await check("seeking",["sorcerer-02","magic-06"],{...sorc("draconic",5),spells:ready("sorcerer","scorching-ray"),choices:metamagic("seeking","empowered")},async({page,loc,row,tap,close,faces,snap,reload})=>{
    const power = id => loc('.roll button:has([data-art="feature:metamagic-' + id + '-spell"])');
    await tap(row("scorching-ray")); await faces([[20,2],[20,13],[6,1],[6,4],[6,6]]); await tap(primary(page));
    expect((await snap("miss")).history[0].face).toBe(2);
    await tap(power("seeking"));await tap("Промах · перебросить к20");
    const hit=await snap("hit");expect(hit.history[0].face).toBe(13);expect(hit.used[sorcery]).toBe(2);
    await tap(loc(".roll .hit"));await tap(power("empowered"));await tap(loc(".roll [data-reroll] button[aria-pressed]").first());
    await tap("Перебросить · 1 единица");
    const damage=await snap("damage");expect(damage.history[0].total).toBe(10);expect(damage.used[sorcery]).toBe(3);
    await close();await reload();await tap("Продолжить · 1");await expect(power("empowered")).toHaveCount(0);
    const same=await snap("reopened");expect(same.history).toHaveLength(2);expect(same.history[0].total).toBe(10);
    await faces([[20,11],[6,3],[6,4],[20,10]]);
    await tap("Следующий луч");await expect(power("seeking")).toHaveCount(0);
    await tap(loc(".roll .hit"));await expect(power("empowered")).toHaveCount(0);
    await snap("second");await tap("Следующий луч");await tap("Промах");
    const end=await snap("done");expect(end.slotsUsed[1]).toBe(1);expect(end.used[sorcery]).toBe(3);
  });
  await check("quick-after-cantrip",["sorcerer-01"],nara,async({page,loc,row,tap,snap,faces,reload,close})=>{
    await tap(row("fire-bolt"));await faces([[20,5]]);await tap(primary(page));await tap("Промах");
    await tap(row("fireball"));await expect(primary(page)).toBeDisabled();await snap("used");
    await tap(loc('button:has([data-art="feature:metamagic-quickened-spell"])'));
    await tap(primary(page));const r=await snap("hasted");expect(r.used[sorcery]).toBe(2);expect(r.turn.bonus).toBe("Огненный шар");
    await close();await reload();expect((await snap("reopened")).turn.action).toBe("Огненный снаряд");
  });
  await check("bolt-resume", ["magic-04","wizard-02"], mira, async ({page,loc,row,tap,hold,snap,faces,close,reload}) => {
    await tap(row("fire-bolt")); await faces([[20,11]]); await tap(primary(page)); await close(); await reload();
    await tap("Продолжить · 1"); expect((await snap("reopened")).history[0].total).toBe(18);
    await hold(loc(".roll .sheet-caption"));await expect(loc("dialog[open]")).toHaveCount(2);await snap("help");await close();
    await tap(loc(".roll-info"));await expect(loc("dialog[open]")).toHaveCount(2);await close();
    await expect(dialog(page).locator(".total")).toHaveText("18");await snap("return");
    await faces([[10,6],[10,6]]);await tap(loc(".roll .hit"));const r=await snap("damage");
    expect(r.history).toHaveLength(2);expect(r.history[0].total).toBe(12);expect(r.slotsUsed).toEqual(mira.slotsUsed);
  }, { record:true });
  for (const {width,height} of phones) {
    await check("resize-"+width,["resize","sorcerer-01"],nara,async({page,loc,row,tap,close,snap,tab})=>{
      await snap("combat");
      await tap(row("fireball"));
      const accel=loc('button:has([data-art="feature:metamagic-quickened-spell"])');
      await tap(accel);await expect(accel).toHaveAttribute("aria-pressed","true");await snap("selected");
      await page.setViewportSize(width===smallest.width?largest:smallest);await expect(accel).toHaveAttribute("aria-pressed","true");
      await snap("resized");
      await primary(page).scrollIntoViewIfNeeded();await expect(primary(page)).toBeInViewport();await snap("resized-submit");
      await page.setViewportSize({width,height});await expect(accel).toHaveAttribute("aria-pressed","true");await snap("restored");await close();
      await tab("Магия");const end=await snap("book");expect(end.used[sorcery]??0).toBe(0);expect(end.slotsUsed).toEqual(slots());
    },{width,height});
  }
  for(const [variant,spell,cost] of [["careful","fireball",1],["heightened","fireball",3],["subtle","fireball",1],["distant","fireball",1],["transmuted","fireball",1],["extended","web",1]]) {
    await check("meta-"+variant,["metamagic","sorcerer-11"],{...sorc("draconic",6),choices:{...metamagic(variant,"empowered"),"dragon-ancestor":["dragon-ancestor-red---fire-damage"]}},async({page,loc,row,tap,snap,faces,close,reload})=>{
      await tap(row(spell));await tap(loc('button:has([data-art="feature:metamagic-'+variant+'-spell"])'));
      if(variant==="transmuted"){
        await expect(primary(page)).toBeDisabled();
        await page.getByLabel("Тип урона").selectOption("cold");await expect(dialog(page)).not.toContainText("сопротивление урону");
        await expect(primary(page)).not.toContainText("+ 4");
      }
      if(variant==="careful"||variant==="heightened"){
        await expect(primary(page)).toBeDisabled();
        await page.getByPlaceholder("Имя или метка").fill("Лев");await tap("Добавить цель");
      }
      if(variant==="subtle"||variant==="distant"||variant==="extended")await tap(loc("summary").filter({hasText:"Правила и компоненты"}));
      if(variant==="subtle")await expect(dialog(page)).not.toContainText("В — слова");
      if(variant==="distant")await expect(dialog(page)).toContainText("300");
      await snap("preview");await faces(Array(8).fill([6,4]));await tap(primary(page));
      const paid=await snap("paid");expect(paid.used[sorcery]).toBe(cost);
      if(spell==="fireball"){
        expect(paid.history[0].total).toBe(variant==="transmuted"?32:36);
        if(variant==="careful"||variant==="heightened")expect(paid.history[0].verdict).toContain("Лев");
        if(variant==="transmuted")expect(paid.history[0].damageType).toBe("cold");
        await close();
      }else expect(paid.vitals.effects).toContainEqual(expect.objectContaining({id:"web",remaining:7200}));
      await reload();expect((await snap("reopen")).used[sorcery]).toBe(cost);
    });
  }
  await check("spell-break",["combat-15"],{...mira,slotsUsed:slots(3,1,1)},async({page,tap,row,snap,loc,reload,btn})=>{
    await tap(row("magic-missile"));await tap(loc("summary").filter({hasText:"Подготовить действие"}));await tap(page.getByRole("checkbox",{name:/Выпустить/}));
    await page.getByLabel("Событие").fill("Появился враг");await snap("trigger");await tap("Подготовить «Волшебная стрела»");
    const pending=await snap("pending");expect(pending.concentration).toBe("magic-missile");expect(pending.slotsUsed[0]).toBe(4);
    await tap("Прервать концентрацию · Волшебная стрела");await tap("Завершить ход");await reload();
    await expect(btn("◆ Выпустить по событию")).toHaveCount(0);const gone=await snap("broken");
    expect(gone.slotsUsed[0]).toBe(4);expect(gone.pendingSpell).toBeUndefined();expect(gone.turn.reaction).toBeFalsy();expect(gone.history).toHaveLength(0);
  });
  await check("eyes-range",["sorcerer-16"],sorc("shadow-magic",1),async({row,loc,tap,tab,reload,snap})=>{
    await expect(row("darkness")).toHaveCount(0);
    await tab("Лист");
    const sense=loc(".main-sense").filter({hasText:"Тёмное зрение"});
    await expect(sense).toContainText("120 фт");
    await sense.scrollIntoViewIfNeeded();await snap("initial");
    await reload("Лист");await expect(sense).toContainText("120 фт");await sense.scrollIntoViewIfNeeded();await snap("reopen");
  });
  await check("orb",["magic-06"],wizard("evocation",3,{spells:spellsOf("chromatic-orb")}),async({page,loc,row,tap,snap,reload,faces})=>{
    await tap(row("chromatic-orb")); await expect(primary(page)).toBeDisabled();
    await dialog(page).getByLabel("Тип урона").selectOption("cold");
    await expect(primary(page)).toBeDisabled();await tap(dialog(page).getByRole("checkbox",{name:/Подтверждаю/}));
    await snap("diamond"); await faces([[20,13],[8,8],[8,6],[8,2]]);await tap(primary(page));
    await tap(loc(".roll .hit"));
    const hit=await snap("damage");expect(hit.history[0]).toMatchObject({total:16,damageType:"cold"});
    expect(hit.history[0].faces.map(f=>f.d)).toEqual([8,8,8]);
    await reload(); const r=await snap("reopen");expect(r.slotsUsed[0]).toBe(1);expect(r.history).toHaveLength(2);
  });
  await check("chaos",["magic-06"],sorc("wild-magic",1,{spells:ready("sorcerer","chaos-bolt")}),async({page,loc,row,tap,snap,reload,faces})=>{
    await tap(row("chaos-bolt"));await snap("card");
    await faces([[20,13],[8,2],[8,2],[6,6]]);await tap(primary(page));await tap(loc(".roll .hit"));
    const hit=await snap("damage");expect(hit.history[0].total).toBe(10);expect(hit.history[0].note).toMatch(/совпадении/);
    expect(hit.history[0].faces.map(f=>f.d)).toEqual([8,8,6]);
    await reload();const r=await snap("reopen");expect(r.slotsUsed[0]).toBe(1);expect(r.history).toHaveLength(2);
  });
  await check("strike",["magic-06"],wizard("conjuration",9,{spells:spellsOf("steel-wind-strike")}),async({page,loc,row,tap,snap,reload,faces})=>{
    await tap(row("steel-wind-strike"));await dialog(page).getByLabel("Видимых целей").selectOption("2");
    await tap(dialog(page).getByRole("checkbox",{name:/Подтверждаю/}));await snap("pair");
    await faces([[20,16],...Array(6).fill([10,5]),[20,3]]);await tap(primary(page));await tap(loc(".roll .hit"));
    const hit=await snap("damage");expect(hit.history[0].total).toBe(30);expect(hit.history[0].damageType).toBe("force");
    await tap("Следующая цель");await snap("next");await tap("Промах");
    await reload();const r=await snap("reopen");expect(r.slotsUsed[4]).toBe(1);expect(r.history).toHaveLength(3);
    expect(r.pendingSpell).toBeUndefined();
  });
  await check("toll",["wizard-24"],wizard("evocation",9,{spells:spellsOf("toll-the-dead")}),async({page,row,tap,snap,reload,faces})=>{
    await tap(row("toll-the-dead"));await expect(primary(page)).toContainText("2к8");
    await tap(dialog(page).getByRole("checkbox",{name:/У цели неполные/}));await expect(primary(page)).toContainText("2к12");
    await snap("wounded"); await faces([[12,9],[12,4]]);await tap(primary(page));
    const hit=await snap("damage");expect(hit.history[0].total).toBe(13);expect(hit.history[0].verdict).toMatch(/6 · Мощный заговор/);
    expect(hit.history[0].faces.map(f=>f.d)).toEqual([12,12]);
    await reload();const r=await snap("reopen");expect(r.slotsUsed).toEqual(slots());expect(r.history).toHaveLength(1);
  });
  await check("manual-empower",["sorcerer-02"],nara,async({page,tap,btn,loc,row,snap,reload})=>{
    await tap("к20 обычно");await page.getByLabel("Физические кости").check();await tap("Готово");
    await tap(row("fireball"));await tap(loc('button:has([data-art="feature:metamagic-quickened-spell"])').first());
    await tap(primary(page));await dialog(page).getByRole("textbox").fill("27");await tap(primary(page));
    const initial=await snap("rolled");expect(initial.history[0].total).toBe(27);expect(initial.used[sorcery]).toBe(2);
    const empower=loc('.roll button:has([data-art="feature:metamagic-empowered-spell"])');
    await tap(empower);await tap("Добавить к6");await page.getByLabel("Исходная грань 1").fill("1");await page.getByLabel("Новая грань 1").fill("7");
    const apply=btn("Принять · 1 единица");await expect(apply).toBeDisabled();
    await tap("Отменить переброс");expect((await snap("cancel")).used[sorcery]).toBe(2);
    await tap(empower);
    for(const [n,from,to] of [[1,1,4],[2,2,6]]){
      await tap("Добавить к6");await page.getByLabel("Исходная грань "+n).fill(String(from));await page.getByLabel("Новая грань "+n).fill(String(to));
    }
    await expect(dialog(page)).toContainText("Новый итог 34");await apply.scrollIntoViewIfNeeded();await snap("preview");await tap(apply);
    const result=await snap("changed");expect(result.history[0].total).toBe(34);expect(result.history[0].verdict).toContain("17");
    expect(result.history[0].note).toContain("к6 · 1 → 4, к6 · 2 → 6");expect(result.history[0].faces).toBeUndefined();
    expect(result.used[sorcery]).toBe(3);await expect(empower).toHaveCount(0);await reload();
    const r=await snap("reopen");expect(r.history).toHaveLength(1);expect(r.used[sorcery]).toBe(3);expect(r.slotsUsed[2]).toBe(1);
  },smallest);
  await check("psychic-slot",["sorcerer-13"],sorc("aberrant-mind",6),async({page,tap,row,loc,snap,reload})=>{
    await tap(row("detect-thoughts"));await tap(loc("summary").filter({hasText:"Правила и компоненты"}));
    await expect(dialog(page)).toContainText("Медная монета");await snap("regular");await tap(primary(page));
    await reload();const after=await snap("reopen");expect(after.used[sorcery]??0).toBe(0);expect(after.slotsUsed).toEqual(slots(0,1));
    expect(after.concentration).toBe("detect-thoughts");expect(after.turn.action).toBe("Обнаружение мыслей");
  });
  // Open the inert bank programmatically to simulate an independent edit. Payment
  // then goes through the production editor and all normal touch controls.
  await check("stale-slot",["magic-05"],{...mira, slotsUsed:slots(1,2,1)},async({page,row,tap,btn,snap,reload,close,report})=>{
    await tap(row("magic-missile"));await tap("Обычная II 1/3");await expect(primary(page)).toBeEnabled();
    const ready=await snap("ready");
    expect(ready.slotsUsed).toEqual(slots(1,2,1));
    report.actions.push("Смоделировать параллельную правку. Программно открыть редактор поверх заклинания");
    await page.locator("button[data-compact]:has(.slot-price)").first().evaluate(el=>el.click());
    const bank=page.locator('dialog[open][data-kind="resource"][data-mode="edit"]');
    await expect(bank).toHaveAccessibleName("Ячейки");
    const spend=bank.getByRole("button",{name:"Потратить · II",exact:true});
    await tap(spend);await expect(spend).toBeDisabled();
    const edited=await snap("bank","Обе карточки открыты. В редакторе вручную списана последняя ячейка II.");
    expect(edited.slotsUsed).toEqual(slots(1,3,1));
    await tap(bank.getByRole("button",{name:"Закрыть",exact:true}));
    await expect(bank).toHaveCount(0);
    await expect(btn("Обычная II 0/3")).toHaveAttribute("aria-pressed","true");
    await expect(btn("Обычная III 1/2")).toHaveAttribute("aria-pressed","false");
    await expect(primary(page)).toBeDisabled();await expect(dialog(page)).toContainText("Нет доступной ячейки выбранного источника");
    const closed=await snap("blocked","При открытой карточке израсходована последняя II через редактор ячеек. III доступна и не выбрана.");
    expect(closed.history).toHaveLength(0);expect(closed.slotsUsed).toEqual(slots(1,3,1));expect(closed.turn?.action).toBeFalsy();
    await close();await reload();const fresh=await snap("reopen");expect(fresh.slotsUsed).toEqual(slots(1,3,1));
    expect(fresh.history).toHaveLength(0);expect(fresh.concentration).toBe("web");
  });
  await check("guidance",["sorcerer-15"],sorc("draconic",5,{choices:{...nara.choices,"optional:sorcerer":["magical-guidance"]}}),async({page,loc,tap,tab,snap,reload,faces,close})=>{
    await tab("Лист");await faces([[20,4],[20,13]]);await tap(loc(".main-skill-group .main-check").first());
    const first=await snap("check");expect(first.history[0].face).toBe(4);
    const guidance=loc('.roll button:has([data-art="feature:magical-guidance"])');
    await tap(guidance);await tap("Провал · перебросить к20");const result=await snap("reroll");
    expect(result.history[0].face).toBe(13);expect(result.history[0].total).toBe(first.history[0].total+9);
    expect(result.history).toHaveLength(1);expect(result.used[sorcery]).toBe(1);await expect(guidance).toHaveCount(0);
    await close();await tap(save(page));await expect(guidance).toHaveCount(0);await snap("save");await reload();
    const r=await snap("reopen");expect(r.used[sorcery]).toBe(1);expect(r.history).toHaveLength(2);
  });
  for(const psionic of [true,false]) {
    const subclass=psionic?"aberrant-mind":"clockwork-soul";
    const heading=psionic?"Псионические заклинания":"Заводная магия";
    const key=psionic?"aberrant-mind-psionic-spells#7":"clockwork-soul-clockwork-magic#6";
    const next=psionic?"Предсказание":"Превращение";
    const id=psionic?"divination":"polymorph";
    await check("gift-"+subclass,[psionic?"sorcerer-13":"sorcerer-14"],learn(sorc(subclass,6),"sorcerer","sleep"),async({page,tap,btn,row,loc,snap,reload,close})=>{
      const modal=dialog(page);
      await tap("Меню");await tap(modal.getByRole("button",{name:/Повысить уровень/}));
      for(let i=0;i<3&&!await page.getByLabel("Поиск заклинаний").count();i++)await tap("Далее");
      await page.getByLabel("Поиск заклинаний").fill("Усыхание");
      await tap("Выбрать: Усыхание");
      await tap(loc("summary").filter({hasText:heading}));
      const select=modal.getByLabel("Заменить дар происхождения");
      await select.selectOption(key);
      const offer=btn("Выбрать дар · "+next);
      await expect(btn("Выбрать дар · Огненный шар")).toHaveCount(0);
      await expect(btn("Выбрать дар · Щит")).toHaveCount(0);
      await expect(btn("Выбрать дар · "+(psionic?"Превращение":"Предсказание"))).toHaveCount(0);
      await offer.scrollIntoViewIfNeeded();await snap("eligible");await tap(offer);
      await expect(select).toHaveCount(0);await tap("Отменить замену дара");
      await select.selectOption(key);await tap(offer);await snap("chosen");
      await tap("К итогам");await expect(modal).toContainText("Сверх лимита известных");await snap("review");await tap("Повысить уровень");await reload();
      const r=await snap("known");expect(r.classes[0].level).toBe(7);expect(r.choices[key]).toEqual([id]);
      expect(r.spells.filter(s=>s.classId==="sorcerer")).toHaveLength(13);
      await expect(row(psionic?"summon-aberration":"summon-construct")).toHaveCount(0);
      await tap(row(id));
      if(psionic){
        await tap(modal.getByRole("button",{name:/^Псионическое чародейство/}).first());
        await expect(modal).toContainText("25 зм");await expect(primary(page)).toBeDisabled();await snap("offering");
        await tap(modal.getByRole("checkbox",{name:/Подтверждаю/}));
      }
      await snap("cost");await tap(primary(page));await reload();
      const end=await snap("reopen");expect(end.used[sorcery]??0).toBe(psionic?4:0);
      expect(end.slotsUsed[3]).toBe(psionic?0:1);
      if(!psionic)expect(end.concentration).toBe(id);
      expect(end.turn.action).toBe(next);
      const giftRow=loc('[data-kind="spell"] > .game-row-main:has([data-art="spell:'+id+'"])');
      const original=row(psionic?"summon-aberration":"summon-construct");
      await expect(giftRow).toHaveCount(1);await expect(original).toHaveCount(0);
      if (!psionic) await expect(loc('[data-kind="effect"] .effect-read:has([data-art="spell:polymorph"])')).toHaveCount(1);
      await tap("Меню");await tap(modal.getByRole("button",{name:/Повысить уровень/}));
      for(let i=0;i<4&&!await page.getByLabel("Поиск заклинаний").count();i++){
        const cha=modal.locator(".chip").filter({hasText:/^ХАР/});
        if(await cha.count()){await tap(cha);await tap(cha);}
        await tap("Далее");
      }
      await page.getByLabel("Поиск заклинаний").fill("Град");await tap("Выбрать: Град");await tap("К итогам");
      await expect(modal).not.toContainText(psionic?"Призыв духа аберрации":"Призыв духа конструкта");
      await snap("later-review");await tap("Повысить уровень");await reload();
      const later=await snap("later");expect(later.classes[0].level).toBe(8);expect(later.choices[key]).toEqual([id]);
      await expect(giftRow).toHaveCount(1);await expect(original).toHaveCount(0);
      await tap("IV");await snap("later-gift");await expect(giftRow).toHaveCount(1);await expect(original).toHaveCount(0);
    });
  }
  await check("storm-damage",["magic-07"],wizard("evocation",7,{spells:spellsOf("ice-storm")}),async({page,row,tap,snap,reload,faces})=>{
    const storm=row("ice-storm");await expect(storm).toContainText("2к8");await expect(storm).toContainText("4к6");
    await snap("combat");await tap(storm);await expect(primary(page)).toContainText("2к8 + 4к6");await snap("area");
    await faces([[8,5],[8,4],[6,6],[6,3],[6,2],[6,1]]);await tap(primary(page));const result=await snap("damage");
    expect(result.history[0].total).toBe(21);expect(result.history[0].verdict).toContain("10");
    expect(result.history[0].groups.map(g=>[g.type,g.total])).toEqual([["bludgeoning",9],["cold",12]]);
    await reload();const end=await snap("reopen");expect(end.history).toHaveLength(1);expect(end.slotsUsed[3]).toBe(1);
  },smallest);
  await check("hex-ability",["magic-17"],leveled(warlock,5),async({page,loc,row,tap,btn,snap,reload,close})=>{
    await tap(row("hex"));const group=dialog(page).getByRole("group",{name:"Характеристика Сглаза"});
    await expect(group.getByRole("button")).toHaveCount(6);await expect(group.getByRole("button",{name:"СИЛ"})).toHaveAttribute("aria-pressed","true");
    await tap(group.getByRole("button",{name:"ХАР"}));await close();
    const cancel=await snap("cancel");expect(cancel.concentration).toBeFalsy();expect(cancel.pactUsed||0).toBe(0);
    await tap(row("hex"));await page.getByPlaceholder("Имя или метка").fill("Огр");await tap(group.getByRole("button",{name:"МДР"}));await snap("choice");
    await tap("Наложить «Сглаз»");await reload();
    const effect=loc(".effect-read").filter({hasText:"Сглаз"});await expect(effect).toContainText("Огр · МДР");
    const r=await snap("active");expect(r.vitals.effects.find(e=>e.id==="hex")).toMatchObject({hexAbility:"wis",targetName:"Огр"});
    await nextTurn(tap);await tap(effect);await expect(dialog(page)).toContainText("Помеха к проверкам МДР");await snap("read");
    await tap(dialog(page).locator("summary").filter({hasText:"Перенести отметку"}));await tap(dialog(page).getByRole("checkbox"));
    await page.getByLabel("Новая цель").fill("Тролль");await tap("Перенести без ячейки");await close();await reload();
    await expect(effect).toContainText("Тролль · МДР");
    const moved=await snap("moved");expect(moved.pactUsed).toBe(1);
    expect(moved.vitals.effects.find(e=>e.id==="hex")).toMatchObject({hexAbility:"wis",targetName:"Тролль"});
  });
  await check("power-surge",["wizard-23"],wizard("war-magic",6),async({page,row,tap,loc,snap,faces,close,reload})=>{
    const id="war-magic-power-surge";
    await tap(row("fire-bolt"));await faces([[20,14],[10,3],[10,6]]);await tap(primary(page));await tap(loc(".roll .hit"));
    const initial=await snap("before");expect(initial.history[0].total).toBe(9);
    await tap("Всплеск мощи");
    await expect(page.getByRole("button",{name:"Всплеск мощи",exact:true})).toHaveCount(0);
    const paid=await snap("after");expect(paid.history[0].total).toBe(12);
    expect(paid.history[0].groups.map(({type,total})=>[type,total])).toEqual([["fire",9],["force",3]]);
    expect(paid.turn.once[id]).toBe(1);await close();await reload();
    const end=await snap("reopen");expect(end.history[0].groups).toEqual(paid.history[0].groups);expect(end.used[id]).toBe(paid.used[id]);
  });
} finally {
  await browser.close();
  if (results.some(r => r.status !== "passed")) process.exitCode = 1;
}
