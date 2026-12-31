// Сверяет поле src каталога с текстом книг: заголовок стоит на той печатной странице, которую называет запись.
//
//   node tools/check-pages.mjs [папка с <книга>.txt]    по умолчанию sources/books-text, в Git её нет
//
// Метки === PAGE n === в тексте считают страницы PDF. Сдвиг каждой книги лежит в src/data/book-pages.json
// и сверяется здесь же с номерами, напечатанными на самих страницах.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const dir = process.argv[2] ?? join(root, "sources", "books-text");
const shifts = JSON.parse(readFileSync(join(root, "src/data/book-pages.json"), "utf8"));
const plain = (s) => s.toLowerCase().replace(/ё/g, "е").replace(/[^a-zа-я0-9]+/g, "");
const problems = [];

const books = {};
for (const [book, shift] of Object.entries(shifts)) {
  const file = join(dir, book + ".txt");
  if (!existsSync(file)) continue;
  const parts = readFileSync(file, "utf8").replace(/\u00ad/g, "").split(/=== PAGE (\d+) ===\r?\n/);
  const pages = books[book] = new Map();
  const seen = {};
  for (let i = 1; i < parts.length; i += 2) {
    const n = Number(parts[i]);
    const lines = parts[i + 1].split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    pages.set(n - shift, { lines, text: plain(parts[i + 1].replace(/-\s*\r?\n\s*/g, "")) });
    const own = [...lines.slice(0, 4), ...lines.slice(-4)].map((l) => Number(/^(\d{1,3})(?:$|\s+\D)/.exec(l)?.[1] ?? /\D\s+(\d{1,3})$/.exec(l)?.[1]))
      .find((x) => Math.abs(n - x) <= 6);
    if (own !== undefined) seen[n - own] = (seen[n - own] ?? 0) + 1;
  }
  const [real, votes] = Object.entries(seen).sort((a, b) => b[1] - a[1])[0] ?? [];
  const all = Object.values(seen).reduce((a, b) => a + b, 0);
  if (Number(real) !== shift || votes < all * 0.95) problems.push(`${book}: сдвиг ${shift}, а на страницах напечатан ${real} (${votes} из ${all})`);
}

const heading = (page, names) => page?.lines.some((_, i) => [1, 2, 3].some((k) => {
  const line = page.lines.slice(i, i + k).join(" ").replace(/-\s+(?=[а-яё])/g, "");
  return names.includes(plain(line)) || names.includes(plain(line.replace(/[[(].*$/, "")));
}));
// Просмотрены в книге: рядом стоит заголовок таблицы или соседняя запись с похожим именем, ссылка верна.
const checked = new Set(["sea-elf", "shadar-kai", "manual-of-golems-clay", "shadow-magic-shadow-walk"]);
const found = {}, nowhere = [];
for (const kind of ["spells", "features", "classes", "subclasses", "races", "subraces", "traits", "backgrounds", "feats", "magicItems"]) {
  for (const row of JSON.parse(readFileSync(join(root, "src/data/gen", kind + ".json"), "utf8"))) {
    const [book, number] = row.src?.split(":") ?? [];
    const pages = books[book];
    if (!pages) continue;
    const page = pages.get(Number(number));
    const names = [row.name, row.name.replace(/\(.*?\)/g, ""), row.name.replace(/^[^:]+: /, ""), ...row.name.split("·"), row.en]
      .map(plain).filter((x) => x.length > 2);
    const near = [-3, -2, -1, 1, 2, 3].map((d) => Number(number) + d).filter((p) => heading(pages.get(p), names));
    // Название заклинания встречается и в списках классов, поэтому ему нужен именно заголовок.
    const here = heading(page, names) || kind !== "spells" && names.some((x) => page?.text.includes(x));
    if (here) found[book] = (found[book] ?? 0) + 1;
    else if (kind === "spells" || near.length && !checked.has(row.id)) problems.push(`${kind}/${row.id} «${row.name}»: ${row.src}, заголовок на с. ${near.join(", ") || "?"}`);
    else nowhere.push(`${row.id} (${row.src})`);
  }
}
console.log("Найдены на своей странице:", Object.entries(found).map(([b, n]) => b + " " + n).join(", ") || "ничего, нет текстов в " + dir);
console.log(`Названы в книге иначе, рядом заголовка тоже нет: ${nowhere.length}. ${nowhere.join(", ")}`);
console.log(problems.length ? "Ошибки:\n" + problems.join("\n") : "Ошибок нет");
process.exitCode = problems.length || !Object.keys(found).length ? 1 : 0;
