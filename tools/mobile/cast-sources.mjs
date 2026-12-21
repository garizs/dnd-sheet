// Follow one payment from the row through confirmation, result help and saved history.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium, webkit, expect } from "@playwright/test";
import { seedCharacter, waitRoll } from "../../e2e/helpers.ts";
import { browserBuild } from "./gameplay-build.mjs";
import { phones } from "./viewports.mjs";
import { phoneFrame } from "./frame.mjs";

const baseURL=process.env.MOBILE_URL, root=process.env.MOBILE_FRAME_ROOT || "test-results/mobile";
const probe=process.argv.includes("--probe");
assert.ok(baseURL && (probe || process.env.MOBILE_BUILD && process.env.MOBILE_SHA));
if(probe)assert.ok(process.env.MOBILE_FRAME_ROOT,"Use a separate folder for a trial run");
const dir="cast-sources";
const point="sorcery-points", feat="metamagic-adept-points", map="stars-star-map-guiding-bolt";
const career=(classId,subclassId,level)=>({classId,subclassId,level,hpRolls:[]});
const spells=(classId,...ids)=>ids.map(id=>({classId,id,prepared:true}));
const slots=(...used)=>[...used,...Array(9-used.length).fill(0)];
const battle={id:"payments",name:"Тая",created:true,raceId:"human",hp:{current:13,temp:0,maxOverride:null},
  base:{str:10,dex:13,con:14,int:16,wis:16,cha:16}};
const dark={classes:[career("sorcerer","shadow-magic",4)],slotsUsed:slots(4,3),
  choices:{"metamagic-1":["metamagic-quickened-spell","metamagic-empowered-spell"]},used:{[point]:2},turn:{action:"Рывок"}};
const state=page=>page.evaluate(()=>{
  const {state}=JSON.parse(localStorage.getItem("dnd-sheet-v1"));
  const c=state.chars[state.currentId];
  return {slots:c.slotsUsed,pact:c.pactUsed,spent:c.used,created:c.resourceEffects?.createdSlots,
    concentration:c.concentration,turn:c.turn,records:c.resourceHistory,rolls:state.history};
});
const reports=[];
async function scenario(browser,viewport,name,fixture,spellId,test) {
  const engine=browser.browserType().name(), key=[engine,viewport.width,name].join("-");
  const page=await browser.newPage({baseURL,viewport,screen:viewport,isMobile:true,hasTouch:true,
    serviceWorkers:"block",reducedMotion:"reduce",deviceScaleFactor:1,locale:"ru-RU"});
  const errors=[];page.on("pageerror",e=>errors.push(String(e)));page.setDefaultTimeout(20000);
  const frames=[];
  try {
    await seedCharacter(page,{...battle,...fixture});
    await page.locator(".bottomnav").getByRole("button",{name:"Бой",exact:true}).tap();
    const build=await browserBuild(page);
    const card=page.locator("dialog[open]").last(), confirm=card.locator(".sheet-footer .primary");
    const row=page.locator('[data-kind="spell"] > .game-row-main:has([data-art="spell:'+spellId+'"])');
    const button=name=>card.getByRole("button",{name,exact:typeof name==="string"});
    const snap=async id=>{
      await page.evaluate(async()=>{await document.fonts.ready;await Promise.allSettled([...document.images].map(i=>i.decode()));});
      const file=dir+"/"+key+"-"+id+".png";
      const image=await phoneFrame(page,{path:join(root,file)});
      const sha256=createHash("sha256").update(image).digest("hex");
      const geom=JSON.parse(await readFile(join(root,"geometry/samples",file+".json"),"utf8"));
      assert.equal(geom.sha256,sha256);
      assert.deepEqual(geom.issues,[],file);assert.deepEqual(geom.wrappedWords,[],file);
      frames.push({file,sha256});
    };
    await row.scrollIntoViewIfNeeded();
    const before=await state(page);
    const result=await test({page,card,row,button,snap,before,confirm});
    assert.deepEqual(errors,[]);
    const after=await state(page);
    reports.push({name,engine,version:browser.version(),...viewport,scale:100,build,frames,before,after,result});
  }catch(e){
    console.error(key,e.message.slice(0,500));
    if(probe)await page.screenshot({path:join(root,dir,key+"-error.png")});
    throw e;
  }finally{await page.close();}
}

async function receipt({page,card,button,snap,before},label,selector) {
  const result=await waitRoll(page);
  await expect(result).toContainText(label);
  const paid=await state(page);
  assert.equal(paid.rolls.length,before.rolls.length+1);
  assert.ok(paid.rolls[0].subtitle.includes(label),paid.rolls[0].subtitle);
  await snap("result");
  await button("Описание броска").tap();
  await expect(card.locator(".mechanic-summary").first().locator(selector)).toBeVisible();
  await expect(card.locator(".sheet-footer .primary")).toHaveCount(0);
  await snap("receipt");
  await card.locator(".sheet-close").tap();
  await expect(result).toBeVisible();
  assert.deepEqual(await state(page),paid);
  return paid;
}
const cost=id=>'.res-price[data-resource="'+id+'"]';
const slot=source=>'.slot-price[data-source="'+source+'"]';
await mkdir(join(root,dir),{recursive:true});
for(const type of [chromium,webkit]){
  const browser=await type.launch();
  try {
    for(const viewport of probe?[phones[0]]:phones){
      await scenario(browser,viewport,"psionic",{
        classes:[career("sorcerer","aberrant-mind",6),career("warlock","fiend",3)]
      },"dissonant-whispers",async ctx=>{
        const {row,button,confirm,card,before,page,snap}=ctx;
        await row.tap();await button("Договор II 2/2").tap();
        await expect(card.locator(".mechanic-summary").first().locator(slot("pact"))).toBeVisible();
        await button(/^Псионическое чародейство/).first().tap();
        await expect(card.locator(".mechanic-summary").first().locator(cost(point))).toHaveText("1");
        await expect(card.locator(slot("pact"))).toHaveCount(0);
        await snap("selection");
        assert.deepEqual(await state(page),before);
        await confirm.tap();
        const paid=await receipt(ctx,"I · Псионическое чародейство",cost(point));
        assert.equal(paid.pact,0);assert.equal(paid.spent[point],1);
        assert.deepEqual(paid.slots,before.slots);
        assert.doesNotMatch(JSON.stringify(paid.records),/Договор/);
        assert.doesNotMatch(paid.rolls[0].subtitle,/Договор/);
        await card.locator(".sheet-close").tap();
        await page.reload();await expect(page.locator(".bottomnav")).toBeVisible();
        assert.deepEqual((await state(page)).rolls,paid.rolls);
        return "pact-to-psionic";
      });
      await scenario(browser,viewport,"created",{
        classes:[career("sorcerer","draconic",3)],spells:spells("sorcerer","magic-missile"),
        resourceEffects:{createdSlots:slots(0,1)}
      },"magic-missile",async ctx=>{
        const {row,button,confirm,before}=ctx;
        await row.tap();await button("Создана II 1/1").tap();await confirm.tap();
        const paid=await receipt(ctx,"II · Создана",slot("created"));
        assert.equal(paid.created?.[1]??0,0);
        assert.deepEqual(paid.slots,before.slots);
        return "created";
      });
      await scenario(browser,viewport,"signature",{
        classes:[career("wizard","divination",20)],spells:spells("wizard","fireball","fly"),
        choices:{"signature-spell":["fireball","fly"]}
      },"fireball",async ctx=>{
        const {row,confirm,before}=ctx;
        await expect(row.locator(slot("signature"))).toBeVisible();
        await row.tap();await confirm.tap();
        const paid=await receipt(ctx,"III · Фирменное",slot("signature"));
        assert.equal(paid.spent["signature-spell:fireball"],1);
        assert.deepEqual(paid.slots,before.slots);
        return "signature";
      });
      await scenario(browser,viewport,"map",{
        classes:[career("druid","stars",2)],slotsUsed:slots(3)
      },"guiding-bolt",async ctx=>{
        const {row,button,confirm,card,page,before,snap}=ctx;
        await expect(row.locator(cost(map))).toHaveText("1");
        await row.tap();await expect(confirm).toBeEnabled();
        await expect(card).toContainText("Карта в руке");
        await button("Карта").tap();await expect(confirm).toBeDisabled();
        await button("Карта").tap();await expect(confirm).toBeEnabled();
        await snap("selection");
        assert.deepEqual(await state(page),before);
        await confirm.tap();
        const paid=await receipt(ctx,"I · Звёздная карта",cost(map));
        assert.equal(paid.spent[map],1);assert.deepEqual(paid.slots,before.slots);
        return "map";
      });
      for(const hasFeat of [false,true])await scenario(browser,viewport,hasFeat?"split":"reserved",
        {...dark,...hasFeat&&{asi:{"sorcerer:4":{kind:"feat",featId:"metamagic-adept"}}}},
        "darkness",async({page,row,confirm,card,before,snap})=>{
          await expect(row.locator(cost(point))).toHaveText("2");
          if(hasFeat) {
            await expect(row).toHaveAccessibleName(/Ускоренным.*бонусное действие/i);
            await expect(row.locator(cost(feat))).toHaveText("2");
            await expect(row.locator('[data-price="bonus"]')).toBeVisible();
          }else await expect(row).toHaveAccessibleName(/потрачено/);
          await snap("row");
          await row.tap();await expect(confirm).toBeDisabled();
          const quick=card.locator('button:has([data-art="feature:metamagic-quickened-spell"])').first();
          if(hasFeat) {
            await expect(quick).toBeEnabled();
            await quick.tap();await expect(confirm).toBeEnabled();
            const summary=card.locator(".mechanic-summary").first();
            for(const id of [point,feat])await expect(summary.locator(cost(id))).toHaveText("2");
            const select=card.getByLabel("Источник единиц",{exact:false});
            await expect(select).toHaveValue("2");
            await expect(select.locator('option[value="0"]')).toBeDisabled();
            await expect(select.locator('option[value="1"]')).toBeDisabled();
            await snap("preview");
            assert.deepEqual(await state(page),before);
            await confirm.tap();await expect(page.locator("dialog[open]")).toHaveCount(0);
            const paid=await state(page);
            assert.equal(paid.spent[point],4);assert.equal(paid.spent[feat],2);
            assert.equal(paid.records.length,1);
            assert.equal(paid.records[0].label.match(/Глаза тьмы/g)?.length,1);
            assert.deepEqual(paid.records[0].changes.map(c=>[c.id,c.from,c.to]),[[point,2,0],[feat,2,0]]);
            assert.equal(paid.concentration,"darkness");assert.deepEqual(paid.slots,before.slots);
            assert.ok(paid.turn.bonus);assert.equal(paid.turn.action,before.turn.action);
            return "split";
          }
          await expect(quick).toBeDisabled();await quick.scrollIntoViewIfNeeded();
          await snap("blocked");
          await card.locator(".sheet-close").tap();
          assert.deepEqual(await state(page),before);
          return "reserved";
        });
      console.log(type.name(),viewport.width,reports.length,"OK");
    }
  }finally{await browser.close();}
}
assert.equal(reports.length,(probe?1:phones.length)*2*6);
await writeFile(join(root,dir,"summary.json"),JSON.stringify({reports},null,2)+"\n");
console.log(reports.length,"payments ·",reports.flatMap(r=>r.frames).length,"frames");
