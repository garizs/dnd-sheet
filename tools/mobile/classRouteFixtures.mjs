// Identical personal fixtures for the class routes and the art-consumer audit.
import { leo, bard, warlock, mira } from "./profiles.mjs";
import { hero } from "./multiclassProfiles.mjs";

const single = (name,base,id,oath,asi,items,level=5) => hero("route",name,base,[[id,level,oath,asi]],items);
const equipment = baseId => ({baseId,uid:baseId,magicId:null,custom:null,qty:1,equipped:true,attuned:false});
const druid = {name:"Тай",created:true,raceId:"human",classes:[{classId:"druid",subclassId:"moon",level:5,hpRolls:[]}],
  base:{str:9,dex:13,con:13,int:11,wis:15,cha:9},asi:{"druid:4":{kind:"asi",abilities:{wis:2}}},
  skills:["nature","perception"],inventory:[equipment("quarterstaff"),equipment("leather-armor")],
  spells:["guidance","produce-flame","druidcraft","entangle","cure-wounds","moonbeam","call-lightning"]
    .map(id=>({id,classId:"druid",prepared:true}))};
const rogue = {name:"Мэй",created:true,raceId:"human",classes:[{classId:"rogue",subclassId:"soulknife",level:5,hpRolls:[]}],
  base:{str:9,dex:15,con:13,int:11,wis:13,cha:9},asi:{"rogue:4":{kind:"asi",abilities:{dex:2}}},
  skills:["stealth","acrobatics","sleight-of-hand","perception"],expertise:["stealth","acrobatics"],
  choices:{"rogue-expertise-1":["stealth","acrobatics"]},inventory:[equipment("dagger"),equipment("leather-armor")]};

// The spent amount, maximum and reset below are expectations from the class
// rules. They are independent of the counters rendered by the application.
export const routes = [
  [single("Дан",[15,13,13,8,12,9],"barbarian","berserker","str",["greataxe"]),"rage",3,1,"long"],
  [bard,"bardic-inspiration",4,3,"short"],
  [single("Света",[13,8,13,9,15,13],"cleric","life","wis",["chain-mail","mace"]),"channel-divinity",1,1,"short"],
  [druid,"wild-shape",2,1,"short"],
  [single("Борис",[15,13,13,8,12,9],"fighter","champion","str",["longsword","chain-mail"]),"second-wind",1,1,"short"],
  [leo,"ki",5,2,"short"],
  [single("Ада",[15,9,13,7,11,15],"paladin","devotion","str",["longsword","shield","chain-mail"]),"lay-on-hands",25,7,"long"],
  [single("Ива",[10,15,13,9,13,11],"ranger","hunter","dex",["longbow","+arrow","leather-armor"]),"slot-I",4,1,"long"],
  [rogue,"soulknife-psionic-dice",6,2,"long"],
  [single("Соль",[8,13,13,11,11,15],"sorcerer","draconic","cha",["dagger"]),"sorcery-points",5,2,"long"],
  [warlock,"pact-magic",2,1,"short"],
  [{...mira,inventory:[equipment("quarterstaff")],concentration:null,concentrationSlot:undefined},"slot-II",3,1,"choose"],
  [single("Искра",[8,13,13,15,13,9],"artificer","alchemist","int",["light-hammer","+alchemists-supplies"],7),"flash-of-genius",4,1,"long"],
];
