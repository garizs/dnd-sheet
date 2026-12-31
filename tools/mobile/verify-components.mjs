// Audit source consumers. This is a regression check, not evidence of a valid
// gameplay transition. Browser comparisons and subsystem runs are separate.
import { componentGraph, library, visit } from "./component-graph.mjs";
import { sourceOf } from "./asset-audit.mjs";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";

const dir="test-results/mobile/components";
const read=p=>readFileSync(p,"utf8");
const totals={},composed={},problems=[],consumers=[],details=new Map();
const {graph,paths:files,catalog,hosts,uses:callSites,natives,partial,resolveTag,names}=componentGraph(problems);
// Discover additions from the actual React surface. Keep a separate minimum
// contract so deleting a shared control and all its calls does not pass.
const required=new Set([
  "AbilityRow","Art","SystemSymbol","Sheet","Button","IconButton","Segmented","ConfirmButtons",
  "TextField","NumericField","SearchField","FileField","ColorField","TextAreaField","SelectField","FieldGroup",
  "ChoiceField","CheckboxField","RadioField","Counter","Disclosure","DisclosureSummary","HelpTrigger","HintBanner",
  "SheetTabs","SectionNav","SystemMessage","Notice","RulesText","Modifier","CalcParts","CalcEquation","Breakdown",
  "DiceRow","RolledDie","RollModeButton","RollModePicker","RollDieButton","DiePicker","FormulaRoll","FaceButton","FacePicker","Measure",
  "SlotPayment","ResourceMarker","ResourceGauge","ResourceBands","AmmunitionChoice","TwoHandChoice","EquipmentMark","DamagePreview",
  "EcoBadge","InfoButton","MechanicRow","MechanicCard","ApplyButton","EconomyMark","MechanicPrice","MechanicSummary","Facts",
  "CheckRow","StatScore","PassiveScore","FeatureTile","ProficiencyMark","StatusGroup","RowChoice","ChoiceTile","RowHelp",
  "Geometry","EffectsPreview","RollOutcome","RollHistoryEntry","DamageBreakdown","DamageType","AttackBonus","Die","SaveDC",
  "ResourcePrice","SlotPrice","ResourceScale","Balance","SlotSquare",
  "ItemControls","EquipmentCondition","EquipmentButton","WeaponGrip","SecondHandChoice","RecoveryCell","SlotChoice",
]);
const knownClass=/^(?:game-row(?:-(?:main|info|control|copy|title|meta|detail|price))?|mechanic-(?:part|price|effects|summary|attack|die|save|line|economy)|slot-price|slot-square|res-price|res-scale|res-balance|result-board|play-type|damage-group|item-dice-line|history-type|aa-tile|main-(?:stat|passive|check)|roll-technique)$/;
for(const name of required)if(!names.has(name))problems.push({reason:"Удалён общий компонент "+name});
const classes=JSON.parse(read("src/data/gen/classes.json"));
// Resource prices need the owner even when two characters have an identically
// named pool. A local counter without a resource ID (HP, choices) is different.
// The library draws a ready view, so the owner is given where the view is built.
// The attack rows of the classes keep their prices in src/rules/attacks.
const owners=[],builder="src/rules/resourceView.ts";
const prices={resourcePrice:"resource",stockPrice:"stock",resourceStock:"stock"};
function literal(value) {
  while(value&&["TSAsExpression","TSSatisfiesExpression","ParenthesizedExpression","TSTypeAssertion"].includes(value.type))value=value.expression;
  return value?.value;
}
for(const [path,{code,program}] of graph) {
  if(!program||!/^src\/(?:ui|rules\/attacks)\//.test(path))continue;
  const cut=path==="src/ui/tabs/CombatTab.tsx"?code.indexOf("function TableCombat("):-1;
  const built=new Map(program.body.filter(n=>n.type==="ImportDeclaration"&&sourceOf(path,n.source.value)===builder)
    .flatMap(n=>n.specifiers.map(s=>[s.local.name,prices[s.imported?.name]])));
  visit(program,n=>{
    if(cut>=0&&n.start>=cut)return false;
    const jsx=n.type==="JSXOpeningElement",call=n.type==="CallExpression"&&built.get(n.callee.name);
    if(!jsx&&!call&&n.type!=="ObjectExpression")return;
    const fields=jsx?n.attributes:call?n.arguments[0]?.properties:n.properties;
    if(!fields)return;
    const props=new Set(fields.map(p=>jsx?p.name?.name:p.key?.name??p.key?.value));
    const spread=fields.some(p=>["SpreadElement","JSXSpreadAttribute"].includes(p.type));
    const place={path,line:code.slice(0,n.start).split("\n").length};
    const component=jsx&&(resolveTag(path,n.name)?.name??n.name.name);
    if(call||component==="HeroBalance") {
      if(!props.has("id"))return;
      const tag=call||"Balance";
      if(props.has("c")&&props.has("sheet"))owners.push({...place,tag});
      else if(!spread)problems.push({...place,tag,reason:"Цена или остаток не связаны с владельцем"});
      return;
    }
    const kind=!jsx&&literal(fields.find(p=>(p.key?.name??p.key?.value)==="kind")?.value);
    if(component==="ResourcePrice"||!spread&&props.has("id")&&(component==="Balance"||["resource","stock"].includes(kind)))
      problems.push({...place,tag:component||kind,reason:"Цена собрана в обход resourceView"});
  });
}
for(const path of files) {
  const {code:text,imports,program}=graph.get(path), name=path.split("/").pop();
  const uses=callSites.get(path), controls=[];
  const line=n=>text.slice(0,n.start).split("\n").length;
  const tagOf=jsx=>resolveTag(path,jsx)?.name??jsx.name;
  function warn(n,reason){problems.push({path,line:line(n),reason});}
  const cut=path==="src/ui/tabs/CombatTab.tsx"?text.indexOf("function TableCombat("):-1;
  const isShared=library(path);
  visit(program,n=>{
    if(cut>=0&&n.start>=cut)return false;
    if(n.type==="ImportDeclaration"&&n.source.value.endsWith("/GameRow"))warn(n,"Старая строка");
    if(!isShared&&n.type==="JSXElement"){
      const tag=tagOf(n.openingElement.name);
      if(["Button","ApplyButton"].includes(tag))for(const c of n.children) {
        if(c.type!=="JSXElement")continue;
        if(tagOf(c.openingElement.name)!=="SlotPrice")continue;
        const mode=c.openingElement.attributes.find(a=>a.name?.name==="mode")?.value?.value;
        if(mode==="choice"||mode==="preview"&&n.openingElement.attributes.some(a=>["aria-pressed","pressed"].includes(a.name?.name)))
          warn(n.openingElement,"Для выбора источника нужен SlotChoice");
      }
    }
    if(n.type!=="JSXOpeningElement")return;
    const tag=tagOf(n.name);
    const attrs=n.attributes.filter(a=>a.type==="JSXAttribute");
    if(tag==="GameRow")warn(n,"Старая строка");
    if(!isShared)for(const a of attrs) {
      const key=a.name.name;
      if(["data-mechanic","data-damage-type","data-formula","data-effect","data-price","data-economy"].includes(key))warn(a,"Своя разметка "+key);
      if(key==="className")visit(a.value,v=>{
        const part=v.type==="Literal"?v.value:v.type==="TemplateElement"?v.value.raw:null;
        if(typeof part==="string"&&part.split(/\s+/).some(k=>knownClass.test(k)||["gear-equipped","gear-bond-button","slot-choice","slot-recovery"].includes(k)))warn(a,"Скопирована разметка "+part);
      });
    }
    if(tag==="MechanicRow"&&attrs.some(a=>a.name.name==="control"))controls.push(line(n));
  });
  const bucket=isShared?composed:totals;
  for(const {tag} of uses)bucket[tag]=(bucket[tag]??0)+1;
  details.set(path,{uses,imports:[...imports]});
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
for(const path of ["src/ui/CombatActions.tsx","src/ui/tabs/FeaturesTabRows.tsx","src/ui/tabs/FeaturesTab.tsx","src/ui/profiles/divineAction.tsx"])
  if(!details.get(path)?.uses.some(u=>u.tag==="AbilityRow"))problems.push({path,reason:"Умения обошли общую строку"});
for(const path of ["src/ui/PortableHero.tsx"])
  if(!details.get(path)?.uses.some(u=>u.tag==="MechanicCard"))problems.push({path,reason:"Импорт обошёл общее окно"});
if(!partial.includes("src/ui/tabs/CombatTab.tsx#TableCombat"))throw Error("Проверить границу личного боя");
const placements=Object.values(totals).reduce((n,x)=>n+x,0);
const calls=catalog.reduce((sum,c)=>sum+c.uses.length,0);
if(placements+Object.values(composed).reduce((n,x)=>n+x,0)!==calls)throw Error("Не все вызовы разрешены");
const summary={passed:!problems.length,scope:"Личный лист. Вкладка боя проверяется через PersonalCombat.",
  scanned:files.length,files,partial,placements,calls,catalog,hosts,natives,
  totals,composed,tabs,profiles,consumers,owners,problems};
mkdirSync(dir,{recursive:true});
writeFileSync(dir+"/consumers.json",JSON.stringify(summary,null,2)+"\n");
console.log({scanned:summary.scanned,placements:summary.placements,consumers:consumers.length,
  tabs:tabs.length,profiles:profiles.length,api:catalog.length,modules:hosts.length,calls,owners:owners.length,problems:problems.length});
if(problems.length){console.error(problems.slice(0,20));process.exitCode=1;}
