import type { ActCard } from "../rules/acts";
import type { Sheet } from "../rules/derive";
import { requiresManual } from "../rules/manualActs";

/** Distances in feet. The shared table map handles scale, obstruction and visibility. */
export interface AbilityAim {
  range: number | "self" | "touch" | "sight" | "special";
  aoe?: { type: "sphere" | "cone" | "line" | "cube" | "cylinder"; size: number };
  harmful: boolean;
}

const label = (value?: string) => value?.trim().toLowerCase().replace(/\s+/gu, " ") ?? "";

function distance(value: string): AbilityAim["range"] {
  if (value === "касание") return "touch";
  if (value === "на себя") return "self";
  if (["видимость", "в пределах видимости"].includes(value)) return "sight";
  const single = /^(\d+) (фт\.?|фут(?:а|ов)?|мил(?:я|и|ь))$/u.exec(value);
  // Like weapon attacks, show the outer limit of a normal/long pair.
  // Advantage and disadvantage remain a manual decision.
  const pair = /^(\d+)\/(\d+) фт\.?$/u.exec(value);
  const feet = single ? Number(single[1]) * (single[2].startsWith("мил") ? 5280 : 1)
    : pair && Number(pair[1]) > 0 && Number(pair[1]) <= Number(pair[2]) ? Number(pair[2]) : 0;
  return feet > 0 && feet <= 10_000_000 ? feet : "special";
}

const shapes = { сфера: "sphere", радиус: "sphere", конус: "cone", линия: "line", куб: "cube", цилиндр: "cylinder" } as const;

function shape(value: string): AbilityAim["aoe"] {
  const match = /^(?:(сфера|радиус|конус|линия|куб|цилиндр) )?([1-9]\d{0,2}) (?:фт\.?|фут(?:а|ов)?)( вокруг вас| с центром на вас)?$/u.exec(value);
  // An unqualified number is not evidence of a radius or an origin.
  if (!match || (!match[1] && !match[3])) return;
  return { type: shapes[match[1] as keyof typeof shapes] ?? "sphere", size: Number(match[2]) };
}

/** Only resolved fields drive the preview. A special range still allows picking
 * visible targets by hand, without inventing geometry from descriptive text. */
export function abilityAim(card: ActCard, sheet: Sheet): AbilityAim | undefined {
  if (card.economy === "passive" || card.on || requiresManual(card.id)) return;
  if (card.key === "trait:breath-weapon" && sheet.breath) {
    const { type, size } = sheet.breath.area;
    if ((type === "line" || type === "cone") && Number.isInteger(size) && size > 0 && size <= 999) {
      return { range: "self", aoe: { type, size }, harmful: true };
    }
  }
  const range = label(card.range);
  const area = label(card.area);
  if (!range && !area) return;
  const aoe = shape(area);
  const centered = aoe && /(?:вокруг вас|с центром на вас)$/u.test(area);
  return {
    range: !range && centered ? "self" : distance(range),
    ...(aoe && { aoe }),
    harmful: card.dice?.kind === "damage" || !!card.save,
  };
}
