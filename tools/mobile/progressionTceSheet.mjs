// MOBILE_URL=http://localhost:5174 node tools/mobile/progressionTceSheet.mjs
import { phone } from "./viewports.mjs";
import { chromium, expect } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { expectNoGarbage, seedCharacter, watchErrors } from "../../e2e/helpers.ts";
import { ranger } from "./equipment-cases.mjs";
import { writeLedger } from "./multiclassLedger.mjs";
import { phoneFrame } from "./frame.mjs";
import { sheetEntry } from "./multiclassEntry.mjs";

const baseURL = process.env.MOBILE_URL || "http://localhost:5174";
const root = resolve("test-results/mobile/spellart"), dir = resolve(root, "ranger-14");
await mkdir(dir, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const viewport = phone(430);
const page = await browser.newPage({ baseURL, viewport, locale:"ru-RU", hasTouch:true, isMobile:true, reducedMotion:"reduce" });
page.setDefaultTimeout(4200);
page.setDefaultNavigationTimeout(24000);
const dialog = page.getByRole("dialog").last();
const key = "ranger-primal-awareness", name = "Изначальная осведомлённость", option = "optional:ranger";
const bar = page.locator(".bottomnav"), steps = [], frames = [];
const profile = ranger("hunter", 2, [], {
  id:"optional-ranger", raceId:"human", hp:{ current:20, temp:0, maxOverride:null },
  base:{str:10,dex:15,con:14,int:8,wis:13,cha:12}, backgroundId:"acolyte",
  languages:["dwarvish","giant","elvish"],
});
delete profile.choices["hunters-prey"];
profile.choices["favored-enemy-1-type"] = ["Драконы"];
profile.choices["natural-explorer-1-terrain-type"] = ["Лес"];
const report = { id:"ranger-14", hero:"Ива · Следопыт 2 → 3, Охотник", steps, frames, source:"TCE 58", option:key,
  script:"tools/mobile/progressionTceSheet.mjs", engine:"Chromium " + browser.version(), viewport, errors:watchErrors(page), status:"ошибка" };
const button = (label, scope=page) => scope.getByRole("button", {name:label,exact:typeof label === "string"});
async function tap(label, scope) {
  const target = typeof label === "string" || label instanceof RegExp ? button(label,scope) : label;
  steps.push((await target.getAttribute("aria-label") || await target.innerText()).replace(/\s+/g," ").trim());
  await target.tap();
}
const tab = label => tap(label,bar);
const state = () => page.evaluate(() => {
  const data = JSON.parse(localStorage.getItem("dnd-sheet-v1")).state;
  const {id, classes, hp, choices, slotsUsed, spells, used} = data.chars[data.currentId];
  return { id, classes, hp, choices, slotsUsed, spells, used, history:data.history };
});
async function shot(tag) {
  await expectNoGarbage(page,tag);
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map(i=>i.decode()));
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  });
  const file = String(frames.length+1).padStart(2,"0")+"-"+tag;
  const record = {tag, file:file+".png", afterStep:steps.length, state:await state()};
  frames.push(record);
  await phoneFrame(page,{path:resolve(dir,record.file),animations:"disabled"});
  await writeFile(resolve(dir,file+".aria.txt"),await page.locator("body").ariaSnapshot());
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1)).toBe(true);
  expect(record.state.id).toBe(profile.id);
}
async function reload(label) {
  const prior = await state();
  steps.push("Повторно открыть сохранённого героя");
  await page.reload();
  await tab(label);
  expect(await state()).toEqual(prior);
}
const openTrait = async enabled => {
  const list = page.locator("summary").filter({hasText:/Необязательные умения · Следопыт/});
  if (!await list.evaluate(s=>s.parentElement.open)) await tap(list);
  const line = page.locator('[data-mechanic="row"][data-kind="feature"]').filter({
    has:page.locator('[data-art="feature:'+key+'"]'),
  });
  await expect(line).toContainText("3 ур.");
  await expect(line.locator(".game-row-main")).toHaveAttribute("aria-pressed",String(enabled));
  await tap(line.locator(".game-row-main"));
  await expect(dialog).toHaveAccessibleName(name);
  await expect(dialog).toContainText("Следопыт · 3 ур.");
  await expect(dialog).toContainText((enabled ? "Вернётся" : "Заменит") + " «Первозданная осведомлённость»");
  await expect(dialog.locator('[data-art="feature:'+key+'"] img').first()).toBeVisible();
};
const abilities = async on => {
  const primary = page.locator('[data-ability="primeval-awareness"]');
  await expect(primary).toHaveCount(on ? 0 : 1);
  const replacement = page.locator('[data-ability="'+key+'"]');
  await expect(replacement).toHaveCount(on ? 1 : 0);
  if (!on) await expect(primary).toContainText("Первозданная осведомлённость");
  else await expect(replacement).toContainText(name);
};
const checkSpells = async on => {
  await tab("Бой");
  const talk = page.locator('#battle-spells [data-art="spell:speak-with-animals"]');
  await expect(talk).toHaveCount(on ? 1 : 0);
  await expect(page.locator('#battle-spells [data-art="spell:beast-sense"]')).toHaveCount(0);
  if (on) {
    const first = page.locator('#battle-spells .game-row').filter({has:page.locator('[data-art="spell:speak-with-animals"]')});
    await first.scrollIntoViewIfNeeded();
    await expect(first.locator(".game-row-main")).toHaveAccessibleName("Разговор с животными · особое · 1 ост. · Изначальная осведомлённость · МДР");
    await expect(first.locator('[data-resource="'+key+':speak-with-animals"]')).toHaveText("1");
  }
};
try {
  await seedCharacter(page,profile);
  report.entry = await sheetEntry(page);
  await tab("Умения");
  const prior = await state();
  await openTrait(false);
  await expect(dialog).toContainText("Доступно с 3 уровня класса.");
  await expect(dialog).toContainText("Котёл Таши со всякой всячиной, стр. PDF 58");
  await expect(button("Включить умение",dialog)).toBeDisabled();
  await shot("blocked");
  await tap("Закрыть",dialog);
  await checkSpells(false);
  expect(await state()).toEqual(prior);
  await tap("Меню");
  await tap(/Повысить уровень/,dialog);
  await dialog.getByRole("combobox",{name:"Подкласс",exact:true}).selectOption("hunter");
  steps.push("Подкласс · Охотник");
  await tap(dialog.locator("summary").filter({hasText:/Варианты из «Котла Таши»/}));
  const toggle = dialog.getByRole("checkbox",{name,exact:true});
  await expect(toggle).not.toBeChecked();
  await tap(toggle);
  await expect(toggle).toBeChecked();
  await expect(dialog).toContainText("Разговор с животными");
  await shot("proposed");
  expect(await state()).toEqual(prior);
  await tap("Далее",dialog);
  await tap(dialog.getByRole("radio",{name:"Убийца колоссов",exact:true}));
  await tap("Далее",dialog);
  await tap("Выбрать: Чудо-ягоды",dialog);
  await tap("К итогам",dialog);
  await expect(dialog).toContainText(name);
  await shot("confirm");
  expect(await state()).toEqual(prior);
  await tap("Повысить уровень",dialog);
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  const active = await state();
  expect(active.choices[option]).toEqual([key]);
  expect(active.classes).toMatchObject([{classId:"ranger",level:3,subclassId:"hunter"}]);
  expect(active.hp.current).toBe(28);
  expect(active.spells.map(s=>s.id).sort()).toEqual(["cure-wounds","goodberry","hunters-mark"]);
  await reload("Умения");
  await abilities(true);
  await checkSpells(true);
  await shot("active");
  await tab("Умения");
  await openTrait(true);
  await shot("switch-off");
  await tap("Отключить умение",dialog);
  await reload("Умения");
  await abilities(false);
  await page.locator('[data-ability="primeval-awareness"]').scrollIntoViewIfNeeded();
  await shot("restored");
  await checkSpells(false);
  const reverted = await state();
  expect(reverted.choices[option] ?? []).toEqual([]);
  expect(reverted.spells).toEqual(active.spells);
  expect(reverted.slotsUsed).toEqual(active.slotsUsed);
  await tab("Умения");
  await openTrait(false);
  await tap("Включить умение",dialog);
  await reload("Умения");
  await abilities(true);
  await checkSpells(true);
  await shot("again");
  expect(await state()).toEqual(active);
  expect(report.errors).toEqual([]);
  report.status = "подтверждено";
} catch(error) {
  report.problem = error.message.split("\n").slice(0,12).join("\n");
  await phoneFrame(page,{path:resolve(dir,"error.png")}).catch(()=>{});
  await writeFile(resolve(dir,"error.aria.txt"),await page.locator("body").ariaSnapshot().catch(()=>""));
  console.error(report.problem.slice(0,380));
  process.exitCode = 1;
} finally {
  await browser.close();
  await writeFile(resolve(dir,"result.json"), JSON.stringify(report,null,2)+"\n");
  await writeLedger(root);
}
console.log(report.id, report.status, frames.length, steps.length);
