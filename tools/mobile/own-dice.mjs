// The player's own dice: who rolls is chosen by a tile in «Следующий к20»,
// a roll is entered in the window of dice, the same as at the table.
import { expect } from "@playwright/test";

/** `root` holds the tiles. "hand": the player enters what fell, "table": the sheet rolls. */
export const diceMode = (root, mode = "hand") => root.locator('[data-dice-mode="' + mode + '"]').tap();

const window_ = page => page.locator("dialog[open] [data-dice-entry]");

/** What every part of the roll asks for, read from the window: «2к6 + 3» and its bounds. */
async function parts(dice) {
  const texts = await dice.locator("[data-heap]").evaluateAll(heaps => heaps.map(heap =>
    heap.querySelector(".ui-dice-need strong")?.textContent ?? ""));
  return texts.map(text => {
    let flat = 0, count = 0, most = 0;
    for (const [, sign, n, d] of text.replaceAll(" ", "").matchAll(/([+−-]?)(\d*)(?:к(\d+))?(?=[+−-]|$)/g)) {
      if (d) { count += Number(n || 1); most += Number(n || 1) * Number(d); }
      else if (n) flat += (sign && sign !== "+" ? -1 : 1) * Number(n);
    }
    return { text, flat, min: count + flat, max: most + flat, dice: count };
  });
}

/** A d20 or the die of an effect takes its faces, one for all dice if only one is named.
 * Damage takes the total with bonuses, as the player counts it at the table. A total that
 * cannot fall is typed and left in the window, so that the refusal is seen. */
export async function enterDice(page, ...values) {
  const dice = window_(page);
  await expect(dice).toBeVisible();
  const done = dice.locator("[data-done]");
  if (await dice.locator("[data-by-sum], [data-slot=sum]").count()) {
    const need = await parts(dice);
    let spare = values[0] - need.reduce((sum, p) => sum + p.min, 0);
    for (const [i, p] of need.entries()) {
      if (!p.dice) continue;
      const heap = dice.locator('[data-heap="' + i + '"]');
      if (!await heap.locator("[data-slot=sum]").count()) await heap.locator("[data-by-sum]").tap();
      // The last part with dice takes what is left, so that too much or too little is refused.
      const last = need.slice(i + 1).every(x => !x.dice);
      const share = last ? spare : Math.max(0, Math.min(spare, p.max - p.min));
      spare -= share;
      await heap.locator("[data-slot=sum]").tap();
      for (const digit of String(p.min - p.flat + share)) await dice.locator('[data-digit="' + digit + '"]').tap();
    }
  } else {
    const cells = dice.locator(".ui-dice-cell");
    for (let i = 0; i < await cells.count(); i++) {
      await cells.nth(i).tap();
      await dice.locator('[data-face-key="' + (values[i] ?? values[0]) + '"]').tap();
    }
  }
  if (await done.isEnabled()) await done.tap();
}

/** The parts of a damage roll: [type, «1к8 + 2»] each, and the bounds of the whole total. */
export async function expectDice(page, expected, min, max) {
  const dice = window_(page);
  await expect(dice.locator("[data-heap]")).toHaveCount(expected.length);
  for (const [i, [type, formula]] of expected.entries()) {
    const heap = dice.locator('[data-heap="' + i + '"]');
    await expect(heap.locator('[data-art="damage:' + type + '"]').first()).toBeVisible();
    await expect(heap.locator(".ui-dice-need strong").first()).toHaveText(formula);
  }
  if (min === undefined) return;
  const need = await parts(dice);
  expect([need.reduce((sum, p) => sum + p.min, 0), need.reduce((sum, p) => sum + p.max, 0)]).toEqual([min, max]);
}
