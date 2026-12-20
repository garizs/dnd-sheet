// Human review of every kind=motif candidate from docs/mobile/registry/gear.json
// at 42 px. Keep failed assignments traceable, never substitute the category.
// Numbered evidence in test-results/mobile/featureart/motif.png and checks.json.
export const motifs = {
  whip: [false, "Шипастый круг без рукояти и ремня."],
  net: [true, "Переплетённые нити образуют сетку."],
  "chain-10-feet": [false, "Показаны руки в кандалах, длина цепи не читается."],
  lock: [true, "Замок с дужкой и скважиной. Магических свойств предмет не получает."],
  manacles: [true, "Парные манжеты на запястьях."],
  quiver: [false, "Две стрелы без колчана."],
  "ram-portable": [false, "Удар рогами без переносного тарана."],
  "sealing-wax": [true, "Различимы неровный край воска и рельефный оттиск."],
  "signal-whistle": [false, "Свист губами без мундштука."],
  "tent-two-person": [false, "Луна вместо палатки."],
  "horse-draft": [true, "Общий силуэт лошади. Назначение указано в названии."],
  "horse-riding": [true, "Общий силуэт лошади. Назначение указано в названии."],
  mastiff: [true, "Профиль собаки с приподнятым хвостом."],
  pony: [true, "Общий силуэт лошади. Вид указан в названии."],
  warhorse: [true, "Общий силуэт лошади. Назначение указано в названии."],
  "stabling-1-day": [true, "Голова животного обозначает услугу ухода за день."],
  "sailing-ship": [false, "Видно только штурвал, нет паруса и корпуса."],
  "apparatus-of-the-crab": [false, "Клешни без механического корпуса."],
  "dimensional-shackles": [false, "Выглядят как обычные кандалы, не различить два предмета."],
  "efficient-quiver": [false, "Две стрелы без секций колчана."],
  "figurine-of-wondrous-power-obsidian-steed": [false, "Повтор обычного коня без признаков обсидиана и статуэтки."],
  "figurine-of-wondrous-power-onyx-dog": [false, "Силуэт собаки без признаков ониксовой статуэтки."],
  "figurine-of-wondrous-power-serpentine-owl": [false, "Голова совы без признаков статуэтки из змеевика."],
  "figurine-of-wondrous-power-silver-raven": [false, "Летящая птица без признаков серебряной статуэтки."],
  "iron-bands-of-binding": [false, "Переплетённые руки без различимых металлических лент."],
  "portable-hole": [false, "Вихрь без развёрнутого полотна."],
  "well-of-many-worlds": [false, "Дверной проём без признаков колодца на полотне."],
  "wind-fan": [false, "Порыв ветра без веера."],
};

// The candidate fails the required physical trait at actual row size.
export const unsuitable = {
  "chalk-1-piece": "Рассыпчатая соль вместо цельного куска мела.",
  piton: "Различима швейная игла с ушком, отсутствует клин шлямбура.",
  "spike-iron": "Связка калтропов вместо отдельных прямых штырей.",
  spyglass: "Изображена только линза, отсутствует корпус подзорной трубы.",
  saddlebags: "Одинарный мешок без второй сумки и седельного крепления.",
  whetstone: "Округлый голыш не похож на точильный брусок.",
};

// Additional BG3 analogues. The original choice remains in the audit trail.
const feather = ["Planetar_Feather_Icon.png", "Само перо с золотистым опахалом. Исходный жетон в строке выглядит как монета."];
export const replacements = {
  whip: ["Broken_Cane_Faded.png", "Аналог из BG3. Толстая обмотанная рукоять и длинный конец образуют хорошо различимую дугу. У исходного Thorn Whip виден лишь колючий круг. В листе это обычный кнут."],
  "goggles-of-night": ["Sticker_Cosmetic_Glasses_A.webp", "Два тёмных круглых окуляра в общей оправе. Исходная одиночная линза выглядит как тёмный кубок."],
  "playing-card-set": ["Book_Note_U_Item_Icon.png", "Одна карта с орнаментом по краям и повторяющимися знаками. Комплект указан в названии."],
  "hunting-trap": ["Dungeon_Delver_Resist_Traps_Icon.webp", "Две зубчатые дуги раскрытого капкана. Исходный рисунок изображает растяжку."],
  "feather-token": feather,
  "feather-token-anchor": feather,
  "feather-token-bird": feather,
  "feather-token-fan": feather,
  "feather-token-swan-boat": feather,
  "feather-token-tree": feather,
  "feather-token-whip": feather,
  "ioun-stone-of-reserve": ["Item_CRA_ShellKid_Stone_Faded.png", "Фиолетовая длинная призма вместо округлого камня."],
  "ioun-stone-of-protection": ["Crystal_A_Unfaded_Icon.png", "Гранёный розовый кристалл вместо зелёной гальки."],
  "ioun-stone-of-regeneration": ["Crystal_Fluorite_Shard_Unfaded_Icon.png", "Перламутровый кристалл с двумя заострёнными концами вместо круглой жемчужины."],
  "immovable-rod": ["Icy_Helve_Icon.png", "Прямой стержень с уплощённым торцом вместо полой трубки. Кнопка при 42 px не различима, указан способ фиксации."],
  "pipes-of-the-sewers": ["Instrument_Flute_Icon.png", "Цилиндрическая свирель с рядом игровых отверстий без раструба шалмея. Призыв крыс указан отдельно."],
  "ioun-stone-of-awareness": ["GEM_Black_Diamond_Faded.png", "Тёмный ромбоид с синими гранями вместо округлого сапфира."],
  "ioun-stone-of-strength": ["GEM_Diamond_Faded.png", "Светло-голубая ромбическая огранка вместо вытянутого осколка."],
  "ioun-stone-of-sustenance": ["Crystal_Fluorite_Shard_Faded.png", "Полупрозрачное веретено с двумя острыми концами вместо алмаза."],
  "sphere-of-annihilation": ["Transmuter's_Stone_Item_Lightning_Icon.webp", "Круглое чёрное ядро с голубым ореолом вместо огранённого алмаза. В правилах нет урона электричеством."],
};
