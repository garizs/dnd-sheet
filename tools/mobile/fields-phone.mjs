// Mobile sheet only. Start the local app, set MOBILE_URL if needed, then run
// node tools/mobile/fields-phone.mjs. No dedicated fixtures UI or hooks.
import { chromium, webkit, expect } from "@playwright/test";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { seedCharacter, expectNoOverflow, watchErrors } from "../../e2e/helpers.ts";
import { phoneFrame } from "./frame.mjs";
import { leo } from "./profiles.mjs";
import { phones, phone, smallest } from "./viewports.mjs";
import { diceMode } from "./own-dice.mjs";

const baseURL=process.env.MOBILE_URL || "http://127.0.0.1:5174";
const root=resolve("test-results/mobile/fields");
const report=[];
const gear=(baseId,equipped=true)=>({uid:baseId,baseId,equipped,qty:1,custom:null,magicId:null,attuned:false});
const forge={...leo,id:"forge",name:"Лада",hp:{current:10,temp:0,maxOverride:null},
  classes:[{classId:"cleric",level:1,subclassId:"forge",hpRolls:[]}],asi:{},choices:{},used:{},
  inventory:[gear("chain-mail"),gear("shield"),gear("crossbow-heavy",false),{...gear("plate-armor",false),stats:{magical:true}}]};
const totem="totem-warrior-totem-spirit";
const barb={...leo,classes:[{classId:"barbarian",level:5,subclassId:"totem-warrior",hpRolls:[]}],
  choices:{[totem]:[totem+"-bear"]},asi:{"barbarian:4":{kind:"asi",abilities:{str:2}}},used:{}};
const checks={
  cleric:[{...forge,classes:[{classId:"cleric",subclassId:"life",level:6,hpRolls:[]}]},async({p,nav,button,state,shot})=>{
    await nav("Бой");
    const row=p.locator('[data-act="channel-divinity-preserve-life"] .game-row-main').first();
    await row.scrollIntoViewIfNeeded();await shot("cleric");
    await row.tap();
    const input=(name,value)=>p.getByLabel(name+" 1",{exact:true}).fill(value);
    await input("Цель","Глеб");await input("Хиты","3");await input("Максимум","16");await input("Прибавка","6");
    const spend=button("Применить за 1 канал");
    await expect(spend).toBeDisabled();
    expect((await state()).used["channel-divinity"]??0).toBe(0);
    await input("Прибавка","5");
    await expect(spend).toBeEnabled();
    await shot("valid");
    await spend.tap();
    expect((await state()).used["channel-divinity"]).toBe(1);
    expect((await state()).turn.action).toContain("Сохранение жизни");
  }],
  druid:[{...forge,name:"Веда",classes:[{classId:"druid",subclassId:"moon",level:5,hpRolls:[]}],
    inventory:[gear("leather-armor"),gear("shield")]},async({p,button,nav,shot,state})=>{
    await nav("Бой");
    const row=p.locator('[data-act="moon-combat-wild-shape"] .game-row-main').first();
    await row.scrollIntoViewIfNeeded();await shot("druid");
    await row.tap();
    await p.getByLabel("Поиск облика").fill("лютый");
    await p.locator('[data-shape="dire-wolf"]').tap();
    const become=button("Стать волком · ▲ · 1");
    await expect(become).toBeDisabled();
    await p.getByText("Видели зверя · согласовано с мастером").tap();
    await expect(become).toBeEnabled();
    await shot("verified");
    await become.tap();
    expect((await state()).used["wild-shape"]).toBe(1);
    await expect(p.locator(".vital-hp")).toContainText("37/37");
    await shot("transformed");
  }],
  combat:[leo,async({p,button,nav,shot,state,close,dialog})=>{
    await nav("Бой");
    await p.locator(".vital-hp").tap();
    const amount=p.locator("#vital-amount");
    await amount.fill("7");
    await amount.dispatchEvent("keydown",{key:"Enter",code:"Enter",isComposing:true});
    await amount.dispatchEvent("keydown",{key:"Enter",code:"Enter",keyCode:229});
    await expect(amount).toBeFocused();
    await expect(amount).toHaveValue("7");
    expect((await state()).hp.current).toBe(27);
    await amount.fill("-1");
    await amount.press("Enter");
    await expect(amount).toBeFocused();
    await expect(amount).toHaveAttribute("aria-invalid","true");
    await shot("invalid-hit");
    await amount.fill("7");
    await amount.press("Enter");
    await expect.poll(async()=>(await state()).hp.current).toBe(20);
    await button("Состояния").tap();
    const group=p.getByRole("group",{name:"Уровень истощения"});
    const less=group.getByRole("button",{name:"Меньше"});
    await expect(less).toBeDisabled();
    await group.getByRole("button",{name:"Больше"}).tap();
    await expect(less).toBeEnabled();
    expect((await state()).exhaustion).toBe(1);
    await shot("counter");
    await less.tap();
    await close();
    await button("к20 обычно").tap();
    await diceMode(p,"self");
    await expect(p.locator('[data-dice-mode="self"]')).toHaveAttribute("aria-pressed","true");
    await button("Готово").tap();
    await button(/^Инициатива/).tap();
    const roll=p.locator("dialog[open] [data-dice-entry]"),done=roll.locator("[data-done]");
    for(const digit of "55")await roll.locator('[data-digit="'+digit+'"]').tap();
    await expect(roll.getByRole("alert")).toBeVisible();
    await expect(done).toBeDisabled();
    await shot("roll-error");
    for(let i=0;i<2;i++)await roll.locator('[data-digit="erase"]').tap();
    for(const digit of "10")await roll.locator('[data-digit="'+digit+'"]').tap();
    await expect(roll.getByRole("alert")).toHaveCount(0);
    await done.tap();
    await expect(roll).toHaveCount(0);
    await expect(p.locator("dialog.roll[open]")).toBeVisible();
  }],
  notes:[leo,async({p,button,nav,state,shot})=>{
    await nav("Заметки");
    const notes=p.getByLabel("Заметки персонажа");
    const text="Проверка ввода\nЖетон гильдии\n"+"Оченьдлинныйфрагмент".repeat(6);
    await notes.fill(text);
    await button("Искать в заметках").tap();
    const query=p.getByLabel("Текст или предмет");
    await expect(query).toBeFocused();
    await query.fill("жетон");
    await p.locator(".notes-hit").tap();
    await expect(notes).toBeFocused();
    expect(await notes.evaluate(e=>e.value.slice(e.selectionStart,e.selectionEnd))).toBe("Жетон");
    await button("Искать в заметках").tap();
    await query.fill("ворота");
    await button("Очистить запрос").tap();
    await expect(query).toBeFocused();
    await shot("notes");
    await query.press("Escape");
    await expect(button("Искать в заметках")).toBeFocused();
    await p.reload();
    await nav("Заметки");
    await expect(notes).toHaveValue(text);
    expect((await state()).notes).toBe(text);
  }],
  slots:[forge,async({p,button,nav,shot})=>{
    await nav("Бой");await button("Отдых").tap();await button("Долгий").tap();
    const cell=p.locator("#forge-item");
    await expect(cell).toHaveAccessibleName("Благословение кузницы");
    await expect(cell.locator("option[value=plate-armor]")).toBeDisabled();
    await cell.selectOption("chain-mail");
    await expect(cell).toHaveAccessibleDescription(/КД 18 → 19/);
    const caption=p.locator("[data-select-caption]");
    await expect(caption).toHaveText(await cell.locator("option:checked").innerText());
    if(p.viewportSize().width===smallest.width)await expect(caption).toBeVisible();
    await cell.scrollIntoViewIfNeeded();
    await shot("forge");
    await cell.selectOption("crossbow-heavy");
    const longName=await cell.locator("option:checked").innerText();
    expect(longName).toContain("+1 к атаке и урону");
    await expect(caption).toHaveText(longName);
    if(p.viewportSize().width===smallest.width) {
      const lines=await caption.locator("span").first().evaluate(el=>{
        const selection=document.createRange();
        selection.selectNodeContents(el);
        return selection.getClientRects().length;
      });
      expect(lines).toBeGreaterThan(1);
    }
    await shot("long-item");
  }],
  background:[leo,async({p,button,nav,shot,dialog,state})=>{
    await nav("Лор");
    await p.getByText("Добавить предысторию").tap();
    await button("+ Своя предыстория").tap();
    await dialog.getByLabel("Название предыстории").fill("Скиталец гор");
    const skills=dialog.getByLabel("Добавить навык");
    await skills.selectOption("acrobatics");await skills.selectOption("athletics");
    await expect(skills).toBeDisabled();
    await expect(skills).toHaveAccessibleDescription(/другой навык/);
    const both=dialog.getByLabel("Добавить язык или инструмент");
    await both.selectOption({index:1});await both.selectOption("tools:lute");
    await expect(both).toBeDisabled();
    await expect(both).toHaveAccessibleDescription(/другое владение/);
    await skills.scrollIntoViewIfNeeded();
    await shot("disabled-select");
    await button(/Убрать: Атлетика/).tap();
    await expect(skills).toBeEnabled();
    expect(await skills.getAttribute("aria-describedby")).toBeNull();
    await button("Отмена").tap();
    expect((await state()).backgroundId).toBeNull();
  }],
  files:[leo,async({p,button,nav,shot,dialog,state,close,log})=>{
    await nav("Лор");await button("Изменить").tap();
    const file=dialog.locator('input[type="file"]');
    await expect(file).toBeHidden();
    await file.setInputFiles("docs/mobile/reference/lore.png");
    await expect(dialog.locator("img.avatar")).toBeVisible();
    const old=(await state()).portrait;
    expect(old).toMatch(/^data:image\/jpeg/);
    await file.setInputFiles({name:"bad.png",mimeType:"image/png",buffer:Buffer.from([1])});
    await expect(dialog.getByRole("alert")).toContainText("другой файл");
    expect((await state()).portrait).toBe(old);
    expect(await file.inputValue()).toBe("");
    await shot("portrait-error");
    // When closing the portrait exposes the menu at the same coordinates,
    // a second immediate touch must not activate the underlying control.
    const exit=await dialog.locator(".sheet-close").boundingBox();
    const menu=await p.locator('.player-tool[aria-label="Меню"]').boundingBox();
    const left=Math.max(exit.x,menu.x), top=Math.max(exit.y,menu.y);
    const right=Math.min(exit.x+exit.width,menu.x+menu.width), bottom=Math.min(exit.y+exit.height,menu.y+menu.height);
    if(right-left>=4&&bottom-top>=4){
      const x=Math.round((left+right)/2),y=Math.round((top+bottom)/2);
      await p.touchscreen.tap(x,y);
      await p.touchscreen.tap(x,y);
      await expect(dialog).toHaveCount(0);
      const exposed=await p.evaluate(([x,y])=>document.elementFromPoint(x,y)?.closest("button")?.getAttribute("aria-label"),[x,y]);
      expect(exposed).toBe("Меню");
      log.guard={x,y,exposed,blocked:true};
    }else await close();
    // A deliberate new gesture follows the sheet's 270 ms guard.
    await expect(dialog).toHaveCount(0);
    await p.waitForTimeout(300);
    await button("Меню").tap();await button("Оформление").tap();
    const color=p.getByLabel("Свой цвет");
    await color.fill("#deab87");
    await expect(color).toHaveValue("#deab87");
    await button("Готово").scrollIntoViewIfNeeded();
    await shot("color");
    await button("Готово").tap();
    await p.reload();
    await button(/^Сменить героя/).tap();
    const input=p.getByTestId("hero-file");
    await expect(input).toHaveAttribute("data-field","file");
    await input.setInputFiles({name:"bad.json",mimeType:"application/json",buffer:Buffer.from("{")});
    const alert=p.getByRole("alert").filter({hasText:/Файл не открыт/});
    await expect(alert).toBeVisible();
    await alert.scrollIntoViewIfNeeded();
    expect(await input.inputValue()).toBe("");
    await shot("import-error");
  }],
  radio:[barb,async({p,button,shot,dialog})=>{
    await button("Меню").tap();await button(/Повысить уровень/).tap();await button("Далее").tap();
    const group=dialog.locator('[data-owner="totem-warrior-aspect-of-the-beast"]');
    const options=group.getByRole("radio");
    const first=options.nth(0),second=options.nth(1);
    await first.check();
    await expect(first).toBeChecked();
    const name=await first.getAttribute("name");
    expect(name).toBeTruthy();
    await expect(second).toHaveAttribute("name",name);
    await second.check();
    await expect(first).not.toBeChecked();
    await expect(second).toBeChecked();
    await shot("radio");
  }],
};
const viewports=process.env.FIELD_WIDTH?[phone(Number(process.env.FIELD_WIDTH))]:phones;
for(const engine of [chromium,webkit]){
  if(process.env.FIELD_ENGINE&&engine.name()!==process.env.FIELD_ENGINE)continue;
  const browser=await engine.launch();
  try {
    for(const {width,height} of viewports) for(const [key,[character,test]] of Object.entries(checks)){
      if(process.env.FIELD_CASES&&!process.env.FIELD_CASES.split(",").includes(key))continue;
      const id=engine.name()+"-"+width+"-"+key,dir=resolve(root,id);
      await mkdir(dir,{recursive:true});
      const context=await browser.newContext({baseURL,isMobile:true,hasTouch:true,deviceScaleFactor:1,
        reducedMotion:"reduce",viewport:{width,height},serviceWorkers:"block",locale:"ru-RU"});
      await context.routeWebSocket(/127\.0\.0\.1|localhost/,()=>{});
      const p=await context.newPage();
      p.setDefaultTimeout(5500);p.setDefaultNavigationTimeout(35000);
      const log={id,width,height,baseURL,browser:browser.version(),frames:[],errors:watchErrors(p)};
      report.push(log);
      const dialog=p.locator("dialog[open]").last();
      const button=name=>p.getByRole("button",{name,exact:typeof name==="string"});
      const close=()=>dialog.locator(".sheet-close").tap();
      const nav=name=>p.locator(".bottomnav").getByRole("button",{name,exact:true}).tap();
      const state=()=>p.evaluate(()=>{const {state}=JSON.parse(localStorage.getItem("dnd-sheet-v1"));return state.chars[state.currentId];});
      const shot=async name=>{
        await p.evaluate(async()=>{
          await document.fonts.ready;
          const images=[...document.images].filter(img=>img.getClientRects().length && img.getBoundingClientRect().top<innerHeight);
          await Promise.all(images.map(img=>img.decode()));
        });
        expect(p.viewportSize()).toEqual({width,height});
        expect(await p.evaluate(()=>visualViewport?.scale??1)).toBe(1);
        await expectNoOverflow(p,id);
        const bytes=await phoneFrame(p,{path:resolve(dir,name+".png")});
        const geometry=JSON.parse(await readFile(resolve(root,"../geometry/samples/fields",id,name+".png.json"),"utf8"));
        log.frames.push({file:geometry.file,sha256:geometry.sha256,bundle:geometry.bundle,issues:geometry.issues});
        expect(geometry.sha256).toBe(createHash("sha256").update(bytes).digest("hex"));
        expect(geometry.issues).toEqual([]);
      };
      try{
        await seedCharacter(p,character);
        await test({p,button,close,nav,state,shot,dialog,log});
        expect(log.errors).toEqual([]);
        log.passed=true;
      }catch(e){
        log.passed=false;log.message=e.message;
        console.error(id,log.errors,e.message.slice(0,860));
        await p.screenshot({path:resolve(dir,"failure.png")});
        process.exitCode=1;
      }finally{
        await context.close();
        console.log(id,log.passed,log.frames.length);
        await writeFile(resolve(dir,"result.json"),JSON.stringify(log,null,2));
      }
    }
  }finally{await browser.close();}
}
if(!report.length)throw Error("No fields tests selected");
if(!process.env.FIELD_ENGINE&&!process.env.FIELD_CASES&&!process.env.FIELD_WIDTH)
  await writeFile(resolve(root,"summary.json"),JSON.stringify(report,null,2));
