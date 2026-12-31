import type { SheetTab } from "@garizs/dnd-ui/Navigation";

export const SHEET_TABS = [
  { id:"main", label:"Лист", icon:"system:user" },
  { id:"combat", label:"Бой", icon:"system:swords" },
  { id:"magic", label:"Магия", icon:"system:sparkles" },
  { id:"items", label:"Вещи", icon:"system:backpack" },
  { id:"features", label:"Умения", icon:"system:medal" },
  { id:"lore", label:"Лор", icon:"system:book" },
  { id:"notes", label:"Заметки", icon:"system:notes" },
] as const satisfies readonly SheetTab<string>[];
export type SheetTabId = typeof SHEET_TABS[number]["id"];
