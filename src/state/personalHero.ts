import type { Character } from "../rules/character";
import { normalizeProfiles } from "../rules/profiles";
import { normalizeResourceEffects } from "../rules/resources";
import { heroSupplement } from "../table/heroSupplement";
import { fileJson } from "./fileJson";
import { parseCharacterImport } from "./saves";

// An explicit list prevents unrelated fields from an older import from
// leaking into a personal file. Absent optional fields stay absent in JSON.
function pick<T extends object, K extends keyof T>(value: T, ...keys: K[]) {
  return Object.fromEntries(keys.map(key => [key, value[key]])) as { [P in K]-?: T[P] };
}

/** One personal v1 character. Paid actions retain their data, never callbacks,
 * browser history, connection state or a right to update a different save. */
export function personalHeroJson(c: Character): string {
  const { turn, ready, startingGear, companions, vitals, customBackground, appearance, story } = c;
  const hero = {
    ...pick(c, "v", "id", "name", "player", "createdAt", "updatedAt", "created", "portrait",
      "raceId", "subraceId", "backgroundId", "alignment", "raceBonusChoice",
      "hpMethod", "asi", "skills", "expertise", "extraProfs", "languages", "choices",
      "xp", "hitDiceUsed", "slotsUsed", "pactUsed", "used", "conditions", "exhaustion",
      "concentration", "concentrationSlot", "inspiration", "toggles", "notes", "pendingAttack", "pendingSpell"),
    base: pick(c.base, "str", "dex", "con", "int", "wis", "cha"),
    appearance: appearance && pick(appearance, "age", "height", "weight", "eyes", "hair", "skin"),
    story: story && pick(story, "personality", "ideals", "bonds", "flaws", "allies", "history"),
    customBackground: customBackground && pick(customBackground,
      "name", "description", "feature", "skills", "tools", "languages", "equipmentId"),
    profiles: c.profiles && normalizeProfiles(c.profiles),
    classes: c.classes.map(entry => pick(entry, "classId", "subclassId", "level", "hpRolls")),
    spells: c.spells.map(spell => pick(spell, "id", "classId", "prepared", "always")),
    inventory: c.inventory.map(item => ({
      ...pick(item, "uid", "baseId", "magicId", "stats", "qty", "equipped", "attuned", "twoHanded", "offHand", "notes"),
      custom: item.custom && pick(item.custom, "name", "desc", "weight"),
    })),
    money: pick(c.money, "gp", "sp", "cp", "ep", "pp"),
    startingGear: startingGear && pick(startingGear, "uids", "gp"),
    companions: companions && Object.fromEntries(Object.entries(companions).map(([key, pet]) => [
      key, pick(pet, "name", "hp", "max", "ac", "temp", "reaction", "action", "bonus", "order",
        "ownerAttacks", "attacks", "hitDice", "attackBonus", "damage", "phase"),
    ])),
    log: c.log.map(entry => pick(entry, "label", "at", "text", "total")),
    resourceHistory: c.resourceHistory?.map(({at, label, changes}) => ({
      at, label, changes: changes.map(row => pick(row, "id", "name", "from", "to")),
    })),
    resourceEffects: normalizeResourceEffects(c.resourceEffects),
    ready: ready && pick(ready, "trigger", "response", "attackId"),
    vitals: vitals && pick(vitals, "elapsed", "lastLongRest", "effects", "manual", "features", "sources", "events",
      "cast", "form", "relentlessDC", "deathRolled", "tempSeconds", "stableSeconds", "rageSeconds"),
    hp: pick(c.hp, "current", "temp", "maxOverride"),
    deathSaves: pick(c.deathSaves, "ok", "fail", "stable"),
    turn: turn && {
      ...pick(turn, "action", "bonus", "reaction", "attacks", "extraActions", "outsideTurn", "once"),
      pool: turn.pool && pick(turn.pool, "left", "label", "kind"),
      revelation: turn.revelation && pick(turn.revelation, "form", "rounds"),
      spells: turn.spells?.map(s => pick(s, "economy", "level")),
    },
    supplement: heroSupplement(c),
  } satisfies Character & Record<Exclude<keyof Character, "transferId">, unknown>;
  const text = fileJson(hero, 2);
  parseCharacterImport(text);
  return text;
}
