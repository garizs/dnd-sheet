import { strict as assert } from "node:assert";
import { suite } from "./martial-ui.mjs";
import { bard,thea } from "./profiles.mjs";

const inspire = async ({page,seed,nav,tap,dialog,action,shot,note,hero,close},preset) => {
  await seed({...preset,inspiration:true});
  await nav("Бой");
  await shot("before");
  const grant = action("bardic-inspiration-d8").locator(".game-row-main");
  await grant.tap();
  await dialog.getByLabel("Союзник").fill("Лев");
  await dialog.getByLabel("Расстояние, фт").fill("61");
  await dialog.getByLabel("Цель меня слышит").check();
  assert(await dialog.getByRole("button",{name:/Передать к8/}).isDisabled());
  await dialog.getByLabel("Расстояние, фт").fill("30");
  await dialog.getByLabel("Уже есть кость вдохновения").check();
  assert(await dialog.getByRole("button",{name:/Передать к8/}).isDisabled());
  await shot("already-has-die");
  await dialog.getByLabel("Уже есть кость вдохновения").uncheck();
  await close();
  assert.equal((await hero()).used["bardic-inspiration"],3);
  await grant.tap();
  await dialog.getByLabel("Союзник").fill("Лев");
  await dialog.getByLabel("Расстояние, фт").fill("30");
  await dialog.getByLabel("Цель меня слышит").check();
  await tap(/Передать к8/,dialog);
  await shot("gift");
  await close();
  await shot("exhausted");
  const c=await hero();
  assert.equal(c.used["bardic-inspiration"],4);
  assert(c.turn.bonus);
  assert(!c.turn.reaction);
  assert(c.inspiration);
  assert.equal(c.resourceEffects.granted[0].target,"Лев");
  assert.equal(c.resourceEffects.granted[0].die,8);
  assert.equal(c.resourceEffects.granted[0].expires,600);
  assert.equal(c.resourceHistory.filter(e=>e.changes.some(x=>x.id==="bardic-inspiration")).length,1);
  await nav("Умения");
  await shot("abilities");
  await tap("История расходов");
  await shot("history");
  note("Отказ при дальности 61 фт и уже выданной кости. Выдача Льву на 30 фт оплачена раз.",{turn:c.turn,gift:c.resourceEffects.granted,used:c.used,history:c.resourceHistory});
};
const cutting = async ({page,seed,nav,tap,dialog,action,shot,note,hero,face,close},preset,die) => {
  await seed({...preset,inspiration:true});
  await nav("Бой");
  const open = action("cutting-words").locator(".game-row-main");
  await shot("before");
  await open.tap();
  await dialog.getByLabel("Итог до вычитания").fill("17");
  await dialog.getByLabel("Расстояние, фт").fill("30");
  await dialog.getByLabel("Я вижу цель").check();
  await dialog.getByLabel("Цель меня слышит").check();
  await dialog.getByLabel("Иммунитет к очарованию").check();
  assert(await dialog.getByRole("button",{name:/Вычесть к8/}).isDisabled());
  await shot("immune");
  await dialog.getByLabel("Иммунитет к очарованию").uncheck();
  await dialog.locator("select").selectOption("save");
  assert(await dialog.getByRole("button",{name:/Вычесть к8/}).isDisabled());
  await dialog.locator("select").selectOption("attack");
  await face(die,8);
  await tap(/Вычесть к8/,dialog);
  await shot("result");
  assert((await dialog.innerText()).includes("17 − "+die+" = "+(17-die)));
  await tap("Правило",dialog);
  await shot("info");
  await close();
  assert((await dialog.innerText()).includes("17 − "+die+" = "+(17-die)));
  await close();
  await open.tap();
  await close();
  await shot("after");
  const c=await hero();
  assert.equal(c.used["bardic-inspiration"],4);
  assert(c.turn.reaction);
  assert(!c.turn.bonus);
  assert.equal(c.resourceHistory.filter(e=>e.changes.some(x=>x.id==="bardic-inspiration")).length,1);
  note("Проверены иммунитет и запрет на спасбросок. Результат сохраняется под справкой.",{die,total:17-die,turn:c.turn,used:c.used,history:c.resourceHistory});
};
await suite({
  "abilities-10":ctx=>inspire(ctx,bard),
  "bard-01":ctx=>inspire(ctx,{...thea,concentration:"hypnotic-pattern",concentrationSlot:3}),
  "combat-20":ctx=>cutting(ctx,bard,4),
  "bard-08":ctx=>cutting(ctx,bard,5),
});
