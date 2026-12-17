import { actsFor, catalogFor } from "../data/personal";
import { actCards, ECONOMY_RU } from "../rules/acts";
import type { Character } from "../rules/character";
import { setRage } from "../rules/combat";
import { derive, type Sheet } from "../rules/derive";
import { ATTACK_ACTION, type Turn } from "../rules/turn";
import { deathSaveCounters, tableActLimit, type HeroProfile } from "./profile";
import { applyPossessions, type Possessions } from "./possessions";

const movementFlags = ["grappled", "restrained", "paralyzed", "stunned", "unconscious", "petrified"] as const;

/** Structural subset of the private player view. Never store the view, seat key or token in a save. */
export interface ConfirmedResources extends Partial<Possessions>, Pick<HeroProfile, "characterId" | "pact" | "resources" | "concentration" | "deathSaves"> {
  self: string;
  turn: string | null;
  inCombat?: boolean;
  exhaustion?: number;
  raging?: boolean;
  turnActs?: {
    attacks?: number;
    extraActions?: number;
    pool?: { abilityId: string; left: number; kind?: "unarmed" };
    once?: Record<string, number>;
    attacking?: boolean;
  };
  turnSpells?: Turn["spells"];
  token: {
    id: string;
    kind: "hero" | "mob";
    inspiration?: boolean;
    health?: HeroProfile["hp"];
    movement?: { conditions?: Partial<Record<typeof movementFlags[number], boolean>> };
    slots?: { levels: { level: number; max: number; current: number }[] };
    actions?: {
      action: "used" | "dash" | "disengage" | null;
      bonus: boolean;
      reaction: boolean;
      prone: boolean;
    };
  };
}

const mismatch = "Лимиты ресурсов листа и стола различаются. Сверьте персонажа.";

function check(ok: unknown, message = "Стол прислал некорректные данные ресурсов."): asserts ok {
  if (!ok) throw new Error(message);
}

const count = (value: number, max = 9999) => Number.isSafeInteger(value) && value >= 0 && value <= max;

function applyHealth(c: Character, sheet: Sheet, hp: ConfirmedResources["token"]["health"]) {
  check(hp, "Стол не передал здоровье героя.");
  check(count(hp.max) && hp.max > 0 && count(hp.current, hp.max) && count(hp.temp));
  if (hp.max !== sheet.hpMax.value) {
    // Leave natural HP dynamic after a GM removes a previous override. derive() applies
    // exhaustion *after* maxOverride (PHB 2014 p. 291), whereas the table sends effective HP.
    const hadOverride = c.hp.maxOverride !== null;
    c.hp.maxOverride = null;
    if (!hadOverride || derive(c).hpMax.value !== hp.max) {
      c.hp.maxOverride = c.exhaustion >= 4 ? hp.max * 2 : hp.max;
    }
  }
  if (c.hp.current === 0 && hp.current > 0) c.deathSaves = { ok: 0, fail: 0 }; // PHB 2014 p. 197
  c.hp.current = hp.current;
  c.hp.temp = hp.temp;
}

function applyCounters(c: Character, sheet: Sheet, { token, pact, resources }: ConfirmedResources) {
  // PHB 2014 p. 125. The hero's inspiration is independent of Bardic Inspiration uses.
  check(token.inspiration === undefined || typeof token.inspiration === "boolean");
  c.inspiration = token.inspiration ?? false;

  // VTT omits empty levels and reports remaining slots. The sheet stores spent slots
  // indexed by level minus one (SRD 5.1, pp. 100–101). Do not refill a missing level.
  const levels = token.slots?.levels;
  check(Array.isArray(levels), "Стол не передал ячейки героя.");
  const seen = new Set<number>();
  c.slotsUsed = Array(9).fill(0);
  for (const row of levels) {
    check(row && count(row.level, 9) && row.level > 0 && !seen.has(row.level));
    check(count(row.max, 99) && row.max > 0 && count(row.current, row.max));
    check(row.max === sheet.slots[row.level - 1], mismatch);
    seen.add(row.level);
    c.slotsUsed[row.level - 1] = row.max - row.current;
  }
  check(sheet.slots.every((max, i) => !max || seen.has(i + 1)), mismatch);

  if (pact === null) {
    check(sheet.pact === null, mismatch);
    c.pactUsed = 0;
  } else {
    check(pact && pact.level === sheet.pact?.level && pact.max === sheet.pact?.count, mismatch);
    check(count(pact.used, pact.max));
    c.pactUsed = pact.used;
  }

  // Only authoritative, active counters are replaced. Keep unrelated local choices and old counters.
  check(Array.isArray(resources));
  const expected = new Map(sheet.resources.map((r) => [r.id, r]));
  for (const r of resources) {
    const local = r && expected.get(r.id);
    check(local && local.max === r.max && !!local.unlimited === r.unlimited && local.reset === r.reset, mismatch);
    check(count(r.used, r.unlimited ? 9999 : r.max));
    c.used[r.id] = r.used;
    expected.delete(r.id);
  }
  check(expected.size === 0, mismatch);
}

function applyTurnActs(c: Character, sheet: Sheet, turn: Turn, acts: NonNullable<ConfirmedResources["turnActs"]>) {
  check(acts && typeof acts === "object" && !Array.isArray(acts));
  const { attacks, extraActions, attacking, pool, once } = acts;
  check(attacking === undefined || typeof attacking === "boolean");
  if (attacking) turn.action = ATTACK_ACTION;
  if (attacks !== undefined) {
    check(count(attacks, sheet.attacksPerAction));
    turn.attacks = attacks;
  }
  if (extraActions !== undefined) {
    check(count(extraActions, 99));
    turn.extraActions = extraActions;
  }
  if (pool === undefined && once === undefined) return;
  const cards = actCards(c, sheet, actsFor(c));
  if (pool !== undefined) {
    const card = cards.find((k) => k.id === pool?.abilityId);
    check(card?.attacks && count(pool.left, card.attacks) && pool.left > 0);
    check(pool.kind === undefined || pool.kind === "unarmed");
    turn.pool = { label: card.name, left: pool.left };
    if (pool.kind) turn.pool.kind = pool.kind;
  }
  if (once !== undefined) {
    check(once && typeof once === "object" && !Array.isArray(once));
    const limits = new Map<string, number>();
    for (const card of cards) {
      const limit = tableActLimit(card);
      if (limit) limits.set(card.key, limit);
    }
    const entries = Object.entries(once);
    for (const [key, used] of entries) {
      const max = limits.get(key);
      check(max && count(used, max));
    }
    turn.once = Object.fromEntries(entries);
  }
}

// Copy the confirmed flags without replaying the local effects of setCondition.
// Concentration and rage have their own authoritative fields.
function applyConditions(c: Character, { movement, actions }: ConfirmedResources["token"]) {
  function reflect(id: string, enabled: boolean) {
    if (c.conditions.includes(id) === enabled) return;
    if (enabled) c.conditions.push(id);
    else c.conditions = c.conditions.filter((value) => value !== id);
  }

  // A view without movement does not own these flags. A movement snapshot
  // omits inactive flags and can therefore clear the last condition too.
  if (movement !== undefined) {
    const record = (value: unknown) => value !== null && typeof value === "object"
      && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
    check(record(movement));
    const { conditions } = movement;
    check(conditions === undefined || record(conditions));
    for (const id of movementFlags) {
      const flag = conditions?.[id];
      check(flag === undefined || typeof flag === "boolean");
      reflect(id, flag ?? false);
    }
  }
  reflect("prone", actions?.prone ?? false);
}

function applyTurn(c: Character, sheet: Sheet, { token, turn, self, inCombat, turnActs, turnSpells = [] }: ConfirmedResources) {
  const { actions } = token;
  const labels = { used: ECONOMY_RU.action, dash: "Рывок", disengage: "Отход" };
  check(turn === null || (typeof turn === "string" && turn.length > 0));
  check(inCombat === undefined || typeof inCombat === "boolean");
  if (actions !== undefined) {
    check(actions && (actions.action === null || (typeof actions.action === "string" && Object.hasOwn(labels, actions.action))));
    check([actions.bonus, actions.reaction, actions.prone].every((flag) => typeof flag === "boolean"));
  }
  applyConditions(c, token);
  // Movement belongs to the scene. Character has no movement counter or position.
  // A hidden combatant has no public id but still takes a turn.
  if (turn === null && !inCombat) {
    delete c.turn;
    return;
  }
  check(Array.isArray(turnSpells));
  c.turn = {
    action: actions?.action ? labels[actions.action] : null,
    bonus: actions?.bonus ? ECONOMY_RU.bonus : null,
    reaction: actions?.reaction ? ECONOMY_RU.reaction : null,
    outsideTurn: turn !== self,
    spells: turn !== self ? [] : turnSpells.map((spell) => {
      check(spell && typeof spell.economy === "string" && Object.hasOwn(ECONOMY_RU, spell.economy) && count(spell.level, 9));
      return { economy: spell.economy, level: spell.level };
    }),
  };
  if (turnActs !== undefined) applyTurnActs(c, sheet, c.turn, turnActs);
}

/** Project one confirmed snapshot for display or an explicit export. On conflict the caller
 * keeps the previous confirmed snapshot and informs the player. No writes to the local store. */
export function projectResources(local: Character, confirmed: ConfirmedResources): Character {
  check(confirmed && local.id && confirmed.characterId === local.id, "За столом выбран другой персонаж.");
  const { self, token, concentration, raging } = confirmed;
  check(typeof self === "string" && self && token?.kind === "hero" && token.id === self, "Это место за столом принадлежит другому игроку.");
  const c = structuredClone(local);
  applyPossessions(c, confirmed);
  if (confirmed.exhaustion !== undefined) {
    // PHB 2014 p. 291. The effective maximum depends on exhaustion.
    check(count(confirmed.exhaustion, 6));
    c.exhaustion = confirmed.exhaustion;
  }
  const sheet = derive(c);
  applyHealth(c, sheet, token.health);
  if (c.hp.current === 0 && confirmed.deathSaves !== undefined) c.deathSaves = deathSaveCounters(confirmed.deathSaves);
  applyCounters(c, sheet, confirmed);
  if (raging !== undefined) {
    check(typeof raging === "boolean" && !(raging && concentration !== null));
    setRage(c, raging);
  }
  if (concentration === null) {
    c.concentration = null;
    delete c.concentrationSlot;
  } else {
    const catalog = catalogFor(c);
    check(concentration && typeof concentration.id === "string" && Object.hasOwn(catalog.spells, concentration.id));
    const spell = catalog.spells[concentration.id];
    check(spell?.conc && count(concentration.slot, 9) && concentration.slot >= spell.level,
      "Не удалось проверить заклинание концентрации.");
    c.concentration = spell.id;
    c.concentrationSlot = concentration.slot;
  }
  applyTurn(c, sheet, confirmed);
  return c;
}
