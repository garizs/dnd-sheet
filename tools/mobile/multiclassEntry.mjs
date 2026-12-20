import assert from "node:assert/strict";

// Read the entry point from the running phone, independent of the configured URL.
export async function sheetEntry(page) {
  const src = await page.locator('script[type="module"][src]').evaluateAll(tags =>
    tags.map(t=>t.getAttribute("src")).find(s=>s.includes("assets/index-") || s.endsWith("/src/main.tsx")));
  assert(src, "Не определён модуль приложения");
  return src;
}

export function commonEntry(records) {
  const entries = new Set(records.map(row=>row.entry));
  assert(entries.size===1 && records[0].entry,"В сводке не совпали сборки личного листа");
  return records[0].entry;
}
