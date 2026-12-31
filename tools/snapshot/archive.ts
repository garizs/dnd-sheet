/// <reference types="node" />
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { HeroFile } from "./program";

// Как в cli.mjs, состав берём с диска независимо от index.json. Для проверки части
// архива читаем только её файлы, без преобразования всех слепков в модули Vite.
const root = resolve(import.meta.dirname, "../../data/snapshot/heroes");
export const files = readdirSync(root, { recursive: true, encoding: "utf8" }).filter(f => f.endsWith(".json"))
  .map(f => f.replaceAll("\\", "/").slice(0, -5)).sort();
const loaded = new Map<string, HeroFile>();
export function archived(file: string): HeroFile {
  if (!loaded.has(file)) loaded.set(file, JSON.parse(readFileSync(resolve(root, file + ".json"), "utf8")));
  return loaded.get(file)!;
}
