// Emit a compact playable subset of the existing local SRD monster table. Use
// numeric data only. Formation labels, controls and prompts belong to the sheet.
import { readFile, writeFile } from "node:fs/promises";
const names = {
  "air-elemental":"Воздушный элементаль",ape:"Человекообразная обезьяна","axe-beak":"Топороклюв",
  baboon:"Павиан",badger:"Барсук",bat:"Летучая мышь","black-bear":"Чёрный медведь",
  "blood-hawk":"Кровавый ястреб",boar:"Кабан","brown-bear":"Бурый медведь",camel:"Верблюд",cat:"Кошка",
  "constrictor-snake":"Удав",crab:"Краб",crocodile:"Крокодил",deer:"Олень","dire-wolf":"Лютый волк",
  "draft-horse":"Тягловая лошадь",eagle:"Орёл","earth-elemental":"Земляной элементаль",
  elephant:"Слон",elk:"Лось","fire-elemental":"Огненный элементаль","flying-snake":"Летающая змея",
  frog:"Лягушка","giant-badger":"Гигантский барсук","giant-bat":"Гигантская летучая мышь",
  "giant-boar":"Гигантский кабан","giant-centipede":"Гигантская многоножка","giant-constrictor-snake":"Гигантский удав",
  "giant-crab":"Гигантский краб","giant-crocodile":"Гигантский крокодил","giant-eagle":"Гигантский орёл",
  "giant-elk":"Гигантский лось","giant-fire-beetle":"Гигантский огненный жук","giant-frog":"Гигантская лягушка",
  "giant-goat":"Гигантский козёл","giant-hyena":"Гигантская гиена","giant-lizard":"Гигантская ящерица",
  "giant-octopus":"Гигантский осьминог","giant-owl":"Гигантская сова","giant-poisonous-snake":"Гигантская ядовитая змея",
  "giant-rat":"Гигантская крыса","giant-rat-diseased":"Заражённая гигантская крыса",
  "giant-scorpion":"Гигантский скорпион","giant-sea-horse":"Гигантский морской конёк","giant-shark":"Гигантская акула",
  "giant-spider":"Гигантский паук","giant-toad":"Гигантская жаба","giant-vulture":"Гигантский гриф",
  "giant-wasp":"Гигантская оса","giant-weasel":"Гигантская ласка","giant-wolf-spider":"Гигантский паук-волк",
  goat:"Козёл",hawk:"Ястреб","hunter-shark":"Акула-охотница",hyena:"Гиена",jackal:"Шакал",
  "killer-whale":"Косатка",lion:"Лев",lizard:"Ящерица",mammoth:"Мамонт",mastiff:"Мастиф",mule:"Мул",
  octopus:"Осьминог",owl:"Сова",panther:"Пантера",plesiosaurus:"Плезиозавр","poisonous-snake":"Ядовитая змея",
  "polar-bear":"Белый медведь",pony:"Пони",quipper:"Квиппер",rat:"Крыса",raven:"Ворон","reef-shark":"Рифовая акула",
  rhinoceros:"Носорог","riding-horse":"Верховая лошадь","saber-toothed-tiger":"Саблезубый тигр",
  scorpion:"Скорпион","sea-horse":"Морской конёк",spider:"Паук",stirge:"Кровопийца",tiger:"Тигр",
  triceratops:"Трицератопс",vulture:"Гриф",warhorse:"Боевой конь","water-elemental":"Водный элементаль",
  weasel:"Ласка",wolf:"Волк",
};
const labels = {
  Multiattack:"Мультиатака", Slam:"Удар", Whirlwind:"Вихрь", Fist:"Кулак", Rock:"Камень", Beak:"Клюв",
  Bite:"Укус", Claws:"Когти", Tusk:"Клык", Constrict:"Сдавливание", Claw:"Клешня", Hooves:"Копыта",
  Talons:"Когти", Gore:"Бодание", Stomp:"Топот", Ram:"Таран", Touch:"Касание", Tail:"Хвост",
  Swallow:"Проглотить", Tentacles:"Щупальца", "Ink Cloud":"Чернильное облако", Sting:"Жало",
  Web:"Паутина", "Blood Drain":"Высасывание крови", Whelm:"Захлестнуть",
};
const data=JSON.parse(await readFile("sources/srd/en/5e-SRD-Monsters.json","utf8"));
const forms=data.filter(m=>m.type==="beast"&&m.challenge_rating<=6||m.type==="elemental"&&m.index.endsWith("-elemental"));
const attacks = m => (m.actions??[]).map(a=>{
  const dc=a.desc.match(/DC (\d+) (Strength|Dexterity|Constitution|Wisdom|Charisma|Intelligence)/i);
  if(!labels[a.name])throw Error(a.name);
  const multi=a.name==="Multiattack" ? (a.actions??[]).map(x=>({name:labels[x.action_name],n:x.count})) : undefined;
  return {id:a.name.toLowerCase().replaceAll(" ","-"),name:labels[a.name],bonus:a.attack_bonus,
    reach:+(a.desc.match(/(?:reach|range) (\d+)/i)?.[1]??5),ranged:/Ranged Weapon Attack/i.test(a.desc)||undefined,
    damage:(a.damage??[]).map(d=>({dice:d.damage_dice,type:d.damage_type.index})),
    dc:dc?{value:+dc[1],ability:dc[2].slice(0,3).toLowerCase(), prone:/prone/i.test(a.desc)||undefined}:undefined,
    multi};
});
const rows=forms.map(m=>{
  if(!names[m.index])throw Error(m.index);
  return {id:m.index,name:names[m.index],elemental:m.type==="elemental"||undefined,
    cr:m.challenge_rating,ac:m.armor_class[0].value,hp:m.hit_points,hd:m.hit_dice,
    scores:{str:m.strength,dex:m.dexterity,con:m.constitution},
    speeds:Object.fromEntries(Object.entries(m.speed).filter(([k])=>k!=="hover").map(([k,v])=>[k,parseInt(v)])),
    profs:Object.fromEntries(m.proficiencies.map(p=>[p.proficiency.index.replace(/^skill-|^saving-throw-/,""),p.value])),
    pack:m.special_abilities?.some(x=>x.name==="Pack Tactics")||undefined,
    resists:m.damage_resistances.filter(s=>!s.includes(" ")),immune:m.damage_immunities.filter(s=>!s.includes(" ")),
    vulnerable:m.damage_vulnerabilities, senses:Object.fromEntries(Object.entries(m.senses??{}).filter(([k])=>k!=="passive_perception").map(([k,v])=>[k,parseInt(v)])),
    attacks:attacks(m)};
});
await writeFile("src/data/beasts.json","[\n"+rows.map(row=>JSON.stringify(row)).join(",\n")+"\n]\n");
console.log("Форм",rows.length);
