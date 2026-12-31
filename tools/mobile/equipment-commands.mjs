import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import lockedArt from "@garizs/dnd-ui/registry/bg3-lock.json" with { type: "json" };
import { packedName } from "@garizs/dnd-ui/drawings";
import { collect, item, launch, results, career, data, keyboard, usable, reserved } from "./equipment-guide.mjs";
import { smallest, referencePhone } from "./viewports.mjs";
import { leo } from "./profiles.mjs";

const catalog=Object.values(JSON.parse(readFileSync("src/data/gen/magicItems.json","utf8")));
const choices=cat=>catalog.filter(m=>m.cat===cat&&!m.variants.length);
const rods=choices("rod"),scrolls=choices("scroll");
assert.equal(rods.length,6);assert.equal(scrolls.length,10);
const magic=(id,opts={})=>item(null,id,1,opts);
const hero=(inventory,options={})=>({...leo,inventory,...options});
const custom=item(null,null,1,{uid:"my-amulet",custom:{name:"Личный оберег",weight:1,desc:""},stats:{abilityBonuses:{str:2}}});
const browser=await launch();

try {
  await collect(browser, "Экипировка в списке, карточке и редакторе", ["commands"],
    hero([magic("portable-hole"),...scrolls.map(m=>magic(m.id)),magic("candle-of-invocation")]),async h=>{
      const {row,tap,open,snap,close,reload,enter,page,active,state}=h;
      const log=h.log.commands=[];
      const footer=()=>active().locator(".sheet-footer button");
      const check=uid=>row(uid).locator(".gear-equipped input");
      const wait=()=>page.waitForTimeout(330);
      // An illustration is independent of equipping, attuning and picking up.
      const key="item:portable-hole",file=data("art-index")[key];
      assert.ok(file,"У переносной дыры нет утверждённого рисунка");
      assert.notEqual(file,"Black_Hole_Icon.webp");
      assert.equal(data("mobile-art")[key].file,file);
      const hash=lockedArt[file];
      assert.match(hash,/^[0-9a-f]{64}$/);
      const path="/assets/"+packedName(file,hash);
      const views=[];
      h.log.art={key,file,hash,path,views};
      async function cloth(phase,scope){
        const image=scope.locator('[data-art="'+key+'"] > img');
        await image.waitFor({state:"visible"});
        assert.equal(await image.count(),1,phase);
        await image.scrollIntoViewIfNeeded();
        const proof=await image.evaluate(async img=>{
          await img.decode();
          const {width,height,top,bottom,left,right}=img.getBoundingClientRect();
          const visible=img.checkVisibility({opacityProperty:true,visibilityProperty:true})
            && bottom>0&&top<innerHeight&&right>0&&left<innerWidth;
          return {src:new URL(img.currentSrc).pathname,width,height,visible};
        });
        assert.equal(proof.src,path,phase);
        assert.ok(proof.width>0&&proof.height>0&&proof.visible,phase);
        views.push({phase,...proof});
      }
      async function verify(uid,command,{checked=false,link=false,condition="",label,record,editor=true}={}){
        const toggle=check(uid);
        await row(uid).waitFor();
        assert.equal(await toggle.count(),Number(!!command),uid+" · галочка");
        assert.equal(await row(uid).locator(".gear-bond-button").count(),Number(link),uid+" · связь");
        if(command){
          assert.equal(await toggle.isChecked(),checked,uid);
          assert.equal(await toggle.getAttribute("title"),command,uid);
          if(label)assert.ok((await toggle.getAttribute("aria-label")).startsWith(label+" · "),uid);
        }
        await open(uid);
        if(uid==="portable-hole")await cloth("card",active());
        if(uid===custom.uid)assert.equal(await active().locator(".sheet-title [data-art]").count(),0);
        assert.equal(await footer().count(),Number(!!command),uid+" · команда карточки");
        if(command)assert.ok((await footer().innerText()).includes(command),uid+" · "+command);
        assert.equal((await active().locator(".gear-bond p").allInnerTexts()).filter(t=>t.startsWith("Нуж")||t.startsWith("Сначала")).join(""),condition,uid+" · условие");
        if(record)await snap(record);
        if(editor){
          await tap("Изменить предмет");
          const field=active().locator(".item-editor input[type=checkbox][title]");
          assert.equal(await field.count(),Number(!!command),uid+" · редактор");
          if(command){
            assert.equal(await field.getAttribute("title"),command,uid+" · редактор");
            assert.equal(await field.isChecked(),checked,uid+" · редактор");
          }
          if(record)await snap(record+"-edit");
          await tap("Отмена");await wait();
        }
        log.push({uid,command,checked,link,condition,editor});
      }
      const noAction=async(uid,opts={})=>{await verify(uid,null,opts);await close();};
      await cloth("inventory",row("portable-hole"));
      await noAction("portable-hole",{record:"cloth"});
      for(const m of scrolls)await noAction(m.id,{record:m.id==="spell-scroll-2nd"?"scroll":undefined});
      await noAction("candle-of-invocation",{record:"attune-only",link:true,condition:"Нужна настройка."});

      await enter(hero(rods.map(m=>magic(m.id))));
      for(const m of rods) {
        const link=m.attune;
        await verify(m.id,"Взять в руку",{link,condition:link?"Нужно взять в руку и настроить.":"",
          record:m.id==="rod-of-absorption"?"rod":m.id==="immovable-rod"?"immovable":undefined});
        await tap(footer(),"Взять в руку");await close();
        await verify(m.id,"Убрать",{link,condition:link?"Нужна настройка.":"",checked:true,editor:false});
        await close();await h.equip(m.id);
      }
      assert.ok((await state()).inventory.every(i=>!i.equipped&&!i.attuned));

      const legacy=magic("spell-scroll-1st",{equipped:true,qty:2,notes:"Старый свиток"});
      await enter(hero([legacy,magic("portable-hole")]));
      await verify(legacy.uid,"Убрать",{checked:true,record:"old"});
      await tap("Изменить предмет");
      await active().getByLabel("Выделить один из 2").uncheck();
      await active().locator("[name=title]").fill("Свиток из архива");
      await tap("Сохранить");await close();await reload();
      await verify(legacy.uid,"Убрать",{checked:true,editor:false});
      await tap(footer(),"Убрать старую отметку");await close();await reload();
      await noAction(legacy.uid,{record:"archived"});
      const saved=(await state()).inventory;
      assert.equal(saved.length,2);
      assert.deepEqual(saved[0],{...saved[0],uid:legacy.uid,magicId:legacy.magicId,qty:2,equipped:false,notes:legacy.notes});
      assert.equal(saved[0].stats.name,"Свиток из архива");

      const stone="ioun-stone-of-protection", luck="stone-of-good-luck-luckstone";
      await page.setViewportSize(smallest);
      await enter(hero([magic(stone),magic(luck),magic("rod-of-absorption",{attuned:true})]));
      await noAction(stone,{record:"needs-link",link:true,condition:"Сначала настройтесь на камень."});
      await verify(luck,"Носить при себе",{link:true,label:"При себе",condition:"Нужно носить при себе и настроить.",record:"luck"});
      await close();
      await verify("rod-of-absorption","Взять в руку",{link:true,condition:"Нужно взять в руку.",record:"rod-linked"});
      await tap(footer(),"Взять настроенный жезл");await close();await reload();
      await verify("rod-of-absorption","Убрать",{checked:true,link:true});
      await tap(footer(),"Убрать настроенный жезл");await close();
      assert.ok((await state()).inventory.find(i=>i.uid==="rod-of-absorption").attuned);

      await enter(hero([magic(stone,{attuned:true})]));
      const before=await state();
      await verify(stone,"Выпустить на орбиту",{link:true,condition:"Нужно выпустить на орбиту.",label:"На орбите",record:"orbit",editor:false});
      async function visibleFooter(command,clip={top:0,bottom:smallest.height}){
        assert.ok((await footer().innerText()).includes(command));
        assert.match(await active().locator(".sheet-footer").innerText(),/Вручную/);
        assert.equal(await active().locator('.sheet-footer [data-price="action"]').count(),1);
        const price=await active().locator('.sheet-footer [data-price="action"]').boundingBox();
        const button=await footer().boundingBox();
        for(const box of [price,button])
          assert.ok(box&&box.x>=0&&box.x+box.width<=smallest.width&&box.y>=clip.top&&box.y+box.height<=clip.bottom);
        return {price,button};
      }
      await visibleFooter("Выпустить на орбиту");
      await tap(active().getByText("Полное правило",{exact:true}),"Открыть правило");
      const rule=active().locator("details[open]").filter({hasText:"Камень Йоун"}).first();
      await rule.scrollIntoViewIfNeeded();
      const area=active().locator(await active().evaluate(el=>el.hasAttribute("data-short"))?".sheet":".sheet-body");
      await area.evaluate(e=>e.scrollBy(0,185));await snap("orbit-rule");
      assert.ok((await area.evaluate(e=>e.scrollTop))>0);
      await visibleFooter("Выпустить на орбиту");
      const note=active().getByPlaceholder(/Где нашли/);
      await tap(note,"Личная заметка");
      await keyboard(page,true);
      const text="Усыпальница короля";
      await note.fill(text);await snap("orbit-note");
      assert.ok(await note.evaluate(el=>el===document.activeElement));
      const entry=await note.boundingBox();
      assert.ok(entry&&entry.y>=usable.top&&entry.y+entry.height<=usable.bottom);
      const controls=await visibleFooter("Выпустить на орбиту",usable);
      assert.ok(entry.y+entry.height<=controls.button.y);
      h.log.keyboard={reserved,usable,entry,...controls};
      await keyboard(page,false);await snap("orbit-return");
      assert.equal(await note.inputValue(),text);
      for(const command of ["Выпустить на орбиту","Убрать"]){
        await visibleFooter(command);
        await tap(footer(),command);
        await wait();
        const now=await state();
        assert.equal(now.inventory[0].equipped,command==="Выпустить на орбиту");
        assert.equal(now.inventory[0].attuned,true);
        assert.deepEqual(now.turn,before.turn);
        await snap(command==="Убрать"?"stowed":"orbiting");
      }
      await close();await reload();
      assert.equal(await check(stone).isChecked(),false);
      assert.equal((await state()).inventory[0].notes,text);
      await open(stone);
      assert.equal(await active().getByPlaceholder(/Где нашли/).inputValue(),text);
      await snap("orbit-reload");await close();

      await page.setViewportSize(referencePhone);
      await enter(hero([item("shield"),item("quarterstaff"),item("rod"),magic("cloak-of-protection"),
        magic("amulet-of-health"),magic("ring-of-protection"),magic("wand-of-magic-missiles"),magic("staff-of-power"),
        magic("potion-of-healing-common"),item("arrow"),item("rope-hempen-50-feet"),item("candle"),custom]));
      for(const uid of ["shield","my-amulet","quarterstaff","rod","wand-of-magic-missiles"]){
        await verify(uid,["shield","my-amulet"].includes(uid)?"Надеть":"Взять в руку",{record:uid==="my-amulet"?"custom":undefined});
        await close();
      }
      for(const uid of ["cloak-of-protection","amulet-of-health","ring-of-protection","staff-of-power"]){
        const hold=uid==="staff-of-power";
        await verify(uid,hold?"Взять в руку":"Надеть",{link:true,condition:hold?"Нужно взять в руку и настроить.":"Нужно надеть и настроить."});
        await close();
      }
      for(const uid of ["arrow","rope-hempen-50-feet","candle","potion-of-healing-common"])await noAction(uid);

      const ground=[legacy.uid,"portable-hole","shield"];
      await enter(hero([legacy,magic("portable-hole"),item("shield")],{classes:career("druid",2,"moon"),profiles:{divine:{ground}}}));
      // Pick up the malformed legacy pair of flags first. Character updates
      // elsewhere reconcile dropped items that are already equipped.
      for(const uid of [legacy.uid,"portable-hole","shield"]){
        await open(uid);
        const command=uid==="shield"?"Подобрать и надеть":"Подобрать";
        assert.equal(await footer().innerText(),command);
        if(uid==="portable-hole"){
          await cloth("dropped",active());
          await snap("dropped");
        }
        await tap(footer(),command);await close();
        const current=await state();
        assert.ok(!current.profiles.divine.ground?.includes(uid));
        assert.equal(current.inventory.find(i=>i.uid===uid).equipped,uid!=="portable-hole");
        if(uid===legacy.uid){
          await verify(uid,"Убрать",{checked:true,editor:false});
          await tap(footer(),"Убрать");await close();
        }
      }
      await reload();await cloth("picked-up",row("portable-hole"));
      assert.equal(await check("portable-hole").count(),0);
      assert.equal(await row("portable-hole").locator(".gear-bond-button").count(),0);
      await snap("picked-up");
      const final=await state();
      assert.equal(final.inventory.length,3);
      assert.ok(!final.profiles.divine.ground?.length);
      assert.ok(final.inventory.every(i=>i.equipped===(i.uid==="shield")));
      assert.equal(final.inventory[0].notes,legacy.notes);
    });
} finally {
  await browser.close();
  await results();
}
