// Self-contained, mobile-only component reference. This uses the same components,
// CSS and packed art as the app, outside of the PWA cache and hero storage.
import fs from "node:fs/promises";
import { resolve } from "node:path";
import react from "@vitejs/plugin-react";
import { build } from "vite";
import { fonts, notices } from "./notices.mjs";
import { packedName } from "../../src/data/art-url.ts";
import { prepareImage, resolveAsset } from "./art-source.mjs";

const read = path => fs.readFile(path, "utf8");
const dir = "test-results/mobile/library";
const index = JSON.parse(await read("src/data/art-index.json"));
const lock = JSON.parse(await read("src/data/bg3-lock.json"));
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
const images={};
for(const file of files) {
  if(!lock[file])throw Error("Нет проверенного файла "+file);
  const bytes=await prepareImage(await resolveAsset(file,lock[file]));
  images[packedName(file,lock[file])]="data:image/"+file.split(".").pop()+";base64,"+bytes.toString("base64");
}

const {output} = await build({
  configFile:false, publicDir:false, base:"./",
  plugins:[react(),{
    name:"library-assets",enforce:"pre",
    resolveId(id,from) {
      if(id==="../data/packed-image") return "\0art-in-library";
      // No active hero. The catalogue must not read the personal character store.
      if(id==="../state/store" && from?.replaceAll("\\","/").endsWith("/ui/Cost.tsx"))return resolve("src/library/preview/store.ts");
    },
    load(id) {
      if(id==="\0art-in-library")return "const map="+JSON.stringify(images)+";export const packedImage=name=>map[name];";
    },
  }],
  build:{
    write:false,cssCodeSplit:false,assetsInlineLimit:100_000_000,modulePreload:false,
    chunkSizeWarningLimit:18000,
    rolldownOptions:{input:resolve("src/library/main.tsx"),output:{format:"iife",codeSplitting:false}},
  },
});
const script=output.filter(c=>c.type==="chunk"),style=output.filter(c=>c.fileName.endsWith(".css"));
if(script.length!==1||style.length!==1||output.length!==2)throw Error("Нужны встроенные файлы "+output.map(c=>c.fileName));
if(Object.keys(script[0].modules).some(k=>k.replaceAll("\\","/").endsWith("/state/store.ts")))throw Error("Библиотека подключает сохранения");
const html=(await read("library.html")).replace(/  <script type="importmap">[^<]+<\/script>\r?\n/,"")
  .replace("</head>",()=>"<style>"+style[0].source+"</style></head>")
  .replace("</body>",()=>notices([...fonts,"react","react-dom","scheduler","lucide-react","@tabler/icons-react"])+"</body>")
  .replace(/<script[^>]*><\/script>/,()=>"<script>"+script[0].code.replace(/<\/script/gi,"<\\/script")+"</script>");
await fs.mkdir(dir,{recursive:true});
await fs.writeFile(dir+"/index.html",html);
console.log(dir+"/index.html",Buffer.byteLength(html),"bytes,",Object.keys(images).length,"images");
