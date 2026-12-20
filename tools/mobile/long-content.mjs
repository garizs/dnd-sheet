// Inspect the actual line boxes of long Russian labels, saved names and values.
// Exercise the normal hero sheet and verify each resource payment after reload.
import { phones } from "./viewports.mjs";
import { chromium, webkit, expect } from "@playwright/test";
import { seedCharacter, watchErrors } from "../../e2e/helpers.ts";
import { ada, classEntry } from "./gearart-ada.mjs";
import { phoneFrame } from "./frame.mjs";
import { mkdir, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";

const baseURL=process.env.MOBILE_URL||"http://localhost:4173";
const args=process.argv.slice(2);
const variants=phones.filter(p=>!args.length||args.includes(String(p.width)));
assert.ok(variants.length);
const folder=(process.env.MOBILE_TEST_ROOT||"test-results/mobile")+"/long-content";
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
const names={
  cleric:"Лада Осеннего Равноденствия, хранительница Медного Перевала",
  glory:"Ада Несокрушимая, предводительница Восточного дозора",
  watchers:"Ада Северного моря, покровительница Серебряных островов"
};
const appearance={age:"31 год по календарю Белого города",hair:"Серебристо-пепельные",eyes:"Золотисто-карие с зелёной каймой"};
function measureProfile(el){
  const top=document.querySelector(".player-bar").getBoundingClientRect().bottom;
  const bottom=document.querySelector(".bottomnav").getBoundingClientRect().top;
  const entries=[...el.querySelectorAll("h2,.lore-appearance dd")].map(node=>{
    const area=node.getBoundingClientRect();
    const range=new Range();
    range.selectNodeContents(node);
    const lines=[...range.getClientRects()].filter(r=>r.width&&r.height);
    const visible=lines.length>0&&lines.every(r=>r.left>=area.left-1&&r.right<=area.right+1&&
      r.top>=top-1&&r.bottom<=bottom+1&&node.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)));
    return {value:node.innerText,lines:lines.length,visible,
      clipped:node.scrollWidth>node.clientWidth+1||node.scrollHeight>node.clientHeight+1};
  });
  return {name:entries[0],values:entries.slice(1),extent:document.documentElement.scrollWidth,width:innerWidth,
    full:entries.every(e=>e.visible&&!e.clipped)};
}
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
    range.setStart(node,start);range.setEnd(node,start+word.length);
    const rect=range.getBoundingClientRect(),host=el.getBoundingClientRect();
    const available=rect.left>=host.left-1&&rect.right<=host.right+1&&rect.top>=host.top-1&&rect.bottom<=host.bottom+1&&
      node.parentElement.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2));
    return {word,available,lines:[...lines.values()],size:parseFloat(s.fontSize),
      scale:parseFloat(getComputedStyle(document.documentElement).fontSize),
      bundle:document.querySelector("script[src*='assets/index-']")?.getAttribute("src")};
  }
}
for(const engine of [chromium,webkit]){
  const browser=await engine.launch();
  try{
    for(const {width,height} of variants){
      for(const [hero,key] of [["cleric",recovery],["glory","glory-living-legend"],["watchers","watchers-mortal-bulwark"]]){
        const id=[engine.name(),width,height,hero].join("-");
        const isCleric=hero==="cleric";
        const page=await browser.newPage({isMobile:true,hasTouch:true,screen:{width,height},viewport:{width,height},
          locale:"ru-RU",reducedMotion:"reduce",serviceWorkers:"block",baseURL});
        await page.routeWebSocket(/^ws:\/\/(?:127\.0\.0\.1|localhost):\d+\/\?token=/,()=>{});
        const errors=watchErrors(page);
        try{
          const initial=isCleric?cleric:ada(hero,20,{used:{[key]:1}});
          await seedCharacter(page,{...initial,name:names[hero],appearance});
          await page.locator(".bottomnav").getByRole("button",{name:"Бой",exact:true}).tap();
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
          assert.ok(text&&text.size>=15&&text.scale===16,id+" "+JSON.stringify(text));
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
          await page.locator(".bottomnav").getByRole("button",{name:"Лор",exact:true}).tap();
          const profile=page.locator(".lore-profile");
          await expect(profile.locator("h2")).toHaveText(names[hero]);
          await page.evaluate(async()=>{
            await document.fonts.ready;
            await new Promise(f=>requestAnimationFrame(()=>requestAnimationFrame(f)));
          });
          const lore=await profile.evaluate(measureProfile);
          const loreFile=id+"-lore.png";
          await phoneFrame(page,{path:folder+"/"+loreFile,animations:"disabled"});
          const expected=Object.values(appearance);
          assert.deepEqual(lore.values.map(v=>v.value).sort(),expected.sort());
          const passed=text.lines.length===1&&text.available&&lore.full&&lore.name.lines>1&&lore.values.some(v=>v.lines>1)
            &&lore.extent<=width+1&&!errors.length;
          runs.push({id,width,height,file,loreFile,...text,lore,paid,errors,passed});
          console.log(id,text.lines.join(" / "),passed,passed?"":JSON.stringify({text,lore,errors}));
        }finally{await page.close()}
      }
    }
  }finally{await browser.close()}
}
const passed=runs.length===6*variants.length&&runs.every(r=>r.passed);
await writeFile(folder+(args.length?"/preview.json":"/summary.json"),JSON.stringify({runs,passed},null,2)+"\n");
assert.ok(passed);
