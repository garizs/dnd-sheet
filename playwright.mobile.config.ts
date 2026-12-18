import { defineConfig, devices } from "@playwright/test";
import config from "./playwright.config";

// Run the standard suite once, then repeat the most layout-sensitive flows
// on a small Android screen and on a phone-sized WebKit viewport in dark mode.
const repeatOnMobile = {
  testMatch: /\/(background|level-up|level-options|pointbuy|spell-browser|screens|wizard|magic-rules|combat-regressions|turn|aasimar|rolls|flow)\.e2e\.ts$/,
  grepInvert: /quick build/,
};

export default defineConfig({
  ...config,
  projects: [
    ...config.projects!,
    {
      ...repeatOnMobile, name: "small",
      use: { ...devices["Galaxy S9+"], deviceScaleFactor: 1, viewport: { width: 320, height: 640 } },
    },
    {
      ...repeatOnMobile, name: "ios",
      use: {
        ...devices["iPhone SE"], channel: undefined, browserName: "webkit",
        viewport: { width: 375, height: 667 }, colorScheme: "dark",
        launchOptions: { executablePath: process.env.PLAYWRIGHT_WEBKIT_EXECUTABLE_PATH },
      },
    },
  ],
});
