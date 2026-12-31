import { PrecacheController, PrecacheRoute } from "workbox-precaching";
import { NavigationRoute, registerRoute } from "workbox-routing";

// Both controllers use the existing Workbox cache. Installation only requires
// the sheet. Activation keeps matching images, including those from older builds.
const manifest = self.__WB_MANIFEST;
const isArt = entry => entry.url.startsWith("assets/bg3-");
const all = new PrecacheController();
all.addToCacheList(manifest);
const art = manifest.filter(isArt).map(entry => all.getCacheKeyForURL(entry.url));
const listeners = new Map();
function report(message) {
  for (const client of listeners.values()) client.postMessage(message);
}

let done = 0;
const core = new PrecacheController({
  plugins: [{
    async handlerDidComplete({ event, error }) {
      if (event.type === "install" && !error) report({ type: "SHEET_PROGRESS", done: ++done, total });
    },
  }],
});
core.addToCacheList(manifest.filter(entry => !isArt(entry)));
const total = core.getCachedURLs().length;
self.addEventListener("install", core.install);
self.addEventListener("activate", all.activate);
registerRoute(new PrecacheRoute(all));
registerRoute(new NavigationRoute(all.createHandlerBoundToURL("index.html")));

// One bounded queue for all tabs. After a restart or retry, read the cache
// again and fetch only missing images. No illustration gates activation.
let retiring = false;
const transfers = new Set();
async function saveArt() {
  const cache = await caches.open(all.strategy.cacheName);
  const saved = new Set((await cache.keys()).map(request => request.url));
  const missing = art.filter(url => !saved.has(url));
  let count = art.length - missing.length;
  let failures = 0;
  let stopped = false;
  const progress = (failed = false) => report({ type: "ART_PROGRESS", done: count, total: art.length, failed });
  progress();
  async function download() {
    while (missing.length && !stopped && !retiring) {
      const url = missing.pop();
      const transfer = new AbortController();
      transfers.add(transfer);
      const timeout = setTimeout(() => transfer.abort(), 30000);
      try {
        const response = await fetch(url, { signal: transfer.signal });
        if (!response.ok || !response.headers.get("content-type")?.startsWith("image/")) throw Error(url);
        await cache.put(url, response);
        count++;
        failures = 0;
        if (count % 10 === 0) progress();
      } catch {
        if (++failures >= 6) stopped = true;
      } finally {
        clearTimeout(timeout);
        transfers.delete(transfer);
      }
    }
  }
  await Promise.all(Array.from({ length: 4 }, download));
  if (!retiring) progress(count < art.length);
}

let saving;
self.addEventListener("message", event => {
  const type = event.data?.type;
  if (type === "SKIP_WAITING") {
    // Activation waits for the old worker's extendable events, including SAVE_ART.
    // Only a confirmed update should interrupt that queue. The new sheet resumes it.
    self.registration.active?.postMessage({ type: "STOP_ART" });
    event.waitUntil(self.skipWaiting());
  } else if (type === "STOP_ART" && event.source && event.source === self.registration.waiting) {
    retiring = true;
    for (const transfer of transfers) transfer.abort();
  } else if (type === "SHEET_PROGRESS" && event.source) {
    listeners.set(event.source.id, event.source);
    event.source.postMessage({ type, done, total });
  } else if (type === "SAVE_ART" && event.source && !retiring) {
    listeners.set(event.source.id, event.source);
    saving ??= saveArt()
      .catch(() => report({ type: "ART_PROGRESS", failed: true, done: 0, total: art.length }))
      .finally(() => { saving = undefined; listeners.clear(); });
    event.waitUntil(saving);
  }
});
