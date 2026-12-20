import { strict as assert } from "node:assert";
import { suite } from "./martial-ui.mjs";
import { leo } from "./profiles.mjs";

await suite({
  "monk-03":async ({page,seed,nav,shot,hero,action,dialog,tap,note,face})=>{
    await seed(leo);
    await nav("Бой");
    await tap(/Метнуть кинжал/);
    await page.locator(".play-long input").check();
    await face(12,20);
    await page.locator('[data-attack="psy"] .game-row-main').tap();
    await shot("thrown");
    assert.equal((await hero()).pendingAttack.mode,"disadvantage");
    assert.equal(await dialog.getByText("Ошеломляющий удар").count(),0);
    await tap("Промах",dialog);
    assert.equal((await hero()).turn.attacks,1);
    assert.equal(await action("flurry-of-blows").locator(".game-row").getAttribute("data-muted"),"true");
    await tap(/Пропустить 2/);
    await shot("skip");
    assert.equal((await hero()).turn.attacks,2);
    assert.equal((await hero()).used.ki,2);
    assert.equal(await action("flurry-of-blows").locator(".game-row").getAttribute("data-muted"),null);
    note("Метание на дальней дистанции с помехой, без ошеломления. Пропуск открывает Шквал.",(await hero()).turn);
  },
  "monk-07":async ({page,seed,nav,shot,hero,note})=>{
    await seed(leo);
    for(const [phase,expected,save] of [["start",17,7],["without",16,6],["again",17,7]]){
      if(phase!=="start"){
        await nav("Вещи");
        const cloak=page.locator("[data-gear-uid=cloak] input[type=checkbox]").first();
        await cloak.setChecked(phase==="again");
        await shot(phase+"-inventory");
      }
      await nav("Лист");
      const overview=await page.locator(".main-overview").innerText();
      assert(overview.includes(String(expected)) && overview.includes("+3"),overview);
      await shot(phase+"-sheet");
      const saves=page.locator("section.main-panel").filter({has:page.getByRole("heading",{name:"Спасброски",exact:true})});
      await saves.scrollIntoViewIfNeeded();
      const text=await saves.innerText();
      assert(new RegExp("Ловкость\\s*\\+"+save).test(text),text);
      await shot(phase+"-saves");
      await nav("Бой");
      assert.match(await page.locator(".content").innerText(),new RegExp("КД\\s*"+expected));
      await shot(phase+"-combat");
      const inventory=(await hero()).inventory.find(x=>x.uid==="cloak");
      assert(inventory.attuned);
      note("Инициатива +3, КД "+expected+", спасбросок ЛОВ +"+save,{overview,inventory,text});
    }
  },
  "monk-08":async ({page,seed,nav,dialog,tap,shot,note,hero})=>{
    const healing="act:wholeness-of-body";
    await seed({...leo,classes:[{...leo.classes[0],level:6}],used:{ki:4,[healing]:1}});
    await nav("Бой");
    for(const time of [29,30,60]){
      await tap("Отдых");
      if(time===60) await tap("Продолжительный",dialog);
      await dialog.getByLabel("Медитация, мин").fill(String(time));
      await shot("preview-"+time);
      await dialog.locator("footer .primary").tap();
      const c=await hero();
      assert.equal(c.used.ki||0,time===29?4:0);
      assert.equal(c.used[healing]||0,time===60?0:1);
      await shot("after-"+time);
      if(await dialog.count()) await tap("Готово",dialog);
      note("Отдых с медитацией "+time+" минут", {used:c.used,history:c.resourceHistory});
    }
    await page.reload();
    assert.equal((await hero()).used[healing]||0,0);
  },
  "monk-09":async ({page,seed,nav,dialog,tap,ability,shot,note,hero,face,close})=>{
    await seed({...leo,classes:[leo.classes[0],{classId:"fighter",level:5,subclassId:"champion",hpRolls:[]}]});
    await nav("Бой");
    const text=await page.locator("#combat-attacks").innerText();
    assert.match(text,/2 из 2/);
    assert.match(text,/\+7/);
    assert.match(text,/1к6/);
    await shot("attack");
    await nav("Умения");
    await ability("ki").tap();
    assert.match(await dialog.innerText(),/15/);
    await shot("ki");
    note("Две атаки, к6, +7 к попаданию, Сл ци 15",{attacks:text,ki:await dialog.innerText()});
    await close();await nav("Бой");
    const weapon=page.locator('[data-attack="psy"] .game-row-main');
    const original=(await hero()).used.ki;
    const history=()=>page.evaluate(()=>JSON.parse(localStorage.getItem("dnd-sheet-v1")).state.history);
    for (const n of [1,2]) {
      await face(8+n,20);await weapon.tap();
      assert.equal(await dialog.locator(".result-sum .total").innerText(),String(15+n));
      await shot("attempt-"+n);
      await tap("Промах",dialog);
      assert.equal((await hero()).turn.attacks,n);
      assert.equal((await history()).length,n);
    }
    assert.match(await page.locator("#combat-attacks").innerText(),/0 из 2/);
    await weapon.tap();
    await shot("third-blocked");
    assert.equal(await dialog.locator(".result-sum .total").count(),0);
    assert.equal((await hero()).turn.attacks,2);
    assert.equal((await hero()).used.ki,original);
    assert.equal((await history()).length,2);
    note("Две реальные попытки 9 + 7 = 16 и 10 + 7 = 17. Третье нажатие не дало к20, расходы ци не изменились.",
      {turn:(await hero()).turn,history:await history(),used:(await hero()).used});
  },
});
