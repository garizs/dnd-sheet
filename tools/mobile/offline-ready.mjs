import { expect } from "@playwright/test";

// The worker activates with the sheet alone. Only the status in the app confirms
// that the separate queue of illustrations has finished and it is safe to disconnect.
export async function waitForOfflineArt(page) {
  const status = page.locator(".offline-state");
  await page.locator(".bottomnav, .offline-state").first().waitFor();
  const inSheet = await page.locator(".bottomnav").isVisible();
  if (inSheet) await page.getByRole("button", { name: "Меню", exact: true }).tap();
  await expect(status).toContainText("Лист готов к игре без сети", { timeout: 150000 });
  if (inSheet) {
    const dialog = page.getByRole("dialog").last();
    await dialog.getByRole("button", { name: "Закрыть", exact: true }).tap();
    await expect(dialog).toBeHidden();
  }
}
