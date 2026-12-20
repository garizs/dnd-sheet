import {strict as assert} from "node:assert";
import {suite} from "./martial-ui.mjs";
import {leo,mira} from "./profiles.mjs";

const groupKeys = (page,group) => page.locator('[data-group="' + group + '"] [data-ability]').evaluateAll(xs => xs.map(x=>x.dataset.ability));
const monk = { ...leo, used:{ki:3} };
await suite({
  "abilities-01": async ({page,seed,nav,tap,button,dialog,ability,shot,note,hero}) => {
    await seed(monk);
    await nav("Умения");
    const expected = ["flurry-of-blows","martial-arts","patient-defense","step-of-the-wind"];
    assert.deepEqual(await groupKeys(page,"bonus"),expected);
    assert.deepEqual(await groupKeys(page,"reaction"),["deflect-missiles","slow-fall"]);
    await shot("skills");
    const y = (await ability("stunning-strike").boundingBox()).y;
    assert(y < (await page.locator(".bottomnav").boundingBox()).y,"hit group must begin above tabs");
    await tap("Фильтр умений");
    await tap(/^Реакции/, dialog);
    await shot("reactions");
    assert.deepEqual(await groupKeys(page,"reaction"),["deflect-missiles","slow-fall"]);
    assert.equal(await page.locator('[data-group="bonus"]').count(),0);
    await tap("Фильтр умений");
    await button(/^Все /,dialog).tap();
    assert.deepEqual(await groupKeys(page,"bonus"),expected);
    assert.equal((await hero()).used.ki,3);
    await shot("restored");
    await ability("ki").scrollIntoViewIfNeeded();
    await shot("passives");
    note("Обе реакции остаются в фильтре, «Все» возвращает исходные четыре бонуса",{expected,y,ki:2});
  },
  "abilities-02": async ({seed,nav,dialog,ability,shot,note,hero,close,page}) => {
    await seed({...monk,inventory:[...monk.inventory,{uid:"left",baseId:"shield",magicId:null,custom:null,qty:1,equipped:false,attuned:false}]});
    await nav("Лист");
    await shot("movement-sheet");
    await nav("Умения");
    await ability("unarmored-movement-1").tap();
    assert.match(await dialog.innerText(),/30 \+ 10 = 40 фт/);
    assert.equal((await hero()).used.ki,3);
    await shot("movement");
    await close();
    await nav("Вещи");
    await page.locator('[data-gear-uid="left"] input[type=checkbox]').check();
    await shot("equipped");
    assert((await hero()).inventory.find(i=>i.uid==="left").equipped);
    await nav("Умения");
    await ability("unarmored-movement-1").tap();
    assert.match(await dialog.innerText(),/30 фт/);
    assert.match(await dialog.innerText(),/Надет щит/);
    assert.equal((await hero()).used.ki,3);
    await shot("shield");
    await close();
    await nav("Лист");
    await shot("shield-sheet");
    note("30 + 10 = 40 фт без щита. С надетым щитом показаны 30 фт и причина.",{ki:2,shield: (await hero()).inventory.find(x=>x.uid==="left")});
  },
  "abilities-06": async ({seed,nav,dialog,ability,shot,note,hero,close,page,tap}) => {
    await seed(mira);
    await nav("Умения");
    await shot("wizard");
    assert.deepEqual(await groupKeys(page,"passive"),["spellcasting-wizard","evocation-savant","sculpt-spells"]);
    await ability("arcane-recovery").tap();
    await shot("recovery");
    await tap("К отдыху",dialog);
    await shot("preview");
    await tap(/^III · ячейка 1$/,dialog);
    assert.match(await dialog.innerText(),/3 из 3/);
    await shot("chosen");
    await close();
    const c=await hero();
    assert.equal(c.slotsUsed[2],1);
    assert.equal(c.used["arcane-recovery"]||0,0);
    assert.equal(c.resourceHistory?.length||0,0);
    await tap("История расходов");
    await shot("history");
    note("Закрытие предпросмотра не изменило ячейки, применение и историю.", {slots:c.slotsUsed,used:c.used});
  },
  "abilities-13": async ({page,seed,nav,tap,dialog,ability,action,shot,note,hero,close}) => {
    await seed({...monk,used:{ki:5}});
    await nav("Умения");
    await tap("Фильтр умений");
    await dialog.locator("select").selectOption("open-hand");
    await tap(/^Реакции/,dialog);
    await page.getByText("Нет таких умений").waitFor();
    await shot("empty");
    await tap("Показать все");
    await ability("patient-defense").tap();
    await shot("exhausted");
    assert.match(await dialog.innerText(),/Нет ци/);
    assert.match(await dialog.innerText(),/30 минут/);
    await tap("К бою",dialog);
    await action("patient-defense").locator("[data-muted]").waitFor();
    await shot("combat");
    assert.equal((await hero()).used.ki,5);
    note("Пустой фильтр сброшен. Нет ци, правило читается в обеих вкладках, переход не платит.");
  },
});
