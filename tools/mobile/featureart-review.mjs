// Negative controls for the art review only. A silhouette shown here is never
// a fallback. The sheet receives its mappings exclusively from catalog-art.mjs.
const horse = "Aspect_of_the_Beast_Stallion_Icon.webp";
const tusks = "Tusk_Attack_Icon.webp";
const cart = "Gandrel_Cart_ill.png";
const wheel = "Background_Sailor_Icon.png";
const blanket = "Clutter_Bedroll_Faded.webp";
const pack = "Camp_Supply_Sack_Icon.png";
const tiger = "Aspect_of_the_Beast_Tiger_Icon.webp";
const insects = "Insect_Plague_Icon.webp";
const rothe = "Wild_Shape_Deep_Rothé_Icon.webp";
const sheep = "Portrait_Sheep.png";
const dinosaur = "Wild_Shape_Dilophosaurus_Icon.webp";
const eagle = "Aspect_of_the_Beast_Eagle_Icon.webp";
const crocodile = "Aspect_of_the_Beast_Crocodile_Icon.webp";
const fish = "FOOD_Fish_B_Faded.png";
const camel = [horse, "Виден вздыбленный конь. Нет длинной шеи и горба верблюда."];
const elephant = [tusks, "Есть два клыка, но нет хобота, ушей и силуэта слона."];
const mule = [horse, "У коня короткие уши. Нет признаков мула или вьючной поклажи."];
const carpet = [blanket, "Тугой спальный свёрток с ремнями. Нельзя различить раскрытый ковёр и бахрому."];
const vulture = [eagle, "Видны расправленные крылья орла. Нет характерной голой шеи стервятника."];
const seahorse = [fish, "Обычная рыба с раздвоенным хвостом. Нет изогнутой шеи и свёрнутого хвоста конька."];
const trials = {
  "item:abacus": ["Lanceboard_Faded.png", "На доске видны клетки. Нет спиц и отдельных костяшек для счёта."],
  "item:case-crossbow-bolt": ["MISC_Arcane_Harpoon_Arrow_Faded.png", "Виден снаряд с остриём. Закрытого футляра нет."],
  "item:case-map-or-scroll": ["Scroll_Dense_Unfaded_Icon.png", "Виден свёрнутый пергамент. Не различить закрытый тубус с крышкой."],
  "item:ladder-10-foot": ["Instrument_PanFlute_Icon.png", "У трубок разная длина и одна перевязь. Нет двух стоек и ряда перекладин."],
  "item:camel": camel,
  "item:donkey": [horse, "Конь без поклажи. Нет длинных ослиных ушей и сбруи."],
  "item:mule": mule,
  "item:elephant": elephant,
  "item:bit-and-bridle": ["Dog_Collar_A_Faded.png", "Один замкнутый ремень ошейника. Нет удил и поводьев."],
  "item:carriage": [cart, "В сцене с повозкой не видно закрытой пассажирской кабины с окном."],
  "item:cart": [cart, "Общий вид сцены. В миниатюре не различить открытый кузов, колёса и оглобли."],
  "item:chariot": [cart, "Нет читаемого переднего щита и открытой площадки колесницы."],
  "item:saddle-exotic": [pack, "Виден мешок со свёртком. Нет сиденья с нестандартной упряжью."],
  "item:saddle-military": [pack, "Ремни удерживают свёрток. Нет высокой луки и опоры для всадника."],
  "item:saddle-pack": [pack, "Видна поклажа без седла и крепления по бокам."],
  "item:saddle-riding": [pack, "Рюкзак со свёртком. Сиденье и стремена отсутствуют."],
  "item:sled": ["Swires_sledboard_Unfaded.png", "На рисунке многогранная доска без полозьев."],
  "item:wagon": [cart, "В сцене с повозкой не различить высокий грузовой фургон в рабочем размере."],
  "item:galley": [wheel, "Штурвал без корпуса и ряда вёсел галеры."],
  "item:keelboat": [wheel, "Штурвал без низкого корпуса и киля."],
  "item:longship": [wheel, "Нет вытянутого корпуса ладьи и поднятого носа."],
  "item:rowboat": [wheel, "Нет небольшого корпуса шлюпки и пары вёсел."],
  "item:warship": [wheel, "Штурвал без высоких бортов боевого судна и парусов."],
  "item:carpet-of-flying-3x5": carpet,
  "item:carpet-of-flying-4x6": carpet,
  "item:carpet-of-flying-5x7": carpet,
  "item:carpet-of-flying-6x9": carpet,
  "item:deck-of-illusions": ["Book_Note_U_Item_Icon.png", "Одиночная карта с орнаментом, нет призрачной фигуры. Совпала бы с обычными игральными картами."],
  "item:deck-of-many-things": ["Book_Pile_B_Item_Icon.png", "Стопка книг с корешками. На картах должны читаться разные рисунки."],
  "item:figurine-of-wondrous-power-bronze-griffon": [eagle, "Силуэт орла без львиного туловища и признаков бронзовой статуэтки."],
  "item:figurine-of-wondrous-power-ebony-fly": [insects, "Крылатый рой. Нет одной статуэтки мухи из чёрного дерева."],
  "item:figurine-of-wondrous-power-golden-lions": [tiger, "Один полосатый тигр. Обе золотые фигурки львов отсутствуют."],
  "item:figurine-of-wondrous-power-ivory-goats": [sheep, "Портрет овцы. Нет рогатых костяных фигурок козлов."],
  "item:figurine-of-wondrous-power-marble-elephant": [tusks, "Пасть с клыками без хобота, силуэта слона и мраморного основания."],
  "item:folding-boat": ["Small_Traveling_Chest_A_Unfaded.webp", "По правилам в сложенном состоянии это ящик. По критерию рисунка одного сундука недостаточно, корпус лодки не читается."],
  "item:horseshoes-of-a-zephyr": [horse, "Виден конь. Нет подков с признаком движения над поверхностью."],
  "item:horseshoes-of-speed": [horse, "Виден бегущий конь без подков. Повторился бы образ скакуна."],
  "beast:camel": camel,
  "beast:elephant": elephant,
  "beast:flying-snake": ["Portrait_Snake.png", "Портрет обычной змеи без крыльев. Уже обозначает наземную змею."],
  "beast:giant-centipede": ["Giant_Insect_Spider_Icon.webp", "Два паука без вытянутого сегментированного тела многоножки."],
  "beast:giant-fire-beetle": [insects, "Крылатый рой без надкрылий и светящихся желёз жука."],
  "beast:giant-goat": [rothe, "Горбатый бык с широкой мордой. Не видно бороды и загнутых назад козлиных рогов."],
  "beast:giant-lizard": [dinosaur, "Двуногий динозавр с гребнями. Нет четырёхногой ящерицы."],
  "beast:giant-sea-horse": seahorse,
  "beast:giant-vulture": vulture,
  "beast:goat": [sheep, "У овцы шерстяное руно. Не видно козлиных рогов и бороды."],
  "beast:killer-whale": ["Bulette_Bite_Icon.webp", "Треугольные зубы используются для акулы. Нет белых пятен и высокого спинного плавника косатки."],
  "beast:lion": [tiger, "Различимы полосы тигра. Нет гривы и характерного силуэта льва."],
  "beast:lizard": [crocodile, "Длинная пасть и спинные щитки уже обозначают крокодила."],
  "beast:mammoth": [tusks, "Два коротких клыка. Нет закрученных бивней, хобота и шерсти мамонта."],
  "beast:mule": mule,
  "beast:plesiosaurus": [dinosaur, "Динозавр на двух лапах без ласт и длинной шеи плезиозавра."],
  "beast:rhinoceros": [rothe, "У быка рога по обеим сторонам лба. Нет крупного рога на носу."],
  "beast:sea-horse": seahorse,
  "beast:stirge": [insects, "Нет длинного хоботка, крыльев летучей мыши и цепких ног кровососа."],
  "beast:triceratops": [dinosaur, "Двуногий динозавр с гребнями. Нет трёх рогов и костного воротника."],
  "beast:vulture": vulture,
};

export function failedMatches(bindings, gear) {
  const entries = { ...trials };
  for (const item of gear) {
    if (item.groupOnly) continue;
    const key = "item:" + item.id;
    const b = bindings[key];
    if (b.status === "rejected") entries[key] = [b.file, b.review];
  }
  return Object.fromEntries(Object.entries(entries).map(([key, [file, reason]]) => [key, { file, reason }]));
}
