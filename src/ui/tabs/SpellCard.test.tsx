import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { catalog } from "../../data/catalog";
import { blankCharacter } from "../../rules/character";
import { derive } from "../../rules/derive";
import { computeSpell, SPELL_OVERRIDES } from "../../rules/spellcalc";
import { TableProvider } from "../../table/bridge";
import { SpellCard, SpellPreview } from "./MagicTab";

const c = blankCharacter();
c.classes = [{ classId: "wizard", subclassId: null, level: 3, hpRolls: [] }];
const sheet = derive(c);

function card(id: string, fixedSlot?: number) {
  const spell = catalog.spells[id];
  const l = { spell, classId: "wizard", prepared: true, always: false, prepares: true, fixedSlot };
  return <SpellCard c={c} sheet={sheet} l={l} onClose={() => {}} />;
}

function connectedCard(id: string) {
  return <TableProvider value={{ Combat: () => null, Spell: () => <button>Применить за столом</button> }}>{card(id)}</TableProvider>;
}

it("shows the Russian magic missile rule and its calculated darts in both modes", () => {
  const spell = catalog.spells["magic-missile"];
  const offline = renderToStaticMarkup(card(spell.id));
  const connected = renderToStaticMarkup(connectedCard(spell.id));
  for (const html of [offline, connected]) {
    expect(html).toContain("3 × (1к4 + 1)");
    expect(html).toContain("Все дротики ударяют одновременно");
    expect(html).toContain("заклинание создаёт на один дротик больше за каждый уровень ячейки выше 1");
    expect(html).toContain("Книга игрока");
  }
  expect(connected).toContain("Применить за столом");
  expect(connected).toContain("<summary>Описание заклинания</summary>");
  expect(renderToStaticMarkup(card(spell.id, 2))).toContain("4 × (1к4 + 1)");
});

it.each(Object.entries(SPELL_OVERRIDES))("keeps English %s data available without rendering it in spell views", (id, override) => {
  const spell = catalog.spells[id];
  const result = computeSpell(spell, c, sheet, { classId: "wizard" });
  expect(result.cite).toEqual(override.cite);
  expect(spell.en).toMatch(/[a-z]{3}/i);
  expect(spell.tr).toBe(true);

  const preview = <SpellPreview c={c} spell={spell} caster={sheet.casting[0]} />;
  for (const view of [card(id), connectedCard(id), preview]) {
    const html = renderToStaticMarkup(view);
    expect(html).not.toContain(spell.en);
    expect(html).not.toContain(override.cite);
    expect(html).not.toContain("Оригинал на английском");
    expect(html).toContain("Книга игрока");
    expect(html.replace(/<[^>]*>/g, "")).not.toMatch(/[a-z]{4}/i);
  }
});

it("shows the end-of-turn save for Weird, as in the SRD 5.1", () => {
  const html = renderToStaticMarkup(card("weird"));
  expect(html).toContain("в конце каждого хода испуганного существа");
  expect(html).toContain("4к10 урона психической энергией");
});
