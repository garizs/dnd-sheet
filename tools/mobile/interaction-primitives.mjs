// Inventory of personal-sheet interactions. No source file is modified.
import { parse } from "@babel/parser";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { resolve, relative, sep } from "node:path";
import { pathToFileURL } from "node:url";

const rel=file=>relative(process.cwd(),file).split(sep).join("/");
export const excluded=["src/ui/tabs/CombatTab.tsx","src/ui/tabs/CombatLayout.tsx","src/ui/tabs/BattleHud.tsx"];
export async function personalUI(){
  const files=(await readdir("src/ui",{recursive:true})).map(f=>rel(resolve("src/ui",f)))
    .filter(f=>f.endsWith(".tsx")&&!f.endsWith(".test.tsx")&&!excluded.includes(f));
  return ["src/App.tsx",...files.sort()];
}
export const parseTSX=source=>parse(source,{sourceType:"module",plugins:["typescript","jsx"]});
export function walk(n,visit,parent) {
  if(!n||typeof n!=="object"||typeof n.type!=="string")return;
  visit(n,parent);
  for(const [k,v] of Object.entries(n)) {
    if(k==="loc"||k==="comments"||k.endsWith("Comments")||!v||typeof v!=="object")continue;
    if(Array.isArray(v))for(const child of v)walk(child,visit,n);
    else walk(v,visit,n);
  }
}
export async function inventory(){
  const views=await personalUI();
  const support=(await readdir("src/ui",{recursive:true})).filter(f=>f.endsWith(".ts")&&!f.endsWith(".test.ts"))
    .map(f=>rel(resolve("src/ui",f))).sort();
  const files=[...views,"src/main.tsx",...support];
  const items=[];
  for(const file of files) {
    const src=await readFile(file,"utf8");
    const text=n=>n?src.slice(n.start,n.end):"";
    const brief=s=>s.replace(/\s+/g," ").slice(0,160);
    const record=(n,kind,tag,detail)=>items.push({kind,file,line:n.loc.start.line,tag,detail});
    const ast=file.endsWith(".tsx") ? parseTSX(src) : parse(src,{sourceType:"module",plugins:["typescript"]});
    walk(ast,(n,parent)=>{
      if(n.type==="CallExpression"&&(n.callee.name==="notify"||n.callee.property?.name==="notify")){
        const payload=n.arguments[0];
        const props=Object.fromEntries((payload?.properties??[]).map(p=>[p.key?.name,brief(text(p.value))]));
        record(n,"notification","notify",{text:props.text??brief(text(payload)),action:props.action,sticky:props.sticky});
        return;
      }
      if(n.type==="CallExpression"&&["usePress","useExplain","useHelp","useDisclosure"].includes(n.callee.name)){
        record(n,"hooks",n.callee.name,brief(text(n)));
        if(n.callee.name==="usePress"&&!["src/ui/Sheet.tsx","src/ui/library/Button.tsx"].includes(file))record(n,"rawHold",n.callee.name,brief(text(n)));
        return;
      }
      if(n.type!=="JSXElement")return;
      const el=n.openingElement,tag=text(el.name),native=/^[a-z]/.test(tag);
      const a=Object.fromEntries(el.attributes.filter(v=>v.type==="JSXAttribute")
        .map(v=>[text(v.name),v.value?.type==="StringLiteral"?v.value.value:text(v.value)||"true"]));
      const add=(kind,detail=brief(text(el)))=>record(n,kind,tag,detail);
      const isImplementation=/\/library\/(?:Disclosure|Navigation|Notice|Help|Button|Fields|SystemSymbol)\.tsx$/.test(file);
      if(isImplementation)return;
      if(["details","Disclosure"].includes(tag)){
        const summary=n.children.find(x=>x.type==="JSXElement"&&["summary","DisclosureSummary","Disclosure.Summary"].includes(text(x.openingElement.name)));
        add(tag==="details"?"rawDetails":"disclosure",{props:a,heading:summary?brief(text(summary)):a.summary});
      }
      if(tag==="summary")add("rawSummary",brief(text(n)));
      if(tag==="DisclosureSummary")add("summary",brief(text(n)));
      if(tag==="nav"||["navigation","tablist","tab"].includes(a.role))add("rawNavigation");
      if(["SheetTabs","SectionNav","Navigation","TabNavigation"].includes(tag))add("navigation");
      if(tag==="SystemMessage")add(a.liveOnly?"live":a.role==="alert"?"alert":"status");
      else if(["status","alert"].includes(a.role)||a["aria-live"])add("rawMessage",{role:a.role,props:a});
      if(["Notice","NoticeToast","Message","SystemMessage","Hint","HintBanner"].includes(tag))add("message");
      if(a.title&&(native||/^(ApplyButton|Button|IconButton|.*Field)$/.test(tag))){
        const description=a["aria-describedby"]?"aria-describedby":a["aria-description"]?"aria-description":
          a.title===a["aria-label"]?"aria-label":/^(ApplyButton|Button|IconButton)$/.test(tag)?"Button":
          tag.endsWith("Field")?"Fields":
          file.endsWith("/StatusGroup.tsx")&&tag==="span"&&src.includes('aria-describedby={description}')?"StatusGroup":null;
        add(description?"tips":"rawTitle",{text:a.title,description,label:a["aria-label"]});
      }
      if(a.onInfo||a.onLongPress||a.onContextMenu||a.onPointerDown)add("gesture",{info:!!a.onInfo,hold:!!a.onLongPress,pointer:!!a.onPointerDown,menu:!!a.onContextMenu});
      if(["InfoButton","IconInfoCircle","RowHelp","HelpTrigger","HelpText","IconHelpCircle"].includes(tag))add("help");
      if(tag==="HelpTrigger")add("trigger");
      if(tag==="SystemSymbol"&&a.id==="system:info-circle"){
        const container=text(parent?.openingElement?.name);
        add("helpIcon",container);
        if(["Button","IconButton","button"].includes(container))add("rawHelp");
      }
      if(/^(button|Button|IconButton)$/.test(tag)&&/^(?:\{["'])?(?:сведени|подробн|описани|правило|помощь|подсказк|справк|разбор)/i.test(a["aria-label"]??a.label??""))add("namedHelp");
    });
  }
  const counts={};
  for(const row of items)counts[row.kind]=(counts[row.kind]??0)+1;
  return {files:files.length,views:views.length,excluded,counts,items};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const report=await inventory();
  const dir=resolve("test-results/mobile/interaction-primitives");
  await mkdir(dir,{recursive:true});
  const path=resolve(dir,process.argv.includes("--baseline")?"before.json":"inventory.json");
  await writeFile(path,JSON.stringify(report,null,2)+"\n");
  console.log({files:report.files,views:report.views},report.counts);
  if(process.argv.includes("--check")){
    const missing=report.items.filter(r=>r.kind.startsWith("raw"));
    const files=await Promise.all(["Button","Fields"].map(n=>readFile("src/ui/library/"+n+".tsx","utf8")));
    for(const file of files)if(!/["']aria-description["']:[^\n]*props\.title/.test(file))missing.push("Подпись title не связана с доступным описанием");
    for(const [kind,min] of Object.entries({disclosure:81,summary:82,navigation:5,trigger:6})){
      if(!(report.counts[kind]>=min))missing.push(kind+" < "+min);
    }
    if(missing.length){console.error("Вне библиотеки",missing);process.exitCode=1;}
  }
}
