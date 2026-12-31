// One HTML file that works without a server: scripts, styles, fonts and drawings are inside.
import fs from "node:fs/promises";
import { dirname, resolve } from "node:path";
import react from "@vitejs/plugin-react";
import { build } from "vite";
import { fonts, notices } from "./notices.mjs";
import { packedName } from "@garizs/dnd-ui/drawings";

const packed = "node_modules/@garizs/dnd-ui/dist/art/";

/** Drawings by their packed names, as data. Every file must have a lock of the registry. */
export async function inlineArt(files, lock) {
  const images={};
  for(const file of files) {
    if(!lock[file])throw Error("Нет проверенного файла "+file);
    const bytes=await fs.readFile(packed+packedName(file,lock[file]));
    images[packedName(file,lock[file])]="data:image/"+file.split(".").pop()+";base64,"+bytes.toString("base64");
  }
  return images;
}

/** artModule is the file of the page that sets a drawings source. It is replaced with a table. */
export async function standalone({ html, entry, artModule, images, out, plugins=[], resolve:aliases }) {
  const art=resolve(artModule);
  let inlined=false;
  const {output} = await build({
    configFile:false, publicDir:false, base:"./", resolve:aliases,
    plugins:[react(),...plugins,{
      name:"library-assets",enforce:"pre",
      load(id) {
        if(resolve(id)!==art)return;
        inlined=true;
        return "import {setArtSource} from \"@garizs/dnd-ui/drawings\";const map="+JSON.stringify(images)+";setArtSource(name=>map[name]);";
      },
    }],
    build:{
      write:false,cssCodeSplit:false,assetsInlineLimit:100_000_000,modulePreload:false,
      chunkSizeWarningLimit:18000,
      rolldownOptions:{input:resolve(entry),output:{format:"iife",codeSplitting:false}},
    },
  });
  if(!inlined)throw Error("В автономные примеры не подключены упакованные изображения");
  const script=output.filter(c=>c.type==="chunk"),style=output.filter(c=>c.fileName.endsWith(".css"));
  if(script.length!==1||style.length!==1||output.length!==2)throw Error("Нужны встроенные файлы "+output.map(c=>c.fileName));
  if(Object.keys(script[0].modules).some(k=>k.replaceAll("\\","/").endsWith("/state/store.ts")))throw Error("Библиотека подключает сохранения");
  const page=(await fs.readFile(html,"utf8"))
    .replace("</head>",()=>"<style>"+style[0].source+"</style></head>")
    .replace("</body>",()=>notices([...fonts,"react","react-dom","scheduler","lucide-react","@tabler/icons-react"])+"</body>")
    .replace(/<script[^>]*><\/script>/,()=>"<script>"+script[0].code.replace(/<\/script/gi,"<\\/script")+"</script>");
  await fs.mkdir(dirname(out),{recursive:true});
  await fs.writeFile(out,page);
  console.log(out,Buffer.byteLength(page),"bytes,",Object.keys(images).length,"images");
}
