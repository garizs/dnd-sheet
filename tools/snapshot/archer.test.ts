import { expect, it } from "vitest";
import { installPage } from "./dom";
import { freeze } from "./freeze";
import type { HeroFile } from "./program";

// XGE RU, с. 20. PHB RU, с. 290.
it("Пронзающая стрела. Стрелок-чародей 11-го уровня из слепка", async () => {
  const unfreeze = freeze();
  try {
    installPage();
    const [{ restore }, { readHero }, { enter, offers }, { setManualCondition }] =
      await Promise.all([import("./program"), import("./read"), import("../../src/test/play"), import("../../src/rules/vitals")]);
    const [file] = Object.values(import.meta.glob<HeroFile>("../../data/snapshot/heroes/fighter/arcane-archer.json", { eager: true, import: "default" }));
    const arrow = "arcane-shot-piercing-arrow";
    for (const bow of [false,true]) for (const incapacitated of [false,true]) {
      const c = restore(file["11"].hero);
      if (bow) {
        c.inventory = c.inventory.filter(i => !["whip","blowgun"].includes(i.baseId ?? ""));
        c.inventory.push({ uid:"bow", baseId:"longbow", equipped:true, magicId:null, custom:null, attuned:false, qty:1 });
      }
      if (incapacitated) setManualCondition(c,"incapacitated",true);
      const snap = readHero(c);
      expect(snap.owned).toContain("skill:" + arrow);
      if (!incapacitated) expect(enter(c)).toBe(true);
      const row = offers(c).find(k => k.art === arrow && !k.reason);
      if (!bow || incapacitated) expect(row).toBeUndefined();
      else {
        expect(row?.costs).toEqual(expect.arrayContaining([
          expect.objectContaining({kind:"attack", count:1}),
          expect.objectContaining({kind:"pool", count:1}),
        ]));
      }
      const enabled = Object.values(snap.acts ?? {}).some(a => a.number === "skill:" + arrow && !a.blocked);
      expect(enabled).toBe(bow && !incapacitated);
    }
  } finally { unfreeze(); }
}, 60_000);

