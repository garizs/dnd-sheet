// Audit source consumers. This is a regression check, not evidence of a valid
// gameplay transition. Browser comparisons and subsystem runs are separate.
import { parse } from "vite";
import { globSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { posix } from "node:path";

const dir="test-results/mobile/components";
const read=p=>readFileSync(p,"utf8");
const all=["src/App.tsx",...globSync("src/ui/**/*.tsx").map(p=>p.replaceAll("\\","/")).sort()];
const files=all.filter(name=>!name.endsWith(".test.tsx")&&name!=="src/ui/tabs/CombatTab.tsx");
const parts=new Set([
  "MechanicRow","MechanicCard","ApplyButton","EconomyMark","MechanicPrice","MechanicSummary","Facts",
  "CheckRow","StatScore","PassiveScore","FeatureTile","ProficiencyMark","StatusGroup","RowChoice","ChoiceTile","RowHelp",
  "Geometry","EffectsPreview","RollOutcome","RollHistoryEntry","DamageBreakdown","DamageType","AttackBonus","Die","SaveDC",
  "ResourcePrice","SlotPrice","ResourceScale","Balance","SlotSquare",
  "ItemControls","EquipmentCondition","EquipmentButton","WeaponGrip","SecondHandChoice","RecoveryCell","SlotChoice",
]);
const knownClass=/^(?:game-row(?:-(?:main|info|control|copy|title|meta|detail|price))?|mechanic-(?:part|price|effects|summary|attack|die|save|line|economy)|slot-price|slot-square|res-price|res-scale|res-balance|result-board|play-type|damage-group|item-dice-line|history-type|aa-tile|main-(?:stat|passive|check)|roll-technique)$/;
const library=p=>p.startsWith("src/ui/library/")||["src/ui/Cost.tsx","src/ui/DamageType.tsx","src/ui/Sheet.tsx","src/ui/tabs/ItemControls.tsx"].includes(p);
const totals={},composed={},problems=[],consumers=[],details=new Map();
const visit=(root,handle)=>{
  if(!root||typeof root!=="object")return;
  if(root.type)handle(root);
  for(const value of Object.values(root))if(value&&typeof value==="object")visit(value,handle);
};
const classes=JSON.parse(read("src/data/gen/classes.json"));
for(const path of files) {
  const text=read(path),{program,errors}=await parse(path,text);
  const name=path.split("/").pop();
  const imports=new Map(),symbols=new Map(),uses=[],controls=[];
  const line=n=>text.slice(0,n.start).split("\n").length;
  function warn(n,reason){problems.push({path,line:line(n),reason});}
  if(errors.length)throw Error(path+": "+JSON.stringify(errors.slice(0,3)));
  for(const s of program.body) {
    if(s.type!=="ImportDeclaration")continue;
    const module=s.source.value;
    if(module.endsWith("/GameRow"))warn(s,"Старая строка");
    if(module.startsWith("."))imports.set(module,posix.join(posix.dirname(path),module)+".tsx");
    for(const m of s.specifiers)symbols.set(m.local.name,m.imported?.name??m.local.name);
  }
  const isShared=library(path);
  visit(program,n=>{
    if(!isShared&&n.type==="JSXElement"){
      const tag=n.openingElement.name.name;
      if(["button","ApplyButton"].includes(symbols.get(tag)??tag))for(const c of n.children) {
        if(c.type!=="JSXElement")continue;
        const inner=c.openingElement.name.name;
        if((symbols.get(inner)??inner)!=="SlotPrice")continue;
        const mode=c.openingElement.attributes.find(a=>a.name?.name==="mode")?.value?.value;
        if(mode==="choice"||mode==="preview"&&n.openingElement.attributes.some(a=>a.name?.name==="aria-pressed"))
          warn(n.openingElement,"Для выбора источника нужен SlotChoice");
      }
    }
    if(n.type!=="JSXOpeningElement")return;
    const tag=symbols.get(n.name.name)??n.name.name;
    const attrs=n.attributes.filter(a=>a.type==="JSXAttribute");
    if(tag==="GameRow"||(!isShared&&["Sheet","dialog","SlotSquare"].includes(tag)))warn(n,"Обход общей карточки, ячейки или строки");
    if(!isShared)for(const a of attrs) {
      const key=a.name.name;
      if(["data-mechanic","data-damage-type","data-formula","data-effect","data-price","data-economy"].includes(key))warn(a,"Своя разметка "+key);
      if(key==="className")visit(a.value,v=>{
        const part=v.type==="Literal"?v.value:v.type==="TemplateElement"?v.value.raw:null;
        if(typeof part==="string"&&part.split(/\s+/).some(k=>knownClass.test(k)||["gear-equipped","gear-bond-button","slot-choice","slot-recovery"].includes(k)))warn(a,"Скопирована разметка "+part);
      });
      if(tag==="MechanicRow"&&["price","detail","effects","meta","source","reason","title"].includes(key))visit(a.value,v=>{
        if(v.type==="JSXOpeningElement"||v.type==="JSXOpeningFragment")warn(v,"JSX вместо структурного поля "+key);
      });
    }
    if(tag==="MechanicRow"&&!n.selfClosing)warn(n,"Произвольное содержимое строки");
    if(tag==="MechanicRow"&&attrs.some(a=>a.name.name==="control"))controls.push(line(n));
    if(!parts.has(tag))return;
    const kind=attrs.find(a=>a.name.name==="kind")?.value?.value,mode=attrs.find(a=>a.name.name==="mode")?.value?.value;
    uses.push({tag,line:line(n),kind,mode});
    const bucket=isShared?composed:totals;
    bucket[tag]=(bucket[tag]??0)+1;
  });
  details.set(path,{uses,imports:[...imports.values()]});
  if(!isShared&&uses.length)consumers.push({path,name,sha256:createHash("sha256").update(text).digest("hex"),controls,uses});
}
// Follow local TSX composition. A class can delegate the whole UI to a shared
// action picker or spell, so direct element counts alone are not a coverage test.
function reaches(root) {
  const seen=new Set(),queue=[root];
  while(queue.length) {
    const file=queue.shift();
    if(seen.has(file)||library(file)||!details.has(file))continue;
    seen.add(file);
    queue.push(...details.get(file).imports);
  }
  return [...seen].filter(file=>details.get(file).uses.length).sort();
}
const profiles=classes.map(({id})=>{
  const files=[...details.keys()].filter(p=>p.startsWith("src/ui/profiles/"+id+"."));
  return {id,files,consumers:[...new Set(files.flatMap(reaches))].sort()};
});
const tabs=["MainTab","PersonalCombat","MagicTab","FeaturesTab","ItemsTab","LoreTab","NotesTab"].map(id=>{
  const path="src/ui/tabs/"+id+".tsx";
  return {id,path,consumers:reaches(path)};
});
for(const section of [...profiles,...tabs])if(!section.consumers.length)problems.push({reason:"Нет потребителей "+section.id});
for(const part of parts)if(!totals[part]&&!composed[part])problems.push({reason:"Неиспользуемый компонент "+part});
const summary={passed:!problems.length,scope:"Личный лист. Вкладка боя проверяется через PersonalCombat.",
  scanned:files.length,placements:Object.values(totals).reduce((n,x)=>n+x,0),
  totals,composed,tabs,profiles,consumers,problems};
mkdirSync(dir,{recursive:true});
writeFileSync(dir+"/consumers.json",JSON.stringify(summary,null,2)+"\n");
console.log({scanned:summary.scanned,placements:summary.placements,consumers:consumers.length,
  tabs:tabs.length,profiles:profiles.length,totals,problems:problems.length});
if(problems.length){console.error(problems.slice(0,20));process.exitCode=1;}
