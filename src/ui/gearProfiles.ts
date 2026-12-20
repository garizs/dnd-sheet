import type { ComponentType } from "react";
import type { Character, InvItem } from "../rules/character";
import type { Sheet } from "../rules/derive";

export interface GearProfile {
  classId: string;
  Item?: ComponentType<{ c: Character; sheet: Sheet; item: InvItem }>;
  Section?: ComponentType<{ c: Character; sheet: Sheet }>;
}

export function gearProfiles(c: Character) {
  const modules = import.meta.glob<{default: GearProfile}>("./profiles/*.gear.tsx", { eager: true });
  return Object.values(modules).map(m => m.default).filter(p => c.classes.some(k => k.classId === p.classId));
}
