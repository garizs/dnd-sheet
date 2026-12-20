// Discover the public React API in modules loaded by the personal entry.
// Follow actual import paths, including aliases, namespace imports and barrels.
import { createHash } from "node:crypto";
import { posix } from "node:path";
import { readFileSync } from "node:fs";
import { moduleGraph } from "./asset-audit.mjs";

const rootFiles = new Set(["src/ui/Art.tsx","src/ui/Sheet.tsx","src/ui/Cost.tsx","src/ui/Dice.tsx"]);
export const library = p=>p.startsWith("src/ui/library/") || rootFiles.has(p);
const shell = "src/ui/tabs/CombatTab.tsx";
const sha = path=>createHash("sha256").update(readFileSync(path)).digest("hex");
const intrinsic = {
  button:"Button", input:"Fields", select:"Fields", textarea:"Fields", fieldset:"Fields",
  details:"Disclosure", summary:"Disclosure", dialog:"Sheet", nav:"Navigation",
};
const responsibility = Object.fromEntries(Object.entries(intrinsic).map(([tag,name])=>[tag,
  name==="Sheet" ? "src/ui/Sheet.tsx" : "src/ui/library/"+name+".tsx"]));
const behavior = /^(?:variant|disabled|reason|muted|view|pending|pressed|expanded|mode|selected|kind|checked|empty|layout|intent|type|size|shape|compact|remaining|error|status|hidden|active|state|loading|level|critical|source|role|value|open|on[A-Z].*)$/;
function propValue(prop) {
  if(!prop.value)return true;
  const expression=prop.value.expression??prop.value;
  return expression.type==="Literal"?expression.value:"dynamic";
}
export function visit(n,fn) {
  if(!n || typeof n!=="object")return;
  if(n.type && fn(n)===false)return;
  for(const child of Object.values(n))if(child&&typeof child==="object")visit(child,fn);
}
function bindings(path,program,graph) {
  const local=new Map(), outward=new Map(), star=[], definitions=new Map();
  for(const node of program.body) {
    const spec=node.source?.value;
    const base=spec?.startsWith(".")&&posix.join(posix.dirname(path),spec);
    const target=base&&["",".ts",".tsx","/index.ts","/index.tsx"].map(s=>base+s).find(p=>graph.has(p));
    if(node.type==="ImportDeclaration"&&node.importKind!=="type") {
      for(const s of node.specifiers)if(s.importKind!=="type")local.set(s.local.name,{
        path:target,name:s.imported?.name??(s.type==="ImportNamespaceSpecifier"?"*":"default"),
      });
    }
    if(node.type==="ExportAllDeclaration"&&target)star.push(target);
    const exported=["ExportDefaultDeclaration","ExportNamedDeclaration"].includes(node.type);
    const binding=exported ? node.declaration : node;
    if(exported)for(const s of node.specifiers??[])if(s.exportKind!=="type")
      outward.set(s.exported.name,{path:target,name:s.local.name});
    if(!binding)continue;
    const members=binding.type==="VariableDeclaration"?binding.declarations:[binding];
    for(const item of members) {
      const name=item.id?.name;
      if(!name || !/^[A-Z]/.test(name))continue;
      if(!["FunctionDeclaration","ClassDeclaration"].includes(item.type)
        &&!(item.type==="VariableDeclarator"&&["ArrowFunctionExpression","FunctionExpression","CallExpression"].includes(item.init?.type)))continue;
      definitions.set(name,item);
      if(exported)outward.set(node.type==="ExportDefaultDeclaration"?"default":name,{name});
    }
  }
  return {local,outward,star,definitions};
}
export function componentGraph(problems) {
  const graph=moduleGraph();
  const paths=[...graph.keys()].filter(p=>p.endsWith(".tsx")).sort();
  const modules=new Map([...graph].filter(([,m])=>m.program).map(([p,m])=>[p,bindings(p,m.program,graph)]));
  const catalog=new Map(),uses=new Map(),natives={},partial=[];
  const line=(path,n)=>graph.get(path).code.slice(0,n.start).split("\n").length;
  const warn=(path,n,reason)=>problems.push({path,line:line(path,n),reason});
  function lookup(path,name,external=false,seen=new Set()) {
    const scope=modules.get(path);
    if(!scope||seen.has(path+"#"+name+"/"+external))return;
    seen.add(path+"#"+name+"/"+external);
    if(!external&&scope.definitions.has(name))return {path,name};
    const ref=(external?scope.outward:scope.local).get(name);
    if(ref) {
      if(ref.path)return lookup(ref.path,ref.name,true,seen);
      if(external)return lookup(path,ref.name,false,seen);
      return;
    }
    if(!external)return;
    for(const target of scope.star) {
      const linked=lookup(target,name,true,seen);
      if(linked)return linked;
    }
  }
  for(const path of paths.filter(library)) {
    const mod=modules.get(path);
    for(const [name,decl] of mod.definitions) {
      if(![...mod.outward.values()].some(s=>s.name===name&&!s.path))continue;
      if(catalog.has(name))warn(path,decl,"Два владельца компонента "+name);
      catalog.set(name,{name,path,sha256:sha(path),line:line(path,decl),uses:[]});
    }
  }
  const names=new Set(catalog.keys());
  const resolveTag=(path,jsx)=>{
    if(jsx.type==="JSXMemberExpression") {
      const ns=modules.get(path).local.get(jsx.object.name);
      if(ns?.name==="*")return lookup(ns.path,jsx.property.name,true);
    }
    return lookup(path,jsx.name);
  };
  for(const path of paths) {
    const seen=[], {program,code}=graph.get(path);
    uses.set(path,seen);
    for(const [key,decl] of modules.get(path).definitions)
      if(catalog.has(key)&&catalog.get(key).path!==path)warn(path,decl,"Локальный двойник "+key);
    const last=path===shell ? code.indexOf("function TableCombat(") : -1;
    if(last>=0)partial.push(path+"#TableCombat");
    visit(program,n=>{
      if(last>=0 && n.start>=last)return false;
      if(n.type!=="JSXOpeningElement")return;
      const tag=code.slice(n.name.start,n.name.end);
      if(Object.hasOwn(responsibility,tag)) {
        (natives[tag]??=[]).push({path,line:line(path,n)});
        if(path!==responsibility[tag])warn(path,n,"Прямой "+tag+" вне "+responsibility[tag]);
      }
      const attrs=n.attributes.filter(a=>a.type==="JSXAttribute");
      const owner=resolveTag(path,n.name);
      if(attrs.some(a=>a.name.name==="role" && ["alert","status"].includes(propValue(a))) && owner?.name!=="SystemMessage")
        warn(path,n,"Несогласованное оповещение "+tag);
      const record=catalog.get(owner?.name);
      if(!record||record.path!==owner.path) {
        if(catalog.has(tag))warn(path,n,"Чужая реализация "+tag);
        return;
      }
      const props=Object.fromEntries(attrs.filter(a=>behavior.test(a.name.name)).map(a=>[a.name.name,propValue(a)]));
      const use={path,line:line(path,n),tag:record.name,local:tag,props,implementation:record.path};
      record.uses.push(use);seen.push(use);
      if(!library(path)&&["Sheet","SlotSquare"].includes(record.name))warn(path,n,"Прямой вызов "+record.name);
      if(record.name!=="MechanicRow")return;
      if(!n.selfClosing)warn(path,n,"Произвольное содержимое строки");
      for(const a of attrs) {
        const key=a.name.name;
        if(["price","detail","effects","meta","source","reason","title"].includes(key))visit(a.value,k=>{
          if(["JSXOpeningElement","JSXOpeningFragment"].includes(k.type))warn(path,k,"JSX вместо данных "+key);
        });
        if(key==="control")visit(a.value,k=>{
          if(k.type!=="JSXElement")return;
          const part=resolveTag(path,k.openingElement.name)?.name;
          if(["ApplyButton","Button","IconButton"].includes(part))return false;
          if(["EffectsPreview","DamageType","MechanicPrice","ResourcePrice","SlotPrice","MechanicSummary","MechanicRow","DiceRow"].includes(part))
            warn(path,k,"Вместо отдельного управления встроена механика "+part);
        });
      }
    });
  }
  for(const {name,path,uses:list} of catalog.values())if(!list.length)problems.push({path,reason:"Компонент без потребителя "+name});
  for(const tag of Object.keys(responsibility))if(!natives[tag]?.length)
    problems.push({reason:"Нет базовой реализации "+tag});
  return {graph,paths,partial,names,uses,natives,resolveTag,
    catalog:[...catalog.values()].sort((a,b)=>a.name.localeCompare(b.name)),
    hosts:[...new Set([...catalog.values()].map(r=>r.path))].sort().map(path=>({path,name:posix.basename(path),sha256:sha(path)})),
  };
}
