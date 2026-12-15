import { catalog } from "../data/catalog";
import { ECONOMY_RU } from "../rules/acts";
import type { Character } from "../rules/character";
import { setCondition } from "../rules/combat";
import { derive, type Sheet } from "../rules/derive";
import type { Turn } from "../rules/turn";
import type { HeroProfile } from "./profile";

/** Structural subset of the private player view. Never store the view, seat key or token in a save. */
export interface ConfirmedResources extends Pick<HeroProfile, "characterId" | "pact" | "resources" | "concentration"> {
  self: string;
  turn: string | null;
  turnSpells?: Turn["spells"];
  token: {
    id: string;
    kind: "hero" | "mob";
    health?: HeroProfile["hp"];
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

function applyTurn(c: Character, { token: { actions }, turn, self, turnSpells = [] }: ConfirmedResources) {
  const labels = { used: ECONOMY_RU.action, dash: "Рывок", disengage: "Отход" };
  check(turn === null || (typeof turn === "string" && turn.length > 0));
  if (actions !== undefined) {
    check(actions && (actions.action === null || (typeof actions.action === "string" && Object.hasOwn(labels, actions.action))));
    check([actions.bonus, actions.reaction, actions.prone].every((flag) => typeof flag === "boolean"));
  }
  setCondition(c, "prone", actions?.prone ?? false);
  // Movement belongs to the scene. Character has no movement counter or position.
  if (turn === null) {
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
}

/** Project one confirmed snapshot for display or an explicit export. On conflict the caller
 * keeps the previous confirmed snapshot and informs the player. No writes to the local store. */
export function projectResources(local: Character, confirmed: ConfirmedResources): Character {
  check(confirmed && local.id && confirmed.characterId === local.id, "За столом выбран другой персонаж.");
  const { self, token, concentration } = confirmed;
  check(typeof self === "string" && self && token?.kind === "hero" && token.id === self, "Это место за столом принадлежит другому игроку.");
  const c = structuredClone(local);
  const sheet = derive(c);
  applyHealth(c, sheet, token.health);
  applyCounters(c, sheet, confirmed);
  if (concentration === null) {
    c.concentration = null;
    delete c.concentrationSlot;
  } else {
    check(concentration && typeof concentration.id === "string" && Object.hasOwn(catalog.spells, concentration.id));
    const spell = catalog.spells[concentration.id];
    check(spell?.conc && count(concentration.slot, 9) && concentration.slot >= spell.level,
      "Не удалось проверить заклинание концентрации.");
    c.concentration = spell.id;
    c.concentrationSlot = concentration.slot;
  }
  applyTurn(c, confirmed);
  return c;
}
