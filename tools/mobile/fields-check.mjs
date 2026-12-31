// node tools/mobile/fields-check.mjs
// AST gate for the mobile sheet's native fields. Reports call sites and naming
// mechanisms; actual focus, input, ARIA relations and geometry need phone tests.
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { sourceOf } from "./asset-audit.mjs";
import { definition, inspect, inventory, names, root, sources, summarize } from "./fields-inventory.mjs";

const { controls, bypasses }=inventory();
const issues=[], sites=[], exceptions=[];
const api=inspect(definition);
const exports=api.program.body.filter(x=>x.type==="ExportNamedDeclaration"&&x.declaration?.type==="FunctionDeclaration")
  .map(x=>x.declaration.id.name);
for(const key of new Set([...names,...exports])) {
  if(!names.includes(key)||!exports.includes(key))issues.push({type:"unknown-or-missing-export",key});
  if(!controls.some(r=>r.kind===key&&!r.native))issues.push({type:"unused",key});
}
for(const tag of ["input","textarea","select","fieldset"]){
  if(!api.rows.some(x=>x.tag===tag))issues.push({type:"missing-control",tag});
}
for(const b of bypasses){
  // A checkmark in the separate action column of the shared spell row is
  // a toggle button for preparation and an add/remove command in pick mode.
  if(b.file==="node_modules/@garizs/dnd-ui/src/RowChoice.tsx"&&b.type==="role"&&b.tag==="Button"
    &&b.role==='{prep?"checkbox":undefined}')exceptions.push(b);
  else issues.push(b);
}
function location(r){return {file:r.file,line:r.line,kind:r.kind};}
for(const r of controls) {
  const a=r.attr;
  const fail=type=>issues.push({...location(r),type});
  if(r.native)fail("native");
  if(!r.module||sourceOf(r.file,r.module)!==definition)fail("origin");
  if(r.spreads.length)fail("unverified-spread");
  const label=a.label?"field":a.legend?"legend":a["aria-label"]?"aria-label":a["aria-labelledby"]?"aria-labelledby":
    r.linked?"for":r.wrapped?"label":r.wrappedBy?"label via "+r.wrappedBy:r.kind==="Counter"&&r.grouped?"group":null;
  if(!label)fail("name");
  if(r.wrapped&&a.label)fail("nested-label");
  if(["ChoiceField","RadioField"].includes(r.kind)&&!a.name)fail("radio-group");
  const event=["onValueChange","onCheckedChange","onChange","onBlur","onInput"].find(k=>a[k]);
  if(!event&&!a.readOnly&&r.kind!=="FieldGroup")fail("no-event");
  if(["ChoiceField","RadioField","CheckboxField"].includes(r.kind)&&!(a.checked||a.defaultChecked))fail("selection-state");
  if(r.kind==="FileField"&&(a.value||a.defaultValue))fail("file-value");
  if(r.kind==="TextField"&&/numeric|decimal/.test(a.inputMode))fail("number-as-text");
  sites.push({...location(r),label,event,attributes:Object.keys(a)});
}
const summary={...summarize(controls),scanned:sources().length,exports,issues,exceptions};
const out=resolve(root,process.env.FIELDS_REPORT??"test-results/mobile/fields/inventory.json");
mkdirSync(dirname(out),{recursive:true});
writeFileSync(out,JSON.stringify({...summary,sites},null,2)+"\n","utf8");
console.log(JSON.stringify(summary,null,2));
if(issues.length)process.exitCode=1;
