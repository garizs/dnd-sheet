import assert from "node:assert/strict";
import gear from "../../docs/mobile/registry/gear.json" with { type: "json" };
import { motifs, replacements, unsuitable } from "./featureart-gear.mjs";
import { shapes } from "./featureart-shapes.mjs";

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

// The original 81 refusals in fa3a303 are immutable review evidence. Never use
// a historical file as the expected shipped asset for a key.
export function historicalMatches() {
  const entries = { ...trials };
  for (const item of gear) {
    if (item.groupOnly || replacements[item.id]) continue;
    const reason = unsuitable[item.id] || (motifs[item.id]?.[0] === false && motifs[item.id][1]);
    if (reason) entries["item:" + item.id] = [item.file, reason];
  }
  return Object.fromEntries(Object.keys(entries).sort().map((key, i) => {
    const [file, reason] = entries[key];
    return [key, { file, reason, number: i + 1 }];
  }));
}

export function failedMatches(bindings) {
  return Object.fromEntries(Object.entries(historicalMatches()).filter(([key]) => {
    const current = bindings[key];
    return !current?.file || ["rejected", "pending"].includes(current.status);
  }));
}

// These permissions are independent of mobile-art.json and of the catalog's
// computed sharedWith / reconsidered flags. Additions require explicit review.
const bg3 = {
  "Small_Traveling_Chest_A_Unfaded.webp": ["item:case-crossbow-bolt", "item:diplomats-pack"],
  "Scroll_Dense_Unfaded_Icon.png": ["item:case-map-or-scroll"],
  "Lever_Handle_Faded.png": ["item:piton"],
  "Silver_Ingot_Faded.png": ["item:whetstone"],
  "Book_Parchment_N_Item_Icon.png": ["item:carpet-of-flying-3x5", "item:carpet-of-flying-4x6", "item:carpet-of-flying-5x7", "item:carpet-of-flying-6x9"],
  "Book_Note_J_Item_Icon.png": ["item:deck-of-illusions"],
  "Book_Note_I_Item_Icon.png": ["item:deck-of-many-things"],
  "Common_Chest_B_Unfaded.webp": ["item:folding-boat"],
  "GTY_Barrel_A_Faded.webp": ["item:apparatus-of-the-crab"],
  "Restrained_Condition_Icon.webp": ["condition:restrained", "feature:feat:grappler#1", "item:dimensional-shackles"],
  "Aspect_of_the_Stallion_Condition_Icon.webp": ["item:figurine-of-wondrous-power-obsidian-steed"],
  "Hound_of_Ill_Omen_Icon.webp": ["feature:shadow-magic-hound-of-ill-omen", "item:figurine-of-wondrous-power-onyx-dog"],
  "Owl's_Wisdom_Condition_Icon.webp": ["item:figurine-of-wondrous-power-serpentine-owl"],
  "Wild_Shape_Dire_Raven_Icon.webp": ["beast:raven", "item:figurine-of-wondrous-power-silver-raven"],
  "Ball_Faded.png": ["item:iron-bands-of-binding"],
  "Black_Hole_Condition_Icon.webp": ["item:portable-hole"],
  "Arcane_Gate_Icon.webp": ["badge:horizon-walker", "feature:fathomless-fathomless-plunge", "feature:horizon-walker-magic", "feature:scribes-manifest-mind#1", "item:well-of-many-worlds", "resource:fathomless-fathomless-plunge", "spell:arcane-gate"],
  "Gust_of_Wind_Icon.webp": ["feature:discipline-rush-of-the-gale-spirits", "feature:storm-sorcery-storm-guide#1", "feature:trait:unending-breath", "item:wind-fan", "race:air-genasi", "resource:control-air-and-water:gust-of-wind", "spell:gust-of-wind"],
  "Portrait_Valeria.png": ["beast:elephant", "item:elephant"],
  "Wild_Shape_Deep_Rothé_Icon.webp": ["beast:giant-goat"],
  "Portrait_Chult_Alioramus.png": ["beast:giant-lizard"],
  "Portrait_Ancient_Giant_Eagle.png": ["beast:giant-vulture"],
  "Portrait_Chult_Alioramus_4.png": ["beast:lizard"],
  "Charge_Deep_Rothé_Icon.webp": ["beast:rhinoceros", "feature:cavalier-born-to-the-saddle", "feature:totem-warrior-totemic-attunement-elk"],
};
const reconsidered = ["beast:giant-goat", "item:case-map-or-scroll", "item:figurine-of-wondrous-power-onyx-dog", "item:wind-fan"];
const duplicateSources = [
  ["Bear_Companion_Icon.webp", "Summon_Companion_Bear_Icon.webp"],
  ["Heart_of_the_Storm_Icon.webp", "Heart_of_the_Storm_Lightning_Icon.webp"],
];
export function verifyDuplicates(groups) {
  const normal = list => list.map(group => [...group].sort().join("|")).sort();
  assert.deepEqual(normal(groups), normal(duplicateSources), "Unreviewed identical files or pixels");
}

export function verifyFills({ bindings, index }, manifest, lock) {
  const previous = historicalMatches();
  const keys = Object.keys(previous);
  assert.equal(keys.filter(key => key.startsWith("item:")).length, 60);
  assert.equal(keys.filter(key => key.startsWith("beast:")).length, 21);
  assert.deepEqual(Object.keys(manifest).sort(), keys);
  assert.deepEqual(Object.keys(bindings).filter(k => bindings[k].origin === "mobile-art.json").sort(), keys);
  assert.deepEqual(failedMatches(bindings), {});
  const groupOnly = gear.filter(item => item.groupOnly).map(item => "item:" + item.id);
  const headings = ["item:carpet-of-flying", "item:figurine-of-wondrous-power"];
  assert.equal(groupOnly.length, 21);
  assert(headings.every(key => groupOnly.includes(key)));
  assert.deepEqual(Object.keys(index).filter(k => !index[k]).sort(), headings);
  const recorded = {};
  const reconsiderations = [];
  for (const key of keys) {
    const { file, kind, source, reason } = manifest[key];
    const b = bindings[key];
    const entry = gear.find(item => "item:" + item.id === key);
    const before = previous[key];
    const pending = Object.hasOwn(trials, key);
    assert.equal(b.previousStatus, pending ? "pending" : "rejected", key);
    assert.equal(b.previous, pending ? null : before.file, key);
    assert.equal(b.previousReason, pending ? (entry?.rationale ?? shapes[key][1]) : before.reason, key);
    assert.equal(index[key], file, key);
    assert.equal(b.file, file, key);
    assert.equal(b.source, source, key);
    assert.equal(b.motif, reason, key);
    assert.equal(b.status, kind, key);
    assert.equal(typeof reason, "string", key);
    assert(reason.trim() && reason !== before.reason && reason !== b.previousReason, key);
    assert.match(lock[file], /^[0-9a-f]{64}$/, key);
    assert.match(file, /^[^/\\?#]+\.(png|webp)$/i, key);
    const expectedBg3 = Object.keys(bg3).find(name => bg3[name].includes(key));
    assert.equal(kind, expectedBg3 ? "analogue" : key === "item:cart" ? "external" : "generated", key);
    if (expectedBg3) assert.equal(file, expectedBg3, key);
    if (kind === "external") {
      const { url, license, attribution } = manifest[key];
      assert.equal(url, "https://remos.itch.io/medieval-cart-isometric-top-down", key);
      assert.equal(license, "CC BY 4.0", key);
      assert.equal(manifest[key].licenseUrl, "https://creativecommons.org/licenses/by/4.0/", key);
      assert.equal(manifest[key].author, "Remos", key);
      assert.equal(manifest[key].originalSha256, "e32064a8de26470e213b6948b5dd9c68593ae7e90888fc13d2ac744c6a9ac6f8", key);
      assert.equal(attribution, "Bleed's Game Art - patreon.com/bleed", key);
      assert.equal(file, "sheet-item-cart.webp", key);
      assert.deepEqual([b.url, b.license, b.attribution], [url, license, attribution]);
    }
    if (kind === "generated" || kind === "external") {
      assert.equal(file, "sheet-" + key.replace(":", "-") + ".webp", key);
      assert.equal(source, "src/assets/mobile-art/" + file, key);
    } else {
      assert(["analogue", "original"].includes(kind), key);
      const base = "https://bg3.wiki/wiki/File:";
      assert(source.startsWith(base), key);
      assert.equal(decodeURIComponent(source.slice(base.length)), file, key);
    }
    const approvedAgain = before.file === file;
    assert.equal(!!b.reconsidered, approvedAgain, key);
    if (approvedAgain) reconsiderations.push(key);
    const same = keys.filter(k => k !== key && index[k] === file);
    assert.deepEqual([...b.sharedWith].sort(), same, key);
    const all = Object.keys(index).filter(k => k !== key && index[k] === file).sort();
    const allowed = (bg3[file] ?? []).filter(k => k !== key).sort();
    assert.deepEqual(all, allowed, "Unreviewed repeated asset for " + key);
    recorded[key] = { ...b, hash: lock[file], alsoUsedBy: all };
  }
  assert.deepEqual(reconsiderations, reconsidered);
  return recorded;
}
