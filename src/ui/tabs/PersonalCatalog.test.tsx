import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { classLine } from "../../App";
import { sheetBook } from "../../rules/sheetBook";
import { catalog } from "../../data/catalog";
import { blankCharacter } from "../../rules/character";
import { derive } from "../../rules/derive";
import { assertSupplement } from "../../rules/supplement";
import { CombatTab } from "./CombatTab";
import { FeaturesTab } from "./FeaturesTab";
import { listedSpells, MagicTab, SpellCard } from "./MagicTab";

// Two independently imported files may use the same extra IDs.
function wizard(theme: string) {
  const c = blankCharacter();
  c.classes = [{ classId: "wizard", subclassId: "test-school", level: 3, hpRolls: [] }];
  c.spells = [{ classId: "wizard", id: "test-light", prepared: true }];
  const proof = { tr: true, source: "phb", src: null };
  c.supplement = {
    version: 1, races: {}, subraces: {}, classes: {}, traits: {}, feats: {}, backgrounds: {},
    subclasses: {
      "test-school": {
        ...proof, id: "test-school", class: "wizard", name: "Школа " + theme, en: "Test school",
        flavor: "", desc: [], levels: [{ level: 2, features: ["test-echo"], cs: null }], spells: [],
      },
    },
    features: {
      "test-echo": {
        ...proof, id: "test-echo", class: "wizard", subclass: "test-school", level: 2,
        name: "Эхо " + theme, en: "Test echo", desc: ["Вы издаёте звук."],
        parent: null, choice: null, invocations: null, prereq: null,
      },
    },
    acts: {
      "test-echo": { economy: "bonus", name: "Зов " + theme, summary: "Издайте звук." },
    },
    spells: {
      "test-light": {
        ...proof, id: "test-light", name: "Свет " + theme, en: "Test light", school: "evocation",
        level: 1, classes: ["wizard"], subclasses: [], cast: "1 действие", dur: "1 минута",
        conc: true, ritual: false, desc: ["Вы создаёте свет."], higher: null, range: "На себя",
        comp: ["В"], mat: null, attack: null, save: null, aoe: null, heal: null, dmg: null,
      },
    },
  };
  assertSupplement(c.supplement, c);
  return c;
}

it("keeps extra subclass, action and spell cards scoped to the selected game file", () => {
  const dawn = wizard("зари");
  const night = wizard("ночи");
  night.concentration = "test-light";
  for (const [c, theme, other] of [[dawn, "зари", "ночи"], [night, "ночи", "зари"], [dawn, "зари", "ночи"]] as const) {
    const sheet = derive(c);
    const combat = renderToStaticMarkup(<CombatTab c={c} sheet={sheet} />);
    const magic = renderToStaticMarkup(<MagicTab c={c} sheet={sheet} />);
    const features = renderToStaticMarkup(<FeaturesTab c={c} sheet={sheet} />);
    const spell = listedSpells(c, sheet).find(l => l.spell.id === "test-light")!;
    const card = renderToStaticMarkup(<SpellCard c={c} sheet={sheet} l={spell} onClose={() => {}} />);
    expect(classLine(c)).toContain("Школа " + theme);
    expect(features).toContain("Эхо " + theme);
    expect(combat).toContain("Зов " + theme);
    expect(combat).toContain("Свет " + theme);
    expect(magic).toContain("Свет " + theme);
    expect(card).toContain("Вы создаёте свет.");
    if (c.concentration) {
      expect(combat).toContain('aria-label="Прервать концентрацию · Свет ' + theme + '"');
      expect(combat.match(/class="effect-stop"/g)).toHaveLength(1);
      expect(magic).toContain("Концентрация: Свет " + theme);
    }
    expect(features + combat + magic).not.toContain("Свет " + other);
  }
  expect(catalog.spells["test-light"]).toBeUndefined();
  expect(catalog.classes.wizard.subclasses).not.toContain("test-school");
  expect(sheetBook().action("skill:test-echo")).toBeUndefined();
});
