import { defineConfig, devices } from "@playwright/test";
import { smallest } from "./tools/mobile/viewports.mjs";

// On Windows use installed Edge. Other platforms use Playwright's Chromium.
const channel = process.platform === "win32" ? "msedge" : undefined;
export default defineConfig({
  testDir: "e2e",
  outputDir: "test-results/playwright",
  testMatch: "**/*.e2e.ts",
  timeout: 60_000,
  // Keep local browser runs sequential, including the extended mobile matrix.
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:5174",
    channel,
    trace: "retain-on-failure",
    launchOptions: !channel && process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : undefined,
  },
  projects: [
    { name: "phone", use: { ...devices["Galaxy S9+"], deviceScaleFactor: 1, channel, viewport: smallest, screen: smallest, isMobile: true, hasTouch: true }, testIgnore: "**/smoke.e2e.ts" },
    { name: "desktop", use: { channel, viewport: { width: 1280, height: 800 } }, testMatch: "**/smoke.e2e.ts" },
  ],
  webServer: {
    command: "node node_modules/vite/bin/vite.js --port 5174 --strictPort",
    url: "http://localhost:5174",
    reuseExistingServer: true,
  },
});
