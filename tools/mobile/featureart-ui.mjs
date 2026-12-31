// Run after featureart.mjs. Optional filters: dagger, magic, cloak, catalog.
import { expect } from "@playwright/test";
import { expectNoOverflow, expectNoGarbage } from "../../e2e/helpers.ts";
import gear from "../../docs/mobile/registry/gear.json" with { type: "json" };
import hashes from "@garizs/dnd-ui/registry/bg3-lock.json" with { type: "json" };
import { packedName } from "@garizs/dnd-ui/drawings";
import { gearLabels } from "../../src/data/gear-labels.ts";
import { run, browser, index, bindings, pixels } from "./featureart-play.mjs";
import { leo, mira } from "./profiles.mjs";

// Shared drawings are only acceptable when the physical object really is shared.
// A matching colour, mechanism, or broad category alone is insufficient.
function duplicate(file) {
  const examples = {
    "Longsword_Icon.png": "Меч и числовые варианты оружия до выбора основы.",
    "MISC_Arrow_Faded.png": "Стрела и варианты боеприпаса до выбора основы.",
    "Wand_Faded.webp": "Один вид волшебной палочки с тремя бонусами.",
    "Candle_Icon.png": "Обычная и ритуальная свечи.",
    "Crystal_Ball_Faded.png": "Сфера и магические шары с разными свойствами.",
    "Item_WPN_HUM_Wand_B_0_Faded.png": "Обычный и зачарованный жезлы.",
    "Magic_Staff_B_Icon.png": "Обычный и лечащий посохи.",
    "Item_S_HAG_Wand_SummonHusband_Faded.png": "Обычная и зачарованная палочки.",
    "Moonlantern_Icon.png": "Обычный и волшебный фонари.",
    "Rope_Faded.png": "Моток с разным материалом и свойствами.",
    "Instrument_Horn_Icon.png": "Обычный рог и магический рог разрушения.",
    "Instrument_PanFlute_Icon.png": "Обычный и зачарованный многоствольный инструмент.",
    "Instrument_Flute_Icon.png": "Цилиндрическая флейта с отверстиями. У свирели указано свойство призыва крыс.",
    "GEM_Sapphire_Faded.png": "Синий округлый камень. У Йоун заметны грани вместо гладкой поверхности. В подписях различаются призыв и МДР.",
    "GEM_Diamond_Faded.png": "Светлый ромбический алмаз. Голубой оттенок соответствует камню силы. Жёлтый оттенок камня земли есть только в подписи.",
    "GEM_Ruby_Faded.png": "Тёмно-красный камень. Форма капли ближе к корунду, чем к сфере проворства. Сферической огранки в этом цвете не найдено. В строках различаются призыв и ЛОВ.",
    "Crystal_Fluorite_Shard_Faded.png": "Светлый прозрачный кристалл с вытянутыми концами. Зрение и отсутствие потребности в пище указаны в разных строках.",
    "Aspect_of_the_Beast_Stallion_Icon.webp": "Силуэт лошади. Вид и назначение указаны словами.",
    "Belts_Unfaded_Icon.png": "Один тип пояса. Различия в названии и значении характеристики.",
    "Longsword_PlusTwo_Icon.png": "На этапе выбора два магических меча с одной основой.",
    "Scale_Mail_PlusTwo_Icon.png": "Чешуйчатый доспех. Варианты подписаны с сопротивлением.",
    "Feather_Token_Faded.png": "Вид пера общий до его применения.",
    "Lumps_War_Horn_Icon.png": "Рог одного вида с разным материалом и эффектом.",
    "POT_Potion_of_Healing_Faded.png": "По правилам яд маскируется под зелье лечения.",
    "Book_Parchment_D_Faded.png": "Свиток. Круг, Сл и атака подписаны отдельно.",
    "Planetar_Feather_Icon.png": "До применения это одно и то же перо. Превращение указано в строке.",
    "Misc_Needle_Faded.png": "Игла. Принадлежность к инструментам или боеприпасам подписана.",
    "Quill_Faded.png": "Писчее перо представляет также набор каллиграфа.",
    "Magnifying_Glass_Faded.png": "Лупа представляет также инструменты ювелира.",
    "Incense_Bowl_B_Unfaded.png": "Чаша для воскурения на углях.",
    "Filigreed_Feywild_Bell_faded.png": "Колокольчик. Волшебное свойство названо отдельно.",
    "Guild_Ring_Faded.png": "Кольцо с гравировкой. Волшебное свойство указано словами.",
    "Hook_Icon.png": "Крюк и комплект для подъёма с таким крюком.",
    "Pouch_Unfaded.png": "Мешочек с двойным шнурком, свойство обозначено словами.",
    "Gales_Pouch_Icon.png": "Коричневый кожаный подсумок, в названии указано назначение.",
    "Small_Traveling_Chest_A_Unfaded.webp": "Деревянный дорожный футляр. Название отличает набор дипломата от контейнера для болтов.",
    "Book_Parchment_N_Item_Icon.png": "Четыре размера одного летающего ковра с разной грузоподъёмностью. Размер дан в подписи.",
    "Maul_Faded.png": "Тяжёлый молот. У боевого отдельно показан урон.",
    "Leather_Pouch_A_Faded.webp": "Общая упаковка. Надпись различает инструменты и волшебные фокусы.",
    "Leather_Pouch_Old_Faded.webp": "Кожаная сумка с клапаном. Подпись отличает набор от волшебной вещи.",
    "Backpack_A_Faded.png": "Рюкзак и походный набор в таком рюкзаке.",
    "Alchemy_Pouch_Faded.webp": "Сумка с вышивкой. Назначение подписано отдельно.",
    "Pouch_A_Faded.webp": "Узелок. Песок и бобы указаны словами.",
    "Iron_Bowl_Faded.png": "Металлическая миска отдельно и в составе столового набора.",
    "GEM_Pearl_Faded.png": "Круглая светлая бусина. В названии указано назначение.",
    "Moonblade_Faded.png": "Светящиеся клинки с различными магическими свойствами.",
  };
  return examples[file] ?? null;
}

async function inventory({ p, tap, loc, report, check, close, dialog, decode, snap }) {
  await tap("Вещи");
  await tap("+ Добавить");
  const rows = loc(".catalog-item");
  const observed = {};
  for (const catalog of ["equipment", "magicItems"]) {
    if (catalog === "magicItems") {
      await tap("Магические");
      await p.getByLabel("Редкость").selectOption("all");
      report.actions.push("Все редкости");
    }
    const list = gear.filter(x => x.catalog === catalog && !x.groupOnly);
    await expect(rows).toHaveCount(list.length);
    await decode();
    const actual = await rows.evaluateAll(async elements => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 42;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      return Promise.all(elements.map(async node => {
        const art = node.querySelector(".game-art");
        const img = art.querySelector("img");
        const title = node.querySelector(".game-row-title").innerText;
        const detail = node.querySelector(".game-row-detail")?.innerText;
        const info = { id: art.dataset.art.slice(5), title, detail, error: art.dataset.artError,
          width: art.clientWidth, height: art.clientHeight };
        if (!img) return info;
        const w = img.naturalWidth, h = img.naturalHeight;
        const scale = 42 / Math.max(w, h);
        ctx.clearRect(0, 0, 42, 42);
        ctx.drawImage(img, (42 - w * scale) / 2, (42 - h * scale) / 2, w * scale, h * scale);
        const data = ctx.getImageData(0, 0, 42, 42).data;
        const hash42 = new Uint8Array(await crypto.subtle.digest("SHA-256", data)).toHex();
        const rect = img.getBoundingClientRect();
        return { ...info, hash42, src: img.currentSrc.split("/").at(-1), naturalWidth:w, naturalHeight:h,
          renderedWidth: rect.width, renderedHeight: rect.height };
      }));
    });
    expect(actual.map(x => x.id).sort()).toEqual(list.map(x => x.id).sort());
    for (const actualRow of actual) {
      const { id, title, detail, width, hash42, error, src } = actualRow;
      const row = list.find(x => x.id === id);
      const key = "item:" + id;
      const file = index[key];
      expect(title.startsWith(row.name), id).toBe(true);
      expect(width, id).toBeGreaterThanOrEqual(40);
      expect(width, id).toBeLessThanOrEqual(44);
      const hint = gearLabels[id];
      if (typeof hint === "string") expect(detail, id).toContain(hint);
      else if (hint) {
        const visible = detail.replace(/\s+/g, " ");
        switch (hint.kind) {
          case "scale":
            expect(visible, id).toContain("КД +1");
            expect(visible, id).toContain("Сопротивление " + hint.resistance);
            break;
          case "scroll":
            expect(visible, id).toContain("Сл " + hint.dc);
            expect(visible, id).toContain("+" + hint.bonus);
            break;
          case "whip":
            expect(visible, id).toContain("Парящий кнут");
            expect(visible, id).toContain(hint.formula);
            expect(visible, id).toContain("силовое поле");
            expect(visible, id).toContain("+" + hint.bonus);
            break;
          case "horn":
            expect(visible, id).toContain(hint.count + "к4 + " + hint.count);
            expect(visible, id).toContain("Берсерки");
            if (hint.requirement) expect(visible, id).toContain(hint.requirement);
            break;
          case "reaction":
            expect(visible, id).toContain("Реакция");
            expect(visible, id).toContain(hint.description);
            break;
          case "regeneration":
            expect(visible, id).toContain(String(hint.amount));
            expect(visible, id).toContain("Лечение");
            expect(visible, id).toContain(hint.when);
            break;
        }
      }
      if (id.startsWith("barding-")) expect(detail, id).toContain("Для животного");
      expect(file, id).toBeTruthy();
      expect(error, id).toBeUndefined();
      expect(actualRow.height, id).toBe(width);
      expect([actualRow.renderedWidth, actualRow.renderedHeight], id).toEqual([width, width]);
      expect([actualRow.naturalWidth, actualRow.naturalHeight], id).toEqual([pixels[file].width, pixels[file].height]);
      expect(src, id).toBe(packedName(file, hashes[file]));
      expect(hash42, id).toBe(pixels[file].hash42);
      const { status, source, reason, review, origin, motif, previous, previousStatus } = bindings[key];
      expect(["pending", "rejected"], id).not.toContain(status);
      expect(source, id).toBeTruthy();
      observed[id] = {
        catalog, ...actualRow, file, status, origin, previous, previousStatus, source,
        reason: reason || review || motif || row.rationale, sha256: pixels[file].sha256,
      };
    }
    await expectNoOverflow(p, catalog);
    await expectNoGarbage(p, catalog);
    // Preserve the real phone layout. Each annotated row must fit in at least
    // one screenshot unobscured by the sticky search controls.
    let first = 0;
    while (first < actual.length) {
      const visible = await rows.evaluateAll((els, start) => {
        const body = els[0].closest(".sheet-body");
        const top = body.querySelector(".item-catalog-filters").getBoundingClientRect().bottom;
        const bottom = body.getBoundingClientRect().bottom;
        body.scrollTop += els[start].getBoundingClientRect().top - top - 9;
        const ids = [];
        for (const row of els.slice(start)) {
          const rect = row.getBoundingClientRect();
          const x = rect.x + 18, y = rect.y + rect.height / 2;
          if (rect.top < top || rect.bottom > bottom || !row.contains(document.elementFromPoint(x, y))) break;
          ids.push(row.querySelector(".game-art").dataset.art.slice(5));
        }
        return ids;
      }, first);
      expect(visible.length, actual[first].id).toBeGreaterThan(0);
      const tag = catalog + "-" + String(1 + first).padStart(3, "0");
      await snap(tag, { ids: visible });
      for (const id of visible) observed[id].screenshot = tag + ".png";
      first += visible.length;
    }
  }
  report.rows = observed;
  report.excluded = gear.filter(x => x.groupOnly).map(x => x.id);
  report.gaps = Object.values(observed).filter(x => !x.file).map(x => x.id);
  expect(report.gaps).toEqual([]);
  expect(report.excluded).toHaveLength(21);
  expect(Object.keys(observed)).toHaveLength(578);
  expect(Object.values(observed).filter(row => row.origin === "mobile-art.json")).toHaveLength(60);
  const groups = Object.groupBy(Object.values(observed).filter(x => x.file), x => x.file);
  report.shared = Object.fromEntries(Object.entries(groups).filter(([, rows]) => rows.length > 1).map(([file, rows]) => {
    const ids = rows.map(row => row.id);
    const reason = ids.some(id => id.startsWith("barding-")) ? "Один вид доспеха. Для скакуна есть отдельная пометка." : duplicate(file);
    return [file, { ids, reason: reason ?? "Нужно пересмотреть общий рисунок.", needsReview: !reason }];
  }));
  expect(Object.entries(report.shared).filter(([, row]) => row.needsReview)).toEqual([]);
  await close();
  const weapon = loc('[data-gear-uid="psy"] .game-row-main');
  await tap(weapon);
  await check("enlarged", dialog, "item:dagger", "blade");
  expect(report.observations.at(-1).width).toBeGreaterThanOrEqual(64);
  await close();
  await p.reload();
  await tap("Вещи");
  await check("reopened", weapon, "item:dagger", "blade");
}

try {
  await run("dagger", ["ART-02"], leo, async ({ tap, loc, dialog, close, hold, check, p, face, state }) => {
    const blade = (name, scope) => check(name, scope, "item:dagger", "blade");
    await tap("Вещи");
    const pack = loc('[data-gear-uid="psy"] .game-row-main');
    await blade("inventory", pack);
    await tap(pack);
    await blade("details", dialog);
    await close();
    await tap("Бой");
    const weapon = loc('[data-attack="psy"] .game-row-main');
    await blade("attack", weapon);
    await hold(weapon);
    await blade("rule", dialog);
    await close();
    await face(20, 11);
    await tap(weapon);
    await blade("hit", dialog);
    expect((await state()).history[0].total).toBe(17);
    await tap(loc(".roll .hit"));
    await blade("damage", dialog);
    await p.reload();
    await tap("Бой");
    await blade("reopened", weapon);
  });
  await run("magic", ["ART-02"], mira, async ({ tap, loc, dialog, close, check, p, state }) => {
    const fire = (name, scope) => check(name, scope, "spell:fireball", "fire");
    await tap("Бой");
    const row = loc('.game-row-main:has([data-art="spell:fireball"])').first();
    const info = row.locator("..").locator(".game-row-info");
    const cast = dialog.getByRole("button", { name:"Наложить и бросить 8к6", exact:true });
    const before = await state();
    await fire("battle", row);
    await check("bolt", loc(".personal-combat"), "spell:fire-bolt", "Fire_Bolt");
    await tap(info);
    await fire("rule", dialog);
    await expect(dialog.getByRole("button", { name:/^(Наложить|Бросить|К применению)/ })).toHaveCount(0);
    const readIcon = await dialog.locator('[data-art="spell:fireball"] img').first().getAttribute("src");
    await close();
    expect(await state()).toEqual(before);
    await tap("Магия");
    await fire("book", row);
    await tap("Подготовка");
    const expand = loc('.rest-book .rest-die[aria-expanded=false]');
    if (await expand.count()) await tap(expand);
    await fire("prepare", dialog);
    await close();
    await tap("Бой");
    await tap(row);
    await expect(cast).toBeVisible();
    await expect(dialog.locator('[data-art="spell:fireball"] img').first()).toHaveAttribute("src", readIcon);
    expect(await state()).toEqual(before);
    await tap(cast);
    await fire("damage", dialog);
    const charged = before.slotsUsed.slice();
    charged[2]++;
    expect((await state()).slotsUsed).toEqual(charged);
    await p.reload();
    await tap("Бой");
    await tap("III");
    await expect(row.locator("..")).toHaveAttribute("data-muted", /.+/);
    await fire("spent", row);
    expect((await state()).slotsUsed).toEqual(charged);
  });
  await run("cloak", ["GEARART-04"], leo, async ({ p, tap, loc, dialog, check, snap }) => {
    const entry = loc('[data-gear-uid="cloak"]');
    const toggle = entry.locator(".gear-equipped input");
    const cloak = (tag, scope = entry) => check(tag, scope, "item:cloak-of-protection", "Cloak_Of_Protection_Faded");
    await tap("Вещи");
    await cloak("start");
    await tap(toggle);
    await expect(toggle).not.toBeChecked();
    await cloak("off");
    await tap("Бой");
    await expect(loc(".vital-ac")).toContainText("16");
    await snap("unarmoured");
    await tap("Вещи");
    await tap(toggle);
    await expect(toggle).toBeChecked();
    await cloak("on");
    await p.reload();
    await tap("Вещи");
    await tap(entry.locator(".game-row-main"));
    await cloak("detail", dialog);
    await tap("Показать расчёт");
    const breakdown = await dialog.locator(".breakdown").filter({ hasText: /Защита без доспехов/ }).innerText();
    expect(breakdown.match(/Плащ защиты/g)).toHaveLength(1);
    expect(breakdown).toContain("17");
    await snap("armour", { breakdown });
  });
  await run("catalog", ["GEARART-06"], leo, inventory);
} finally {
  await browser.close();
}
