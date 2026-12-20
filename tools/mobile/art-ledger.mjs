// Run from the repository holding the evidence of a clean install. cold.log
// contains the exact commands, revision and exit codes of that separate checkout.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
const dir="test-results/mobile/art";
const text=path=>readFileSync(join(dir,path),"utf8").trim();
const {engine,viewport,observations}=JSON.parse(text("report.json"));
const cold=text("cold.log");
const testedSha=cold.match(/^[a-f0-9]{40}\r?$/m)?.[0]?.trim();
assert.ok(testedSha);
assert.match(cold,/no .bg3-cache/);
assert.equal(cold.match(/^Exit 0\r?$/gm)?.length,7);
for(const mode of ["dev","preview"])assert.equal(cold.match(new RegExp("^"+mode+" .+ OK\\r?$","gm"))?.length,7);
assert.ok(cold.includes("npm ci") && cold.includes("npm run data") && cold.includes("npm run build"));
const expected=["palm","blade","blows","evoke","fire","Fire_Bolt","fly"].sort();
const confirmed = {};
for(const mode of ["dev","preview","offline"]) {
  const runs=observations.filter(x=>x.mode===mode);
  assert.equal(runs.length,2);
  assert.deepEqual(runs.flatMap(r=>r.matches.map(m=>m.key)).sort(),expected);
  if(mode==="offline") assert.ok(runs.every(r=>r.cached>0));
  else assert.deepEqual(runs.flatMap(r=>r.rejections),["fire-bolt","svg","absent"]);
  confirmed[mode]=runs;
}
assert.deepEqual(confirmed.preview.map(x=>x.matches),confirmed.offline.map(x=>x.matches));
const rows=[];
function add(id,modes,steps,result) {
  rows.push({id,status:"подтверждено",hero:"Лев, Открытая ладонь 5 и Мира, Воплощение 5",engine,viewport:viewport.width+"×"+viewport.height,
    testedSha,steps,result,evidence:["art/cold.log","art/report.json",...modes.flatMap(k=>confirmed[k].flatMap(r=>r.shots.map(s=>"art/"+s)))],
    checks:["ui","rules"],script:"tools/mobile/verify-art.mjs",scripts:["docs/mobile/check-app-art.mjs"],
    scope:"Новый профиль мобильного браузера. Личная PWA. Отдельная поставка для стола исключена."});
}
add("ART-01",["dev"],["Чистый клон. npm ci, npm run data, node docs/mobile/verify.mjs --list, node docs/mobile/check-app-art.mjs.",
  "Открыть Бой у каждого героя. Сравнить исходные изображения в приложении с эталонными пикселями."],
  "7 из 7 на экране приложения при обычном запуске. У Льва эмблема, кинжал и Шквал, у Миры эмблема, Шар, Снаряд и Полёт.");
add("ART-03",["preview","offline"],["npm run build, node docs/mobile/check-app-art.mjs preview, node tools/mobile/verify-art.mjs.",
  "Дождаться активации service worker, закрыть страницу, отключить сеть и войти заново."],
  "По 7 из 7 изображений в сборке и при отключённой сети. Ответы после перезапуска пришли от service worker. Число записей кэша по героям — "+confirmed.offline.map(r=>r.cached).join(", ")+".");
add("ART-04",["dev","preview"],["Оставить неизменной строку Шара. Заменить только содержимое рисунка на Снаряд, SVG и пустое поле.",
  "Проверить отказы и вернуть файл Шара."],
  "Три подмены отвергнуты и в разработке, и в предпросмотре сборки. После восстановления исходный Шар снова проходит сравнение.");
writeFileSync(join(dir,"ledger.json"),JSON.stringify(rows,null,2)+"\n");
console.log(rows.map(r=>r.id).join(" "),testedSha);
