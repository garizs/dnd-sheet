// From the project root, after running the phone suites with RECORD_VIDEO=1:
// MOBILE_URL=... MOBILE_BUILD=test-results/mobile/build-N MOBILE_SHA=... node tools/mobile/verify-journey.mjs --queue
// --queue runs the development-only notification producer. Without the flag
// validate the existing queue evidence. --journey checks the first suite only.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createHash} from 'node:crypto'
import {execFileSync,spawn} from 'node:child_process'
import {resolve,relative,dirname,basename} from 'node:path'
import {phones,phone,smallest} from './viewports.mjs'

const base='test-results/mobile/'
const {MOBILE_BUILD,MOBILE_URL:url,MOBILE_SHA:commit}=process.env
assert.ok(MOBILE_BUILD && url && commit,'Set MOBILE_BUILD, MOBILE_URL and MOBILE_SHA')
const build=relative(base,MOBILE_BUILD)
assert.match(build,/^build-[\w-]+$/)
assert.ok(['127.0.0.1','localhost'].includes(new URL(url).hostname),'Only local phone previews')
const index=fs.readFileSync(base+build+'/index.html','utf8')
const script=index.match(/src="(\.\/assets\/index-[\w-]+\.js)"/)?.[1]
const css=index.match(/href="(\.\/assets\/index-[\w-]+\.css)"/)?.[1]
assert.ok(script&&css,'Missing production entry')
const response=await fetch(url)
assert.equal(response.status,200)
assert.equal(await response.text(),index,'Preview server differs from MOBILE_BUILD')
const read=path=>JSON.parse(fs.readFileSync(base+path,'utf8'))
const write=(path,record)=>fs.writeFileSync(base+path,JSON.stringify(record,null,2)+'\n')
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const files=dir=>fs.readdirSync(base+dir,{recursive:true}).map(f=>dir+'/'+f.replaceAll('\\','/'))
const since=fs.statSync(base+build+'/index.html').mtimeMs
assert.equal(execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),commit)
const sha256={},itemSHA={}
for(const name of [script,css]){
  const target=build+name.slice(1)
  const response=await fetch(new URL(name,url))
  assert.equal(response.status,200)
  const hash=sha(fs.readFileSync(base+target))
  assert.equal(hash,sha(Buffer.from(await response.arrayBuffer())))
  sha256[target]=itemSHA[name]=hash
}
function checkFrame(path,expectedHash,dev=false){
  const g=read((dev?path.replace('interaction-primitives/','interaction-primitives/dev-geometry/'):'geometry/samples/'+path)+'.json')
  assert.equal(g.file,path)
  assert.equal(g.bundle??null,dev?null:script,path)
  assert.equal(g.font,16,path)
  assert.deepEqual(g.issues,[],path)
  assert.ok(fs.statSync(base+path).mtimeMs>=since,path)
  assert.equal(g.sha256,sha(fs.readFileSync(base+path)),path)
  if(expectedHash!==undefined)assert.equal(g.sha256,expectedHash,path)
  return g
}
function sameFileSet(dir,expected,includeVideo=false){
  const actual=files(dir).filter(f=>f.endsWith('.png')||includeVideo&&f.endsWith('.webm'))
  assert.equal(new Set(expected).size,expected.length)
  assert.deepEqual(new Set(actual),new Set(expected))
  const measured=files('geometry/samples/'+dir).filter(f=>f.endsWith('.json')).map(f=>f.slice('geometry/samples/'.length,-5))
  assert.deepEqual(new Set(measured),new Set(expected.filter(f=>f.endsWith('.png')&&!f.includes('-queue/'))))
}
const keyboard=read('journey/keyboard.json'),keys=read('journey/keys.json')
function inputReport(report,count,frames){
  assert.equal(report.runs.length,count)
  assert.equal(report.status,'passed')
  assert.equal(report.baseURL,url)
  for(const r of report.runs){
    assert.equal(r.status,'passed',r.id)
    assert.deepEqual(r.errors,[],r.id)
  }
  assert.equal(report.runs.flatMap(r=>r.frames).length,frames)
  return {status:report.status,base:url,runs:count,failed:[],screens:frames}
}
const short=execFileSync('git',['rev-parse','--short','HEAD'],{encoding:'utf8'}).trim()
const reports=files('journey').filter(f=>f.endsWith('/observations.json')).map(read)
assert.equal(reports.length,35+4*phones.length)
const clips=[]
for(const r of reports){
  assert.equal(r.version,short)
  assert.equal(r.status,'passed',r.name)
  assert.deepEqual(r.errors,[],r.name)
  for(const frame of r.observations){
    assert.equal(frame.text,'16px',frame.file)
    assert.deepEqual(frame.size,phone(frame.size.width),frame.file)
  }
  const path='journey/'+r.name+'/run.webm'
  const st=fs.statSync(base+path)
  assert.ok(st.mtimeMs>=since && st.size>0,path)
  clips.push(path)
}
const ledger=read('journey/ledger.json')
assert.equal(ledger.length,39)
const links=new Set(ledger.flatMap(r=>r.evidence))
for(const r of ledger)assert.equal(r.status,'подтверждено',r.id)
for(const f of links)assert.ok(fs.existsSync(/^(?:src|tools)\//.test(f)?f:base+f),f)
const frames=[
  ...reports.flatMap(r=>r.observations.map(f=>({...f,file:'journey/'+r.name+'/'+f.file}))),
  ...keyboard.runs.flatMap(r=>r.frames),
  ...keys.runs.flatMap(r=>r.frames),
]
const taps=keys.runs.flatMap(r=>r.keys)
assert.ok(taps.length>0 && taps.every(e=>e.trusted&&e.pointer==='touch'&&e.inside))
const engines=['chromium','webkit']
for(const engine of engines){
  const notes=keys.runs.filter(r=>r.engine===engine&&r.ids.includes('screen-06'))
  assert.deepEqual(new Set(notes.map(r=>r.size.join('x'))),new Set(phones.map(p=>p.width+'x'+p.height)))
  for(const id of ['UI-05','gear-22','magic-12']){
    const matches=keys.runs.filter(r=>r.engine===engine&&r.ids.includes(id))
    assert.equal(matches.length,1,id)
    assert.deepEqual(matches[0].size,[smallest.width,smallest.height],id)
  }
  assert.deepEqual(keyboard.runs.filter(r=>r.engine===engine).map(r=>r.mode).sort(),['overlay','resize'])
}
for(const r of keys.runs)assert.equal(r.font,100,r.id)
for(const r of keyboard.runs){
  const frame=r.frames.find(f=>f.step==='error')
  assert.ok(frame?.error?.within&&frame.error.touch&&frame.save?.touch&&frame.save.within,r.id)
  assert.equal(frame.focus,'extra-2',r.id)
}
const shots=frames.map(f=>{
  assert.equal(f.bundle||f.script,script,f.file)
  assert.equal(f.stylesheet,css,f.file)
  return checkFrame(f.file)
})
assert.equal(shots.length,446)
sameFileSet('journey',[...clips,...frames.map(f=>f.file)],true)
const controls=rows=>rows.reduce((n,r)=>n+r.controls,0)
const summary={build,commit,sha256,
  scope:'Только мобильные браузеры Playwright, семь портретных профилей при 100%. Тестовая клавиатура и модель видимой области без нативной клавиатуры ОС.',
  source:['journey/ledger.json','journey/keyboard.json','journey/keys.json'],checkedAt:new Date().toISOString(),
  versions:{[short]:reports.length},bundles:{[script]:shots.length},
  ok:shots.length,controls:controls(shots),primary:shots.reduce((n,s)=>n+s.primary,0),
  issues:[],invalid:[],missing:[],failed:[],
  journey:{cases:reports.length,videos:clips.length,entries:ledger.length,failures:[],links:links.size,broken:[]},
  keyboard:inputReport(keyboard,4,70),keys:inputReport(keys,18,80),
  assets:{[script+' '+css]:shots.length},media:{count:shots.length+clips.length,unexpected:[],older:[]}}
write('journey/build.json',summary)
console.log('journey',summary.journey,summary.ok,summary.controls,'taps',taps.length)
if(process.argv.includes('--journey'))process.exit(0)

const meta=read('filled-items/summary.json')
assert.equal(meta.status,'passed')
assert.equal(meta.mode,'offline')
assert.equal(meta.build,build)
assert.equal(meta.baseURL,url)
assert.deepEqual(meta.errors,[])
assert.deepEqual(meta.pwa.navigations.map(n=>n.fromServiceWorker),[false,true,true,true,true,true])
const art=meta.screens.map(f=>{
  assert.equal(f.bundle,script)
  assert.equal(f.stylesheet,css)
  return checkFrame(f.file,f.sha256)
})
assert.equal(art.length,196)
sameFileSet('filled-items',art.map(s=>s.file))
const review=new Set(meta.reviewFrames.flatMap(f=>f.keys))
const registry=JSON.parse(fs.readFileSync('src/data/mobile-art.json','utf8'))
assert.deepEqual(review,new Set(Object.keys(registry).filter(id=>id.startsWith('item:'))))
assert.deepEqual(review,new Set(Object.keys(meta.items)))
assert.equal(review.size,60)
for(const item of Object.values(meta.items)){
  assert.equal(item.status,'verified',item.key)
  assert.equal(item.file,registry[item.key].file,item.key)
}
for(const f of meta.reviewFrames)assert.equal(f.sha256,art.find(s=>s.file===f.file)?.sha256)
assert.equal(meta.coverage.verified,60)
assert.equal(meta.coverage.maxOverflow,0)
meta.audit={screens:art.length,status:meta.status,controls:controls(art),wrong:[],issues:0,invalid:[],
  images:Object.keys(meta.items).length,distinctFrames:new Set(art.map(s=>s.file)).size,png:art.length,
  samples:art.length,review:review.size,shared:meta.shared.length,pwa:meta.pwa.servedAssets,
  coverage:meta.coverage,sha256:itemSHA}
write('filled-items/summary.json',meta)
console.log('filled-items',meta.coverage.verified,art.length,controls(art))
// The queue exercises actual store.notify calls with a controlled clock. Vite
// serves unbundled modules, so its geometry must stay outside release samples.
// frame.mjs resolves its files relative to the process cwd. Run a child in an
// isolated temporary workspace, then copy only verified queue observations.
async function runQueue(){
  const {createServer}=await import('vite')
  const port=Number(process.env.MOBILE_QUEUE_PORT??5517)
  const host='127.0.0.1'
  const devURL='http://'+host+':'+port
  assert.notEqual(new URL(url).origin,devURL)
  const parent=resolve('test-results')
  const cwd=fs.mkdtempSync(resolve(parent,'.journey-queue-'))
  const dev=await createServer({server:{host,port,strictPort:true},cacheDir:resolve(cwd,'.vite'),logLevel:'warn'})
  try{
    await dev.listen()
    await new Promise((ok,fail)=>{
      const child=spawn(process.execPath,[resolve('tools/mobile/interaction-primitives-phone.mjs'),'--queue','queue'],{
        cwd,stdio:'inherit',windowsHide:true,
        env:{...process.env,MOBILE_URL:devURL,MOBILE_FRAME_ROOT:base}
      })
      child.once('error',fail)
      child.once('exit',code=>code===0?ok():fail(Error('Queue checks failed in '+cwd)))
    })
  }finally{
    await dev.close()
  }
  const dir='interaction-primitives/'
  const source=resolve(cwd,base,dir)
  const results=JSON.parse(fs.readFileSync(resolve(source,'queue.json'),'utf8'))
  assert.equal(results.baseURL,devURL)
  assert.deepEqual(results.cases.map(r=>r.name).sort(),engines)
  const copies=[['queue.json','queue.json']]
  for(const r of results.cases){
    assert.equal(r.id,'queue')
    assert.equal(r.result,'passed')
    assert.deepEqual(r.assets,[null,null])
    const group=r.name+'-queue/'
    copies.push([group+'observations.json',group+'observations.json'])
    for(const f of r.frames){
      assert.equal(f.file,group+basename(f.file))
      const sample='../geometry/samples/'+dir+f.file+'.json'
      const geometry=JSON.parse(fs.readFileSync(resolve(source,sample),'utf8'))
      assert.equal(sha(fs.readFileSync(resolve(source,f.file))),f.sha256)
      assert.equal(geometry.sha256,f.sha256)
      assert.deepEqual(geometry.issues,[])
      assert.ok(!geometry.bundle)
      copies.push([f.file,f.file],[sample,'dev-geometry/'+f.file+'.json'])
    }
  }
  for(const [from,to] of copies){
    const target=resolve(base,dir,to)
    fs.mkdirSync(dirname(target),{recursive:true})
    fs.copyFileSync(resolve(source,from),target)
  }
  assert.equal(dirname(fs.realpathSync(cwd)),fs.realpathSync(parent))
  assert.match(basename(cwd),/^\.journey-queue-[\w-]+$/)
  fs.rmSync(cwd,{recursive:true,maxRetries:3})
}

const interactions=[],devShots=[]
for(const dev of [false,true]){
  const path='interaction-primitives/'
  if(dev&&process.argv.includes('--queue'))await runQueue()
  const {cases,baseURL}=read(path+(dev?'queue':'phone')+'.json')
  if(!dev)assert.equal(baseURL,url)
  assert.equal(cases.length,dev?2:12)
  for(const engine of engines){
    const expected=dev?['queue']:['editor','help','navigation','nested','notice','spell']
    assert.deepEqual(cases.filter(r=>r.name===engine).map(r=>r.id).sort(),expected)
  }
  for(const r of cases){
    assert.equal(r.result,'passed')
    assert.equal(r.height,phone(r.width).height)
    assert.equal(r.zoom,100)
    assert.deepEqual(r.errors,[])
    assert.deepEqual(r.assets,dev?[null,null]:[script,css])
    assert.deepEqual(read(path+r.name+'-'+r.id+'/observations.json'),r)
    for(const f of r.frames)(dev?devShots:interactions).push(checkFrame(path+f.file,f.sha256,dev))
  }
}
sameFileSet('interaction-primitives',[...interactions,...devShots].map(s=>s.file))
assert.equal(interactions.length,24)
assert.equal(devShots.length,4)
assert.deepEqual(new Set(files('interaction-primitives/dev-geometry').filter(f=>f.endsWith('.json'))),
  new Set(devShots.map(g=>g.file.replace('interaction-primitives/','interaction-primitives/dev-geometry/')+'.json')))
const prod=[...shots,...art,...interactions]
console.log('interaction-primitives',interactions.length,controls(interactions),'queue',devShots.length,controls(devShots))
console.log('Production totals',prod.length,controls(prod))
