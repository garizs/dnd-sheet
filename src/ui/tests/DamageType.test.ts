import { expect, it } from "vitest";
import { catalog } from "../../data/catalog";
import { damageColor, damageId } from "@garizs/dnd-ui/damage";

it("normalizes Russian damage grammar and preserves ambiguous compound types", () => {
  expect(damageId("излучением")).toBe("radiant");
  expect(damageId("некротический")).toBe("necrotic");
  expect(damageId("силовым полем")).toBe("force");
  expect(damageId("fire")).toBe("fire");
  expect(damageId("огнём и холодом")).toBeUndefined();
  expect(damageId("неизвестный")).toBeUndefined();
  expect(damageId()).toBeUndefined();
});

it("gives every damage type a distinct color with light and dark variants", () => {
  const values = catalog.ref.damageTypes.map((x) => damageColor(x.id));
  expect(new Set(values).size).toBe(catalog.ref.damageTypes.length);
  values.forEach((x) => expect(x).toMatch(/^light-dark\(#[\da-f]{6}, #[\da-f]{6}\)$/));
});
