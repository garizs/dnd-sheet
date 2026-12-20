// Turn real Guidepup announcements into local Russian audio. Preserve the raw
// observations and the exact phrases selected for each excerpt. No system audio,
// microphone, cloud synthesis or live device is used by this adapter.
import { phones } from "./viewports.mjs";
import { readFileSync, writeFileSync, mkdirSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";

const root=resolve("test-results/mobile"),dir=resolve(root,"speech");
mkdirSync(dir,{recursive:true});
const read=file=>JSON.parse(readFileSync(resolve(root,file),"utf8").trim());
const save=(file,data)=>writeFileSync(resolve(dir,file),JSON.stringify(data,null,2)+"\n");
const single=(list,re)=>{
  const seen=list.filter(x=>re.test(x));
  assert.equal(seen.length,1,"Ожидалась одна реплика "+re);
  return seen[0];
};
const spoken=phrase=>phrase
  .replace(/^button, /,"Кнопка. ").replace(/^heading, (.+), level \d+$/,"Заголовок. $1")
  .replace(/, has popup dialog$/, ". Открывает диалог")
  .replace(/, not expanded$/, ". Свёрнуто").replace(/, not pressed$/, ". Не выбрано").replace(/, pressed$/, ". Выбрано")
  .replace(/\bIII\b/g, "третьего уровня").replace(/\bII\b/g, "второго уровня")
  .replace(/(\d+)\/(\d+)/g,"$1 из $2").replace(/(\d+)к(\d+)/g,"$1 ка $2")
  .replace(/\s*·\s*/g,", ").replace(/\+/g," плюс ").replace(/^Сл /,"Сложность ");
const jobs=[];
function record(id,key,hero,viewport,source,excerpt,screens,checks=["ui"]) {
  const list=excerpt.map(([section,raw])=>({section,raw,spoken:spoken(raw)}));
  assert.ok(list.every(x=>x.spoken.trim()));
  const file=key+".json";
  const info={id,source,viewport,
    mode:"Звуковой фрагмент протокола виртуального диктора Guidepup. Роли и числовые сокращения прочитаны по-русски. Исходные реплики приведены рядом.",
    list,screens,audio:key+".wav"};
  save(file,info);
  jobs.push({id,key,hero,viewport,source,screens,checks,file});
}

const ui="control/reader/timeline.json", dialog=read(ui);
assert.equal(dialog.errors.length,0);
assert.equal(dialog.attack.filter(x=>x.includes("Психический кинжал")).length,1);
assert.equal(dialog.attack.filter(x=>x.includes("Итог 17")).length,1);
assert.equal(dialog.exitHelp.at(-1),"button, Закрыть");
assert.equal(dialog.exitAttack.at(-1),"button, Закрыть");
const active=tag=>dialog.states.find(s=>s.tag===tag).active;
assert.match(active("returned"),/Описание. Ошеломляющий удар/);
assert.match(active("closed"),/^Атака Психический кинжал/);
record("UI-09","attack",dialog.hero,"430×932",ui,[
  ["attack",single(dialog.attack,/^heading,/)],["attack",single(dialog.attack,/^На попадание$/)],
  ["attack",single(dialog.attack,/^Итог /)],["attack",single(dialog.attack,/^Атака \d+/)],
  ["operate",dialog.operate.at(-1)],["help",single(dialog.help,/^heading,/)],
  ["help",single(dialog.help,/^При попадании$/)],
  ["help",single(dialog.help,/^Спасбросок ТЕЛ Сложность 14$/)],["exitHelp",dialog.exitHelp.at(-1)],
  ["states.returned.active",active("returned")],["exitAttack",dialog.exitAttack.at(-1)],
  ["states.closed.active",active("closed")],
],["result","inner","returned","closed"].map(k=>"control/reader/"+k+".png"),["ui","action"]);

for(const {width,height} of phones){
  const name="RES-08-"+width,base="resources/"+name,source=base+"-speech.json",r=read(source);
  const ki=single(r.resources,/^button, Ци /);
  assert.match(ki,/Монах · 11 из 20/);
  const price=single(r.cost,/^button, Пустое тело/);
  assert.match(price,/4 · ци$/i);
  record("RES-08","ki-"+width,"Лев, монах 20",width+"×"+height+", 100%",source,[
    ["resources",ki],["bands",single(r.bands,/^Сл /)],
    ["bands",single(r.bands,/^button, История расходов/)],["cost",price]
  ],["resources","bands","price"].map(k=>base+"-"+k+".png"));
}
const pactSource="resources/RES-09-12-speech.json";
const pay=read(pactSource).selected;
const ordinary=single(pay,/^button, Обычная II /),contract=single(pay,/^button, Договор II /);
assert.match(ordinary,/2\/3, not pressed/);assert.match(contract,/1\/2, pressed/);
record("RES-09","slots","Тея, бард 5 и колдун 3","430×932",pactSource,[
  ["selected",single(pay,/^heading, Дребезги/)],["selected",ordinary],["selected",contract],
  ["selected",single(pay,/^button, Обычная III /)],["selected",single(pay,/^button, Наложить и бросить/)]
],["monochrome","selected"].map(k=>"resources/RES-09-12-"+k+".png"));

const render=String.raw`
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Speech
$synth=[System.Speech.Synthesis.SpeechSynthesizer]::new()
try{
  $ru=$synth.GetInstalledVoices() | Where-Object {$_.Enabled -and $_.VoiceInfo.Culture.Name -eq 'ru-RU'} | Select-Object -First 1
  if(!$ru){throw "Russian synthesis voice required"}
  $synth.SelectVoice($ru.VoiceInfo.Name)
  $synth.Rate=1
  foreach($key in @(${jobs.map(j=>"'"+j.key+"'").join(',')})){
    $sample=Get-Content -Encoding utf8 -Raw -LiteralPath ($key+'.json') | ConvertFrom-Json
    $synth.SetOutputToWaveFile((Join-Path (Get-Location).Path ($key+'.wav')))
    $synth.Speak(($sample.list.spoken -join ". "))
    $synth.SetOutputToNull()
  }
  $synth.Voice.Name
}finally{$synth.Dispose()}
`;
const voice=execFileSync("powershell.exe",["-NoProfile","-NonInteractive","-Command",render],{cwd:dir,encoding:"utf8",windowsHide:true}).trim();
const output=jobs.map(j=>{
  const wave=resolve(dir,j.key+".wav");
  assert.ok(statSync(wave).size>24000 && readFileSync(wave).toString("ascii",0,4)==="RIFF");
  return {id:j.id,hero:j.hero,viewport:j.viewport,engine:"Chromium · Guidepup · "+voice,status:"подтверждено",
    steps:["Выделить реплики диктора в исходной последовательности. Сверить доступные имена и фокус на кадрах.",
      "Прочитать по-русски названия ролей, уровни и дроби. Записать реплики без звука других приложений."],
    scope:"Звуковая запись виртуального чтения. Аппаратные TalkBack и VoiceOver не использовались.",
    result:read("speech/"+j.file).list.map(r=>r.raw).join(" → "),checks:j.checks,
    script:"tools/mobile/speech.mjs",evidence:["speech/"+j.file,"speech/"+j.key+".wav",j.source,...j.screens]};
});
save("ledger.json",output);
console.log(voice,output.length,"фрагмента");
