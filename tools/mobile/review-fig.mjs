// Review the individual art bindings alongside their rendered mobile paths.
import assert from "node:assert/strict";
import { mkdirSync,readFileSync,writeFileSync } from "node:fs";
import { resolve } from "node:path";

const root=resolve("test-results/mobile"),report=[];
function seq(key){
  const record=JSON.parse(readFileSync(resolve(root,"featureart",key,"observations.json"),"utf8"));
  assert.equal(record.status,"passed");
  assert.deepEqual(record.errors,[]);
  const rows=new Map(record.observations.map(x=>[x.tag,x]));
  return (tag,id)=>{
    const row=rows.get(tag);
    assert.ok(row,key+" "+tag);
    if(id)assert.equal(row.key,"feature:"+id);
    if(row.key)assert.match(row.hash42,/^[a-f0-9]{64}$/);
    return {...row,proof:"featureart/"+key+"/"+row.file,offline:record.offline};
  };
}
function confirm(id,rows,distinct,detail) {
  assert.equal(new Set(rows.filter(r=>r.key).map(r=>r.hash42)).size,distinct,id);
  report.push({id,assessment:"подтверждено",detail,distinct,evidence:rows.map(r=>r.proof)});
}
const deflect=seq("deflect"), start=deflect("before","deflect-missiles#0");
const catchShot=deflect("caught","deflect-missiles#1"),help=deflect("help","deflect-missiles#1");
const returned=deflect("returned","deflect-missiles#0");
assert.equal(catchShot.hash42,help.hash42);
assert.equal(start.hash42,returned.hash42);
assert.equal(start.state.used.ki,returned.state.used.ki);
assert.equal(returned.state.turn.reaction,"Отражение снарядов");
assert.equal(deflect("reopened").state.turn.reaction,returned.state.turn.reaction);
confirm("FIG-01",[start,catchShot,help,returned,deflect("denied")],2,
  "Голубой рисунок защиты и огненный рисунок обратного броска различимы. При возврате по-прежнему 0 урона. Реакция использована, на возврат снаряда ци не ушла.");
for (const [key,id,verb,feature,detail] of [
  ["palm","FIG-02","select","open-hand-technique","На трёх изображениях различаются положения руки и цели. Подписи и условия соответствуют падению, толчку и потере реакции. Одна ци на весь Шквал."],
  ["chain","FIG-03","row","eldritch-invocation-investment-of-the-chain-master","Разные изображения связи, приказа и защиты. При переходе к реакции в бою сохраняется рисунок варианта 2."]
]){
  const step=seq(key),rows=[];
  for(let i=0;i<3;i++){
    const first=step(verb+"-"+i,feature+"#"+i),second=step("info-"+i,feature+"#"+i);
    assert.equal(first.hash42,second.hash42);
    if(key==="palm")assert.equal(first.state.used.ki,step("before").state.used.ki+1);
    if(key==="chain"&&i>0)assert.equal(first.hash42,step("battle-"+i).hash42);
    rows.push(first,second);
  }
  if(key==="palm")assert.equal(step("reopened").state.used.ki,step("before").state.used.ki+1);
  confirm(id,rows,3,detail);
}
const breath=[];
for(const [name,shape] of [["brass","line"],["red","cone"]]){
  const id="trait:breath-weapon/fire/"+shape;
  const dev=seq(name+"-dev"),offline=seq(name+"-offline");
  const source=dev("battle",id);
  for(const tag of ["battle","help","damage","denied"]){
    const shot=offline(tag,id);
    assert.ok(shot.offline?.serviceWorker && shot.offline.cached>0);
    assert.equal(shot.hash42,source.hash42);
    assert.equal(shot.hash42,dev(tag,id).hash42);
    breath.push(shot);
  }
  assert.equal(offline("denied").state.used["breath-weapon"],1);
}
confirm("FIG-04",breath,2,
  "У латунного предка видна линия 5 × 30 футов, у красного конус 15 футов. В каждом случае первое применение доступно, повторное закрыто. Без сети сохранены рисунок и цена.");
mkdirSync(resolve(root,"review"),{recursive:true});
writeFileSync(resolve(root,"review/fig.json"),JSON.stringify(report,null,2)+"\n");
console.log(report.map(r=>r.id+" · "+r.distinct).join(", "));
