// Run at the repository root. Checks the real mobile sheet. No entry point or UI is generated.
import { createHash } from "node:crypto";
import { existsSync, globSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { posix } from "node:path";
import { gzipSync } from "node:zlib";
import { build, parseSync } from "vite";
import { systemSymbols, systemGlyphs, systemDrawings, systemFiles } from "../../src/ui/library/symbolRegistry.ts";

const registry = "src/ui/library/symbolRegistry.ts";
const renderer = "src/ui/library/SystemSymbol.tsx";
const reportDir = "test-results/mobile/system-symbols";
const read = file => readFileSync(file, "utf8");
const digest = text => createHash("sha256").update(text).digest("hex");
const slash = s => s.replaceAll("\\", "/");
const paths = globSync("src/**/*.{ts,tsx,css}").map(slash).sort().filter(p =>
  !p.startsWith("src/table/") && !p.startsWith("src/library/") &&
  !/(?:\.test|\.spec|\.d)\.tsx?$/.test(p) && !/^src\/ui\/tabs\/(?:CombatTab|BattleHud|CombatLayout)\./.test(p));
const issues=[], imports=[], nodes=[], css=[], fonts=[], declarations=new Map(), references=new Map(), seen = new Map();
const record = (map, key, value) => {
  if (!map.has(key)) map.set(key, []);
  map.get(key).push(value);
};
const keys = Object.keys({...systemSymbols,...systemGlyphs});
const iconPackages = new Set(Object.values(systemSymbols).map(x=>x.source));
const drawingTags = {
  svg: ["ResourceMarker","Measure","RolledDie"],
  img: ["Art","Avatar"],
};
const glyphs = /[✕⇩⋮▲▼↑✎⧉●◆✦◌∞⇄✓⌄›‹✅⚠⚡➕➖🗑]|^\+\s+[А-Я]/u;
const fileMatches = (code,node) => node && code.slice(node.start, node.end);
const unique = items => [...new Set(items)].sort();
const fail = (at,reason) => issues.push({at,reason});
const componentId = /^[A-Z]|^use[A-Z]/;
const rawGraphics = /^(?:svg|img|image|canvas|object|picture|embed|symbol|use|foreignObject|iframe)$/;
const locators = {};
const allowedSvg = new Map(Object.values(systemDrawings).map(x=>[x.component,x.source]));
const fileLinks = new Map();
const glyphOwners = new Set([registry, "src/ui/library/Economy.tsx"]);
const registered = new Map(Object.entries(systemSymbols).map(([id,value])=>[value.component,id]));
const cssOwners = Object.fromEntries(Object.values(systemDrawings)
  .flatMap(x=>[...x.selector.matchAll(/\.([a-z][\w-]+)/g)].map(m=>[m[1],x.source])));

for (const file of paths) {
  const code = read(file);
  const at = item => file + ":" + (code.slice(0, typeof item === "number" ? item : item.start).split("\n").length);
  if (file.endsWith(".css")) {
    const source = code.replace(/\/\*[\s\S]*?\*\//g, s=>s.replace(/[^\n]/g," "));
    for(const m of source.matchAll(/url\(\s*["']?([^"')\s]+)["']?\s*\)/gi)) {
      const name = m[1];
      if(!/^@fontsource-variable\/(inter|lora)\/files\/\1-(cyrillic|latin)-wght-normal\.woff2$/.test(name)
        || file!=="src/mobile.css" || !existsSync("node_modules/"+name)) fail(at(m.index),"Источник CSS вне реестра: "+name);
      else fonts.push({at:at(m.index),file:name});
    }
    for(const m of source.matchAll(/(?:^|[;{])\s*content\s*:\s*([^;}\n]+)|(?:-webkit-)?image-set\s*\(|mask-image\s*:/gi)) {
      // U+00AD is the discretionary word break used by compactTitle.
      if(file==="src/ui/library/FeatureTile.css" && m[1]?.trim()==='"\\00ad"' &&
        source.slice(0,m.index).trimEnd().endsWith(".aa-tile .compact-break::after"))continue;
      if(!/^(?:""|' '|''|normal|none)$/.test(m[1]?.trim()))fail(at(m.index),"Местный знак CSS: "+m[0]);
    }
    for(const m of source.matchAll(/([^{};]+)::(?:before|after)\s*\{([^}]*)}/g)) {
      const selector=m[1].trim();
      css.push({at:at(m.index),selector});
      if(/(?:rotate\(|(?:^|;)\s*border(?:-radius|-inline-end|-right|-block-end|-bottom)?:)/i.test(m[2]) &&
        !Object.values(systemDrawings).some(x=>x.css===file))fail(at(m.index),"Незарегистрированный знак CSS: "+selector);
    }
    continue;
  }
  const { program, errors } = parseSync(file,code);
  if (errors.length) throw Error(file+" "+JSON.stringify(errors[0]));
  const refs=[], calls=[], aliases=new Map();
  const text=n=>fileMatches(code,n);
  function checkImport(node) {
    const spec=node.source?.value ?? node.arguments?.[0]?.value;
    if(typeof spec!=="string")return;
    if(/\.(?:svg|png|gif|jpe?g|ico|webp|avif)(?:\?|$)/i.test(spec))fail(at(node),"Прямой импорт изображения: "+spec);
    if(!/^(?:@tabler\/icons|lucide|react-icons|@heroicons\/|@fortawesome\/|@phosphor-icons\/)/.test(spec))return;
    if(file!==renderer || !iconPackages.has(spec) || node.type!=="ImportDeclaration") {
      fail(at(node),"Прямое подключение значков: "+spec);
      return;
    }
    for(const s of node.specifiers) {
      const name=s.imported?.name;
      if(!name || s.local.name!==name || systemSymbols[registered.get(name)]?.source!==spec)
        fail(at(s),"Неизвестный импорт: "+text(s));
      imports.push({at:at(s),name,source:spec});
    }
  }
  for(const node of program.body)if(node.type==="ImportDeclaration") {
    for(const spec of node.specifiers)aliases.set(spec.local.name,spec.imported?.name||spec.local.name);
  }
  function visit(n, parent, owner) {
    if (!n?.type) return;
    if(n.type==="FunctionDeclaration" || n.type==="VariableDeclarator" && /Function/.test(n.init?.type)) {
      if(componentId.test(n.id?.name)) {
        owner=n.id.name;
        record(declarations,file+"#"+owner,at(n));
      }
    }
    if(n.type==="ImportDeclaration" || n.type==="ImportExpression" || n.type.startsWith("Export") && n.source ||
      n.type==="CallExpression" && n.callee.name==="require")checkImport(n);
    if(n.type==="CallExpression") {
      const callee=text(n.callee), arg=n.arguments[0]?.value;
      if(callee==="symbolText") {
        if(!Object.hasOwn(systemGlyphs,arg))fail(at(n),"Знак для строки не определён");
        calls.push({at:at(n),component:owner,kind:"symbolText",id:arg});
      }
      if(/(?:^|\.)createElement(?:NS)?$/.test(callee) && n.arguments.some(a=>rawGraphics.test(a.value)) &&
        !(file==="src/ui/Avatar.tsx" && arg==="canvas")) fail(at(n),"Обход компонента через "+callee);
      if(/^use[A-Z]/.test(callee)) record(references,callee,at(n));
    }
    if(n.type==="NewExpression" && n.callee.name==="Image" && file!=="src/ui/Avatar.tsx")fail(at(n),"Изображение без Art");
    if(n.type==="JSXOpeningElement") {
      const tag=aliases.get(text(n.name))??text(n.name);
      const attrs=Object.fromEntries(n.attributes.filter(a=>a.type==="JSXAttribute").map(a=>[a.name.name,a.value]));
      if(componentId.test(tag)) record(references,tag,at(n));
      if(rawGraphics.test(tag)) {
        const authorized = drawingTags[tag]?.includes(owner) &&
          (tag==="svg" ? allowedSvg.get(owner)===file : file==="src/ui/"+owner+".tsx");
        if(!authorized)fail(at(n),"Вне зарегистрированного компонента: "+tag);
        nodes.push({at:at(n),tag,component:owner});
      }
      if("data-system-symbol" in attrs && file!==renderer)fail(at(n),"Подделка data-system-symbol");
      if(tag==="SystemSymbol") {
        const value=attrs.id;
        if(!value)fail(at(n),"Нет ID");
        calls.push({at:at(n),component:owner,kind:tag,id:value?.value ?? value?.expression?.value,
          expression:text(value),size:text(attrs.size),stroke:text(attrs.stroke)});
      }
      if(attrs.className)for(const [name,origin] of Object.entries(cssOwners))
        if(origin!==file && new RegExp("(?<![\\w-])"+name+"(?![\\w-])").test(text(attrs.className)))
          fail(at(n),"Локальное повторение ."+name);
    }
    const value=n.type==="TemplateElement" ? n.value.cooked :
      n.type==="JSXText" || n.type==="Literal" && typeof n.value==="string" ? n.value : undefined;
    if(value && !glyphOwners.has(file)) {
      if(value.startsWith("system:") && value!=="system:" && Object.hasOwn({...systemSymbols,...systemGlyphs},value))
        refs.push({id:value,at:at(n),component:owner});
      if(glyphs.test(value) || n.type==="JSXText" && (/^[+×−]$/.test(value) || /×$/.test(value)) &&
        /Button$/.test(parent.openingElement?.name.name)) fail(at(n),"Знак вне реестра: "+value.trim().slice(0,80));
      if(/data:image\/|<svg(?:\s|>)/i.test(value))fail(at(n),"Рисунок в строке");
    }
    for(const item of Object.values(n)) {
      if(Array.isArray(item))for(const child of item)visit(child,n,owner);
      else if(item?.type)visit(item,n,owner);
    }
  }
  visit(program,null,"module");
  for(const use of calls) {
    if(use.id) {
      if(!keys.includes(use.id))fail(use.at,"Неизвестный ID: "+use.id);
      else record(seen,use.id,use);
      continue;
    }
    // Indirect keys live in a literal table or a conditional, in the same source file.
    const candidates=refs.filter(ref=>!calls.some(c=>c.id===ref.id && ref.at===c.at));
    if(!candidates.length) fail(use.at,"Нет источника для "+use.expression);
    for(const ref of candidates)record(seen,ref.id,{...use,declaredAt:ref.at});
  }
  if(calls.length)locators[file]=calls;
}

for(const [name] of registered)if(imports.filter(s=>s.name===name).length!==1)fail(renderer,"Нет единственного импорта "+name);
for(const tag of ["svg","img"])for(const owner of drawingTags[tag])
  if(nodes.filter(n=>n.tag===tag&&n.component===owner).length!==1)fail(owner,"Ожидается один источник "+tag);

const assets = [];
for(const key of keys) {
  const info=systemSymbols[key]??systemGlyphs[key], uses=seen.get(key)??[];
  if(!uses.length)fail(registry,"Нет потребителя "+key);
  const sizes=unique(uses.flatMap(u=>u.size?.match(/\d+/g)??[])).map(Number).sort((a,b)=>a-b);
  assets.push({key,...info,category:info.symbol?"text":"icon",file:renderer,
    selector:'[data-system-symbol="'+key+'"]',sizes,components:unique(uses.map(u=>u.kind)),
    consumers:unique(uses.map(u=>u.at)),uses});
}
for(const [key,d] of Object.entries(systemDrawings)) {
  const links=declarations.get(d.source+"#"+d.component)??[];
  const consumers=references.get(d.component)??[];
  if(links.length!==1 || !consumers.length)fail(d.source,"Нет компонента или использования "+d.component);
  if(d.css&&!paths.includes(d.css))fail(d.source,"Не найден CSS "+d.css);
  assets.push({key,...d,category:"drawing",components:[d.component],sizes:[],definitions:links,consumers:unique(consumers)});
}
for(const [key,d] of Object.entries(systemFiles)) {
  const data=readFileSync(d.source);
  const file=posix.basename(d.source);
  const sizes=[];
  if(file.endsWith(".png")) {
    const width=data.readUInt32BE(16),height=data.readUInt32BE(20);
    if(width!==height || !file.endsWith("-"+width+".png"))fail(d.source,"Неверный размер");
    sizes.push(width);
  }
  const consumers=d.consumers.map(path=>{
    const source=read(path),index=source.indexOf(file);
    if(index<0)fail(path,"Нет ссылки на "+file);
    return path+":"+source.slice(0,index).split("\n").length;
  });
  fileLinks.set(d.source,consumers);
  assets.push({key,...d,category:"pwa",file:d.source,components:[],sizes,states:["значок"],consumers,
    bytes:data.length,sha256:digest(data)});
}
for(const file of globSync("public/**/*.{svg,ico,png,gif,jpg,jpeg,avif,webp}").map(slash))
  if(!fileLinks.has(file))fail(file,"Незарегистрированный файл");
if(new Set(assets.map(a=>a.key)).size!==assets.length)fail(registry,"Повтор ID");
if(new Set(fonts.map(a=>a.file)).size!==4)fail("src/mobile.css","Проверить состав шрифтов");

const result=await build({configFile:false,logLevel:"silent",build:{write:false,minify:true,
  lib:{entry:renderer,formats:["es"]},rolldownOptions:{external:/^react(?:\/.*)?$/}}});
const chunks=[].concat(result).flatMap(r=>r.output).filter(o=>o.type==="chunk");
const modules=chunks.flatMap(chunk=>Object.keys(chunk.modules).map(slash));
const icons=modules.filter(m=>m.includes("/esm/icons/")).map(m=>posix.basename(m));
const bytes=chunks.reduce((n,c)=>n+Buffer.byteLength(c.code),0);
const gzip=chunks.reduce((n,c)=>n+gzipSync(c.code).length,0);
if(icons.length!==registered.size)fail(renderer,"В пакет попали лишние или пропущены нужные модули значков");
if(modules.some(m=>/\/(?:bg3-lock|art-index|art-bases)\.json$/.test(m)))fail(renderer,"Лишние игровые данные в пакете знаков");
const bundle={entry:renderer,external:"react",bytes,gzip,icons};
const report={sourceDigest:digest(paths.map(p=>p+"\0"+read(p)).join("\0")),files:paths,issues,counts:{
  assets:assets.length,icons:Object.keys(systemSymbols).length,glyphs:Object.keys(systemGlyphs).length,
  drawings:Object.keys(systemDrawings).length,pwa:Object.keys(systemFiles).length,fonts:fonts.length,
  consumers:Object.keys(locators).length,symbolCalls:Object.values(locators).flat().length,
},bundle,assets,nodes,imports,css,fonts};
mkdirSync(reportDir,{recursive:true});
writeFileSync(reportDir+"/summary.json",JSON.stringify(report,null,2)+"\n");
console.log(report.counts, {bytes,gzip,issues:issues.length});
if(issues.length) {console.error(issues.slice(0,40));process.exitCode=1;}
