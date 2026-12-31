// From the repository root: node tools/mobile/gameplay.mjs opening dagger
// One isolated phone for every scenario. Only the RNG is controlled: all
// actions, storage, calculations and dialogs are the application's own.
import { phoneFrame } from "./frame.mjs";
import { phone, smallest, referencePhone } from "./viewports.mjs";
import { browserBuild, buildVersion } from "./gameplay-build.mjs";
import { packedName } from "@garizs/dnd-ui/drawings";
import artIndex from "@garizs/dnd-ui/registry/art-index.json" with { type: "json" };
import artLock from "@garizs/dnd-ui/registry/bg3-lock.json" with { type: "json" };
import { chromium, expect } from "@playwright/test";
import { mkdir, writeFile, rm } from "node:fs/promises";
import { resolve } from "node:path";
import { seedCharacter, expectNoOverflow, expectNoGarbage } from "../../e2e/helpers.ts";
import { leo, mira, bard, thea, warlock } from "./profiles.mjs";
import { barbarianChecks } from "./gameplay-barbarian.mjs";
import { fighterChecks } from "./gameplay-fighter.mjs";
import { pathChecks } from "./gameplay-paths.mjs";
import { ranger, mark, preferred } from "./equipment-cases.mjs";
import { diceMode, enterDice } from "./own-dice.mjs";

// Optional isolated Vite process for long recordings during concurrent edits.
// Keep the app's own configuration, disabling the development page refresh only.
const server = process.env.MOBILE_ISOLATED ? await (await import("vite")).createServer({
  server: { host:"127.0.0.1",port:0,hmr:false },cacheDir:"../gameplay-cache",
}) : null;
if(server)await server.listen();
const baseURL = server?.resolvedUrls.local[0] || process.env.MOBILE_URL || "http://127.0.0.1:5374";
const out = resolve("test-results/mobile/gameplay");
const selection = process.argv.slice(2);
const combatant = (classId,subclassId,weapon="rapier") => ({
  ...bard,id:"gameplay-" + classId,name:"Рада",base:{str:15,dex:15,con:13,int:9,wis:9,cha:15},
  inventory:[{...thea.inventory[0],baseId:weapon,uid:"blade"}],spells:[],used:{},
  classes:[{classId,subclassId,level:5,hpRolls:[]}],
});
const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH || undefined});
const errors = [];
await mkdir(out, {recursive:true});
let failures = 0;

async function run(name, ids, initial, procedure, width = referencePhone.width, height = phone(width).height, motion = "reduce") {
  if (selection.length && !selection.includes(name) && !selection.some(x=>x.endsWith("*")&&name.startsWith(x.slice(0,-1)))) return;
  expect({width,height}).toEqual(phone(width));
  const path = resolve(out, name);
  await mkdir(path, {recursive:true});
  const context = await browser.newContext({ baseURL, viewport: phone(width), screen: phone(width), hasTouch: true, isMobile: true,
    locale: "ru-RU", reducedMotion: motion, ...(process.env.RECORD_VIDEO ? { recordVideo: { dir:path, size:{width,height} } } : {}) });
  const page = await context.newPage();
  const log = { name, ids, baseURL, startedAt:new Date().toISOString(), hero: initial.name, class: initial.classes, ...buildVersion, browser: browser.version(), width, height, motion, observations: [], taps: [], errors: [] };
  page.setDefaultTimeout(10000);
  page.setDefaultNavigationTimeout(60000);
  page.on("pageerror", e => log.errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") log.errors.push(m.text()); });
  const loc = selector => page.locator(selector);
  const btn = name => page.getByRole("button",{name,exact: typeof name === "string"});
  const tap = async (target, note) => {
    const button = typeof target === "string" ? loc(target) : target;
    log.taps.push(note || await button.innerText());
    await button.tap();
  };
  const hold = async (target, cancel=false) => {
    await target.scrollIntoViewIfNeeded();
    const box = await target.boundingBox();
    const x = box.x + box.width/2, y = box.y + box.height/2;
    const cdp = await context.newCDPSession(page);
    const touch = (type,y) => cdp.send("Input.dispatchTouchEvent", {type,touchPoints:type==="touchEnd"?[]:[{x,y}]});
    await touch("touchStart",y);
    if (cancel) {
      await touch("touchMove", y-43);
      await page.waitForTimeout(50);
      await touch("touchMove", y-88);
    }
    await page.waitForTimeout(550);
    await touch("touchEnd",y);
    await cdp.detach();
  };
  const state = () => page.evaluate(() => {
    const { state } = JSON.parse(localStorage.getItem("dnd-sheet-v1"));
    const ch = state.chars[state.currentId];
    return { id:ch.id, turn:ch.turn, used:ch.used, inspiration:ch.inspiration, nextRoll:ch.resourceEffects?.pending, spending:ch.resourceHistory, hp:ch.hp, pendingAttack:ch.pendingAttack, toggles:ch.toggles,
      warrior:ch.profiles?.warrior, ranger:ch.profiles?.ranger, ally:ch.resourceEffects?.ally,
      exhaustion:ch.exhaustion, death:ch.deathSaves, inventory:ch.inventory,
      classes:ch.classes, asi:ch.asi, choices:ch.choices,
      slotsUsed:ch.slotsUsed, pactUsed:ch.pactUsed, createdSlots:ch.resourceEffects?.createdSlots, concentration:ch.concentration,
      effects:ch.vitals, history:state.history, conditions:ch.conditions };
  });
  const snap = async (tag, note = "") => {
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.allSettled([...document.images].filter(img=>img.getBoundingClientRect().y<innerHeight).map(img=>img.decode()));
    });
    await phoneFrame(page,{path:resolve(path,tag+".png")});
    const now = await state();
    // Record actual, visible mechanics alongside the resulting save. Hidden
    // grouped actions and the sheet behind an open dialog do not count.
    const mechanics=await page.evaluate(()=>{
      const root=[...document.querySelectorAll("dialog[open]")].at(-1)??document.querySelector(".personal-combat")??document.body;
      const visible=e=>e.getClientRects().length>0;
      const take=(selector,key)=>[...new Set([...root.querySelectorAll(selector)].filter(visible).map(e=>e.dataset[key]))];
      const targets=[...root.querySelectorAll("button[data-mechanic=apply],button.game-row-info,button.game-row-main,.play-budget button,[data-mechanic=choice-tile] button,.smite-choices button")].filter(visible);
      const dimensions=targets.map(b=>b.getBoundingClientRect());
      return {
        viewport:[innerWidth,innerHeight],fontSize:getComputedStyle(document.documentElement).fontSize,
        scale:window.visualViewport?.scale ?? 1,
        card:root.dataset.mode && [root.dataset.kind,root.dataset.mode],
        components:take("[data-mechanic]","mechanic"),
        rows:take("[data-mechanic=row]","kind"),
        facts:take("[data-fact]","fact"),
        prices:take("[data-price]","price"),
        payments:take(".slot-price[data-source]","source"),
        effects:take("[data-effect]","effect"),
        types:take("[data-damage-type]","damageType"),
        statuses:["[data-muted]","[aria-pressed=true]","[data-conditional=true]","[data-spent=true]","[data-mechanic=apply]:enabled","[data-mechanic=apply]:disabled"]
          .filter(s=>[...root.querySelectorAll(s)].some(visible)),
        missingArt:take("[data-art-error]","art"),
        targets:targets.length,
        minSize:targets.length ? Math.min(...dimensions.map(b=>Math.min(b.width,b.height))) : undefined,
        nested:root.querySelectorAll("button button").length,
      };
    });
    log.observations.push({tag,note,state:now,mechanics,file:tag+".png",taps:log.taps.length});
    expect(mechanics.viewport[1],tag+" phone height").toBe(phone(mechanics.viewport[0]).height);
    expect(mechanics.scale,tag+" zoom").toBe(1);
    if(mechanics)expect(mechanics.nested,tag+" nested buttons").toBe(0);
    if(mechanics?.targets)expect(mechanics.minSize,tag+" touch target").toBeGreaterThanOrEqual(43.99);
    expect(mechanics.missingArt,tag+" BG3").toEqual([]);
    await expectNoOverflow(page,tag);
    await expectNoGarbage(page,tag);
    return now;
  };
  const face = async (...values) => page.evaluate(values => {
    const previous = crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues = a => {
      if (a instanceof Uint32Array && a.length === 1) {
        a[0] = Math.floor((values.shift() ?? .51) * 2 ** 32);
        return a;
      }
      return previous(a);
    };
  },values);
  const enter = async () => {
    await tap(loc(".bottomnav").getByRole("button", {name:"Бой", exact:true}));
    await loc(".personal-combat").waitFor();
    await page.evaluate(() => document.fonts.ready);
    await face(.51);
  };
  const reload = async () => { await page.reload(); await enter(); };
  const close = () => tap(loc("dialog[open] button[aria-label='Закрыть']").last(), "Закрыть");
  const resume = async () => {
    const before = await snap("selection");
    await close();
    await reload();
    await tap(btn(/^Продолжить атаку/));
    const after = await snap("returned");
    expect(after.history).toEqual(before.history);
    expect(after.turn).toEqual(before.turn);
    expect(after.pendingAttack.last.id).toBe(before.pendingAttack.last.id);
    expect(after.used).toEqual(before.used);
    expect(after.inventory).toEqual(before.inventory);
    return after;
  };
  const dagger = loc('[data-attack="psy"] .game-row-main');
  try {
    await seedCharacter(page, initial);
    await enter();
    Object.assign(log,await browserBuild(page));
    await procedure({ page, loc, btn, tap, hold, state, snap, face, reload, close, resume, dagger, log });
    expect(log.errors).toEqual([]);
    await rm(resolve(path, "failure.png"), {force:true});
    log.status = "passed";
    console.log(name, ids.join(", "), "OK", log.observations.map(o => o.tag).join(" "));
  } catch (e) {
    failures++;
    log.status = "failed";
    log.error = String(e.stack || e);
    await page.screenshot({path: resolve(path, "failure.png")}).catch(()=>{});
    errors.push({name, reason:log.error, errors:log.errors});
    console.error(name,"FAILED",log.error.slice(0,1200),log.errors.slice(0,3));
  } finally {
    await context.close();
    if(page.video()){
      if(log.status==="passed") {
        await page.video().saveAs(resolve(path,"phone.webm"));
        log.video="phone.webm";
      }
      await page.video().delete();
    }
    await writeFile(resolve(path, "observations.json"), JSON.stringify(log,null,2));
  }
}

try {
  await run("opening",["combat-01","REF-02"],leo,async ({loc,tap,snap,reload})=>{
    await expect(loc(".vital-ac")).toContainText("КД 17");
    const controls = loc("#combat-bonus [data-act]");
    await expect(controls).toHaveCount(4);
    const weapon=loc('[data-attack="psy"] [data-mechanic="row"][data-kind="weapon"]');
    await expect(weapon.locator('[data-fact="attack"] b')).toHaveText("+6");
    await expect(weapon.locator('[data-effect="damage"][data-damage-type="piercing"]')).toHaveAttribute("data-formula","1к6 + 3");
    await expect(weapon.locator('[data-effect="damage"][data-damage-type="psychic"]')).toHaveAttribute("data-formula","3к6");
    await expect(weapon.locator("button.game-row-main")).toHaveAccessibleName(/1к6 \+ 3 колющий.*3к6 психическая энергия.*5\s*фт/);
    await expect(weapon.locator('[data-fact="range"]')).toContainText(/5\s*фт/);
    await expect(loc(".play-budget [data-economy]")).toHaveCount(3);
    const initial = await snap("opening","Две атаки, четыре бонусных действия и нижняя навигация");
    expect(initial.used.ki).toBe(2);
    const bottom = await loc(".bottomnav").boundingBox();
    const last = await controls.last().boundingBox();
    expect(last.y+last.height).toBeLessThanOrEqual(bottom.y);
    const before = await loc(".vital-panel").boundingBox();
    await tap(".vital-hp");
    await snap("expanded");
    expect((await loc(".vital-panel").boundingBox()).height).toBeGreaterThan(before.height);
    await tap(".vital-hp");
    expect((await loc(".vital-panel").boundingBox()).height).toBe(before.height);
    await reload();
    expect((await snap("returned")).used.ki).toBe(2);
  });
  await run("narrow",["combat-01"],leo,async ({loc,tap,snap})=>{
    await snap("start");
    await tap(".play-mark[data-kind=reaction]");
    await expect(loc("#combat-reactions")).toBeInViewport();
    await tap('[data-act="base:opportunity-attack"] .game-row-main');
    await snap("last-reaction","Провоцированная атака на экране "+smallest.width+" px");
  },smallest.width);
  await run("mage",["combat-08"],mira,async({loc,snap})=>{
    await snap("start");
    await expect(loc(".vital-ac")).toContainText("КД 13");
    await expect(loc(".personal-combat .effect-stop")).toHaveCount(1);
  });
  await run("turn",["combat-16"],{...leo,turn:{action:"Атака",attacks:1,bonus:"Терпеливая оборона"}},async ({loc,tap,snap,reload,btn})=>{
    const current = await snap("before");
    await tap(".play-next");
    const outside = await snap("outside");
    expect(outside.turn.outsideTurn).toBe(true);
    expect(outside.turn.attacks).toBeUndefined();
    await tap(".vital-hp");
    await loc(".vital-entry input").fill("3");
    await tap(loc(".vital-entry .danger"));
    await tap(".vital-hp");
    await tap(btn("Отменить переход"));
    const undo = await snap("restored","Атака возвращена, правка хитов сохранена");
    expect(undo.hp.current).toBe(24);
    expect(undo.turn).toEqual(current.turn);
    await tap(".play-mark[data-kind=bonus]");
    await tap(btn("Освободить"));
    await reload();
    const released = await snap("released");
    expect(released.hp.current).toBe(24);
    expect(released.turn.bonus).toBeFalsy();
    expect(released.turn.attacks).toBe(1);
    expect(released.used.ki).toBe(2);
  });
  await run("initiative",["combat-02"],{...leo,exhaustion:1},async ({loc,tap,hold,snap,close,face,state})=>{
    const source = loc(".vital-initiative");
    await hold(source);
    const read = await snap("info");
    expect(read.history).toHaveLength(0);
    await close();
    await face(.99,.38);
    await tap(source);
    const first = await snap("disadvantage");
    expect(first.history[0].total).toBe(11);
    expect(first.history[0].crit).toBeFalsy();
    expect(first.turn?.action).toBeFalsy();
    await close();
    await tap(".mode-btn");
    await tap(loc(".mode-selection button").nth(1));
    await tap(source);
    const second = await snap("cancelled");
    expect(second.history[0].faces.length).toBe(1);
    expect((await state()).turn?.action).toBeFalsy();
  });
  await run("hex-blade",["combat-09"],{...warlock, concentration:"hex",
    vitals:{effects:[{id:"hex",slot:2,target:"other",targetName:"Огр",concentration:true}]}},async ({tap,loc,resume,snap,face})=>{
    await face(.51);
    await tap(loc("[data-attack] .game-row-main").filter({hasText:"Рапира"}));
    const row=loc(".roll-rider .game-row-main").filter({hasText:"Сглаз · Огр"});
    await expect(row.locator('[data-art="spell:hex"] img')).toBeVisible();
    await tap(row);await resume();
    await expect(row.locator('[data-art="spell:hex"] img')).toBeVisible();
    await expect(row).toHaveAttribute("aria-pressed","true");
    await tap(".roll .hit");
    const after=await snap("hit");
    expect(after.history[0].note).toContain("Сглаз · Огр");
    expect(after.history).toHaveLength(2);
    expect(after.turn.attacks).toBe(1);
  });
  await run("contest",["combat-14"],leo,async ({tap,btn,snap,reload})=>{
    await tap('[data-act="base:grapple"] button');
    await snap("grapple");
    await tap(btn(/Атлетика · к20/));
    const r = await snap("athletics");
    expect(r.turn.attacks).toBe(1);
    expect(r.history[0].note).toContain("Акробатику");
    await reload();
    await tap('[data-attack="psy"] .game-row-main');
    const second = await snap("second");
    expect(second.turn.attacks).toBe(2);
    expect(second.history).toHaveLength(2);
  });
  await run("dagger",["REF-03","REF-04","combat-03","combat-04","DMG-01","DMG-02"],leo,
    async ({page,tap,hold,loc,face,snap,state,close,btn,dagger,reload})=>{
      await hold(dagger, true);
      await expect(loc("dialog[open]")).toHaveCount(0);
      await page.evaluate(()=>scrollTo(0,0));
      await page.waitForTimeout(200);
      await hold(dagger);
      await expect(loc("dialog[open]")).toHaveCount(1);
      const description = await snap("weapon","Удержание и прокрутка без броска");
      expect(description.history).toHaveLength(0);
      await expect(loc("dialog[open]")).toContainText(/7\s*[–—-]\s*27/);
      await close();
      await face(.51);
      await tap(dagger);
      const stun = loc(".roll-rider .game-row-main").filter({hasText:"Ошеломляющий удар"});
      await expect(loc(".roll .total")).toHaveText("17");
      await tap(stun);
      await snap("rider");
      await hold(stun);
      await expect(loc("dialog[open]")).toHaveCount(2);
      await snap("hold","Правило поверх к20");
      await page.goBack();
      await expect(loc("dialog[open]")).toHaveCount(1);
      await expect(stun).toHaveAttribute("aria-pressed","true");
      await expect(stun).toBeFocused();
      await close();
      const saved = await snap("paused");
      expect(saved.used.ki).toBe(2);
      expect(saved.turn.attacks).toBe(1);
      expect(saved.pendingAttack.last.total).toBe(17);
      await reload();
      await face(.51);
      await tap(btn("Продолжить атаку · 17"));
      await expect(stun).toHaveAttribute("aria-pressed","true");
      await expect(loc(".roll .total")).toHaveText("17");
      await tap(".roll-rider .game-row-info");
      await expect(loc("dialog[open]")).toHaveCount(2);
      await close();
      const restored = await snap("restored");
      expect(restored.history).toHaveLength(1);
      await loc(".roll .hit").dblclick({delay:20});
      await expect(loc(".roll .total")).toHaveText("19");
      const paid = await snap("damage","Подтверждено один раз, 7 колющего + 12 психического");
      expect(paid.history).toHaveLength(2);
      expect(paid.used.ki).toBe(3);
      expect(paid.turn.attacks).toBe(1);
      expect(paid.history[0].groups.map(g=>g.total)).toEqual([7,12]);
      expect(paid.history[0].note).toMatch(/ТЕЛ.*14/);
      expect(paid.hp.current).toBe(27);
      await close();
      await reload();
      expect((await state()).history[0].total).toBe(19);
      await tap(btn("Кубы"));
      const record=loc(".dice-history .li").first();
      await expect(record.locator(".val")).toHaveText("19");
      await expect(record.locator(".history-type > b")).toHaveText(["7","12"]);
      await record.scrollIntoViewIfNeeded();await snap("history");
      await close();
      await tap(".vital-hp");
      await tap(btn(/По типам/));
      const row = id => loc(".vital-type").filter({has:loc('[data-art="damage:'+id+'"]')});
      await row("piercing").locator("input").first().fill("7");
      await row("psychic").locator("input").first().fill("12");
      await row("psychic").getByLabel("Сопротивление").check();
      await snap("resistance","Одно входящее попадание с сопротивлением только психической энергии");
      await tap(btn(/Принять урон · 13/));
      await reload();
      const reduced = await snap("reduced");
      expect(reduced.hp.current).toBe(14);
      expect(reduced.history[0].total).toBe(19);
    });
  await run("miss",["REF-04","combat-04"],leo,async({tap,loc,face,dagger,snap,reload})=>{
    await face(.51);
    await tap(dagger);
    await tap(".roll-rider .game-row-main");
    await tap(".roll .miss");
    await expect(loc("dialog[open]")).toHaveCount(0);
    await reload();
    const after = await snap("missed");
    expect(after.history).toHaveLength(1);
    expect(after.history[0].total).toBe(17);
    expect(after.used.ki).toBe(2);
    expect(after.turn.attacks).toBe(1);
    expect(after.pendingAttack).toBeUndefined();
  });
  await run("stale",["combat-09"],{...leo,used:{ki:4}},async({loc,tap,btn,face,close,dagger,snap,reload})=>{
    await face(.51);
    await tap(dagger);
    await tap(".roll-rider .game-row-main");
    await close();
    await tap('.res-bar[data-resource=ki]');
    await tap(btn("Исправить остаток вручную"));
    await tap(btn("Уменьшить остаток"));
    await tap(btn("Сохранить"));
    await close();
    await tap(btn("Продолжить атаку · 17"));
    await expect(loc(".roll .bad-box")).toContainText("Выбранный приём стал недоступен");
    await expect(loc(".roll-rider .game-row-main")).toHaveAttribute("aria-pressed","false");
    await expect(loc(".roll .total")).toHaveText("17");
    const denied = await snap("denied");
    expect(denied.used.ki).toBe(5);
    expect(denied.history).toHaveLength(1);
    expect(denied.pendingAttack.damage).toBeUndefined();
    expect(denied.turn.attacks).toBe(1);
    await tap(".roll .hit");
    await expect(loc(".roll .total")).toHaveText("19");
    await reload();
    const ordinary = await snap("ordinary");
    expect(ordinary.used.ki).toBe(5);
    expect(ordinary.history).toHaveLength(2);
    expect(ordinary.turn.attacks).toBe(1);
  });
  for (const motion of ["no-preference","reduce"]) {
    await run("critical-"+motion,["combat-05","REF-04"],leo,async({loc,tap,face,dagger,snap,close,reload})=>{
      await tap(".mode-btn");
      await tap(loc(".mode-selection button").nth(2));
      await face(.99,0);
      await tap(dagger);
      await expect(loc(".roll .total")).toHaveText("7");
      await expect(loc(".roll .hit")).toHaveCount(0);
      const one = await snap("fumble");
      expect(one.history[0].fumble).toBe(true);
      await tap(".roll .miss");
      await tap(".mode-btn");
      await tap(loc(".mode-selection button").nth(1));
      await face(.99,0);
      await tap(dagger);
      await expect(loc(".roll .total")).toHaveText("26");
      const twenty = await snap("critical");
      expect(twenty.history[0].crit).toBe(true);
      await tap(".roll .hit");
      await expect(loc(".roll .total")).toHaveText("35");
      const result = await snap("damage");
      expect(result.history[0].groups.map(g=>g.total)).toEqual([11,24]);
      expect(result.history[0].faces).toHaveLength(8);
      expect(result.turn.attacks).toBe(2);
      await close();
      await reload();
      expect((await snap("returned")).history[0].total).toBe(35);
    },referencePhone.width,referencePhone.height,motion);
  }
  await run("bonus",["combat-06","REF-05"],leo,async({loc,tap,hold,close,dagger,snap,reload})=>{
    const series=loc('[data-act="flurry-of-blows"] .game-row-main');
    await hold(series);await close();await snap("before");
    for(const i of [1,2]){await tap(dagger);await tap(".roll .miss");}
    await expect(loc(".play-left")).toContainText("0 из 2");
    await expect(loc('.play-attack [data-fact="reason"]')).toHaveCount(0);
    const last=await loc("#combat-bonus [data-act]").last().boundingBox();
    const bottom=await loc(".bottomnav").boundingBox();
    expect(last.y+last.height).toBeLessThanOrEqual(bottom.y);
    const x=await snap("unlocked","Нижняя граница бонусов "+(last.y+last.height)+", навигации "+bottom.y+" px");
    expect(x.used.ki).toBe(2);
    await expect(dagger).toHaveAccessibleName(/Атаки закончились/);
    await tap(dagger);await expect(loc("dialog[open]")).toContainText("Атаки закончились");await snap("denied");await close();
    await hold(loc('[data-attack="unarmed"] .game-row-main'));
    await expect(loc("dialog[open]")).toContainText("Атаки закончились");await close();
    await tap(series);
    const first=await snap("first");expect(first.history).toHaveLength(3);
    expect(first.used.ki).toBe(3);expect(first.turn.pool.left).toBe(1);
    await expect(loc(".roll-technique")).toHaveCount(3);
    await tap(".roll .miss");await tap(series);await tap(".roll .miss");await reload();
    const end=await snap("done");expect(end.history).toHaveLength(4);expect(end.used.ki).toBe(3);
  });
  await run("flurry",["combat-06","REF-05"],{...leo,used:{ki:4}},async ({loc,tap,hold,btn,close,dagger,snap,reload,face})=>{
    const series = loc('[data-act="flurry-of-blows"] .game-row-main');
    await hold(series);
    expect((await snap("rule")).used.ki).toBe(4);
    await close();
    await face(.51);
    await tap(dagger);
    await tap(".roll .miss");
    await tap(btn("Метнуть кинжал"));
    await tap(dagger);
    await expect(loc(".roll .hit")).toBeVisible();
    await expect(loc(".roll-rider")).toHaveCount(0);
    await snap("thrown");
    await tap(".roll .miss");
    await snap("unlocked");
    await tap(series);
    await expect(loc(".roll-technique")).toHaveCount(3);
    await tap(loc(".roll-technique .rider").first());
    await tap(loc(".roll-technique .rider").nth(1));
    await expect(loc(".roll-technique [aria-pressed=true]")).toHaveCount(1);
    const first = await snap("first","Три техники, выбран только толчок, ци исчерпана");
    expect(first.turn.pool.left).toBe(1);
    expect(first.used.ki).toBe(5);
    expect(first.turn.bonus).toBe("Шквал ударов");
    await tap(".roll .miss");
    await expect(series).toContainText("Второй удар");
    await tap(series);
    await expect(loc(".roll-technique [aria-pressed=true]")).toHaveCount(0);
    await tap(loc(".roll-technique .rider").nth(1));
    await tap(".roll .hit");
    const second = await snap("second");
    expect(second.history[0].note).toContain("СИЛ");
    expect(second.history[0].note).not.toContain("ЛОВ");
    expect(second.turn.pool).toBeFalsy();
    expect(second.used.ki).toBe(5);
    await close();
    await reload();
    await tap(series);
    expect((await snap("spent")).history).toHaveLength(5);
  });
  await run("opportunity",["combat-07"],leo,async({page,loc,tap,face,close,snap,reload,log})=>{
    await tap(".play-next");
    const open = '[data-act="base:opportunity-attack"] button.game-row-main';
    const generic="feature:base:opportunity-attack",blade="item:dagger";
    const checkImage=async(selector,id)=>{
      const image=loc(selector+' > [data-art="'+id+'"] img');
      await expect(image).toBeVisible();
      await expect.poll(()=>image.evaluate(i=>i.complete && i.naturalWidth>0)).toBe(true);
      const src=await image.getAttribute("src"),file=artIndex[id];
      expect(src.split("/").at(-1)).toBe(packedName(file,artLock[file]));
      return {id,file,src};
    };
    // The only equipped melee weapon supplies the reaction thumbnail, its
    // choice and the resulting roll. The choice header also covers unarmed.
    const single=log.opportunityArt={};
    single.weapon=await checkImage('[data-attack="psy"] .game-row-main',blade);
    single.row=await checkImage(open,blade);
    expect(single.row).toEqual(single.weapon);
    await tap(open);
    single.header=await checkImage("dialog[open] .sheet-title",generic);
    single.choice=await checkImage("dialog[open] button.game-row-main",blade);
    expect(single.choice).toEqual(single.weapon);
    await expect(loc('dialog[open] [data-art="feature:unarmed-strike"]')).toBeVisible();
    await loc("dialog[open] select").selectOption("disengage");
    await expect(loc("dialog[open] button.game-row-main")).toHaveCount(0);
    await close();
    expect((await snap("refused")).turn.reaction).toBeFalsy();
    await tap(open);
    await face(.51);
    await tap('dialog[open] button.game-row-main:has([data-art="item:dagger"])');
    single.roll=await checkImage("dialog.roll[open] .sheet-title",blade);
    expect(single.roll).toEqual(single.weapon);
    await tap(".roll .miss");
    const first = await snap("spent");
    expect(first.turn.action).toBeFalsy();
    expect(first.turn.reaction).toBe("Провоцированная атака");
    await tap(open);
    await expect(loc("dialog[open] button.game-row-main")).toHaveCount(0);
    await close();
    await reload();
    expect((await snap("blocked")).history).toHaveLength(1);

    // A second equipped weapon makes the reaction itself generic again.
    const pair={...leo,id:"two-melee",inventory:leo.inventory.map(item=>
      item.uid==="quarterstaff"?{...item,equipped:true}:item)};
    await seedCharacter(page,pair);
    await tap(loc(".bottomnav").getByRole("button",{name:"Бой",exact:true}));
    await tap(".play-next");
    const multi=log.multipleWeaponArt={};
    multi.row=await checkImage(open,generic);
    await tap(open);
    multi.header=await checkImage("dialog[open] .sheet-title",generic);
    expect(multi.row).toEqual(multi.header);
    expect(multi.header).toEqual(single.header);
    multi.dagger=await checkImage("dialog[open] button.game-row-main",blade);
    multi.staff=await checkImage("dialog[open] button.game-row-main","item:quarterstaff");
    expect(multi.dagger).toEqual(single.weapon);
    await close();
  });
  await run("physical",["combat-10"],leo,async({page,loc,btn,tap,close,dagger,snap,reload})=>{
    await tap(".mode-btn");
    await diceMode(page);
    await tap(btn("Готово"));
    await tap(dagger);
    // A d20 has its twenty faces and no more: a wrong face cannot be named at all.
    await expect(loc("dialog[open] [data-face-key]")).toHaveCount(20);
    expect((await snap("face-asked")).turn?.attacks).toBeFalsy();
    await enterDice(page, 11);
    await expect(loc(".roll .total")).toHaveText("17");
    await tap(".roll-rider .game-row-main");
    await tap(".roll .hit");
    await enterDice(page, 28);
    await expect(loc("dialog[open] [data-dice-entry] [role=alert]")).toBeVisible();
    const paid = await snap("damage-refused");
    expect(paid.turn.attacks).toBe(1);
    expect(paid.used.ki).toBe(3);
    await close();
    await tap(btn("Продолжить бросок урона"));
    await enterDice(page, 19);
    const total = await snap("accepted");
    expect(total.history[0].total).toBe(19);
    expect(total.history[0].faces).toBeUndefined();
    // The window of dice asks about every type apart, so the history keeps the share of each.
    expect(total.history[0].parts.map(p => p.label.split(" · ")[0])).toEqual(["колющий", "психическая энергия"]);
    expect(total.history[0].parts.reduce((sum, p) => sum + p.value, 0)).toBe(19);
    expect(total.history[0].dice).toContain("Физический бросок");
    expect(total.used.ki).toBe(3);
    await reload();
    const returned = await snap("returned");
    expect(returned.history).toHaveLength(2);
    expect(returned.turn.attacks).toBe(1);
    expect(returned.used.ki).toBe(3);
  });
  const celestial={...warlock,classes:[{classId:"warlock",subclassId:"celestial",level:5,hpRolls:[]}]};
  await run("manual",["combat-11"],celestial,async({loc,tap,btn,snap,reload,close})=>{
    const id="celestial-healing-light";
    const before=await snap("before");
    await tap('[data-act="'+id+'"] .game-row-main');
    await snap("card");
    await close();
    const read=await snap("unchanged");
    expect(read).toEqual(before);
    await tap(btn("Умения"));
    await tap('.res-bar[data-resource="'+id+'"]');
    await tap(btn("Исправить остаток вручную"));
    await tap(btn("Уменьшить остаток"));
    await snap("draft");
    await tap(btn("Сохранить"));
    await snap("applied");
    await reload();
    const after=await snap("returned");
    expect(after.used).toEqual({...before.used,[id]:1});
    expect(after.history).toEqual(before.history);
    expect(after.turn).toEqual(before.turn);
    expect(after.pactUsed).toEqual(before.pactUsed);
    expect(after.hp).toEqual(before.hp);
  });
  await run("shield",["combat-08"],{...mira,slotsUsed:[3,1,1,0,0,0,0,0,0]},async ({loc,tap,snap,reload,close})=>{
    async function against(expected, tag) {
      await tap(".vital-ac");await tap(".vital-attack summary");
      await loc(".vital-attack input[inputmode=numeric]").fill("17");
      await expect(loc(".vital-attack")).toContainText(expected);
      await snap(tag);await close();
    }
    await snap("start","Обычное попадание против КД 13, итог 17");
    await against("Попадание","hit");
    await tap(".vital-hp");
    await tap(".vital-defenses button");
    await snap("card");
    await tap("dialog[open] .sheet-footer button.primary");
    await expect(loc(".vital-ac")).toHaveText("КД 18");
    const cast = await snap("applied","17 ниже новой КД 18, хиты и концентрация сохранены");
    expect(cast.turn.reaction).toBeTruthy();
    expect(cast.slotsUsed[0]).toBe(4);
    expect(cast.hp.current).toBe(21);
    expect(cast.concentration).toBe("web");
    await against("Промах","miss");
    await tap(".vital-hp");
    await tap(".play-next");
    const outside = await snap("outside");
    expect(outside.turn.reaction).toBeTruthy();
    await expect(loc(".vital-ac")).toHaveText("КД 18");
    await tap(".play-next");
    await reload();
    const resumed = await snap("after");
    expect(resumed.turn?.reaction).toBeFalsy();
    expect(resumed.slotsUsed[0]).toBe(4);
    expect(resumed.concentration).toBe("web");
    await expect(loc(".vital-ac")).toHaveText("КД 13");
  });
  await run("surge",["combat-17"],combatant("fighter","champion","longsword"),async({loc,tap,snap,reload,face})=>{
    await face(.51);
    const sword = '[data-attack="blade"] .game-row-main';
    await tap(sword);
    await tap(".roll .miss");
    const one = await snap("one");
    expect(one.turn.attacks).toBe(1);
    await tap('[data-act="action-surge-1-use"] .game-row-main');
    await tap("dialog[open] .sheet-footer button.primary");
    const surge = await snap("surge");
    expect(surge.turn.attacks).toBe(1);
    expect(surge.turn.extraActions).toBe(1);
    for (const n of [2,3,4]) {
      await tap(sword);
      await tap(".roll .miss");
      const now = await snap("attempt-"+n);
      expect(now.turn.attacks).toBe(n===3?1:2);
      expect(now.turn.bonus).toBeFalsy();
    }
    await reload();
    const final = await snap("spent");
    expect(final.history).toHaveLength(4);
    expect(final.turn.extraActions).toBe(0);
    expect(final.used["action-surge"]).toBe(1);
    await expect(loc(".personal-combat")).toContainText("0 из 2");
  });
  for (const hit of [false,true]) {
    await run("smite-"+(hit?"hit":"miss"),["combat-18"],{...combatant("paladin","devotion","longsword"),
      slotsUsed:[0,1,0,0,0,0,0,0,0]},async({tap,loc,btn,snap,close,reload,face})=>{
      await face(.51);
      await tap('[data-attack="blade"] .game-row-main');
      await tap(loc(".roll-rider .game-row-main").filter({hasText:"Божественная кара"}));
      await tap(btn(/Обычная II ·/));
      await expect(loc('.smite-choices [data-source="ordinary"][data-level="2"]')).toHaveCount(1);
      await expect(loc('.smite-picker [data-damage-type="radiant"]')).toHaveAttribute("data-formula","3к8");
      const smite=loc(".roll-rider .game-row-main").filter({hasText:"Божественная кара"});
      await tap(smite);await tap(smite);
      await expect(btn(/Обычная II ·/)).toHaveAttribute("aria-pressed","true");
      await snap("draft");
      await close();
      await reload();
      await tap(btn("Продолжить атаку · 17"));
      await expect(btn(/Обычная II ·/)).toHaveAttribute("aria-pressed","true");
      const pending = await snap("resumed");
      expect(pending.slotsUsed[1]).toBe(1);
      await tap(hit ? ".roll .hit" : ".roll .miss");
      const result = await snap("result");
      expect(result.slotsUsed[1]).toBe(hit?2:1);
      expect(result.turn.attacks).toBe(1);
      if(hit) {
        expect(result.history[0].groups.find(g=>g.type==="radiant").count).toBe(3);
        await close();
      }
      await reload();
      const after = await snap("after");
      expect(after.slotsUsed[1]).toBe(hit?2:1);
      await tap(btn("Магия"));
      const bank=loc('[data-mode="stock"][data-source="ordinary"][data-level="2"]');
      await expect(bank).toHaveAttribute("aria-label","Ячейки II "+(hit?"0":"1")+"/2");
      await snap("magic");
    });
  }
  // Three pools with the same level and the same amount. No ordering or
  // numeric shortcut can tell these payments apart.
  for (const source of ["ordinary","created","pact","expired"]) {
    const hero=combatant("paladin","devotion","longsword");
    const name={ordinary:"Обычная",created:"Создана",pact:"Договор"};
    await run("smite-"+source,["combat-18"],{...hero,
      classes:[...hero.classes,{classId:"sorcerer",level:3,subclassId:"draconic",hpRolls:[]},
        {classId:"warlock",level:3,subclassId:"fiend",hpRolls:[]}],
      slotsUsed:[0,2,0,0,0,0,0,0,0],pactUsed:1,
      resourceEffects:{createdSlots:[0,1,0,0,0,0,0,0,0]},
    },async({tap,loc,btn,snap,close,reload})=>{
      const pay=source==="expired"?"ordinary":source;
      const choice=k=>btn(name[k]+" II · 1");
      const bank=k=>loc('[data-mode="stock"][data-source="'+k+'"][data-level="2"]');
      const balances=s=>[s.slotsUsed[1],s.createdSlots?.[1]??0,s.pactUsed];
      await tap('[data-attack="blade"] .game-row-main');
      await tap(loc(".roll-rider .game-row-main").filter({hasText:"Божественная кара"}));
      for(const k of Object.keys(name)){
        await expect(choice(k).locator('[data-source="'+k+'"][data-level="2"]')).toHaveCount(1);
      }
      await tap(choice(pay));const draft=await snap("draft");
      expect(balances(draft)).toEqual([2,1,1]);await close();
      if(source==="expired"){
        await tap(btn("Магия"));await tap(bank("ordinary"));await tap(btn("Потратить · II"));await close();
      }
      await reload();await tap(btn(/^Продолжить атаку/));
      const pending=await snap("resumed");
      expect(pending.turn).toEqual(draft.turn);expect(pending.history).toEqual(draft.history);
      expect(pending.pendingAttack.smite.level).toBe(2);
      expect(pending.pendingAttack.smite.source).toBe(pay==="pact"?"pact":"spell");
      expect(!!pending.pendingAttack.smite.created).toBe(pay==="created");
      if(source==="expired") {
        await expect(choice("ordinary")).toHaveCount(0);
        await expect(loc('.smite-choices button[aria-pressed="true"]')).toHaveCount(0);
        await tap(".roll .hit");
        const denied=await snap("denied");expect(balances(denied)).toEqual([3,1,1]);
        expect(denied.turn).toEqual(draft.turn);expect(denied.history).toEqual(draft.history);
        await tap(choice("created"));
      } else await expect(choice(pay)).toHaveAttribute("aria-pressed","true");
      await tap(".roll .hit");
      const paid=await snap("damage");
      const expected={ordinary:[3,1,1],created:[2,0,1],pact:[2,1,2],expired:[3,0,1]}[source];
      expect(balances(paid)).toEqual(expected);expect(paid.turn.attacks).toBe(1);
      expect(paid.history[0].groups.find(g=>g.type==="radiant").count).toBe(3);
      expect(paid.history[0].note).toContain(name[source==="expired"?"created":source]+" II");
      await close();await reload();await tap(btn("Магия"));
      await expect(bank("ordinary")).toHaveAttribute("aria-label","Ячейки II "+(3-expected[0])+"/3");
      await expect(bank("created")).toHaveCount(expected[1]);
      await expect(bank("pact")).toContainText((2-expected[2])+"/2");
      const saved=await snap("magic");expect(balances(saved)).toEqual(expected);
      expect(saved.history).toEqual(paid.history);expect(saved.pendingAttack).toBeUndefined();
    });
  }
  for(const full of [true,false]){
    const hero=combatant("paladin","devotion","rapier");
    const blade="pact:my-rapier";
    await run("smite-pair-"+(full?"full":"last"),["combat-18"],{...hero,
      classes:[...hero.classes,{classId:"sorcerer",level:5,subclassId:"draconic",hpRolls:[]},
        {classId:"warlock",level:5,subclassId:"fiend",hpRolls:[]}],
      choices:{"pact-boon":["pact-of-the-blade"],"eldritch-invocations":["eldritch-invocation-agonizing-blast",
        "eldritch-invocation-thirsting-blade","eldritch-smite"]},
      inventory:[{...hero.inventory[0],uid:blade}],profiles:{powers:{blade}},
      slotsUsed:[0,0,2,0,0,0,0,0,0],pactUsed:full?0:1,
      resourceEffects:{createdSlots:[0,0,1,0,0,0,0,0,0]},
    },async({tap,loc,btn,snap,resume,reload,close})=>{
      const balances=s=>[s.slotsUsed[2],s.createdSlots?.[2]??0,s.pactUsed];
      await tap('[data-attack="'+blade+'"] .game-row-main');
      await tap(loc(".roll-rider .game-row-main").filter({hasText:"Божественная кара"}));
      await tap(btn("Договор III · "+(full?2:1)));
      await tap(loc(".roll-rider .game-row-main").filter({hasText:"Мистическая кара"}));
      const before=await resume();expect(balances(before)).toEqual([2,1,full?0:1]);
      await tap(".roll .hit");
      if(!full){
        const denied=await snap("denied");
        expect(balances(denied)).toEqual([2,1,1]);expect(denied.history).toEqual(before.history);
        expect(denied.turn).toEqual(before.turn);expect(denied.pendingAttack).toEqual(before.pendingAttack);
        await tap(btn("Создана III · 1"));await tap(".roll .hit");
      }
      const after=await snap("damage");
      expect(balances(after)).toEqual([2,full?1:0,2]);
      expect(after.history).toHaveLength(2);expect(after.turn.attacks).toBe(1);
      expect(after.history[0].groups.find(g=>g.type==="radiant").count).toBe(4);
      expect(after.history[0].groups.find(g=>g.type==="force").count).toBe(4);
      await close();await reload();await tap(btn("Магия"));
      const saved=await snap("magic");
      expect(balances(saved)).toEqual(balances(after));expect(saved.history).toEqual(after.history);
    });
  }
  await run("rogue",["combat-19"],combatant("rogue","thief"),async ({loc,tap,btn,snap,reload,face,close,resume})=>{
    await face(.51);
    const sneak = loc(".roll-rider .game-row-main").filter({hasText:"Скрытая атака"});
    await tap('[data-attack="blade"] .game-row-main');
    await tap(sneak);
    await tap(".roll .hit");
    const own = await snap("own");
    expect(own.turn.once["sneak-attack"]).toBe(1);
    await close();
    await tap(".play-next");
    await tap(".mode-btn");
    await tap(btn("С преимуществом"));
    await tap('[data-act="base:opportunity-attack"] .game-row-main');
    await tap(loc("dialog[open] button.game-row-main").first());
    await tap(sneak);
    await loc('dialog[open] input[placeholder="Имя или метка"]').fill("Орк");
    await tap(sneak);await tap(sneak);
    await expect(loc('dialog[open] input[placeholder="Имя или метка"]')).toHaveValue("Орк");
    await resume();
    await expect(loc('dialog[open] input[placeholder="Имя или метка"]')).toHaveValue("Орк");
    await snap("again");
    await tap(".roll .hit");
    const again = await snap("other");
    expect(again.history[0].note).toContain("Орк");
    expect(again.turn.once["sneak-attack"]).toBe(1);
    expect(again.turn.reaction).toBeTruthy();
    expect(again.history[0].faces.filter(f=>f.d===6)).toHaveLength(3);
    await close();
    await reload();
    const used=await snap("after");
    expect(used.history).toHaveLength(4);
    await tap('[data-act="base:opportunity-attack"] .game-row-main');
    await expect(loc("dialog[open] button.game-row-main")).toHaveCount(0);
    const refused=await snap("another","Другая цель выходит из досягаемости на ходу орка");
    expect(refused.turn.once["sneak-attack"]).toBe(1);
    expect(refused.history).toEqual(used.history);
  });
  const thief=combatant("rogue","thief","shortsword");
  await run("offhand",["combat-19"],{...thief,inventory:[...thief.inventory,
    {...thief.inventory[0],uid:"knife",baseId:"dagger"}]},async ({loc,tap,snap,reload,close})=>{
    await tap('[data-attack="blade"] .game-row-main');await tap(".roll .miss");
    await expect(loc('.play-hand [data-damage-type="piercing"]')).toHaveAttribute("data-formula","1к4");
    const first=await snap("choice");
    await tap(".play-hand .game-row-info");
    const card=loc('dialog[open][data-kind="weapon"] [data-formula="1к4"]');
    await expect(card).toHaveCount(1);
    expect((await snap("weapon")).turn).toEqual(first.turn);await close();
    await tap(".play-hand .game-row-main");await tap(".roll button[aria-label='Описание броска']");
    await expect(card).toHaveCount(1);
    const weaponInfo=loc('dialog[open][data-kind="weapon"]');
    const grip=weaponInfo.locator('[data-fact="grip"]');
    await expect(grip).toBeVisible();
    await expect(grip).toHaveText("Вторая рука в этой атаке");
    const lockHand=weaponInfo.getByRole("checkbox",{name:"Закрепить во второй руке",exact:true});
    await expect(lockHand).toBeVisible();
    await expect(lockHand).not.toBeChecked();
    await expect(weaponInfo.locator('[data-effect="damage"][data-damage-type="piercing"]')).toHaveAttribute("data-formula","1к4");
    const details=await snap("roll-info","Кинжал во второй руке для этой атаки. Рука не закреплена. Урон 1к4 без прибавки ЛОВ.");
    expect(details.inventory.find(i=>i.uid==="knife").offHand).toBeFalsy();
    await close();await tap(".roll .hit");
    const paid=await snap("paid");
    expect(paid.history[0]).toMatchObject({attackId:"knife",formula:"1к4",damageType:"piercing",total:3,
      parts:[{label:"1к4",value:3}],faces:[{d:4,v:3}]});
    expect(paid.turn.attacks).toBe(1);expect(paid.turn.bonus).toBeTruthy();
    await reload();expect((await snap("saved")).turn).toEqual(paid.turn);
  });
  await run("rogue-repeat",["combat-19"],{...thief,inventory:[...thief.inventory,
    {...thief.inventory[0],uid:"knife",baseId:"dagger",offHand:true}]},async ({loc,tap,btn,snap,reload,close})=>{
    const sneak=loc(".roll-rider .game-row-main").filter({hasText:"Скрытая атака"});
    await tap('[data-attack="blade"] .game-row-main');await tap(sneak);
    await loc('dialog[open] input[placeholder="Имя или метка"]').fill("Орк");
    await tap(".roll .hit");
    const first=await snap("orc");expect(first.history[0].faces.filter(f=>f.d===6)).toHaveLength(4);
    await close();await reload();
    await tap(".mode-btn");await tap(btn("С преимуществом"));await tap(".play-hand .game-row-main");
    await snap("goblin","Другая цель, гоблин, в тот же ход. На этот удар есть преимущество.");
    await expect(sneak).toContainText(/ход|использован|применено/i);
    await tap(".roll .hit");
    const second=await snap("cost");expect(second.history[0].faces.map(f=>f.d)).toEqual([4]);
    expect(second.turn.once["sneak-attack"]).toBe(1);expect(second.turn.bonus).toBeTruthy();expect(second.turn.reaction).toBeFalsy();
  });
  const rider=(loc,hasText)=>loc(".roll-rider .game-row-main").filter({hasText});
  const paid=async({tap,snap,reload})=>{
    await tap(".roll .hit");
    const result=await snap("damage");
    expect(result.history).toHaveLength(2);
    expect(result.turn.attacks).toBe(1);
    expect(result.pendingAttack).toBeUndefined();
    await reload();
    const after=await snap("paid");
    expect(after.history).toEqual(result.history);
    expect(after.used).toEqual(result.used);
    return after;
  };
  await run("draft-palm",["combat-03"],{...leo,classes:[{...leo.classes[0],level:17}],used:{ki:14}},async ui=>{
    const {tap,loc,page,resume}=ui;
    await tap('[data-attack="unarmed"] .game-row-main');
    await tap(rider(loc,"Дрожащая ладонь"));
    const target=page.getByLabel("Цель Дрожащей ладони");
    await target.fill("Огр");
    await tap(rider(loc,"Дрожащая ладонь"));await tap(rider(loc,"Дрожащая ладонь"));await expect(target).toHaveValue("Огр");
    await resume();await expect(target).toHaveValue("Огр");
    const after=await paid(ui);
    expect(after.effects.features.find(f=>f.id==="quivering-palm").detail).toBe("Огр");
    expect(after.used.ki).toBe(17);
  });
  const swords=combatant("bard","swords");
  await run("draft-flourish",["combat-03"],swords,async ui=>{
    const {tap,loc,page,resume}=ui;
    await tap('[data-attack="blade"] .game-row-main');
    await tap(rider(loc,"Цветение клинков"));
    const style=page.getByLabel(/^Цветение/),face=page.getByLabel(/Грань к8, если/),other=page.getByLabel(/Вторая цель в 5/);
    await style.selectOption("1");await face.fill("4");await other.fill("Гоблин");
    await resume();await expect(style).toHaveValue("1");await expect(face).toHaveValue("4");await expect(other).toHaveValue("Гоблин");
    const after=await paid(ui);
    expect(after.history[0].note).toContain("Гоблин · 4 урона");
    expect(after.used["bardic-inspiration"]).toBe(1);
  });
  const gift={source:"Лира",die:8,expires:600,valor:true};
  await run("draft-valor",["combat-03"],{...leo,resourceEffects:{ally:gift}},async ui=>{
    const {tap,loc,page,resume,dagger}=ui;
    await tap(dagger);await tap(rider(loc,"Боевое вдохновение"));
    const face=page.getByLabel(/Грань к8, если/);
    await face.fill("5");const pending=await resume();
    await expect(face).toHaveValue("5");expect(pending.ally).toMatchObject(gift);
    const after=await paid(ui);
    expect(after.ally).toBeUndefined();
    expect(after.history[0].groups.find(g=>g.label.includes("Боевое вдохновение")).flat).toBe(5);
  });
  const bow='[data-attack="longbow"] .game-row-main';
  await run("draft-foe",["combat-03"],ranger("hunter",5,[preferred],mark()),async ui=>{
    const {tap,loc,page,resume}=ui;
    await tap(bow);await tap(rider(loc,"Предпочтительный противник"));
    const target=page.getByLabel("Цель отметки"),replace=page.getByLabel(/Завершить «Метка/);
    await target.fill("Орк");await replace.check();
    await tap(rider(loc,"Предпочтительный противник"));await tap(rider(loc,"Предпочтительный противник"));
    await expect(target).toHaveValue("Орк");await expect(replace).toBeChecked();
    const before=await resume();expect(before.concentration).toBe("hunters-mark");
    await expect(target).toHaveValue("Орк");await expect(replace).toBeChecked();
    const after=await paid(ui);
    expect(after.concentration).toBe("feature:"+preferred);expect(after.used[preferred]).toBe(1);
    expect(after.inventory.find(i=>i.uid==="arrow").qty).toBe(11);
  });
  await run("draft-fey",["combat-03"],ranger("fey-wanderer"),async ui=>{
    const {tap,loc,page,resume}=ui;
    await tap(bow);await tap(rider(loc,"Ужасающие удары"));
    const first=page.getByLabel(/Первое применение к этой цели/);
    await first.check();await tap(rider(loc,"Ужасающие удары"));await tap(rider(loc,"Ужасающие удары"));
    await expect(first).toBeChecked();await resume();await expect(first).toBeChecked();
    const after=await paid(ui);
    expect(after.history[0].faces.filter(f=>f.d===4)).toHaveLength(1);
  });
  await run("draft-swarm",["combat-03"],ranger("swarmkeeper"),async ui=>{
    const {tap,loc,page,resume}=ui;
    await tap(bow);await tap(rider(loc,"Сдвинуть цель"));
    const save=page.getByLabel(/СИЛ против 14/);
    await save.selectOption("failed");await tap(rider(loc,"Урон роя"));await tap(rider(loc,"Сдвинуть цель"));
    await expect(save).toHaveValue("failed");await resume();await expect(save).toHaveValue("failed");
    const after=await paid(ui);
    expect(after.ranger.moved).toContain("15 фт");
  });
  for (const ch of [bard, thea]) {
    await run(ch===bard?"bard":"multiclass",["REF-14","combat-20"],ch,async({page,loc,btn,tap,snap,reload,face,close})=>{
      const tabs = loc(".bottomnav button");
      await expect(tabs).toHaveCount(7);
      for (let i=0;i<7;i++) {
        await tap(tabs.nth(i));
        await snap("tab-"+i);
      }
      await tap(tabs.nth(1));
      await expect(loc('.res-bar[data-resource="bardic-inspiration"]')).toBeVisible();
      const action = loc("#combat-bonus [data-act='cutting-words'] .game-row-main");
      await expect(action).toBeVisible();
      await tap(btn("Заговоры"));
      await tap(action);
      await snap("trigger");
      await face(.4);
      await page.getByLabel("Итог до вычитания").fill("17");
      await page.getByLabel("Расстояние, фт").fill("30");
      await page.getByLabel("Я вижу цель").check();
      await page.getByLabel("Цель меня слышит").check();
      await tap(btn(/Вычесть к8/));
      await expect(loc(".aa-result")).toContainText("17 − 4 = 13");
      const word = await snap("deducted","17 − 4 = 13, потрачены одна кость барда и реакция");
      expect(word.used["bardic-inspiration"]).toBe(4);
      expect(word.turn.reaction).toBeTruthy();
      await tap(btn("Правило"));
      await close();
      await expect(loc(".aa-result")).toContainText("17 − 4 = 13");
      await close();
      await tap(action);
      await close();
      await tap(btn("Все"));
      const healing = loc("#battle-spells .game-row-main").filter({hasText:"Лечащее слово"});
      await tap(healing);
      if(ch===thea) await tap(btn(/^Договор II 2\/2$/));
      await snap("payment");
      await tap(loc("dialog[open] .sheet-footer .primary"));
      await expect(loc(".roll .total")).toBeVisible();
      await close();
      await tap(".play-next");
      await tap(".play-next");
      await reload();
      const next = await snap("reopened");
      expect(next.used["bardic-inspiration"]).toBe(4);
      expect(next.turn?.reaction).toBeFalsy();
      expect(next.pactUsed).toBe(ch===thea?1:0);
      expect(next.slotsUsed[0]).toBe(ch===thea?0:1);
      await tap(btn("Отдых"));
      await tap(btn("Завершить короткий отдых"));
      await reload();
      const rested = await snap("rested");
      expect(rested.used["bardic-inspiration"]||0).toBe(0);
      expect(rested.pactUsed).toBe(0);
      expect(rested.slotsUsed[0]).toBe(ch===thea?0:1);
    });
  }
  await barbarianChecks(run);
  await fighterChecks(run);
  await pathChecks(run);
} finally {
  await browser.close();
  await server?.close();
}
if (failures) process.exitCode = 1;
