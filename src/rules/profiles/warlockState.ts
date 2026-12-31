import type { Sheet } from "@garizs/dnd-core/derive";
import { catalogFor } from "../../data/personal";
import type { Character } from "../character";
import { getLevel, profile, trained } from "./powers";

export const SECRETS = "eldritch-invocation-book-of-ancient-secrets";
export const DEFY = "undying-defy-death";
export const BLADE="pact-of-the-blade";
export const GENIE = "genie-expanded-spell-list";
export type PatronKind = "dao" | "djinni" | "efreeti" | "marid";
export const PATRONS: Record<PatronKind, {name:string; type:string; damage:string}> = {
  dao: { name:"Дао", type:"bludgeoning", damage:"дробящий" },
  djinni: { name:"Джинн", type:"thunder", damage:"звуком" },
  efreeti: { name:"Ифрит", type:"fire", damage:"огнём" },
  marid: { name:"Марид", type:"cold", damage:"холодом" },
};

/** TCE p. 73. The kind is chosen with the patron and opens its spells as well. */
export function genieKind(c: Character): PatronKind | undefined {
  const id = c.choices[GENIE]?.[0]?.replace("genie-", "");
  return id && Object.hasOwn(PATRONS, id) ? id as PatronKind : undefined;
}

export const owns=(c:Character,id:string)=>getLevel(c,"warlock")>=3 && c.choices["pact-boon"]?.includes(id);
export const knows=(s:Sheet,id:string)=>s.features.some(f=>f.feature.id===id);

export function applyPatronRules(c: Character, sheet: Sheet): Sheet {
  const p = profile(c);
  if (p.copied?.length && knows(sheet, SECRETS)) {
    const catalog = catalogFor(c);
    for (const spellId of p.copied) {
      const s = catalog.spells[spellId];
      if (!s?.ritual || s.level > Math.ceil(getLevel(c,"warlock") / 2) ||
        sheet.racialSpells.some(r => r.spellId === spellId && r.classId === "warlock")) continue;
      sheet.racialSpells.push({spellId, classId:"warlock", ritualOnly:true, note:"Книга древних секретов · только ритуал"});
    }
  }
  const kind = genieKind(c);
  if (trained(c, "genie", 6) && kind) {
    const type = PATRONS[kind].type;
    if (!sheet.resists.includes(type)) sheet.resists.push(type);
  }
  return sheet;
}

