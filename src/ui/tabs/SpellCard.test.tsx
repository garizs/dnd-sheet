import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { catalog } from "../../data/catalog";
import { blankCharacter } from "../../rules/character";
import { derive } from "../../rules/derive";
import { computeSpell } from "../../rules/spellcalc";
import { TableProvider } from "../../table/bridge";
import { SpellCard } from "./MagicTab";

it("keeps the original SRD citation in a separate disclosure when targeting at a table", () => {
  const c = blankCharacter();
  c.classes = [{ classId: "wizard", subclassId: null, level: 3, hpRolls: [] }];
  const sheet = derive(c);
  const spell = catalog.spells["magic-missile"];
  const l = { spell, classId: "wizard", prepared: true, always: false, prepares: true };
  const citation = computeSpell(spell, c, sheet, { classId: l.classId }).cite!;
  const card = <SpellCard c={c} sheet={sheet} l={l} onClose={() => {}} />;
  const offline = renderToStaticMarkup(card);
  expect(offline).toContain(citation);
  expect(offline).toContain(spell.en);

  const connected = renderToStaticMarkup(
    <TableProvider value={{ Combat: () => null, Spell: () => <button>Применить за столом</button> }}>{card}</TableProvider>,
  );
  const [main, description] = connected.split("<summary>Описание заклинания</summary>");
  expect(main).toContain("Применить за столом");
  expect(main).toContain(spell.name);
  expect(main.replace(/<[^>]*>/g, "")).not.toMatch(/[a-z]{4}/i);
  const [translated, original] = description.split("<summary>Оригинал на английском</summary>");
  expect(translated).toContain(spell.desc[0]);
  expect(translated).not.toContain(citation);
  expect(original).toContain(citation);
  expect(original).toContain(spell.en);
});
