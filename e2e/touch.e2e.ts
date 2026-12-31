import { setTimeout as pause } from "node:timers/promises";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { ranger } from "../tools/mobile/equipment-cases.mjs";
import { seedCharacter } from "./helpers";

// Same 430 × 932 as ranger-01. The cast button covers Primeval Awareness.
test.use({ viewport: {width:430,height:932}, screen: {width:430,height:932}, reducedMotion: "reduce" });

const saved = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("dnd-sheet-v1")!).state.chars.iva);

async function point(button: Locator) {
  await button.scrollIntoViewIfNeeded();
  const b = (await button.boundingBox())!;
  return { x: Math.floor(b.x + b.width/2), y: Math.floor(b.y + b.height/2) };
}

test.beforeEach(async ({page}) => {
  const iva = ranger();
  iva.hp.current = 38;
  iva.inventory = iva.inventory.filter(i => i.uid !== "dagger");
  iva.inventory.find(i => i.uid === "arrow").qty = 20;
  iva.spells[3].id = "pass-without-trace";
  iva.choices["favored-enemy-1-type"] = ["Драконы"];
  iva.choices["natural-explorer-1-terrain-type"] = ["Лес"];
  await seedCharacter(page, iva);
  await page.locator(".bottomnav").getByRole("button", {name:"Бой", exact:true}).tap();
});

for (const repeat of ["tap", "hold", "cancel"]) test(`ranger-01 · no extra slot on ${repeat}`, async ({page}) => {
  await page.locator('[data-art="spell:hunters-mark"]').first().tap();
  const modal = page.locator("dialog[open]");
  await modal.getByPlaceholder("Имя или метка").fill("Огр");
  const { x, y } = await point(modal.getByRole("button", {name:/Наложить «/}));
  const session = await page.context().newCDPSession(page);
  const events = await page.evaluateHandle(() => {
    const log: { type:string; time:number }[] = [];
    for (const type of ["pointerdown", "pointerup", "pointercancel", "click"]) {
      window.addEventListener(type, e => log.push({type, time:e.timeStamp}), true);
    }
    return log;
  });
  const finger = (type:"touchStart"|"touchEnd"|"touchCancel", delta = 0) =>
    session.send("Input.dispatchTouchEvent", {type, touchPoints:type === "touchStart" ? [{x:x+3*delta,y:y+delta}] : []});
  // Send the second contact without waiting for the first render. Record real input times.
  const first = Promise.all([finger("touchStart"),finger("touchEnd")]);
  await pause(85);
  const start = finger("touchStart",1);
  if (repeat === "hold") { await start; await pause(365); }
  await Promise.all([first,start,finger(repeat === "cancel" ? "touchCancel" : "touchEnd")]);
  await expect(modal).toHaveCount(0);
  const log = await events.jsonValue();
  const downs = log.filter(e => e.type === "pointerdown");
  expect(downs).toHaveLength(2);
  console.log(repeat, log.map(e => e.type+" "+Math.round(e.time-downs[0].time)).join(", "));
  expect(downs[1].time - downs[0].time).toBeGreaterThan(0);
  expect(downs[1].time - downs[0].time).toBeLessThan(270);
  if (repeat === "cancel") expect(log.some(e => e.type === "pointercancel")).toBe(true);
  if (repeat === "hold") expect(log.at(-1)!.time - downs[1].time).toBeGreaterThan(270);
  const hero = await saved(page);
  expect(hero.slotsUsed[0]).toBe(1);
  expect(hero.turn.bonus).toBe("Метка охотника");
  expect(hero.turn.action).toBeUndefined();
  await page.waitForTimeout(310);
  if (repeat === "hold") {
    // A fresh press of similar length, starting after 270 ms, must still work.
    await finger("touchStart",1);
    await pause(310);
    await finger("touchEnd");
    const more = (await events.jsonValue()).slice(log.length);
    const down = more.find(e => e.type === "pointerdown")!;
    expect(down.time - log.at(-1)!.time).toBeGreaterThan(270);
    expect(more.find(e => e.type === "pointerup")!.time - down.time).toBeGreaterThan(270);
  } else {
    await page.touchscreen.tap(x+3,y+1);
  }
  await session.detach();
  const next = await saved(page);
  expect(next.turn.action).toBe("Первозданная осведомлённость");
  expect(next.slotsUsed[0]).toBe(2);
});

test("ranger-01 · count twice in one dialog, change buttons and use the keyboard", async ({page}) => {
  await page.locator('button[data-compact="true"]').first().tap();
  const button = (name:string) => page.getByRole("button", {name,exact:true});
  const spend = button("Потратить · I");
  await spend.tap();
  await spend.tap();
  expect((await saved(page)).slotsUsed[0]).toBe(2);
  await button("Вернуть · I").tap();
  expect((await saved(page)).slotsUsed[0]).toBe(1);
  await spend.press("Enter");
  expect((await saved(page)).slotsUsed[0]).toBe(2);
});
