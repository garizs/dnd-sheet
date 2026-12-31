import { expect, it } from "vitest";
import lists from "../../data/verify/spell-lists.json";
import { catalog } from "./catalog";

const ids = (row: string) => row.split(" ");

it("every class has exactly the spells of its books", () => {
  const classes = new Map<string, Set<string>>();
  for (const book of Object.values(lists.classes)) for (const [classId, row] of Object.entries(book)) {
    const known = classes.get(classId) ?? classes.set(classId, new Set()).get(classId)!;
    for (const id of ids(row)) known.add(id);
  }
  const diff = [...classes].flatMap(([classId, wanted]) => [
    ...[...wanted].filter(id => !catalog.spells[id]?.classes.includes(classId)).map(id => `${classId}: нет ${id}`),
    ...catalog.spellList.filter(s => s.classes.includes(classId) && !wanted.has(s.id)).map(s => `${classId}: лишнее ${s.id}`),
  ]);
  expect(diff).toEqual([]);
  expect([...classes.keys()].sort()).toEqual([...new Set(catalog.spellList.flatMap(s => s.classes))].sort());
});

it("every subclass gives the spells of its book at the right level", () => {
  const made: Record<string, Record<string, string>> = {};
  for (const { id, spells } of Object.values(catalog.subclasses)) for (const { spell, level, feature } of spells) {
    const key = level + (feature ? " " + feature : ""), rows = made[id] ??= {};
    rows[key] = rows[key] ? rows[key] + " " + spell : spell;
  }
  expect(made).toEqual(lists.subclasses);
});
