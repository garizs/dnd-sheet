import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { blankCharacter } from "../src/rules/character";
import { expectNoOverflow, watchErrors } from "./helpers";

test.beforeEach(async ({ page }) => {
  // Exercise the download fallback consistently; native sharing is controlled by the OS.
  await page.addInitScript(() => Object.defineProperty(navigator, "canShare", { value: () => false, configurable: true }));
});

test("invalid character import cannot poison the next launch", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/");
  await page.locator('input[type="file"]').setInputFiles({ name: "broken.json", mimeType: "application/json", buffer: Buffer.from('{"v":1,"classes":[null]}') });
  await expect(page.getByRole("alert")).toContainText("classes[0]");
  await expect(page.getByRole("button", { name: "+ Новый персонаж" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "+ Новый персонаж" })).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("a damaged current hero is isolated and both the source and full backup can be downloaded", async ({ page }) => {
  const errors = watchErrors(page);
  const healthy = { ...blankCharacter(), id: "healthy", name: "Живой герой" };
  const broken = { v: 1, name: "Сломанный герой", classes: [null], notes: "Важные заметки" };
  await page.goto("/");
  await page.evaluate(({ healthy, broken }) => localStorage.setItem("dnd-sheet-v1", JSON.stringify({ state: { chars: { healthy, broken }, currentId: "broken" }, version: 0 })), { healthy, broken });
  await page.reload();
  await expect(page.getByText("Нужна проверка: 1")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Живой герой(?:\s|$)/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "За стол · Живой герой", exact: true })).toBeVisible();
  await page.getByText("Сломанный герой", { exact: true }).click();
  const sourcePromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Скачать исходник" }).click();
  const source = await sourcePromise;
  expect(JSON.parse(await readFile((await source.path())!, "utf8"))).toEqual(broken);
  const backupPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: /Резервная копия всех героев/ }).click();
  const bytes = await readFile((await (await backupPromise).path())!);
  const backup = JSON.parse(bytes.toString("utf8"));
  expect(JSON.parse(new TextDecoder("windows-1251").decode(bytes))).toEqual(backup);
  expect(backup.characters).toEqual([healthy]);
  expect(backup.quarantined[0].raw).toEqual(broken);
  await expectNoOverflow(page, "save recovery on phone");
  expect(errors).toEqual([]);
});
