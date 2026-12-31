import type { Character } from "../character";
import type { Sheet } from "../derive";
import { advanceTime } from "../vitals";
import { catalogFor } from "../../data/personal";
import { profile, ownPowers, profileEvent, getLevel } from "./powers";
import { SECRETS } from "./warlockState";

export const TOME = "pact-of-the-tome";
export const WRATH = "genie-genies-vessel";

export function recordRitual(c: Character, sheet: Sheet, spellId: string) {
  const s = catalogFor(c).spells[spellId];
  const p = profile(c);
  if (!s?.ritual || !s.level || p.bookLost || !sheet.features.some(f => f.feature.id === SECRETS) ||
      p.copied?.includes(spellId) || c.choices[SECRETS]?.includes(spellId) || c.choices[SECRETS + "#0"]?.includes(spellId) ||
      s.level > Math.ceil(getLevel(c, "warlock") / 2) || c.money.gp < s.level * 50) return false;
  c.money.gp -= s.level * 50;
  (ownPowers(c).copied ??= []).push(spellId);
  advanceTime(c, 7200 * s.level);
  profileEvent(c, SECRETS, "Книга древних секретов", [s.name, s.level * 2 + " ч", "−" + s.level * 50 + " зм"].join(" · "));
  return true;
}

export function patronItem(c: Character, sheet: Sheet, key: typeof TOME | typeof WRATH, action: "replace"|"lose"|"wear"|"store") {
  if (!sheet.features.some(f => f.feature.id === key)) return false;
  const p = ownPowers(c);
  const missing = key === TOME ? p.bookLost : p.vessel === "lost";
  if ((action === "replace") !== !!missing) return false;
  if (action === "replace") advanceTime(c, 3600);
  if (key === TOME) p.bookLost = action === "lose";
  else p.vessel = action === "lose" ? "lost" : action === "wear" ? "held" : undefined;
  const detail = action === "replace" ? "Церемония замены · прошёл 1 ч" :
    action === "lose" ? "Потеря" : action === "wear" ? "В руках" : "В рюкзаке";
  profileEvent(c, key, key === TOME ? "Книга теней" : "Сосуд гения", detail);
  return true;
}
