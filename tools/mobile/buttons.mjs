// Run from the sheet project. Audit the rendered controls and sources separately.
import { globSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parse } from "vite";
import { sourceOf, uiSource } from "./asset-audit.mjs";

export const buttonModule = "node_modules/@garizs/dnd-ui/src/Button.tsx";
export function files() {
  return ["src/App.tsx", ...globSync(["src/ui/**/*.{ts,tsx}","src/library/**/*.{ts,tsx}",uiSource+"*.{ts,tsx}"])
    .map(path=>path.replaceAll("\\","/")).filter(path=>!/\.(spec|test)\.tsx?$/.test(path)
      && !/\/CombatTab\.tsx$/.test(path) && !path.includes("/table/")).sort()];
}
export async function sourceTree(path,source) {
  const {program,errors}=await parse(path,source);
  if (errors.length) throw Error(path+" "+JSON.stringify(errors[0]));
  return program;
}
export function visit(node,fn,parents=[]) {
  if (!node || typeof node!=="object") return;
  if (Array.isArray(node)) { for(const el of node)visit(el,fn,parents); return; }
  if (typeof node.type!=="string")return;
  fn(node,parents);
  parents.push(node);
  for(const value of Object.values(node))visit(value,fn,parents);
  parents.pop();
}
export const attr=(node,name)=>node.openingElement.attributes.find(a=>a.name?.name===name);
export const tag=node=>node.openingElement.name.name;
export const literal=n=>n?.value??n?.expression?.value;

async function audit() {
  const issues=[], totals={};
  const count=name=>{ totals[name]=(totals[name]??0)+1; };
  const components=["Button","IconButton","Segmented","ApplyButton","ConfirmButtons"];
  for(const path of files()){
    const src=readFileSync(path,"utf8");
    const root=await sourceTree(path,src);
    const issue=(n,reason)=>issues.push(path+":"+src.slice(0,n.start).split("\n").length+" "+reason);
    const aliases=new Map(),modules=new Map();
    for (const stmt of root.body) if (stmt.type==="ImportDeclaration") {
      for (const m of stmt.specifiers) {
        aliases.set(m.local.name,m.imported?.name??m.local.name);
        modules.set(m.local.name,sourceOf(path,stmt.source.value));
      }
    }
    visit(root,n=>{
      if(n.type==="JSXElement"){
        const name=aliases.get(tag(n))??tag(n);
        if (name==="button"){
          count("native");
          if(path!==buttonModule)issue(n,"Встроенная кнопка вне Button.");
        }
        if(components.includes(name)){
          count(name);
          const expected=["ApplyButton","ConfirmButtons"].includes(name) ? "node_modules/@garizs/dnd-ui/src/Mechanics.tsx" : buttonModule;
          if ((modules.get(tag(n)) ?? path) !== expected) issue(n,"Компонент "+name+" объявлен вне общего модуля.");
        }
        if(name==="input" && ["button","submit","image","reset"].includes(literal(attr(n,"type")?.value)))
          issue(n,"Кнопка формы через input вне Button.");
        if(/^(div|span|i|b|li|section|article|label|img|svg)$/.test(name) && (attr(n,"onClick")||attr(n,"onPointerUp")))
          issue(n,"Интерактивный блок без нативной кнопки.");
        const children=n.children.filter(c=>c.type!=="JSXText"||c.value.trim());
        if(name==="Button" && children.length===1 && children[0].type==="JSXElement"
          && ["SystemSymbol","Art"].includes(aliases.get(tag(children[0]))??tag(children[0])))
          issue(n,"Для кнопки с одним значком нужен IconButton.");
        if(name==="IconButton" && !["aria-label","aria-labelledby","label"].some(k=>attr(n,k)) && !n.openingElement.attributes.some(a=>a.type==="JSXSpreadAttribute"))
          issue(n,"У иконочной кнопки нет доступного имени.");
        if(literal(attr(n,"role")?.value)==="button" && name!=="button" && !components.includes(name))
          issue(n,"Ненативная имитация кнопки.");
      }
      if(n.type==="CallExpression"&&["createElement","jsx","jsxs","jsxDEV"].includes(aliases.get(n.callee.name)??n.callee.name??n.callee.property?.name)
        &&literal(n.arguments[0])==="button")issue(n,"Создание кнопки вне библиотеки.");
    });
  }
  console.log("Button audit",JSON.stringify(totals),"issues",issues.length);
  if (issues.length || totals.native!==1 || components.some(name=>!totals[name])) {
    console.error(issues.slice(0,30).join("\n"));process.exitCode=1;
  }
}
if(import.meta.url===pathToFileURL(resolve(process.argv[1]??".")).href) await audit();
