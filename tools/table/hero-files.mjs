// Files of one hero, to look at the window of «Открыть файл» in the personal sheet.
//
//   node tools/table/hero-files.mjs            into test-results/hero-files
//   node tools/table/hero-files.mjs <folder>
//
// Open the personal sheet with no heroes and take the files one after another. The list that is printed says what
// each of them shows: it has just been asked from the same code.
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { createServer } from "vite";

const root = resolve(import.meta.dirname, "../.."), folder = resolve(process.argv[2] ?? join(root, "test-results/hero-files"));
const vite = await createServer({
  configFile: false, root, envDir: false, publicDir: false, logLevel: "error", appType: "custom",
  server: { middlewareMode: true, hmr: false, ws: false, watch: null }, optimizeDeps: { noDiscovery: true, include: [] }, ssr: { noExternal: [/^@garizs\//] },
});
try {
  const load = path => vite.ssrLoadModule(path);
  const [{ blankCharacter }, { writeHeroFile }, { addHero, openFile }, { backupJson }, { useStore }] = await Promise.all(
    ["/src/rules/character.ts", "/src/table/heroFile.ts", "/src/table/heroHome.ts", "/src/state/saves.ts", "/src/state/store.ts"].map(load));
  // Only the storage of a page, and only now: the components take a window for a whole browser while they are loaded.
  let stored = null;
  globalThis.window = { localStorage: { getItem: () => stored, setItem: (_, value) => { stored = value; } } };

  const item = (uid, baseId, name, notes) => ({ uid, baseId, magicId: null, custom: null, qty: 1, equipped: false, attuned: false, ...(name && { stats: { name } }), ...(notes && { notes }) });
  const hero = { ...blankCharacter(), id: "example-mira", name: "Мира", created: true, notes: "Мост у мельницы сторожат двое.",
    classes: [{ classId: "cleric", subclassId: "life", level: 5, hpRolls: [] }], base: { str: 10, dex: 12, con: 14, int: 10, wis: 16, cha: 10 },
    portrait: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==" };
  hero.hp = { ...hero.hp, current: 38 };
  hero.inventory = [item("mace", "mace"), item("lamp", "lamp"),
    item("sword", "longsword", "Клинок последнего смотрителя маяка у Медного берега", "Подарок смотрителя.")];
  const changed = (change, from = hero) => {
    const next = structuredClone(from);
    change(next);
    return next;
  };
  const day = 24 * 60 * 60_000;
  const file = (c, saved = Date.now()) => JSON.stringify({ ...JSON.parse(writeHeroFile(c)), saved });
  const level6 = changed(c => { c.classes[0].level = 6; c.hp.current = 21; c.notes += "\nСмотритель отдал ключ."; });
  const long = changed(c => { c.id = "example-long"; c.name = "Мирабелла Эсмеральда фон Штернберг-Лихтенштейн из Медного берега"; });
  const files = [
    ["1 нового героя в листе нет", file(hero)],
    ["2 тот же герой, 6 уровень", file(level6)],
    ["3 тот же герой, прошлогодний файл", file(hero, Date.now() - 370 * day)],
    ["4 длинное имя, откройте дважды", file(long)],
    ["5 личный файл прежней версии", JSON.stringify(hero)],
    ["6 резервная копия двух героев", backupJson({ a: hero, b: { ...long, id: "example-lev", name: "Лев" } }, [])],
    ["7 прежний файл итогов", JSON.stringify({ kind: "dnd-result", version: 1 })],
    ["8 испорченный файл", file(hero).slice(0, 500)],
    ["9 слишком большой файл", file(hero).replace(/}$/, `,"more":"${"x".repeat(2_200_000)}"}`)],
  ];
  mkdirSync(folder, { recursive: true });
  for (const [name, text] of files) {
    writeFileSync(join(folder, name + ".dnd.json"), text);
    try {
      const { characters } = openFile(text), here = characters.filter(c => useStore.getState().chars[c.id]);
      console.log(name, "·", characters.length > 1 ? "окно резервной копии" : here.length ? "«Заменить» или «Добавить копией»" : "появится без вопроса");
      if (characters.length === 1 && !here.length) addHero(characters[0]);
    } catch (e) {
      console.log(name, "·", e.message);
    }
  }
  console.log("Файлы лежат в " + folder);
} finally {
  await vite.close();
}
