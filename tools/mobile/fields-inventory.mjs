// Read-only inventory of actual TSX controls in the personal sheet and its catalogue.
import { readFileSync, readdirSync } from "node:fs";
import { resolve, relative, basename } from "node:path";
import { pathToFileURL } from "node:url";
import { parseSync, Visitor } from "rolldown/utils";

export const root=resolve(import.meta.dirname,"../..");
export const definition="node_modules/@garizs/dnd-ui/src/Fields.tsx";
export const names=["TextField","SearchField","NumericField","CheckboxField","RadioField","ChoiceField",
  "ColorField","FileField","SelectField","TextAreaField","FieldGroup","Counter"];
const native=new Set(["input","select","textarea","fieldset"]);
const classify=(name,attr)=>{
  if (name==="select") return "SelectField";
  if (name==="fieldset") return "FieldGroup";
  if (name==="textarea") return "TextAreaField";
  if (name!=="input") return name;
  if (attr.type?.startsWith("{") && attr.type.includes("checkbox") && attr.type.includes("radio")) return "ChoiceField";
  if (!attr.type || attr.type==="text") return /numeric|decimal/.test(attr.inputMode) ? "NumericField" : "TextField";
  return {search:"SearchField",number:"NumericField",checkbox:"CheckboxField",radio:"RadioField",
    file:"FileField",color:"ColorField"}[attr.type] ?? "unknown";
};

export function sources(){
  const files=["src/App.tsx"];
  for(const prefix of ["src/ui","src/library","node_modules/@garizs/dnd-ui/src"]){
    for(const f of readdirSync(resolve(root,prefix),{recursive:true})){
      const file=(prefix+"/"+f).replaceAll("\\","/");
      if(!/\.[jt]sx?$/.test(file)||/\.(?:spec|test)\./.test(file)||/(?:^|\/)(?:__tests__|table|tests)\//.test(file)
        ||/^CombatTab\.[jt]sx?$/.test(basename(file)))continue;
      files.push(file);
    }
  }
  return files.sort();
}

export function inspect(file,code=readFileSync(resolve(root,file),"utf8")){
  const parsed=parseSync(file,code);
  if(parsed.errors.length)throw Error(file+": "+parsed.errors.map(e=>e.message).join(", "));
  const rows=[],bypasses=[],imports=[],stack=[],groups=[],linked=new Set(),calls=[];
  const factories=new Set(["createElement","jsx","jsxs","jsxDEV","_jsx","_jsxs","_jsxDEV"]);
  const roles=["switch","checkbox","radio","combobox","spinbutton","textbox","slider"];
  const line=node=>code.slice(0,node.start).split("\n").length;
  const text=node=>code.slice(node.start,node.end);
  const api=new Map(),renders=new Map();
  for(const item of parsed.program.body){
    if(item.type!=="ImportDeclaration")continue;
    imports.push(item);
    for(const spec of item.specifiers)if(spec.type==="ImportSpecifier"&&factories.has(spec.imported.name))factories.add(spec.local.name);
    for(const spec of item.specifiers)if(spec.type==="ImportSpecifier"&&names.includes(spec.imported.name)){
      api.set(spec.local.name,{key:spec.imported.name,module:item.source.value});
    }
  }
  new Visitor({
    VariableDeclarator(node){
      if(node.init?.type==="ArrowFunctionExpression"&&node.init.body.type==="JSXElement")
        renders.set(node.init.body.start,node.id.name);
    },
    JSXElement(node){
      const el=node.openingElement;
      const tag=text(el.name);
      const parent=stack.at(-1);
      const wrapped=stack.includes("label");
      stack.push(tag);
      const attr=Object.fromEntries(el.attributes.filter(a=>a.type==="JSXAttribute").map(a=>
        [a.name.name,a.value?.type==="Literal"?String(a.value.value):a.value?text(a.value):"true"]));
      if(tag==="label"&&attr.htmlFor)linked.add(attr.htmlFor);
      const grouped=groups.includes(true);
      groups.push(attr.role==="group"&&!!(attr["aria-label"]||attr["aria-labelledby"]));
      const isNative=native.has(tag), library=api.get(tag);
      if(!isNative&&!library&&!names.includes(tag)) {
        if(attr.role&&roles.some(role=>attr.role===role||attr.role.includes('"'+role+'"')||attr.role.includes("'"+role+"'")))
          bypasses.push({file,line:line(el),type:"role",tag,role:attr.role});
        if(native.has(attr.as)||native.has(attr.component)||native.has(attr.tag))
          bypasses.push({file,line:line(el),type:"polymorphic",tag});
        if(attr.dangerouslySetInnerHTML&&/<(?:input|textarea|select|fieldset)\b/i.test(attr.dangerouslySetInnerHTML))
          bypasses.push({file,line:line(el),type:"html",tag});
        return;
      }
      rows.push({file,line:line(el),tag,kind:library?.key??classify(tag,attr),module:library?.module,
        native:isNative,attr,wrapped,grouped,parent,start:el.start,end:node.end,opening:el.name,closing:node.closingElement?.name,
        attributes:el.attributes,spreads:el.attributes.filter(a=>a.type==="JSXSpreadAttribute").map(text)});
    },
    "JSXElement:exit"(){stack.pop();groups.pop();},
    CallExpression(node){
      const first=node.arguments[0];
      const call=text(node.callee);
      if(node.callee.type==="Identifier"&&stack.length)calls.push({call,wrapped:stack.includes("label")});
      if(!first||first.type!=="Literal"||!native.has(first.value))return;
      if(factories.has(call.split(".").at(-1)))bypasses.push({file,line:line(node),type:"factory",tag:first.value,call});
    },
  }).visit(parsed.program);
  for(const row of rows){
    if(row.attr.id&&linked.has(row.attr.id))row.linked=true;
    if(!row.wrapped&&!row.attr.label&&row.attr.name){
      // A render function for a named field can be inserted into labels at
      // several call sites. It qualifies only when every invocation is wrapped.
      const fn=renders.get(row.start);
      const invocations=calls.filter(c=>c.call===fn);
      if(invocations.length&&invocations.every(c=>c.wrapped))row.wrappedBy=fn;
    }
  }
  return {code,rows,bypasses,imports,program:parsed.program};
}

export function inventory(){
  const controls=[],bypasses=[];
  for(const file of sources()){
    if(file===definition)continue;
    const info=inspect(file);
    controls.push(...info.rows);
    bypasses.push(...info.bypasses);
  }
  return {controls,bypasses};
}
export function summarize(rows){
  const count=fn=>rows.filter(fn).length;
  const groups=key=>Object.fromEntries(Object.entries(Object.groupBy(rows,key)).map(([k,v])=>[k,v.length]));
  return {files:new Set(rows.map(r=>r.file)).size,total:rows.length,kinds:groups(r=>r.kind),
    native:count(r=>r.native),refs:count(r=>r.attr.ref),wrapped:count(r=>r.wrapped),disabled:count(r=>r.attr.disabled),
    title:count(r=>r.attr.title),invalid:count(r=>r.attr["aria-invalid"]||r.attr.error),described:count(r=>r.attr["aria-describedby"]),
    help:count(r=>r.attr.help),errorProps:count(r=>r.attr.error),reason:count(r=>r.attr.reason),label:count(r=>r.attr.label),
    valueEvents:count(r=>r.attr.onValueChange),checkedEvents:count(r=>r.attr.onCheckedChange),
    controlled:count(r=>"value" in r.attr || "checked" in r.attr),spreads:count(r=>r.spreads.length)};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const {controls,bypasses}=inventory();
  console.log(JSON.stringify({scope:relative(process.cwd(),root)||".",...summarize(controls),bypasses},null,2));
}
