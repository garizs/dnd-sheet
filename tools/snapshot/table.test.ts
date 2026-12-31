import { expect, it } from "vitest";
import { heroProfile as profileSchema, sameBuild } from "@garizs/dnd-vtt-client/protocol";
import { archived, files } from "./archive";
import type { Level } from "./program";
import { checkProfiles } from "./table-cases";

checkProfiles(0);

/** These change the hero himself: his things, choices, wounds. Everything else has to pass without a trace in the numbers. */
const lasting = /^(rage (spikes|claws|in plate|desert|sea|tundra|frenzy is over)|beast (swim|climb)|genie |pact weapon|book of shadows lost|stone |runes|infusion|infused item|other armor|burning blade|copied ritual|created slot|exhaustion|hammer of|edited items|manual maximum|all abilities|shield without|no armor|plate and shield)/;

it("sends and takes back every state the sheet knows", async () => {
  const [program, states, { derive }, { heroProfile }, file, { settled }] = await Promise.all([
    import("./program"), import("./states"), import("../../src/rules/derive"), import("../../src/table/profile"),
    import("../../src/table/heroFile"), import("../../src/table/settled")]);
  const heroes = files.flatMap(file => Object.entries(archived(file)).map(([level, x]) => ({ file, level, x })));
  // Только исходный профиль для сравнения. Каждое состояние включаем на отдельной копии.
  const clean = new WeakMap<Level, ReturnType<typeof heroProfile>>();
  const wrong: string[] = [], unseen: string[] = [];
  let cases = 0;
  for (const state of states.STATES) {
    let seen = 0;
    for (const { file: name, level, x } of heroes) {
      if (seen >= 2) break;
      if (!x.states[state.id]) continue;
      const rested = program.restore(x.hero), c = structuredClone(rested);
      if (state.on(c, derive(rested)) === false) continue;
      seen++; cases++;
      const where = `${state.id} · ${name} ${level}`;
      try {
        const sent = heroProfile(c);
        const checked = profileSchema.safeParse(sent);
        if (!checked.success) { wrong.push(where + ": the table refuses the profile"); continue; }
        if (!lasting.test(state.id)) {
          if (!clean.has(x)) clean.set(x, heroProfile(rested));
          if (!sameBuild(sent, clean.get(x)!)) wrong.push(where + ": the effect stays in the numbers");
        }
        const back = file.readHeroFile(file.writeHeroFile(c)).hero;
        const restored = heroProfile(back);
        if (!sameBuild(restored, sent)) wrong.push(where + ": the file changes the numbers");
        const lost = (["concentration", "exhaustion", "slotsUsed", "pactUsed", "hp"] as const).filter(k => JSON.stringify(back[k]) !== JSON.stringify(c[k]));
        if (lost.length) wrong.push(where + ": lost " + lost.join(", "));
        const names = (p: typeof sent) => p.effectLabels?.filter(e => e.name !== "С эффектами").map(e => e.name).join("|");
        if (!c.turn && !c.pendingSpell) {
          expect(names(restored)).toEqual(names(sent));
          // Поля в файле могут идти в другом порядке. Сверяем каждое, включая номер и источник.
          expect(restored.effects).toStrictEqual(sent.effects);
        }
        const once = settled(c);
        if (JSON.stringify(once) !== JSON.stringify(settled(once))) wrong.push(where + ": not settled at once");
      } catch (error) { wrong.push(where + ": " + (error as Error).message); }
    }
    if (!seen) unseen.push(state.id);
  }
  expect({ unseen, wrong }).toEqual({ unseen: [], wrong: [] });
  expect(cases).toBeGreaterThan(250);
}, 180_000);
