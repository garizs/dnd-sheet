import { wildSeconds } from "@garizs/dnd-core/data/forms";
import type { Character } from "../character";

export const druid = (c: Character) => c.classes.find(x => x.classId === "druid");
export const moon = (c: Character) => druid(c)?.subclassId === "moon";
export const wild = "wild-shape";
export const duration = (c: Character) => wildSeconds(druid(c)?.level ?? 0);
