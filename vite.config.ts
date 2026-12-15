import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";

/** short commit hash of this build: GitHub Actions gives GITHUB_SHA, locally ask git, else "dev" */
function buildId(): string {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA.slice(0, 7);
  try {
    return execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim() || "dev";
  } catch {
    return "dev";
  }
}

export default defineConfig(({ command }) => ({
  base: "./",
  resolve: {
    alias: { "@sheet": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  define: {
    // the dev server serves the working copy as it is, so a commit hash read at its start would lie
    __APP_BUILD__: JSON.stringify(command === "serve" ? "dev" : buildId()),
    __APP_BUILT_AT__: JSON.stringify(new Date().toISOString()),
  },
  plugins: [
    react(),
    VitePWA({
      // a new version waits for the player's tap ("Обновить") instead of reloading mid-fight
      registerType: "prompt",
      includeAssets: ["icon.svg"],
      manifest: {
        name: "Лист персонажа D&D 5e",
        short_name: "Лист 5e",
        description: "Лист персонажа D&D 5e (2014) с авторасчётом и кубами",
        lang: "ru",
        theme_color: "#1c1b22",
        background_color: "#1c1b22",
        display: "standalone",
        orientation: "portrait",
        start_url: "./",
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,json,woff,woff2}", "NOTICE.md"],
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
      },
    }),
  ],
  build: {
    license: { fileName: "NOTICE.md" },
    chunkSizeWarningLimit: 4000,
    // Keep the offline catalog cached when only the app changes.
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [{ name: "catalog", test: /\/src\/data\/gen\/.*\.json$/ }],
        },
      },
    },
  },
  test: { environment: "node" },
}));
