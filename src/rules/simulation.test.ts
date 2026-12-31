import { describe, expect, it } from "vitest";
import { blankCharacter } from "./character";
import { normalizeCharacter } from "../state/saves";

describe("simulation: concentration throughout a session", () => {
  it("older concentration saves remain readable; invalid saved slot values are rejected", () => {
    const c = blankCharacter();
    c.concentration = "hex";
    expect(normalizeCharacter(JSON.parse(JSON.stringify(c))).concentrationSlot).toBeUndefined();
    for (const concentrationSlot of [-1, 1.5, 10, "3"]) {
      expect(() => normalizeCharacter({ ...c, concentrationSlot })).toThrow(/concentrationSlot/);
    }
  });
});
