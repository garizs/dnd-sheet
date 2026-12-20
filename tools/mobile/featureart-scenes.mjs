// Run featureart.mjs and npx vite build --outDir test-results/mobile/featureart/build first.
// node tools/mobile/featureart-scenes.mjs [FIG-01 ... FIG-04]
import { expect } from "@playwright/test";
import { preview } from "vite";
import { run, browser } from "./featureart-play.mjs";
import { leo, warlock } from "./profiles.mjs";

const selection = process.argv.slice(2);
const active = id => !selection.length || selection.includes(id);
const battle = '[data-act="';
const afterAttack = { action: "Атака", attacks: 2, once: { "attack:attempt": 2, "attack:monk": 2 } };
const master = "eldritch-invocation-investment-of-the-chain-master";
const familiar = { ...warlock, choices: {
  "pact-boon": ["pact-of-the-chain"],
  "eldritch-invocations": [master, "eldritch-invocation-agonizing-blast"],
} };
async function deflect({ p, state, tap, loc, dialog, hold, close, check, snap }) {
  const primary = "feature:deflect-missiles#0", follow = "feature:deflect-missiles#1";
  await tap("Бой");
  const row = loc(battle + 'deflect-missiles"] .game-row-main');
  await check("before", row, primary);
  await tap(row);
  await dialog.locator("input").first().fill("8");
  await check("damage", dialog, primary);
  await tap("Отразить снаряд");
  await expect(dialog.locator(".aa-result strong")).toHaveText("0");
  await dialog.getByRole("checkbox").check();
  const result = await dialog.innerText();
  const after = await state();
  expect(after.used.ki).toBe(2);
  expect(after.turn.reaction).toBe("Отражение снарядов");
  await check("caught", dialog, follow);
  await hold(dialog.locator(".game-row-main"));
  await expect(dialog).toContainText("Бросок пойманного снаряда");
  await expect(dialog).not.toContainText("реакция уже потрачена");
  await check("help", dialog, follow);
  await close();
  expect(await dialog.innerText()).toBe(result);
  expect(await state()).toEqual(after);
  await check("returned", dialog, primary);
  await tap("Готово");
  await p.reload();
  await tap("Бой");
  expect((await state()).used.ki).toBe(2);
  expect((await state()).turn.reaction).toBe("Отражение снарядов");
  await check("reopened", row, primary);
  await tap(row);
  await expect(dialog).toContainText(/реакция уже потрачена/i);
  await snap("denied");
}

async function palm({ p, state, tap, loc, dialog, close, check, snap, face }) {
  await tap("Бой");
  const row = loc(battle + 'flurry-of-blows"] .game-row-main');
  const before = await state();
  await check("before", row, "feature:flurry-of-blows#0", "blows");
  await face(20, 11);
  await tap(row);
  const options = loc(".roll-technique");
  const keys = [0, 1, 2].map(i => "feature:open-hand-technique#" + i);
  await expect(options).toHaveCount(3);
  expect(await options.locator("[data-art]").evaluateAll(els => els.map(e => e.dataset.art))).toEqual(keys);
  const paid = await state();
  expect(paid.used.ki).toBe(before.used.ki + 1);
  expect(paid.turn.pool.left).toBe(1);
  for (const [i, key] of keys.entries()) {
    const option = options.nth(i);
    await tap(option.locator(".rider"));
    await expect(option.locator(".rider")).toHaveAttribute("aria-pressed", "true");
    await expect(options.locator(".rider[aria-pressed=true]")).toHaveCount(1);
    await check("select-" + i, option, key);
    await tap(option.locator(".technique-help"));
    await check("info-" + i, dialog, key);
    await close();
    await expect(option.locator(".rider")).toHaveAttribute("aria-pressed", "true");
    expect((await state()).used.ki).toBe(paid.used.ki);
  }
  await tap(loc(".roll .hit"));
  await expect(dialog).toContainText(/реакци/);
  await snap("hit");
  expect((await state()).used.ki).toBe(paid.used.ki);
  await close();
  await p.reload();
  await tap("Бой");
  await expect(row).toContainText("Второй удар");
  await check("reopened", row, "feature:flurry-of-blows#0", "blows");
  await face(20, 1);
  await tap(row);
  await expect(dialog).toContainText(/Естественная 1/);
  await expect(options).toHaveCount(0);
  await expect(options.locator(".rider[aria-pressed=true]")).toHaveCount(0);
  await snap("automatic-miss");
  await tap(loc(".roll .miss"));
  const end = await state();
  expect(end.used.ki).toBe(paid.used.ki);
  expect(end.resourceHistory.filter(r => r.changes.some(d => d.id === "ki"))).toHaveLength(1);
  await snap("miss");
}

async function chain({ p, state, tap, loc, dialog, close, check }) {
  const keys = [0, 1, 2].map(i => "feature:" + master + "#" + i);
  await tap("Умения");
  const before = await state();
  for (const [i, text] of ["Пассивные", "Бонусные", "Реакции"].entries()) {
    await tap("Фильтр умений");
    await tap(dialog.getByRole("button", { name: new RegExp("^" + text) }));
    const row = loc('[data-ability="' + master + '"]');
    await expect(row).toHaveCount(1);
    await check("row-" + i, row, keys[i]);
    await tap(row.locator('[data-art]'));
    await expect(dialog).toContainText([/фамильяра/i, /Атака/, /сопротивление/i][i]);
    await check("info-" + i, dialog, keys[i]);
    await close();
  }
  expect((await state()).used).toEqual(before.used);
  expect((await state()).turn).toEqual(before.turn);
  await p.reload();
  await tap("Бой");
  for (const i of [1, 2]) {
    await check("battle-" + i, loc('[data-variant="' + master + "#" + i + '"]'), keys[i]);
  }
}

async function breath({ p, state, tap, loc, dialog, close, check, report }, shape, offline) {
  const key = "feature:trait:breath-weapon/fire/" + shape;
  const area = shape === "line" ? /линия 5\s*×\s*30 фт/i : /конус 15 фт/i;
  const row = loc(battle + 'trait:breath-weapon"]');
  await tap("Бой");
  await check("initial", row, key);
  if (offline) {
    const cached = await p.evaluate(async () => {
      await Promise.race([navigator.serviceWorker.ready, new Promise((_, fail) => setTimeout(() => fail(Error("PWA timeout")), 120000))]);
      return (await Promise.all((await caches.keys()).map(async k => (await (await caches.open(k)).keys()).length))).reduce((a,b) => a+b, 0);
    });
    expect(cached).toBeGreaterThan(0);
    expect((await p.reload()).fromServiceWorker()).toBe(true);
    await p.context().setOffline(true);
    expect((await p.reload()).fromServiceWorker()).toBe(true);
    report.offline = { cached, serviceWorker: true };
    await tap("Бой");
  }
  await expect(row).toContainText(area);
  await check("battle", row, key);
  await tap(row.locator(".game-row-info"));
  await expect(dialog).toContainText(area);
  await expect(dialog).toContainText("1/1");
  await check("help", dialog, key);
  await close();
  expect((await state()).used["breath-weapon"] ?? 0).toBe(0);
  await tap(row.locator(".game-row-main"));
  await expect(dialog).toContainText(area);
  await expect(dialog).not.toContainText("(fire)");
  await check("damage", dialog, key);
  const after = await state();
  expect(after.used["breath-weapon"]).toBe(1);
  expect(after.turn.action).toBe("Оружие дыхания");
  await close();
  await tap("Умения");
  await tap(loc('[data-ability="trait:breath-weapon"] .game-row-main'));
  await expect(dialog).toContainText("0/1");
  await check("empty", dialog, key);
  await close();
  const response = await p.reload();
  if (offline) expect(response.fromServiceWorker()).toBe(true);
  await tap("Бой");
  await tap(row.locator(".game-row-main"));
  await expect(dialog).toContainText("0/1");
  await check("denied", dialog, key);
  const end = await state();
  expect(end.used["breath-weapon"]).toBe(1);
  expect(end.history.length).toBe(after.history.length);
}

let server;
try {
  await run("deflect", ["FIG-01"], { ...leo, turn: { outsideTurn: true } }, deflect, { record: true });
  await run("palm", ["FIG-02"], { ...leo, turn: afterAttack }, palm);
  await run("chain", ["FIG-03"], familiar, chain);
  if (active("FIG-04") || selection.some(x => /^(red|brass)-(dev|offline)$/.test(x))) {
    const shared = process.env.MOBILE_BUILD && process.env.MOBILE_URL;
    if (!shared) server = await preview({ build: { outDir: process.env.MOBILE_BUILD || "test-results/mobile/featureart/build" }, preview: { host: "127.0.0.1", port: 0, open: false } });
    const baseURL = shared || "http://127.0.0.1:" + server.httpServer.address().port;
    for (const [ancestor, shape, name] of [["brass","line","Латунь"], ["red","cone","Пламя"]]) {
      const hero = { ...leo, name, raceId: "dragonborn", choices: { "draconic-ancestry": ["draconic-ancestry-" + ancestor] } };
      for (const offline of [false, true]) {
        await run(ancestor + (offline ? "-offline" : "-dev"), ["FIG-04"], hero,
          h => breath(h, shape, offline), offline ? { baseURL } : {});
      }
    }
  }
} finally {
  await browser.close();
  if (server) await server.close();
}
