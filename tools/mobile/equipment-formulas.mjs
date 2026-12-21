import assert from "node:assert/strict";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { smallest } from "./viewports.mjs";
import { launch, dest, mobile, keyboard, usable, reserved, engine } from "./equipment-guide.mjs";
import { leo } from "./profiles.mjs";
import { seedCharacter } from "../../e2e/helpers.ts";

const index=await readFile(resolve(process.env.MOBILE_BUILD,"index.html"),"utf8");
const expected=index.match(/src="(\.\/assets\/index-[^"]+\.js)"/)[1];
const hero={...leo,inventory:[{...leo.inventory[0],baseId:"longsword",
  stats:{extraDamage:["fire","force","thunder","acid","psychic"].map(type=>({type,dice:"1d6"}))}}]};
const browser=await launch();
const results=[];
const log={batch:process.env.EQUIPMENT_BATCH,engine,passed:false,phone:smallest,reserved,usable,results};
try {
  const page=await browser.newPage({...mobile,viewport:smallest});
  page.setDefaultTimeout(8400);
  for(const name of ["extra-2","dice","both","effectDice","type-2"]){
    await seedCharacter(page,hero);
    await page.locator(".bottomnav button",{hasText:"Вещи"}).tap();
    await page.locator('[data-gear-uid="psy"] .game-row-main').tap();
    await page.getByText("Изменить предмет",{exact:true}).last().tap();
    const field=page.locator("[name="+name+"]").last();
    if(name==="type-2")await field.selectOption("");else await field.fill("21к6");
    await page.getByText("Сохранить",{exact:true}).last().tap();
    await page.waitForSelector("[name="+name+"][aria-invalid=true]:focus");
    const measure=()=>field.evaluate(input=>{
      const rect=el=>{const b=el.getBoundingClientRect();return [Math.floor(b.top),Math.ceil(b.bottom)];};
      const shell=input.closest("dialog"),msg=shell.querySelector('[role=alert]');
      return {src:document.querySelector('script[src*="assets/index-"]').getAttribute("src"),
        size:[innerWidth,innerHeight,parseFloat(getComputedStyle(document.documentElement).fontSize)],
        visual:[visualViewport.offsetTop,visualViewport.height,visualViewport.scale],
        message:msg.innerText,linked:!!msg.id&&input.getAttribute("aria-describedby")?.split(" ").includes(msg.id),
        focus:document.activeElement===input,label:rect(input.closest("label")),field:rect(input),error:rect(msg),
        save:rect(shell.querySelector(".item-save")),clip:rect(shell.querySelector(".sheet"))};
    });
    await keyboard(page,true);
    const first=await measure();
    await keyboard(page,false);
    await keyboard(page,true);
    const reopened=await measure();
    results.push({name,...reopened,first});
    for(const info of [first,reopened]){
      assert.equal(info.src,expected);
      assert.deepEqual(info.size,[smallest.width,smallest.height,16]);
      assert.deepEqual(info.visual,[usable.top,usable.bottom-usable.top,1]);
      assert.ok(info.linked&&info.focus);
      assert.ok(info.clip[0]>=usable.top&&info.clip[1]<=usable.bottom);
      assert.ok(info.label[0]>=info.clip[0]&&info.field[0]>=info.label[0]&&info.field[1]<=info.error[0]+1);
      assert.ok(info.error[1]<info.save[0]&&info.save[1]<=info.clip[1]);
      assert.equal(info.message,name==="type-2"?"Выберите тип урона.":"1–20 кубов, к2–к100.");
    }
    await keyboard(page,false);
    console.log("Поле",name,"проверено дважды");
  }
  log.passed=true;
} finally {
  await browser.close();
  await mkdir(dest,{recursive:true});
  await writeFile(resolve(dest,"formulas.json"),JSON.stringify(log,null,2));
}
