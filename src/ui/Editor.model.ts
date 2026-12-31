import { hpAfterLevel, totalLevel } from "@garizs/dnd-core/progression";
import { stormPath } from "@garizs/dnd-core/data/storm";
import { canChooseTerrain } from "../rules/profiles/barbarian";
import { barbarian, warrior } from "../rules/profiles/warrior";
import type { Character } from "../rules/character";
import { catalogFor } from "../data/personal";
import { staleChoices, staleOwners } from "../rules/choices";
import { derive, type Sheet } from "../rules/derive";
import { abilityImprovements } from "../rules/levelUp";
import type { Ability } from "../rules/types";

export function expiredBuild(c: Character, sheet: Sheet) {
  const stale = staleChoices(c, sheet);
  const allowed = new Set(abilityImprovements(c).map(v => v.key));
  const asi = Object.keys(c.asi).filter(key => !allowed.has(key));
  const catalog = catalogFor(c);
  const removed = asi.map(key => {
    const [id, level] = key.split(":");
    return "Улучшение · " + (catalog.classes[id]?.name ?? id) + " " + level;
  });
  return {
    summary: [staleOwners(stale), ...removed].filter(Boolean).join(", "),
    choices: Object.fromEntries(stale.map(s => [s.key, c.choices[s.key]])),
    asi: Object.fromEntries(asi.map(key => [key, c.asi[key]])),
  };
}

// Only copy fields represented in the editor. Keep every live play counter,
// note, inventory instance and history entry in its original place.
const fields = [
  "name", "player", "alignment", "raceId", "subraceId", "raceBonusChoice", "classes", "base",
  "backgroundId", "customBackground", "skills", "languages", "extraProfs", "expertise",
  "hpMethod", "asi", "choices",
] as const;

/** Whether somebody else has changed what the editor is about to write. Hits, slots and items change at the table every minute. */
export function editedElsewhere(original: Character, draft: Character, hero: Character) {
  const written = (c: Character) => [...fields.map(field => c[field]), c.hp.maxOverride, c.profiles?.warrior?.terrain, c.profiles?.warrior?.terrainLevel].map(value => JSON.stringify(value ?? null));
  const [was, mine] = [written(original), written(draft)];
  return written(hero).some((value, i) => value !== was[i] && value !== mine[i]);
}

/** At the table the GM gives a new level. Lowering one or trading it for another class stays with the player. */
export const overLevel = (c: Character, maxLevel?: number) => maxLevel !== undefined && totalLevel(c) > maxLevel;

export function finishEditing(hero: Character, draft: Character, fresh: boolean) {
  if (hero.id !== draft.id) return;
  // A copy is counted: the catalogue of an old file is kept by the object and follows its choices.
  const old = derive({ ...hero });
  const removed = expiredBuild(draft, derive(draft));
  if (hero.raceId !== draft.raceId && hero.turn) delete hero.turn.revelation;
  for (const field of fields) Object.assign(hero, { [field]: structuredClone(draft[field]) });
  for (const key of Object.keys(removed.choices)) delete hero.choices[key];
  for (const key of Object.keys(removed.asi)) delete hero.asi[key];
  // XGE RU, с. 14. Меняем только запись среды. У прочих умений своё состояние в том же профиле.
  const path = barbarian(hero), chosen = draft.profiles?.warrior?.terrain, former = hero.profiles?.warrior;
  if (!stormPath(path?.subclassId)) {
    if (former) { delete former.terrain; delete former.terrainLevel; delete former.tempest; }
  } else if (path && chosen && canChooseTerrain(hero, path.level) && (chosen !== former?.terrain || draft.profiles?.warrior?.terrainLevel === path.level)) {
    Object.assign(warrior(hero), { terrain: chosen, terrainLevel: path.level });
  } else if (path && former?.terrainLevel && former.terrainLevel > path.level) former.terrainLevel = path.level;
  hero.hp.maxOverride = draft.hp.maxOverride;
  // The hero may have been hit or exhausted since the draft was taken.
  const sheet = derive({ ...hero });
  hero.hp.current = fresh ? sheet.hpMax.value : hpAfterLevel(hero.hp.current, old.hpMax.value, sheet.hpMax.value);
  if (fresh) {
    hero.created = true;
    if (hero.startingGear) hero.startingGear = { uids: [], gp: 0 };
  }
  hero.slotsUsed = hero.slotsUsed.map((used, i) => Math.min(used, sheet.slots[i] ?? 0));
  hero.pactUsed = Math.min(hero.pactUsed, sheet.pact?.count ?? 0);
  for (const die of Object.keys(hero.hitDiceUsed)) {
    const max = sheet.hitDice.find(d => d.die === Number(die))?.total ?? 0;
    hero.hitDiceUsed[Number(die)] = Math.min(max, hero.hitDiceUsed[Number(die)]);
  }
  for (const r of sheet.resources) if ((hero.used[r.id] ?? 0) > r.max) hero.used[r.id] = r.max;
  return removed;
}

export function rollAbilityGroup(faces: number[]) {
  const lowest = Math.min(...faces);
  return { faces, dropped: faces.indexOf(lowest), value: faces.reduce((a, b) => a + b, 0) - lowest };
}

export type AssignedGroup = Partial<Record<Ability, number>>;

export function assignGroup(old: AssignedGroup, a: Ability, index: number) {
  const other = (Object.keys(old) as Ability[]).find(k => old[k] === index);
  const next = { ...old, [a]: index };
  if (other && other !== a) {
    if (old[a] == null) delete next[other];
    else next[other] = old[a];
  }
  return next;
}
