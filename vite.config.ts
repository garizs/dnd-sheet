import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { uiArt } from "@garizs/dnd-ui/vite";
import { freshData } from "./tools/fresh-data.mjs";

/** short commit hash of this build: GitHub Actions gives GITHUB_SHA, locally ask git, else "dev" */
function buildId(): string {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA.slice(0, 7);
  try {
    return execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim() || "dev";
  } catch {
    return "dev";
  }
}

export default defineConfig(({ command, mode }) => ({
  base: mode === "srd" ? "/sheet/" : "./",
  resolve: {
    alias: { "@garizs/sheet-host": fileURLToPath(new URL("./src/table/host.ts", import.meta.url)) },
  },
  optimizeDeps: { include: ["jsqr", "react", "react-dom", "react/jsx-runtime", "lucide-react", "zod"], exclude: ["@garizs/dnd-vtt-client"] },
  define: {
    "import.meta.env.VITE_STANDALONE_SHEET": JSON.stringify("true"),
    // the dev server serves the working copy as it is, so a commit hash read at its start would lie
    __APP_BUILD__: JSON.stringify(command === "serve" ? "dev" : buildId()),
    __APP_BUILT_AT__: JSON.stringify(new Date().toISOString()),
  },
  plugins: [
    // The sheet for the table is built from a catalogue of its own.
    { name: "fresh-data", config() { if (mode !== "srd") freshData(); } },
    react(),
    uiArt(),
    VitePWA({
      // a new version waits for the player's tap ("Обновить") instead of reloading mid-fight
      injectRegister: false,
      registerType: "prompt",
      includeAssets: ["icon.svg"],
      manifest: {
        name: mode === "srd" ? "Лист персонажа D&D 5e за столом" : "Лист персонажа D&D 5e",
        short_name: "Лист 5e",
        description: "Лист персонажа D&D 5e (2014) с авторасчётом и кубами",
        lang: "ru",
        theme_color: "#161e2a",
        background_color: "#10161e",
        display: "standalone",
        start_url: mode === "srd" ? "/sheet/" : "./",
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      ...(mode === "srd" ? {
        scope: "/sheet/",
        workbox: {
          globPatterns: ["index.html", "assets/*.{js,css,woff,woff2,png,webp}"],
          ignoreURLParametersMatching: [],
          navigateFallback: "index.html",
          navigateFallbackAllowlist: [/^\/sheet\/(?:index\.html)?(?:\?.*)?$/],
          maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        },
      } : {
        strategies: "injectManifest",
        srcDir: "src",
        filename: "sw.js",
        injectManifest: {
          globPatterns: ["**/*.{js,css,html,svg,png,webp,json,woff,woff2}", "NOTICE.md"],
          maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        },
      }),
    }),
  ],
  build: {
    license: { fileName: "NOTICE.md" },
    chunkSizeWarningLimit: 4000,
    // Keep the offline catalog cached when only the app changes.
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [{ name: "catalog", test: /\/src\/data\/gen\/.*\.json$/ },
            { name: "spells", test: /\/dnd-core\/dist\/data\/spells\// }],
        },
      },
    },
  },
  // Building every class through twenty levels takes seconds, and more on a busy machine.
  test: { environment: "node", testTimeout: 30_000 },
}));
