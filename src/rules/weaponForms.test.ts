import { expect, it } from "vitest";
import { weaponForms } from "@garizs/dnd-core/weapons";
import { catalog } from "../data/catalog";

it("PHB RU, с. 107, 146–149, XGE RU, с. 39. Формы оружия договора совпадают со снаряжением листа", () => {
  const bows = ["shortbow", "longbow", "crossbow-light", "crossbow-heavy"];
  const fromSheet = catalog.equipmentList.filter(w => w.weapon?.range === "melee" || bows.includes(w.id))
    .map(({ id, name, weapon }) => ({ id, name, weapon }));
  expect(fromSheet).toHaveLength(32);
  expect(weaponForms).toEqual(fromSheet);
});
