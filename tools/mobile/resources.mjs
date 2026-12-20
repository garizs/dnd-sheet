import { expect, hashes, career, scenario, matchesAsset, samePixels, finish } from "./resources-mobile.mjs";
import { leo, mira, bard, thea, warlock } from "./profiles.mjs";
import { resolve } from "node:path";
import { readFile } from "node:fs/promises";
import { assetName, assetRoot } from "./art-source.mjs";
import { phones, smallest } from "./viewports.mjs";

const referenceBard={...bard,name:"Тея",hp:{...bard.hp,current:29},
  slotsUsed:[0,0,1,0,0,0,0,0,0],concentration:"hypnotic-pattern",concentrationSlot:3,inspiration:true,
  spells:["vicious-mockery","light","prestidigitation","healing-word","dissonant-whispers","detect-magic",
    "bane","invisibility","shatter","hypnotic-pattern","dispel-magic"].map(id=>({id,classId:"bard",prepared:true})),
  vitals:{elapsed:0,cast:1,effects:[{id:"hypnotic-pattern",cast:1,slot:3,remaining:60,target:"other",targetName:"Куб 30 фт",concentration:true}]}};

try {
  await scenario("leo", leo, async ({ page, bar, tab, dialog, close, shot, saved }) => {
    await tab("Умения");
    const ki = bar("ki");
    await expect(ki).toHaveAccessibleName(/Ци.*3 из 5/);
    await expect(ki.locator(".res-marker")).toHaveCount(5);
    await expect(ki.locator(".res-spent")).toHaveCount(2);
    await expect(page.locator('.res-price[data-resource="ki"]').first()).toContainText("1");
    await shot("price");
    await ki.tap();
    await matchesAsset(dialog, "Monk_Ki_Icon.png");
    await dialog.getByText("Исправить остаток вручную").tap();
    const amount = dialog.getByLabel("Осталось");
    await amount.fill("6");
    await expect(dialog.getByRole("button", { name: "Сохранить" })).toBeDisabled();
    await expect(dialog.getByRole("alert")).toBeVisible();
    await shot("invalid", dialog);
    await dialog.getByText("Отмена", {exact: true}).tap();
    await close();
    expect((await saved()).used.ki).toBe(2);
    await ki.tap();
    await dialog.getByText("Исправить остаток вручную").tap();
    await dialog.getByRole("button", { name: "Уменьшить остаток" }).tap();
    await dialog.getByLabel("Причина поправки").fill("После сверки с мастером");
    await dialog.getByRole("button", { name: "Сохранить" }).tap();
    await expect(dialog.locator(".res-count")).toHaveText("2/5");
    await close();
    await page.reload();
    await tab("Умения");
    await expect(ki).toHaveAccessibleName(/Ци.*2 из 5/);
    await page.locator(".res-header .res-history button").tap();
    await expect(page.locator(".res-header .res-history")).toContainText("После сверки с мастером");
    await shot("history");
    const event = (await saved()).resourceHistory[0];
    expect(event.changes).toEqual([{id:"ki",name:"Ци",from:3,to:2}]);
    return event;
  });

  await scenario("mira", mira, async ({ page, tab, shot, saved }) => {
    await tab("Умения");
    await page.locator(".res-header .res-history button").tap();
    await expect(page.locator(".res-header .res-history")).toContainText("Расходов пока нет");
    await expect(page.locator('.res-bar[data-resource="arcane-recovery"]')).toHaveCount(0);
    await expect(page.getByText("В конце короткого отдыха", { exact: true })).toBeVisible();
    await shot("recovery");
    expect((await saved()).used).toEqual({});
    return { chargesChanged: false };
  });

  for (const {width} of phones) await scenario("RES-08-" + width, {
    ...leo, classes: [career("monk", 20, "open-hand")], used: {ki: 9},
  }, async ({ page, bar, tab, dialog, close, shot, saved, read }) => {
    await tab("Умения");
    await expect(bar("ki")).toHaveAccessibleName(/11 из 20/);
    await page.locator(".res-header .res-history button").tap();
    expect(await read("resources", ".res-header")).toMatch(/Ци.*11 из 20/);
    await shot("resources");
    await bar("ki").tap();
    const bands = dialog.locator(".res-band");
    await expect(bands).toHaveCount(4);
    await expect(bands.locator("i")).toHaveCount(20);
    await expect(bands.locator(".res-available")).toHaveCount(11);
    expect(await read("bands")).toMatch(/11\s*\/\s*20/);
    await shot("bands", dialog);
    await close();
    await page.locator('.res-price[data-resource="ki"]').first().scrollIntoViewIfNeeded();
    await page.locator('.res-price[data-resource="ki"]').first().evaluate(el=>el.closest("button").parentNode.setAttribute("data-read-price",""));
    expect(await read("cost", "[data-read-price]")).toMatch(/\d · ци/i);
    await shot("price");
    await bar("ki").scrollIntoViewIfNeeded();
    expect((await saved()).used.ki).toBe(9);
    return { groups: 4, ticks: 20, left: 11, paid: 0 };
  }, width);

  for (const profile of [bard, thea]) await scenario("RES-12-" + profile.id, profile, async ({ page, bar, tab, dialog, close, saved, shot }) => {
    await tab("Умения");
    const pool = bar("bardic-inspiration");
    await expect(pool).toHaveAccessibleName(/к8.*1 из 4/);
    await expect(pool.locator(".res-spent")).toHaveCount(3);
    const filename = "Bardic_Inspiration_Resource_Icon.png";
    const stock = await matchesAsset(pool, filename);
    const prices = page.locator('.res-price[data-resource="bardic-inspiration"]');
    await expect(prices.first()).toBeVisible();
    await expect(prices.first()).toHaveAccessibleName(/1 · Вдохновение барда/i);
    const price = await matchesAsset(prices.first(), filename);
    expect(price).toEqual(stock);
    await shot("stock");
    await pool.tap();
    const detail = await matchesAsset(dialog, filename);
    expect(detail).toEqual(stock);
    await shot("detail", dialog);
    await close();
    expect((await saved()).used["bardic-inspiration"]).toBe(3);
    return { stock, price, detail };
  });

  await scenario("RES-01", referenceBard, async ({page, tab, shot, bar, dialog, saved,close,btn,badge}) => {
    await tab("Бой");
    await badge("lore");
    const pool = bar("bardic-inspiration");
    const img = await matchesAsset(pool, "Bardic_Inspiration_Resource_Icon.png");
    await shot("before");
    await expect(btn(/^Хиты 29 из 38/)).toBeVisible();
    await expect(btn(/^Ячейки I 4.4.*II 3.3.*III 1.2/)).toBeVisible();
    await expect(btn(/^III$/)).toBeVisible();
    await expect(btn(/^Концентрация.*Гипнотический узор/)).toBeVisible();
    await btn(/^Вдохновить/).tap();
    await dialog.getByLabel("Союзник").fill("Лев");
    await close();
    expect((await saved()).used["bardic-inspiration"]).toBe(3);
    await page.getByRole("button", { name: /^Вдохновить/ }).tap();
    await dialog.getByLabel("Союзник").fill("Лев");
    await dialog.getByLabel("Расстояние, фт").fill("61");
    await dialog.getByLabel("Цель меня слышит").check();
    const give = dialog.getByRole("button", {name: /Передать к8/});
    await expect(give).toBeDisabled();
    const price=give.locator('.res-price[data-resource="bardic-inspiration"]');
    await expect(price).toHaveText("1");
    await expect(price).toHaveAccessibleName(/1 · Вдохновение барда/i);
    await matchesAsset(price, "Bardic_Inspiration_Resource_Icon.png");
    await dialog.getByLabel("Расстояние, фт").fill("30");
    await dialog.getByLabel("Уже есть кость вдохновения").check();
    await expect(give).toBeDisabled();
    await dialog.getByLabel("Уже есть кость вдохновения").uncheck();
    await shot("priced",dialog);
    await give.evaluate(el=>{el.click();el.click();});
    await expect(dialog.getByRole("status")).toContainText("Лев получает к8 на 10 минут");
    await shot("given", dialog);
    await dialog.getByText("Готово").tap();
    await expect(pool).toHaveAccessibleName(/0 из 4/);
    await expect(btn(/^Провоцированная атака/)).toBeEnabled();
    await shot("after");
    await page.getByRole("button", {name:/Описание. Острое словцо/}).tap();
    await shot("read", dialog);
    const c = await saved();
    expect(c.turn.bonus).toContain("Вдохновить");
    expect(c.turn.reaction).toBeFalsy();
    expect(c.inspiration).toBe(true);
    expect(c.concentration).toBe("hypnotic-pattern");
    expect(c.resourceHistory).toHaveLength(1);
    expect(c.resourceEffects.granted).toEqual([{target:"Лев",die:8,expires:600}]);
    await page.reload();
    await tab("Умения");
    await page.locator(".res-header .res-history button").tap();
    const hist = await matchesAsset(page.locator(".res-history li"), "Bardic_Inspiration_Resource_Icon.png");
    expect(hist).toEqual(img);
    await shot("history");
    expect((await saved()).used["bardic-inspiration"]).toBe(4);
    return c.resourceHistory;
  });

  await scenario("RES-02", bard, async ({page, tab, shot, dialog, saved, close}) => {
    await tab("Бой");
    const action = page.getByRole("button", {name:/^Острое словцо/}).first();
    await action.tap();
    const submit = dialog.getByRole("button", {name:/Вычесть к8/});
    const target = async () => {
      await dialog.getByLabel("Итог до вычитания").fill("17");
      await dialog.getByLabel(/Грань к8/).fill("5");
      await dialog.getByLabel("Расстояние, фт").fill("40");
      await dialog.getByLabel("Цель меня слышит").check();
      await dialog.getByLabel("Я вижу цель").check();
    };
    await target();
    await dialog.getByRole("combobox").selectOption("save");
    await expect(submit).toBeDisabled();
    await shot("save-denied", dialog);
    await close();
    expect((await saved()).used["bardic-inspiration"]).toBe(3);
    await action.tap();
    await target();
    await dialog.getByLabel(/Иммунитет к очарованию/).check();
    await expect(submit).toBeDisabled();
    await dialog.getByLabel(/Иммунитет к очарованию/).uncheck();
    await submit.tap();
    await expect(dialog.getByRole("status")).toContainText(/17 − 5 = 12/);
    await shot("subtracted", dialog);
    const c = await saved();
    expect(c.turn.reaction).toContain("Острое словцо");
    expect(c.turn.bonus).toBeFalsy();
    expect(c.used["bardic-inspiration"]).toBe(4);
    expect(c.resourceHistory).toHaveLength(1);
    return c.resourceHistory;
  });

  // Same level and spell, three genuinely different payers. A rendered price must never select one.
  await scenario("RES-03-created", {
    ...thea, classes:[...thea.classes,career("sorcerer",3,"draconic")],
    choices:{...thea.choices,"dragon-ancestor":["dragon-ancestor-red---fire-damage"]},
    slotsUsed:[0,1,0,0,0,0,0,0,0], pactUsed:1,
    used:{...thea.used,"sorcery-points":3}, resourceEffects:{createdSlots:[0,1,0,0,0,0,0,0,0]},
  }, async ({ page, tab, dialog, tap, close, shot, saved, reopen, read }) => {
    await tab("Бой");
    const sources=[["ordinary","Обычная II 2/3"],["created","Создана II 1/1"],["pact","Договор II 1/2"]];
    const bankControl = page.getByRole("button",{name:/Ячейки II 2.3.*Договор II 1.2/});
    for (const [source] of sources) {
      const bank=page.locator('.slot-price[data-source="'+source+'"][data-level="2"][data-mode="stock"]').first();
      await expect(bank).toBeVisible();
      await expect(bank.locator(".slot-square")).toHaveCount(source==="ordinary"?3:source==="pact"?2:1);
      await expect(bank.locator("[data-pact]")).toHaveCount(source==="pact"?2:0);
    }
    await expect(bankControl).toHaveAccessibleName(/Ячейки II 2.3.*Создана II 1.1.*Договор II 1.2/);
    await bankControl.evaluate(el=>el.scrollIntoView({block:"center"}));
    await shot("sources");
    await tap(/^Дребезги/);
    for (const [source,name] of sources) {
      const choice=dialog.getByRole("button",{name,exact:true});
      await expect(choice.locator('.slot-price[data-mode="choice"][data-level="2"]')).toHaveAttribute("data-source",source);
      await choice.tap();
      await expect(choice).toHaveAttribute("aria-pressed","true");
      const states=await dialog.locator('button[aria-pressed]:has(.slot-price[data-mode="choice"][data-level="2"])')
        .evaluateAll(buttons=>buttons.map(el=>({on:el.getAttribute("aria-pressed")==="true",
          fill:getComputedStyle(el).backgroundColor,edge:getComputedStyle(el).borderTopColor})));
      const marked=states.filter(x=>x.on);
      expect(marked).toHaveLength(1);
      expect(states.filter(x=>!x.on).every(x=>x.fill!==marked[0].fill && x.edge!==marked[0].edge)).toBe(true);
      const price=dialog.locator('.slot-price[data-mode="cost"][data-level="2"][data-source="'+source+'"]').first();
      await expect(price).toBeVisible();
      await expect(price).toHaveText(name.split(" ").slice(0,2).join(" "));
      if(source==="created")await expect(dialog).toContainText("Останется 0/1 · после траты исчезнет");
      const art=source==="pact"?"Warlock_Spell_Slot_Icon.webp":"Spell_Slot_Icon.png";
      expect(await matchesAsset(price,art)).toEqual(await matchesAsset(choice,art));
      expect(await read(source)).toContain(name+", pressed");
      await shot(source,dialog);
      const current=await saved();
      expect([current.slotsUsed[1],current.pactUsed,current.resourceEffects.createdSlots[1]]).toEqual([1,1,1]);
    }
    await close();
    await tap(/^Дребезги/);
    await tap(/^Создана II 1.1$/,dialog);
    await tap(/^Наложить и бросить/,dialog);
    await tap(/^Готово/,dialog);
    const end=await reopen();
    expect([end.slotsUsed[1],end.pactUsed,end.resourceEffects.createdSlots[1]]).toEqual([1,1,0]);
    expect(end.resourceHistory[0].changes).toMatchObject([{id:"created:2",name:"Создана II",from:1,to:0}]);
    await expect(page.locator('.slot-price[data-mode="stock"][data-source="created"]')).toHaveCount(0);
    await bankControl.evaluate(el=>el.scrollIntoView({block:"center"}));
    await shot("spent");
    await tab("Умения");
    await page.locator(".res-header .res-history button").tap();
    const logged=page.locator('.res-change[data-resource="created:2"][data-source="created"]');
    await expect(logged).toContainText("Создана II");
    await expect(logged.locator(".res-balance")).toHaveText("1 → 0");
    await logged.evaluate(el=>el.scrollIntoView({block:"center"}));
    await shot("history");
    return {sources,history:end.resourceHistory,slots:end.slotsUsed,pact:end.pactUsed};
  },smallest.width);

  for (const pact of [false, true]) await scenario(pact ? "RES-03-pact" : "RES-03-ordinary", {
    ...thea, slotsUsed:[0,1,0,0,0,0,0,0,0], pactUsed:1,
  }, async ({ page, tab, shot, dialog, close, saved }) => {
    await tab("Бой");
    const pay = page.getByRole("button", {name:/^Дребезги/}).first();
    const common = dialog.getByRole("button", {name:"Обычная II 2/3", exact:true});
    const contract = dialog.getByRole("button", {name:"Договор II 1/2", exact:true});
    await expect(page.getByRole("button", {name:/Ячейки II 2.3.*Договор II 1.2/})).toBeVisible();
    await shot("funds");
    await pay.tap();
    await contract.tap();
    await expect(contract).toHaveAttribute("aria-pressed", "true");
    await expect(common).toHaveAttribute("aria-pressed", "false");
    await matchesAsset(contract, "Warlock_Spell_Slot_Icon.webp");
    await shot("review", dialog);
    await close();
    expect((await saved()).slotsUsed[1]).toBe(1);
    expect((await saved()).pactUsed).toBe(1);
    await pay.tap();
    if (pact) await contract.tap(); else await common.tap();
    await dialog.getByText(/Наложить и бросить/).tap();
    await dialog.getByText("Готово").tap();
    const paid = await saved();
    expect(paid.slotsUsed[1]).toBe(pact ? 1 : 2);
    expect(paid.pactUsed).toBe(pact ? 2 : 1);
    expect(paid.resourceHistory[0].changes[0].id).toBe(pact ? "pact" : "slot:2");
    await page.getByRole("button", {name:"Отдых",exact:true}).tap();
    await shot("rest", dialog);
    await dialog.getByText("Завершить короткий отдых").tap();
    await page.reload();
    await tab("Умения");
    await page.locator(".res-history button").first().tap();
    const after = await saved();
    expect(after.slotsUsed[1]).toBe(pact ? 1 : 2);
    expect(after.pactUsed).toBe(0);
    expect(after.used["bardic-inspiration"] ?? 0).toBe(0);
    await expect(page.locator(".res-history")).toContainText("Дребезги");
    await matchesAsset(page.locator('.res-change[data-resource="pact"]'), "Warlock_Spell_Slot_Icon.webp");
    await shot("restored");
    return after.resourceHistory;
  });

  await scenario("RES-04", { ...warlock, pactUsed:3, classes:[career("warlock",13,"fiend")],
    choices:{"mystic-arcanum-6th-level":["circle-of-death"], "mystic-arcanum-7th-level":["finger-of-death"]} },
    async ({page, tab, dialog, saved, shot, close, physical, submit}) => {
      await tab("Бой");
      const arcanum = page.getByRole("button",{name:/^Круг смерти/});
      await arcanum.tap();
      await dialog.getByRole("checkbox").first().check();
      await dialog.getByText(/Наложить и бросить/).tap();
      await dialog.getByText("Готово").tap();
      expect((await saved()).pactUsed).toBe(3);
      await page.getByRole("button",{name:"Отдых",exact:true}).tap();
      await dialog.getByText("Завершить короткий отдых").tap();
      await dialog.getByText("Готово").tap();
      await shot("after-rest");
      await arcanum.tap();
      await expect(dialog).toContainText("арканум");
      await expect(dialog.getByRole("button",{ name:/Наложить/ }).filter({visible:true})).toHaveCount(0);
      await close();
      await physical();
      await page.getByRole("button",{name:/^Мистический заряд/}).tap();
      await dialog.getByText(/Наложить и бросить/).tap();
      for (let i = 1; i <= 3; ++i) {
        await submit(6+i);
        await expect(dialog.getByRole("heading").first()).toContainText(i + "/3");
        await expect(dialog.getByText("Промах",{exact:true})).toBeEnabled();
        await shot("ray-" + i,dialog);
        await dialog.getByText("Промах",{exact:true}).tap();
      }
      await expect(dialog).toHaveCount(0);
      await page.reload();
      await tab("Умения");
      await page.locator(".res-header .res-history button").tap();
      await shot("ledger");
      const c = await saved();
      expect(c.pactUsed).toBe(0);
      expect(c.used["act:mystic-arcanum-6th-level"]).toBe(1);
      expect(c.used["act:mystic-arcanum-7th-level"] ?? 0).toBe(0);
      expect(c.resourceHistory.flatMap(e=>e.changes).find(e=>e.id==="act:mystic-arcanum-6th-level")).toMatchObject({
        art:"spell:circle-of-death",from:1,to:0,
      });
      await expect(page.locator('.res-change[data-resource="act:mystic-arcanum-6th-level"] [data-art="spell:circle-of-death"] img')).toBeVisible();
      return c.resourceHistory;
    });

  if(process.env.RESOURCE_OFFLINE==="1" || process.argv.includes("RES-09-12"))
    await scenario("RES-09-12", { ...thea, slotsUsed:[0,1,0,0,0,0,0,0,0], pactUsed:1 }, async ({ page, tab, shot, dialog, read }) => {
    expect(await page.evaluate(() => navigator.onLine), "Use an offline production cache for RES-09").toBe(false);
    await tab("Бой");
    const bank = page.getByRole("button",{name:/Ячейки II 2.3.*Договор II 1.2/});
    await expect(bank).toBeVisible();
    const borders = await bank.locator("i").evaluateAll(nodes => [...new Set(nodes.map(n => getComputedStyle(n).borderTopStyle))]);
    expect(borders.sort()).toEqual(["double", "solid"]);
    const file = "Warlock_Spell_Slot_Icon.webp";
    const glyph = bank.locator('[data-art="resource:pact-magic"]');
    await matchesAsset(glyph, file);
    const img = glyph.locator("img");
    const original = await img.getAttribute("src");
    const wrong = "Spell_Slot_Icon.png";
    const alternate = await readFile(resolve(assetRoot, assetName(wrong, hashes[wrong])));
    await img.evaluate((node, src) => { node.src = src; }, "data:image/png;base64," + alternate.toString("base64"));
    expect(await samePixels(img, file)).toBe(false);
    await img.evaluate((node, src) => { node.src = src; }, original);
    expect(await samePixels(img, file)).toBe(true);
    await page.addStyleTag({content:"html, dialog { filter:grayscale(1) }"});
    await shot("monochrome");
    await page.getByRole("button", {name:/^Дребезги/}).first().tap();
    const pick = dialog.getByRole("button", {name:"Договор II 1/2",exact:true});
    await pick.tap();
    await expect(pick).toHaveAttribute("aria-pressed","true");
    const choices = await read("selected");
    expect(choices).toContain("Обычная II 2/3");
    expect(choices).toContain("Договор II 1/2, pressed");
    await shot("selected",dialog);
    return { borders, replacementRejected: true, restored: true, online: await page.evaluate(() => navigator.onLine) };
  });

  await scenario("RES-15-switch", {
    ...mira, classes:[career("wizard",5,"divination")],inspiration:true,
    resourceEffects:{portents:[{face:12,spent:false},{face:18,spent:false}]},
  }, async ({ page, dialog, tap, btn, shot, saved, reopen }) => {
    const menu=page.locator("button.mode-btn");
    const master=btn(/^От мастера/,dialog), second=btn(/^№2 · 18/,dialog);
    const reserve=async pending=>{
      const c=await saved();
      expect(c.inspiration).toBe(true);
      expect(c.resourceEffects.pending).toEqual(pending);
      expect(c.resourceEffects.portents.every(p=>!p.spent)).toBe(true);
      expect(c.used["divination-portent"] || 0).toBe(0);
      expect(c.resourceHistory?.length ?? 0).toBe(0);
    };
    await menu.tap();await tap(/^С помехой$/,dialog);
    await expect(menu).toContainText("Помеха");
    await menu.tap();await master.tap();
    await expect(master).toHaveAttribute("aria-pressed","true");
    await expect(dialog.locator('.mode-selection [aria-pressed="true"]')).toHaveCount(0);
    await reserve("inspiration");await shot("master",dialog);
    await tap(/^Снять выбор$/,dialog);
    await expect(btn(/^Обычно$/,dialog)).toHaveAttribute("aria-pressed","true");
    await reserve(undefined);await shot("cancelled",dialog);
    await master.tap();await second.tap();
    await expect(master).toHaveAttribute("aria-pressed","false");
    await expect(second).toHaveAttribute("aria-pressed","true");
    await reserve({index:1,face:18});await shot("portent",dialog);
    await tap(/^Готово$/,dialog);
    await expect(menu).toHaveText("Знамение · 18");
    await menu.tap();await tap(/^С преимуществом$/,dialog);
    await expect(menu).toContainText("Преимущество");
    await reserve(undefined);
    await menu.tap();await second.tap();await master.tap();
    await expect(second).toHaveAttribute("aria-pressed","false");
    await expect(master).toHaveAttribute("aria-pressed","true");
    await tap(/^Готово$/,dialog);
    await expect(menu).toHaveText("к20 · От мастера");
    await reopen();
    await expect(menu).toHaveText("к20 · От мастера");
    await reserve("inspiration");await shot("persisted");
    await tap(/^Инициатива/);
    await expect(dialog).toContainText("Вдохновение мастера");
    const c=await saved();
    expect(c.inspiration).toBe(false);
    expect(c.resourceEffects.pending).toBeUndefined();
    expect(c.resourceEffects.portents.every(p=>!p.spent)).toBe(true);
    expect(c.resourceHistory).toHaveLength(1);
    expect(c.resourceHistory[0].changes).toMatchObject([{id:"inspiration",from:1,to:0}]);
    await shot("paid",dialog);
    return {portents:c.resourceEffects.portents,history:c.resourceHistory};
  });

  await scenario("RES-15", { ...leo, inspiration: true, resourceEffects: { ally: {source:"Лира",die:8,expires:600} } },
    async ({page, tab, dialog, saved, shot}) => {
      await page.getByRole("button",{name:/к20 обычно/}).tap();
      await dialog.getByText(/От мастера/).tap();
      await expect(dialog.getByText(/От союзника/)).toContainText("Лира");
      await shot("choice",dialog);
      await dialog.getByText("Готово").tap();
      expect((await saved()).inspiration).toBe(true);
      await tab("Бой");
      await page.getByRole("button",{name:/^Инициатива/}).tap();
      await expect(dialog).toContainText("Вдохновение мастера");
      await dialog.getByRole("button",{name:/Вдохновение · Лира/}).tap();
      await shot("kept",dialog);
      await dialog.getByText("Не применять").tap();
      await dialog.getByText("Готово").tap();
      await page.reload();
      await tab("Умения");
      const c = await saved();
      expect(c.inspiration).toBe(false);
      expect(c.resourceEffects.ally).toEqual({source:"Лира",die:8,expires:600});
      await page.locator(".res-header .res-history button").tap();
      await shot("after");
      return c.resourceHistory;
    });

  await scenario("RES-14", { ...mira, classes: [career("wizard",5,"divination")] },
    async ({page, tab, bar, dialog, shot, close, saved}) => {
      await tab("Умения");
      const id = "divination-portent";
      await bar(id).tap();
      await dialog.getByLabel("к20 №1").fill("16");
      await dialog.getByLabel("к20 №2").fill("16");
      await dialog.getByText("Записать грани").tap();
      await dialog.getByText(/№2 · 16/).tap();
      await shot("selected", dialog);
      await close();
      expect((await saved()).used[id]).toBeFalsy();
      await tab("Бой");
      await page.getByRole("button",{name:/^Инициатива/}).tap();
      await expect(page.getByText(/Знамение №2 · к20 = 16/).first()).toBeVisible();
      await shot("roll");
      await page.reload();
      await tab("Умения");
      await bar(id).tap();
      await expect(dialog.getByText(/№1 · 16/)).toBeDisabled();
      await expect(dialog.getByText(/№2 · 16 · потрачено/)).toBeDisabled();
      await expect(dialog.getByText("Уже в этот ход")).toBeVisible();
      await dialog.getByText("История расходов").tap();
      await shot("same-turn", dialog);
      const c = await saved();
      expect(c.resourceEffects.portents).toEqual([{face:16,spent:false},{face:16,spent:true}]);
      expect(c.used[id]).toBe(1);
      return c.resourceHistory;
    });

  await scenario("MX-15", { ...leo, classes: [career("fighter", 5, "psi-warrior"), career("rogue", 3, "soulknife")],
    used: {"psi-warrior-psionic-dice": 1, "soulknife-psionic-dice": 2} },
  async ({ page, bar, tab, dialog, close, shot, saved }) => {
    await tab("Умения");
    const fighter = "psi-warrior-psionic-dice", rogue = "soulknife-psionic-dice";
    await expect(bar(fighter)).toHaveAccessibleName(/Пси-воин.*к8.*5 из 6/);
    await page.locator(".res-secondary summary").first().tap();
    await expect(bar(rogue)).toHaveAccessibleName(/Клинок душ.*к6.*4 из 6/);
    await shot("owners");
    await bar(fighter).tap();
    await dialog.getByText(/Вернуть одну кость/).tap();
    await expect(dialog.getByText(/Вернуть одну кость/)).toBeDisabled();
    await dialog.getByText("История расходов").tap();
    await shot("recover", dialog);
    await close();
    await page.reload();
    await tab("Умения");
    const hero = await saved();
    expect(hero.used[fighter]).toBe(0);
    expect(hero.used[rogue]).toBe(2);
    expect(hero.turn.bonus).toContain("Вернуть");
    return hero.resourceHistory[0];
  });

  await scenario("RES-05", { ...leo, classes: [career("cleric", 6, "life"), career("paladin", 3, "devotion")],
    used: {"channel-divinity-paladin": 1} }, async ({ page, bar, tab, shot, saved }) => {
    await tab("Умения");
    await expect(bar("channel-divinity")).toHaveAccessibleName(/Жрец и паладин.*1 из 2/);
    await page.locator(".res-secondary summary").first().tap();
    await expect(page.locator('.res-bar[data-resource="channel-divinity-paladin"]')).toHaveCount(0);
    await shot("shared");
    return { channel: await bar("channel-divinity").innerText(), previousId: (await saved()).used };
  });
} finally {
  await finish();
}
