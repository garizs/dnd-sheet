import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { blankCharacter } from "../../rules/character";
import { ItemInfo } from "./ItemInfo";

it("offers the own effect of a weapon in hand once", () => {
  const c = { ...blankCharacter(), inventory: [{ uid: "w", baseId: "rapier", magicId: null, custom: null, qty: 1, equipped: true, attuned: false,
    stats: { effect: "Звенит, когда рядом ложь.", effectDice: "1к4" } }] };
  const words = renderToStaticMarkup(<ItemInfo c={c} uid="w" onClose={() => {}}/>).replace(/<[^>]*>/g, "\n");
  expect(words.match(/Бросить эффект/g)).toHaveLength(1);
});
