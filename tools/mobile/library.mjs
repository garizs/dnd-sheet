// Self-contained, mobile-only component reference. This uses the same components,
// CSS and packed art as the app, outside of the PWA cache and hero storage.
import fs from "node:fs/promises";
import { inlineArt, standalone } from "./standalone.mjs";

const read = path => fs.readFile(path, "utf8");
const index = JSON.parse(await read("node_modules/@garizs/dnd-ui/dist/registry/art-index.json"));
const lock = JSON.parse(await read("node_modules/@garizs/dnd-ui/dist/registry/bg3-lock.json"));
const sources = (await Promise.all((await fs.readdir("src/library")).filter(s=>/\.tsx?$/.test(s))
  .map(s=>read("src/library/"+s)))).join("\n");
const art = new Set(Array.from(sources.matchAll(/"((?:item|spell|condition|resource|feature):[\w:#-]+)"/g),m=>m[1]));
for (const key of Object.keys(JSON.parse(await read("src/data/mobile-art.json")))) art.add(key);
for(const key of ["feature:spell-mastery","feature:aura-of-protection","feature:aura-of-devotion",
  "condition:concentration","resource:ki","resource:rage","resource:lay-on-hands","resource:abjuration-arcane-ward",
  "resource:sorcery-points","resource:channel-divinity","resource:wild-shape","spell:fly",
  ...[0,1,2].map(i=>"feature:open-hand-technique#"+i)])art.add(key);
for(const feature of JSON.parse(await read("src/data/gen/features.json")))art.add("feature:"+feature.id);
const files = new Set(Object.entries(index).filter(([k,f])=>f && (art.has(k) || /^(badge|die|damage):/.test(k))).map(([,f])=>f));
await standalone({ html:"library.html", entry:"src/library/main.tsx", artModule:"src/library/art.ts",
  images:await inlineArt(files,lock), out:"test-results/mobile/library/index.html" });
