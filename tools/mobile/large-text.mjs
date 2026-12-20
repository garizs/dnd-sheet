// A word can fit entirely inside the viewport while its last letter appears
// alone on the following line. Check the actual lines of the enlarged text.
import { chromium, webkit, expect } from "@playwright/test";
import { seedCharacter, watchErrors } from "../../e2e/helpers.ts";
import { ada, classEntry } from "./gearart-ada.mjs";
import { phoneFrame } from "./frame.mjs";
import { mkdir, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";

const baseURL=process.env.MOBILE_URL||"http://localhost:4173";
const probe=process.argv.includes("--probe");
const folder=probe?"test-results/large-text-before":"test-results/mobile/large-text";
await mkdir(folder,{recursive:true});
const runs=[];
const recovery="cleric-harness-divine-power";
const cleric={
  id:"test-lada",name:"Лада",raceId:"human",created:true,
  base:{str:13,dex:9,con:13,int:11,wis:17,cha:13},
  classes:[classEntry("cleric","life",6),classEntry("warlock","fiend",3),classEntry("sorcerer","draconic",3)],
  choices:{"optional:cleric":[recovery]},slotsUsed:[0,2,0,0,0,0,0,0,0],pactUsed:1,
  resourceEffects:{createdSlots:[0,1,0,0,0,0,0,0,0]}
};
function measure(el,word) {
  const tree=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
  let node;
  while((node=tree.nextNode())){
    const start=node.data.indexOf(word);
    if(start<0)continue;
    const range=new Range(),lines=new Map();
    for(let i=0;i<word.length;i++){
      range.setStart(node,start+i);range.setEnd(node,start+i+1);
      const y=Math.round(range.getBoundingClientRect().top);
      lines.set(y,(lines.get(y)||"")+word[i]);
    }
    const s=getComputedStyle(node.parentElement);
    return {word,lines:[...lines.values()],size:parseFloat(s.fontSize),
      scale:parseFloat(getComputedStyle(document.documentElement).fontSize),
      bundle:document.querySelector("script[src*='assets/index-']")?.getAttribute("src")};
  }
}
for(const engine of [chromium,webkit]){
  const browser=await engine.launch();
  try{
    for(const [width,height] of [[320,640],[320,740],[390,844]]){
      for(const [hero,key] of [["cleric",recovery],["glory","glory-living-legend"],["watchers","watchers-mortal-bulwark"]]){
        const id=[engine.name(),width,height,hero].join("-");
        const isCleric=hero==="cleric";
        const page=await browser.newPage({isMobile:true,hasTouch:true,screen:{width,height},viewport:{width,height},
          locale:"ru-RU",reducedMotion:"reduce",serviceWorkers:"block",baseURL});
        const errors=watchErrors(page);
        try{
          await seedCharacter(page,isCleric?cleric:ada(hero,20,{used:{[key]:1}}));
          await page.locator(".bottomnav").getByRole("button",{name:"Бой",exact:true}).tap();
          await page.evaluate(()=>document.documentElement.style.fontSize="200%");
          await page.locator('[data-act="'+key+'"] .game-row-main').first().tap();
          const card=page.locator('dialog[open]').last();
          const apply=card.locator('.sheet-footer [data-mechanic=apply]').last();
          const choice=isCleric?card.getByRole('button',{name:"II · ячейка 2",exact:true}):
            card.locator('[data-mechanic="slot-choice"]:has([data-source=ordinary][data-level="5"])');
          await expect(apply).toBeDisabled();
          await choice.tap();
          await expect(choice).toHaveAttribute("aria-pressed","true");
          await expect(apply).toBeEnabled();
          await page.evaluate(()=>document.fonts.ready);
          const target=isCleric?apply:card.locator(".sheet-body");
          await (isCleric?apply:choice).scrollIntoViewIfNeeded();
          const text=await target.evaluate(measure,isCleric?"восстановление":"продолжительного");
          assert.ok(text&&text.size>=30&&text.scale===32,id);
          const file=id+".png";
          await phoneFrame(page,{path:folder+"/"+file,animations:"disabled"});
          await apply.tap();
          await expect(card).toHaveCount(0);
          await page.reload();
          await page.locator(".bottomnav").waitFor();
          const paid=await page.evaluate(()=>{
            const {state}=JSON.parse(localStorage.getItem("dnd-sheet-v1"));
            const {slotsUsed,used,pactUsed}=state.chars[state.currentId];
            return {slotsUsed,used,pactUsed};
          });
          if(isCleric){
            assert.equal(paid.slotsUsed[1],1);
            assert.equal(paid.pactUsed,1);
            assert.equal(paid.used["channel-divinity"],1);
          }else assert.equal(paid.slotsUsed[4],1);
          assert.equal(paid.used[key],1);
          const passed=text.lines.length===1&&!errors.length;
          runs.push({id,file,...text,paid,errors,passed});
          console.log(id,text.lines.join(" / "),passed);
        }finally{await page.close()}
      }
    }
  }finally{await browser.close()}
}
const passed=runs.length===18&&runs.every(r=>r.passed);
await writeFile(folder+"/summary.json",JSON.stringify({runs,passed},null,2)+"\n");
if(!probe)assert.ok(passed);
