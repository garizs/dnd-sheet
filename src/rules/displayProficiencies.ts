import type { Catalog } from "../data/catalog";
import type { Sheet } from "./derive";

export function displayProficiencies(catalog: Catalog, sheet: Sheet) {
  const redundant = new Set<string>();
  const entries = catalog.ref.proficiencies;
  for (const key of sheet.profs) {
    const info = entries[key];
    if (!info) continue;
    if (sheet.profs.has("all-armor") && ["light-armor", "medium-armor", "heavy-armor"].includes(key)) {
      redundant.add(info.name);
    } else if (info.type === "Weapons" && info.ref) {
      const weapon = catalog.equipment[info.ref]?.weapon;
      if (weapon && sheet.profs.has(weapon.cat + "-weapons")) redundant.add(info.name);
    }
  }
  return {
    ...sheet.profNames,
    armor: sheet.profNames.armor.filter(name => !redundant.has(name)),
    weapons: sheet.profNames.weapons.filter(name => !redundant.has(name)),
  };
}
