// Run the actual mobile suites from a checkout, never a second UI.
// Groups may be replayed separately. The final verifier checks their inputs
// and the JS/CSS of the build, not a marker left by this runner.
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { basename, join } from "node:path";

const equipment = [
  "equipment UI-05",
  "equipment-art",
  "equipment-commands",
  "equipment gear-01 gear-02 gear-03 gear-04 gear-05 gear-06 gear-08 gear-09 gear-10 gear-20 gear-16",
  "equipment-actions",
  "equipment-artificer",
  "equipment-ranger",
  "equipment-mixed",
  "equipment-classes",
  "equipment-formulas",
  "equipment-ledger",
  "equipment-geometry",
];
const groups = {
  "symbols": [
    "system-symbols",
  ],
  "registry": [
    "check-asset-catalog",
  ],
  "progress": [
    "progressionAudit",
    "progressionBadges",
    "progressionDamage",
    "multiclassOrder",
    "progressionTceSheet",
    "multiclass",
    "consistency",
    "consistency-effects",
    "verify-spellart",
  ],
  "controls": [
    "classRoutes",
    "control",
    "review-resources",
    "pairs",
    "through",
    "targets",
    "phone",
    "navigation",
    "whip",
    "gesture-order",
    "contrast",
    "long-content",
    "scroll-levels",
    "first-turn",
    "cast-sources",
  ],
  "compare": [
    "ability-uniformity --cards",
  ],
  equipment,
  "equipment-webkit": equipment,
  "pictures": [
    "featureart",
    "featureart-verify --prepare",
    "featureart-ui",
    "featureart-scenes",
    "featureart-pwa",
    "featureart-extra",
    "featureart-grid",
    "featureart-ledger",
    "featureart-verify",
  ],
  "assets": [
    "gearart-data",
    "gearart-frame",
    "gearart-harness",
    "gearart-library",
    "gearart-paladin",
    "gearart-late",
    "gearart-ledger",
    "phone-denial",
    "review-sheet",
    "gearart-build",
    "asset-audit",
    "asset-groups",
  ],
  "gameplay": [
    "system-symbols-phone",
    "gameplay",
    "gameplay-type",
    "gameplay-ledger --library",
    "gameplay-extra",
    "gameplay-wrap",
    "gameplay-evidence",
    "system-symbols-fallback",
    "gameplay-evidence --check",
  ],
  "martial": [
    "buttons",
    "martial-edges",
    "martial-monk",
    "martial-mechanics",
    "martial-abilities",
    "martial-bard",
    "martial-basics",
    "martial-costs",
    "martial-extra",
    "martial-late",
    "martial-levels",
    "martial-rogue",
    "martial-rogue-paths",
    "martial-rogue-phantom",
    "martial-rolls",
    "martial-traditions",
    "martial-ledger",
    "buttons-phone",
  ],
  "divine": [
    "fields-check",
    "divine",
    "divine-druid",
    "divine-cleric",
    "divine-levels",
    "divine-forms",
    "fields-phone",
    "verify-divine",
  ],
  "journey": [
    "interaction-primitives --check",
    "touch-keys",
    "keyboard",
    "journey-sheet",
    "journey-growth",
    "journey-mobile",
    "journey-ergonomics",
    "journey-ledger",
    "filled-items",
    "interaction-primitives-phone",
    "verify-journey --queue",
  ],
  "compare-equipment": [
    "equipment-compare",
    "equipment-compare --check",
  ],
  "casters": [
    "casters",
    "casters-active",
    "casters-targets",
    "casters-dice",
    "casters-catalog",
    "casters-ledger",
  ],
  "resources": [
    "resources RES-08-360 RES-08-384 RES-08-390 RES-08-393 RES-08-414 RES-08-430 RES-08-440 RES-03-created",
    "resources RES-09-12",
    "resources leo mira RES-12-test-bard RES-12-test-thea RES-01 RES-02 RES-03-ordinary RES-03-pact RES-04 RES-15-switch RES-15 RES-14 MX-15 RES-05",
    "resources-cross",
    "resources-bard",
    "resources-entries",
    "resources-growth",
    "resources-gifts",
    "resources-arcane",
    "resources-pacts",
    "resources-warlock",
    "resources-ledger",
    "resources-library $entry",
    "speech",
  ],
  "reviews": [
    "geometry --check",
    "acceptance",
    "review-classes",
    "review-flows",
    "review-fig",
    "review-sheet-proof --skills --growth",
    "review-class-frames",
    "verify-class-observations",
    "acceptance --final",
  ],
};
const plan=Object.keys(groups);
const pathFor=name=>"tools/mobile/"+name+".mjs";
for(const tasks of Object.values(groups))for(const line of tasks) {
  const name=line.split(" ")[0];
  assert.ok(existsSync(pathFor(name)), name);
}
const args=process.argv.slice(2);
if(!args.length||args.includes("--list")){
  for(const [name,tasks] of Object.entries(groups))console.log(name+"\n  "+tasks.join("\n  "));
  process.exit(0);
}
const selected=args.length===1&&args[0]==="all"?plan:args;
for(const key of selected)assert.ok(Object.hasOwn(groups,key),"Unknown group "+key);
const git=(...args)=>execFileSync("git",args,{encoding:"utf8"}).trim();
const sha=git("rev-parse","HEAD");
const {MOBILE_URL:url,MOBILE_BUILD:build,MOBILE_SHA:revision}=process.env;
assert.ok(url&&build,"Set MOBILE_URL and MOBILE_BUILD as described in docs/implementation/replay.md");
if(revision)assert.equal(sha,revision);
const index=readFileSync(join(build,"index.html"),"utf8");
const bundle=ext=>{
  const files=[...index.matchAll(/(?:src|href)="(\.\/assets\/index-[^"]+)"/g)].map(m=>m[1]).filter(p=>p.endsWith("."+ext));
  assert.equal(files.length,1,ext);
  assert.ok(existsSync(join(build,files[0])));
  return basename(files[0]);
};
const entry=bundle("js"),css=bundle("css");
const local=new URL(url);
assert.ok(["localhost","127.0.0.1","[::1]"].includes(local.hostname));
const response=await fetch(local,{redirect:"error"});
assert.ok(response.ok);assert.equal(await response.text(),index,"Preview is serving a different build");
const batch=sha.slice(0,7);
const webkit="test-results/mobile/equipment-webkit";
console.log(sha,entry,css,url);
for(const key of selected){
  const env={...process.env,SHEET_URL:url,MOBILE_SHA:sha,CLASS_ROUTES_BUILD:build,
    GEAR_BUILD:build,MOBILE_BATCH:batch,MARTIAL_BUNDLE:entry,MARTIAL_CSS:css,
    MOBILE_SYMBOL_SUMMARY:"test-results/mobile/system-symbols/summary.json",
    EQUIPMENT_BATCH:batch, RECORD_VIDEO:"1"};
  if(key==="equipment-webkit")Object.assign(env,{
    EQUIPMENT_ENGINE:"webkit",MOBILE_FRAME_ROOT:webkit,EQUIPMENT_OUTPUT:webkit+"/equipment",
  });
  for(const line of groups[key]){
    const [task,...words]=line.split(" ");
    const args=words.map(value=>value==="$entry"?entry:value);
    if(key==="resources")env.RESOURCE_OFFLINE=args[0]==="RES-09-12"?"1":"0";
    console.log("["+key+"] "+[task,...args].join(" "));
    execFileSync(process.execPath,[pathFor(task),...args],{env,stdio:"inherit",windowsHide:true});
  }
}
