// Profiles for repeatable screenshot and state comparisons. PHB human +1 to all six.
function item(baseId, qty=1, extra={}) {
  return {uid:baseId, baseId, magicId:null, custom:null, qty, equipped:false, attuned:false, ...extra};
}
const common = { created: true, raceId: "human", money:{cp:0,sp:0,ep:0,gp:48,pp:0} };
const career = (classId, subclassId, level=5) => ({classId,subclassId,level,hpRolls:[]});
const slots = (...spent) => [...spent, ...Array(9-spent.length).fill(0)];
export const leo = {
  ...common, id:"test-leo", name:"Лев",
  base:{str:11, dex:13, con:13, int:9, wis:15, cha:9},
  asi:{"monk:4":{kind:"asi",abilities:{dex:2}}},choices:{"monk-starting-tools#0":["flute"]},languages:["dwarvish","giant","elvish"],
  classes:[career("monk","open-hand")], skills:["acrobatics","insight"],
  hp:{current:27,temp:0,maxOverride:null}, used:{ki:2},
  inventory:[
    item("dagger",1,{uid:"psy",equipped:true,notes:"Психический кинжал. Обещал вернуть кузнецу.",stats:{name:"Психический кинжал",magical:true,extraDamage:[{dice:"3d6",type:"psychic"}]}}),
    item(null,1,{uid:"cloak",magicId:"cloak-of-protection",equipped:true,attuned:true}),
    item("quarterstaff"),item("dart",8),item("rope-hempen-50-feet"),item("candle",5),item("dagger"),
  ],
  notes:"В город вернуться через северные ворота. Узнать, кто выковал кинжал."
};
const prepared=["mage-hand","ray-of-frost","fire-bolt","light","magic-missile","mage-armor","shield","detect-magic","web","misty-step","invisibility","fireball","fly"];
export const mira = {
  ...common, id:"test-mira", name:"Мира",
  base:{str:7,dex:15,con:11,int:17,wis:11,cha:9},
  classes:[career("wizard","evocation")], hp:{current:21,temp:0,maxOverride:null},
  spells:[...prepared,"sleep","alarm","find-familiar","identify","darkness"].map(id=>({id,classId:"wizard",prepared:prepared.includes(id)})),
  concentration:"web",concentrationSlot:2,slotsUsed:slots(1,1,1),
};
export const thea = {
  ...common, id:"test-thea",name:"Тея",
  base:{str:9,dex:13,con:13,int:9,wis:11,cha:17},
  classes:[career("bard","lore"),career("warlock","fiend",3)],
  hp:{current:59,temp:0,maxOverride:null},
  inventory:[item("rapier",1,{equipped:true}),item("leather-armor",1,{equipped:true})],
  spells:[...["healing-word","vicious-mockery","dissonant-whispers","shatter"].map(id=>({id,classId:"bard",prepared:true})),
    ...["eldritch-blast","hellish-rebuke","hex"].map(id=>({id,classId:"warlock",prepared:true}))],
  used:{"bardic-inspiration":3}
};
export const bard = {...thea,id:"test-bard",name:"Лира",classes:thea.classes.slice(0,1),spells:thea.spells.filter(s=>s.classId==="bard"),hp:{...thea.hp,current:38}};
export const warlock = {...thea,id:"test-warlock", name:"Рей",classes:thea.classes.slice(1),spells:thea.spells.filter(s=>s.classId==="warlock"),hp:{...thea.hp,current:24},used:{}};
