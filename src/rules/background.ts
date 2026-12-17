import { catalog, type Catalog } from "../data/catalog";
import { catalogFor } from "../data/personal";
import type { Character, CustomBackground } from "./character";
import type { Background } from "./types";
import { choiceKey } from "./effects";

export function customOf(c: Character) {
  return c.backgroundId == null ? c.customBackground ?? null : null;
}

export function isTool(type: string) {
  return ["Artisan's Tools", "Gaming Sets", "Musical Instruments", "Vehicles", "Other"].includes(type);
}

export function backgroundOf(c: Character, cat: Catalog = catalogFor(c)): Background | null {
  if (c.backgroundId) return cat.backgrounds[c.backgroundId] ?? null;
  const custom = customOf(c);
  if (!custom) return null; // old manual sheets keep their free choices
  const kit = custom.equipmentId ? cat.backgrounds[custom.equipmentId] : null;
  return {
    id: "custom-background", name: custom.name, en: "", tr: true,
    profs: [
      ...custom.skills.filter((s) => cat.ref.skills.some((v) => v.id === s)).slice(0, 2).map((s) => "skill-" + s),
      ...custom.tools.filter((p) => isTool(cat.ref.proficiencies[p]?.type)).slice(0, 2),
    ],
    languageChoice: null, equipment: kit?.equipment ?? [], gold: kit?.gold ?? 0,
    feature: { name: "Особенность", desc: custom.feature ? [custom.feature] : [] },
  };
}

export function copyBackground(c: Character, b?: Background): CustomBackground {
  const skills = (b?.profs ?? []).filter((p) => p.startsWith("skill-")).map((p) => p.slice(6));
  const tools = (b?.profs ?? []).filter((p) => isTool(catalog.ref.proficiencies[p]?.type));
  const languages: string[] = [];
  b?.effects?.forEach((e, i) => {
    const picked = c.choices[choiceKey(b.id, i)] ?? [];
    if (e.k === "skillChoice") skills.push(...picked);
    if (e.k === "toolChoice") tools.push(...picked);
    if (e.k === "languageChoice") languages.push(...picked);
  });
  return {
    name: b?.name ?? "", description: b?.desc?.join("\n") ?? "",
    feature: b ? [b.feature.name, ...b.feature.desc].join("\n") : "",
    equipmentId: b?.id ?? null, skills, tools, languages,
  };
}
