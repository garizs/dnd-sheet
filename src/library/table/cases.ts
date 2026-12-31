// Examples for the screens of the game master, the preparation and the television. An area
// is loaded on demand: an unfinished file of one area does not break the page of another.
import type { ReactNode } from "react";

export type Area = "base" | "queue" | "turn" | "edit" | "prep" | "mob" | "tv";
export type Screen = "gm" | "tablet" | "phone" | "tv";
export interface Case {
  id: string;
  title: string;
  /** What to check by eye. */
  summary: string;
  /** ["gm"] by default. */
  on?: readonly Screen[];
  /** Width of the block in points, the whole page without it. */
  width?: number;
  render(): ReactNode;
}

export const areas: Record<Area, string> = {
  base: "Общие части", queue: "Очередь и журнал", turn: "Панель хода", edit: "Правки и окна",
  prep: "Сцены и редактор", mob: "Мобы и конструктор", tv: "Кадр ТВ",
};
export const screens: Record<Screen, string> = { gm: "Компьютер", tablet: "Планшет", phone: "Телефон", tv: "ТВ" };

export const load: Record<Area, () => Promise<{ cases: readonly Case[] }>> = {
  base: () => import("./cases/base"),
  queue: () => import("./cases/queue"),
  turn: () => import("./cases/turn"),
  edit: () => import("./cases/edit"),
  prep: () => import("./cases/prep"),
  mob: () => import("./cases/mob"),
  tv: () => import("./cases/tv"),
};
