// Full local corpus, one fresh character per source. Run with node tools/mobile/casters-catalog.mjs.
import { it } from "vitest";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileForArt } from "../../src/data/art";
import { catalog } from "../../src/data/catalog";
import { blankCharacter } from "../../src/rules/character";
import { derive } from "../../src/rules/derive";
import { spellEconomy } from "../../src/rules/acts";
import { listedSpells, spellListKey } from "../../src/rules/listedSpells";
import { formatDice, maximum, minimum } from "../../src/rules/dice";
import { castLocalSpell } from "../../src/rules/spellAction";
import { actualSpell, areaShape, castOutcome, castSeconds, manualSpellStep, rangeLabel, spellPayments } from "../../src/rules/spellPlan";
import { canRitualCast } from "../../src/rules/spellcasting";
import { spellMechanics } from "../../src/ui/tabs/spellMechanics";
import { spellForDraft, resolveSpell } from "../../src/ui/tabs/spellRoll";
import { useStore } from "../../src/state/store";

const full = process.env.SPELL_CORPUS === "1";
const root = "test-results/mobile/casters/catalog/";
const ordinary = new Set(["wizard","cleric","bard","sorcerer","druid"]);
const castGroup = s => s.cast === "1 действие" ? "action" : s.cast.startsWith("1 действие или") ? "choice"
  : s.cast === "1 бонусное действие" ? "bonus" : s.cast.startsWith("1 реакция") ? "reaction" : "passive";
// Cross-check turn timing without using spellEconomy to build the expected result.
function hero(sp, classId, level) {
  const c = blankCharacter();
  c.hp.current = 5;
  c.name = "Каталог";
  c.base.int = c.base.wis = c.base.cha = 17;
  c.classes = [{classId,subclassId:null,level,hpRolls:[]}];
  if (classId === "warlock" && sp.level > 5) c.choices["mystic-arcanum-"+sp.level+"th-level"]=[sp.id];
  else c.spells = [{classId,id:sp.id,prepared:true}];
  return c;
}

const levels = (s, classId) => {
  if (!s.level) return [1,5,11,17,20];
  if (classId === "warlock" && s.level <= 5) return Array.from({length:6-s.level},(_,i)=>(s.level+i)*2-1);
  return [20];
};
let checkedFormulas=0;
const simple = text => text.replaceAll(" ","").toLowerCase().replace("mod","4").replaceAll("d","к");
function verifyFormula(s, r, level, slot, context) {
  const terms = [...s.dmg ?? [], ...s.heal ? [{slot:s.heal}] : []];
  if (s.id==="magic-missile") {
    assert.equal(r.effects[0].count,slot+2,context);
    assert.equal(simple(formatDice(r.effects[0].expr)),"1к4+1",context);
  } else if (s.id==="sleep") {
    assert.equal(simple(formatDice(r.effects[0].expr)),(slot*2+3)+"к8",context);
  } else if (s.id==="flame-strike") {
    assert.deepEqual(r.effects.map(e=>simple(formatDice(e.expr))),["4к6","4к6",...(slot>5?[(slot-5)+"к6"]:[])],context);
  } else if(s.id==="chromatic-orb"||s.id==="chaos-bolt"){
    assert.equal(simple(formatDice(r.effects[0].expr)),s.id==="chromatic-orb"?(slot+2)+"к8":"2к8+"+slot+"к6",context);
  } else {
    for(const [i,e] of terms.entries()) {
      const scale=e.char??e.slot;
      if(!scale) continue;
      const step=Math.max(...Object.keys(scale).map(Number).filter(n=>n<=(e.char?level:slot)));
      assert.equal(simple(formatDice(r.effects[i].expr)),simple(scale[step]),context+" progression");
      checkedFormulas++;
    }
    if (s.id==="scorching-ray")assert.equal(r.effects[0].count,slot+1,context);
    if (s.id==="eldritch-blast")assert.equal(r.effects[0].count,1+Number(level>=5)+Number(level>=11)+Number(level>=17),context);
    return;
  }
  checkedFormulas++;
}
// Exercise the same measured effect in all three representations. Conditions and
// separate phases must survive projection even when a compact row wraps.
const presentations = {row:0,book:0,card:0,parts:0,times:0,conditional:0,additive:0,separate:0};
const simultaneous = new Set(["ice-storm","flame-strike","meteor-swarm"]);
function verifyPresentation(r,context) {
  for (const mode of ["row","book","card"]) {
    const x = spellMechanics(r,mode);
    const rest = mode === "card" ? x.separate : x.meta.filter(f=>f.kind==="effects").flatMap(f=>f.parts);
    const shown = [...x.effects,...rest];
    assert.equal(shown.length,r.effects.length,context+" parts in "+mode);
    assert.equal(x.effects.length,simultaneous.has(r.spell.id)?r.effects.length:Math.min(1,r.effects.length),context+" additive");
    for (const [i,e] of r.effects.entries()) {
      const expected = e.kind === "pool" || e.kind === "hpmax" ? "other" : e.kind === "rider" ? "damage" : e.kind;
      const p=shown[i];
      assert.equal(p.formula,formatDice(e.expr),context+" formula");
      assert.equal(p.times ?? 1,e.count,context+" multi-hit count");
      assert.equal(p.type,e.type,context+" damage type");
      assert.equal(p.kind,expected,context+" effect");
      if (i>=x.effects.length || e.kind==="rider") assert.ok(p.conditional,context+" condition");
      if (mode==="card") {
        presentations.parts++;
        if (p.times) presentations.times++;
        if (p.conditional) presentations.conditional++;
      }
    }
    if (mode==="card") {
      if (x.effects.length>1)presentations.additive++;
      if (rest.length)presentations.separate++;
    } else {
      const facts=[...x.meta,...x.detail];
      assert.ok(facts.some(f=>f.kind==="range" && f.text===rangeLabel(r.spell)),context+" range");
      if (r.attack) assert.ok(facts.some(f=>f.kind==="attack" && f.bonus===r.attack.value),context+" hit");
      if (r.save && (mode==="book" || r.effects[0]?.kind==="damage"))
        assert.ok(facts.some(f=>f.kind==="save" && f.dc===r.save.dc.value),context+" save");
    }
    presentations[mode]++;
  }
}
const paths = {attack:0,roll:0,effect:0};
function runOne(c, sheet, spell, access, draft, preview, context) {
  const x = structuredClone(c);
  const cost = draft.source;
  const first = castLocalSpell(x,draft);
  assert.equal(first,null,context+" "+first);
  const time = castSeconds(spell,draft.ritual,draft.extendedCast);
  if (time) {
    assert.equal(x.pendingSpell?.stage,"casting",context);
    assert.equal(x.pendingSpell?.spellId,spell.id,context);
    assert.equal(x.slotsUsed.reduce((a,b)=>a+b,0),0,context);
    assert.equal(castLocalSpell(x,draft,true),null,context);
    assert.equal(x.vitals?.elapsed,time,context);
  } else {
    const group = castGroup(spell);
    assert.ok(x.turn?.[group === "choice" ? "action" : group],context);
  }
  assert.equal(x.pactUsed,cost==="pact"?1:0,context);
  const expected = Array.from({length:9},(_,i)=>cost==="spellcasting:"+(i+1)?1:0);
  assert.deepEqual(x.slotsUsed,expected,context);
  if (access.resourceId) assert.equal(x.used[access.resourceId],1,context);
  if (actualSpell(spell,draft.slot).conc) assert.equal(x.concentration,spell.id,context);
  const result = castOutcome(preview);
  useStore.setState({currentId:x.id,chars:{[x.id]:x},history:[],lastRoll:null,physicalDice:false,rollMode:"normal"});
  resolveSpell(x,draft);
  const after=useStore.getState();
  const roll=after.lastRoll;
  assert.equal(after.history.length,result==="effect"?0:1,context+" first result");
  if (result==="attack") {
    assert.equal(roll?.contextKind,"attack",context);
    assert.equal(roll?.faces?.[0]?.d,20,context);
    assert.equal(typeof roll.followUp?.run,"function",context);
    assert.equal(roll.total,roll.face+preview.attack.value,context);
    roll.followUp.run(false,[]);
    if (preview.effects[0]) {
      const hit=useStore.getState().lastRoll;
      assert.notEqual(hit.id,roll.id,context);
      assert.ok(hit.total>=minimum(preview.effects[0].expr) && hit.total<=maximum(preview.effects[0].expr),context);
    }
  } else if(result==="roll") {
    assert.ok(!roll?.contextKind,context);
    assert.ok(roll?.faces?.length>0,context);
    const low = preview.effects.reduce((v,e)=>v+minimum(e.expr),0);
    const high = preview.effects.reduce((v,e)=>v+maximum(e.expr),0);
    assert.ok(roll.total>=low && roll.total<=high,context);
    const dice = preview.effects.flatMap(e=>e.expr.dice.flatMap(t=>Array(Math.abs(t.n)).fill(t.d)));
    assert.deepEqual(roll.faces.map(f=>f.d),dice,context);
  }
  paths[result]++;
  return {owner:access.classId, level:sheet.level, source:access.resourceId ?? cost, slot:draft.slot,
    seconds:time, ritual:!!draft.ritual, concentration:!!x.concentration, outcome:result,
    attack:preview.attack?.value, save:preview.save && {ability:preview.save.ability,dc:preview.save.dc.value,success:preview.save.success},
    effects:preview.effects.map(e=>({formula:formatDice(e.expr),count:e.count,kind:e.kind,type:e.type})),
    area:areaShape(spell,draft.slot), duration:actualSpell(spell,draft.slot).dur,
    next:manualSpellStep(preview)??(result==="attack"?"Игрок бросает атаку и сверяет КД. При попадании открывается урон или правило эффекта.":
      preview.save ? "Цель делает спасбросок по указанному правилу. Игрок применяет исход." :
      result==="roll"?"Игрок применяет итог к указанной цели.":"Игрок отмечает цель и применяет условие из описания.")};
}

it("checks all personal spell payments, timing and resolved dice against each printed progression",()=>{
  const rows=[],failures=[];
  const groups={action:0,bonus:0,reaction:0,passive:0,choice:0};
  const seen=new Set();
  for(const sp of catalog.spellList) {
    const group=castGroup(sp);
    const art=fileForArt("spell:"+sp.id);
    groups[group]++;
    assert.ok(!seen.has(sp.id));seen.add(sp.id);
    assert.ok(art && sp.desc.length && sp.range && sp.dur && sp.comp,sp.id);
    assert.equal(spellEconomy(sp.cast).economy,group==="choice"?"action":group,sp.id);
    if(sp.aoe)assert.ok(areaShape(sp,sp.level),sp.id);
    const row={id:sp.id,name:sp.name,level:sp.level,art,group,cast:sp.cast,range:rangeLabel(sp),
      shape:areaShape(sp,sp.level),target:sp.desc[0].split(/(?<=\.) /)[0],higher:!!sp.higher,steps:[]};
    rows.push(row);
    for(const classId of sp.classes)for(const level of levels(sp,classId)) {
      let context=[sp.id,classId,level].join(" ");
      try {
        const c=hero(sp,classId,level),sheet=derive(c);
        const access=listedSpells(c,sheet).find(l=>l.spell.id===sp.id);
        assert.ok(access,context+" access");
        const entries=spellPayments(c,sheet,access);
        if (sp.level && classId!=="warlock") {
          const max=ordinary.has(classId)?9:5;
          assert.deepEqual(entries.map(p=>p.level),Array.from({length:max-sp.level+1},(_,i)=>sp.level+i),context+" slots");
        } else if(classId==="warlock" && sp.level && sp.level<=5) {
          assert.equal(entries[0]?.level,(level+1)/2,context+" pact");
        } else if(sp.level>5)assert.ok(access.resourceId?.includes("mystic-arcanum"),context);
        if(!entries.length)entries.push({id:"",level:sp.level});
        if(canRitualCast(access))entries.push({id:"",level:sp.level,ritual:true});
        if(group==="choice")entries.push({id:entries[0].id,level:entries[0].level,extendedCast:true});
        for(const payment of entries) {
          context=[sp.id,classId,level,payment.id,payment.ritual?"ritual":""].join(" ");
          const d={spellId:sp.id,classId:access.classId,access:spellListKey(access),source:payment.id,
            slot:payment.level,ritual:payment.ritual,extendedCast:payment.extendedCast,confirmed:true,
            element:sp.id==="chromatic-orb"?"fire":undefined, triggerLevel:sp.id==="counterspell"?3:undefined,target:sp.range==="На себя"?"self":"other"};
          const r=spellForDraft(sp,c,sheet,d);
          assert.ok(r.effects.every(e=>e.count>0&&Number.isFinite(minimum(e.expr))&&Number.isFinite(maximum(e.expr))),context);
          verifyFormula(sp,r,level,d.slot,context);
          verifyPresentation(r,context);
          const detail=runOne(c,sheet,sp,access,d,r,context);
          row.steps.push({...detail,level,classId});
        }
      } catch(e) { failures.push([context,String(e.message).slice(0,140)]); }
    }
  }
  const summary={groups,presentations,checkedFormulas,usableRows:rows.filter(r=>r.steps.length).length,unique:seen.size,areas:catalog.spellList.filter(s=>s.aoe).length,
    sources:catalog.spellList.reduce((n,s)=>n+s.classes.length,0),paths,confirmed:Object.values(paths).reduce((a,b)=>a+b,0),
    rituals:rows.flatMap(r=>r.steps).filter(s=>s.ritual).length,failures};
  if(full) {
    mkdirSync(root,{recursive:true});
    writeFileSync(root+"summary.json",JSON.stringify(summary,null,2));
    writeFileSync(root+"steps.json",JSON.stringify(rows,null,2));
  }
  assert.equal(failures.length,0,JSON.stringify(failures.slice(0,7)));
  assert.ok(rows.every(r=>r.steps.length));
  if(full) {
    assert.deepEqual(groups,{action:362,bonus:38,reaction:6,passive:70,choice:1});
    assert.equal(seen.size,477);
    assert.equal(summary.areas,114);
    for(const mode of ["row","book","card"]) assert.equal(presentations[mode],summary.confirmed);
  }
},120000);
