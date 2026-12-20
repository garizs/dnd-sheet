// Keep suite names and per-test verdicts. Local account names, browser traces
// and machine-specific configuration are not part of the acceptance journal.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {relative,isAbsolute} from "node:path";

const [unit,interactions,revision="HEAD"]=process.argv.slice(2);
assert.ok(unit && interactions,"Укажите отчёт Vitest и отчёт Playwright в JSON.");
const read=p=>JSON.parse(readFileSync(p,"utf8").replace(/^\uFEFF/,""));
const git=(...args)=>execFileSync("git",args,{encoding:"utf8"}).trim();
const sha=git("rev-parse",revision);
const out="test-results/mobile/suites/";
mkdirSync(out,{recursive:true});
const write=(name,contents)=>writeFileSync(out+name+".json",JSON.stringify({sha,...contents},null,2)+"\n");
const u=read(unit);
assert.ok(u.success && u.numTotalTests===u.numPassedTests && u.numTotalTests>0);
const files=u.testResults.map(r=>{
  const source=(isAbsolute(r.name)?relative(".",r.name):r.name).replaceAll("\\","/");
  assert.ok(!source.startsWith("../")&&!source.startsWith("src/table/"),source);
  assert.equal(r.status,"passed",source);
  return {source,tests:r.assertionResults.map(t=>{
    assert.equal(t.status,"passed",t.fullName);
    return {name:t.fullName.trim(),status:t.status};
  })};
});
assert.equal(files.flatMap(f=>f.tests).length,u.numTotalTests);
write("vitest",{command:"npx vitest run --exclude src/table/** --maxWorkers=2 --reporter=json",
  start:new Date(u.startTime).toISOString(),total:u.numTotalTests,passed:u.numPassedTests,files});
const e=read(interactions);
const results=[];
function visit(suite){
  for(const s of suite.specs){
    assert.ok(s.ok,s.title);
    for (const t of s.tests) {
      assert.equal(t.projectName,"phone");
      assert.equal(t.results.length,1,s.title);
      assert.equal(t.results[0].status,"passed",s.title);
      assert.ok(!t.results[0].errors.length);
      results.push({file:"e2e/"+s.file,line:s.line,title:s.title,status:t.results[0].status,duration:t.results[0].duration});
    }
  }
  for(const child of suite.suites??[])visit(child);
}
for (const suite of e.suites)visit(suite);
assert.ok(!e.errors.length && e.stats.expected===results.length && results.length>0);
for (const field of ["flaky","skipped","unexpected"])assert.equal(e.stats[field],0);
write("playwright",{command:"npx playwright test --project=phone --reporter=json",
  project:"phone",stats:e.stats,tests:results});
console.log(sha,files.length,"files,",u.numPassedTests,"Vitest,",results.length,"Playwright");
