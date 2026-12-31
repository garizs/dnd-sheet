import { describe, expect, it } from "vitest";
import progression from "../../data/progression/levels.md?raw";
import resourceIndex from "../../data/progression/resources.md?raw";
import { catalog } from "../data/catalog";

// Freeze the scope and the expected rules independently of the generated game data.
// Compare names against the checked-in contract, never regenerate it in this test.
const paths: Record<string, { die: number; selection: number }> = {
  barbarian: { die: 12, selection: 3 }, bard: { die: 8, selection: 3 },
  cleric: { die: 8, selection: 1 }, druid: { die: 8, selection: 2 },
  fighter: { die: 10, selection: 3 }, monk: { die: 8, selection: 3 },
  paladin: { die: 10, selection: 3 }, ranger: { die: 10, selection: 3 },
  rogue: { die: 8, selection: 3 }, sorcerer: { die: 6, selection: 1 },
  warlock: { die: 8, selection: 1 }, wizard: { die: 6, selection: 2 },
  artificer: { die: 8, selection: 3 },
};

function contract(id: string) {
  const section = progression.split('<a id="' + id + '"></a>')[1].split("<a id=")[0];
  const rows = [...section.matchAll(/^\| (\d+) \| \+(\d+) \| (.*?) \| (.*?) \| (.*?) \|$/gm)]
    .map(([, n, pb, , , names]) => ({ level: +n, pb: +pb, names: names === "—" ? "" : names }));
  const subclasses = [...section.matchAll(/^\| [^|]*\x60([\w-]+)\x60 \| (.*?) \|$/gm)].map(([, sub, text]) => {
    const gains = new Map([...text.matchAll(/\*\*(\d+)\*\* (.*?)(?= · \*\*|$)/g)].map(([, n, names]) => [+n, names]));
    return { sub, gains };
  });
  return { id, rows, subclasses };
}

const contracts = Object.keys(paths).map(contract);

// Resource thresholds outside the class table. Read the reviewed rows for
// feature-owned pools and personal action uses, including their reset errata.
// Races and feats have no class level, they are checked elsewhere.
const pools = resourceIndex.split(/^## /m).filter(section =>
  /^(Особые запасы|Личные применения приёма)\r?\n/.test(section)).flatMap(section =>
  section.split(/\r?\n/).filter(row => row.startsWith("| ") && /\x60/.test(row) && !/\x60(?:trait|feat):/.test(row.split("|")[2])).map(row => {
    const [, name, source, amount, recovery] = row.split("|").map(s => s.trim());
    const key = (cell: string) => cell.match(/\x60([^\x60]+)\x60/)![1];
    const [formula, dice] = amount.split(" · ");
    return { id: key(name), feature: key(source), formula, dice, recovery };
  }));

describe("progression · single class · 2014", () => {
  it("has the exact classes, 260 levels and 108 paths in the approved contract", ({ task }) => {
    Object.assign(task.meta, { resourceIds: pools.map(p => p.id) });
    expect(catalog.classList.map(c => c.id).sort()).toEqual(Object.keys(paths).sort());
    expect(contracts.flatMap(c => c.rows)).toHaveLength(260);
    expect(contracts.flatMap(c => c.subclasses)).toHaveLength(108);
    expect(pools).toHaveLength(166);
    for (const { id, rows, subclasses } of contracts) {
      expect(rows.map(row => row.level)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
      expect(subclasses.map(x => x.sub).sort(), id).toEqual([...catalog.classes[id].subclasses].sort());
      for (const { sub, gains } of subclasses) {
        expect(catalog.subclasses[sub].class).toBe(id);
        expect([...gains.keys()][0], sub).toBe(paths[id].selection);
      }
    }
  });
});
