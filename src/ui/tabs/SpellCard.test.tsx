import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { catalog } from "../../data/catalog";
import { blankCharacter } from "../../rules/character";
import { derive } from "../../rules/derive";
import { TableProvider } from "../../table/bridge";
import { SpellCard } from "./MagicTab";

const c = blankCharacter();
c.classes = [{ classId: "wizard", subclassId: null, level: 3, hpRolls: [] }];
const sheet = derive(c);

function card(id: string, fixedSlot?: number) {
  const spell = catalog.spells[id];
  const l = { spell, classId: "wizard", prepared: true, always: false, prepares: true, fixedSlot };
  return <SpellCard c={c} sheet={sheet} l={l} onClose={() => {}} />;
}

function connectedCard(id: string) {
  return <TableProvider value={{ seated: true }}>{card(id)}</TableProvider>;
}

it("shows the Russian magic missile rule in both modes", () => {
  const spell = catalog.spells["magic-missile"];
  const offline = renderToStaticMarkup(card(spell.id));
  const connected = renderToStaticMarkup(connectedCard(spell.id));
  for (const html of [offline, connected]) {
    expect(html).toContain("Все дротики ударяют одновременно");
    expect(html).toContain("заклинание создаёт на один дротик больше за каждый уровень ячейки выше 1");
    expect(html).toContain("Книга игрока");
  }
});

// PHB RU, с. 217. Тот же повторный спасбросок в границе до 12 уровня (nightmare в Core).
it("Воображаемый убийца показывает повторный спасбросок и урон в конце хода", () => {
  for (const view of [card("phantasmal-killer"), connectedCard("phantasmal-killer")]) {
    const html = renderToStaticMarkup(view);
    expect(html).toMatch(/в конце каждого своего хода[^.]+спасброске Мудрости/i);
    expect(html).toContain("4к10 урона психической энергией");
    expect(html).toContain("При успехе заклинание заканчивается");
  }
});
