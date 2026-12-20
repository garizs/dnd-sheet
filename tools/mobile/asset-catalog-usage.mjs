// Bind the catalog to code reached from the personal sheet. A path is an
// implementation site, never evidence of a screenshot or a click.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseSync, Visitor } from "rolldown/utils";
import { reachableSources } from "./asset-audit.mjs";

const complete = /^(?:feature|resource|condition|damage|die|spell|race|background|item|beast|beastact|badge):[\w:#/-]*[\w-]$/;
const role = {
  ui:"Использование в интерфейсе", rules:"Выбор изображения в правилах", data:"Источник ключа",
};

export function consumerMap({ index }, api) {
  const paths = reachableSources().filter(path => /\.[jt]sx?$/.test(path));
  const source = new Map();
  const direct = new Map();
  const bad = [];
  const resolve = key => index[key] ? key :
    /^feature:[\w:-]+#0$/.test(key) ? key.slice(0,-2) :
    key.startsWith("resource:signature-spell:") ? "spell:" + key.split(":").at(-1) : key;
  for (const path of paths) {
    // This file contains a separate screen below the personal entry point.
    // None of that screen's references count towards the personal sheet.
    const raw = readFileSync(path, "utf8");
    const code = path === "src/ui/tabs/CombatTab.tsx" ? raw.split("function TableCombat(")[0] : raw;
    const lines = code.split(/\r?\n/);
    source.set(path, lines);
    const parsed = parseSync(path, code);
    assert.equal(parsed.errors.length, 0, path);
    const record = (value, start) => {
      if (typeof value !== "string" || !complete.test(value)) return;
      if (value === "die:D" && path === "src/data/art.ts") return; // dieArt assembles size plus material.
      const line = code.slice(0,start).split("\n").length;
      const key = resolve(value);
      const label = role[path.split("/")[1]] ?? role.ui;
      const point = { path, line, label, literal:value };
      if (!index[key] || api.fileForArt(value) !== index[key]) { bad.push(point); return; }
      if (!direct.has(key)) direct.set(key, []);
      direct.get(key).push(point);
    };
    new Visitor({
      Literal(node) { record(node.value, node.start); },
      TemplateLiteral(node) {
        if (!node.expressions.length) record(node.quasis[0].value.cooked, node.start);
      },
    }).visit(parsed.program);
  }
  assert.deepEqual(bad, [], "Unregistered literal in mobile source");

  // Resolve by source text on every run: changed or deleted consumers cannot be
  // hidden by old line numbers in an exported report.
  const at = (path, pattern, label, ...sizes) => {
    const lines = source.get(path);
    assert(lines, "Unreachable mobile module " + path);
    const line = lines.findIndex(text => pattern.test(text)) + 1;
    assert(line, "Unresolved consumer " + path + " " + pattern);
    return { path, line, label, ...(sizes.length ? {sizes} : {}) };
  };
  const ui = (path, ...rest) => at("src/ui/" + path + ".tsx", ...rest);
  const rules = (path, ...rest) => at("src/rules/" + path + ".ts", ...rest);
  const route = {
    class:ui("Wizard", /art=\{"badge:"\s*\+\s*k.id/, "Создание · выбор класса", 42),
    subclass:ui("Wizard", /art=\{"badge:"\s*\+\s*s.id/, "Создание · выбор подкласса", 42),
    badge:ui("Avatar", /<Art art=\{"badge:"/, "Эмблема персонажа без портрета"),
    race:ui("Wizard", /art=\{"race:"\s*\+\s*r.id/, "Создание · выбор расы", 42),
    sub:ui("Wizard", /art=\{"race:"\s*\+\s*\(sid/, "Создание · выбор разновидности", 42),
    editorRace:ui("Editor", /<Art art=\{"race:"/, "Редактор · раса и разновидность", 36),
    background:ui("Wizard", /art=\{"background:"/, "Создание · предыстория", 42),
    editorBackground:ui("Editor", /<Art art=\{"background:"/, "Редактор · предыстория"),
    spell:ui("tabs/SpellRows", /art=\{"spell:"\s*\+\s*s.id/, "Магия · список и книга", 42),
    spellCard:ui("tabs/SpellCard", /<MechanicCard kind="spell"/, "Магия · карточка заклинания"),
    shape:ui("profiles/ShapePicker", /art=\{"beast:"\s*\+\s*b.id/, "Дикий облик · выбор", 42),
    shapeInfo:ui("profiles/ShapePicker", /<Art art=\{"beast:"/, "Дикий облик · подтверждение", 88),
    beastAct:ui("profiles/druid", /art=\{attackArt\(a\)\}/, "Дикий облик · атака", 34),
    beastDamage:ui("profiles/druid", /art:\s*attackArt\(a\), crit/, "Дикий облик · урон"),
    catalog:ui("tabs/ItemCatalog", /art=\{itemArt\(sample\)/, "Вещи · каталог", 42),
    group:ui("tabs/ItemCatalog", /!m\.variants\.length/, "Фильтр каталога исключает заголовки семейств"),
    item:ui("tabs/ItemsTab", /art=\{itemArt\(it\)\} size=\{featured/, "Вещи · рюкзак", 40,44),
    itemCard:ui("tabs/ItemInfo", /art=\{itemArt\(item\)\} title=\{name\}/, "Вещи · карточка предмета"),
    baseItem:at("src/data/art.ts", /Object\.hasOwn\(bases, magicId\)/, "Выбор рисунка конкретной основы"),
    weapon:ui("tabs/Weapons", /art=\{weaponArt\(c, a\)\}/, "Бой · атака оружием", 42),
    feature:rules("abilityList", /art: "feature:" \+ key/, "Правило без отдельной карточки действия"),
    act:rules("abilityList", /return "feature:" \+ card\.id/, "Выбор варианта по исходному индексу"),
    context:rules("abilityList", /return "feature:" \+ card\.key \+ "\/"/, "Вариант выбранной черты"),
    breath:rules("abilityList", /return "feature:trait:breath-weapon\//, "Оружие дыхания · стихия и форма"),
    sneak:rules("abilityList", /return ranged \? "feature:sneak-attack\//, "Скрытая атака · ближний или дальний удар"),
    option:ui("FeatureChoices", /art=\{"feature:" \+ opt\.id/, "Персонаж · вариант умения", 42),
    feats:ui("tabs/FeaturesTab", /art=\{"feature:feat:"\+o.id/, "Персонаж · выбор черты", 42),
    traits:ui("tabs/FeaturesTab", /art=\{"feature:trait:"\+o.id/, "Персонаж · расовый вариант", 42),
    featureRow:ui("tabs/FeaturesTab", /<AbilityRow .*view="reference" offer=\{abilityOffer\(r,/, "Умения · строка приёма", 42),
    info:ui("AbilityInfo", /art=\{art \?\? row.art\}/, "Умения · правило приёма"),
    variant:ui("AbilityInfo", /art=\{actArt\(variant/, "Умения · связанные варианты", 42),
    growth:ui("LevelUpSummary", /const art = "feature:" \+ f.id/, "Развитие · полученное умение"),
    fold:rules("levelUp", /improvement-.*ability-score-improvement/, "Развитие · служебная запись сворачивается"),
    combined:rules("abilityList", /combine = key === "deflect-missiles"/, "Группа приёмов с общим заголовком"),
    ability:ui("CombatActions", /<AbilityRow .*view="combat"/, "Бой · действие", 42),
    damage:ui("library/EffectsPreview", /<DamageType type=/, "Эффект · тип урона", 16,18),
    damageType:ui("library/DamageType", /<Art art=\{"damage:"/, "Подпись типа урона", 17),
    die:ui("library/EffectsPreview", /dice = art.map/, "Эффект · состав костей", 17,30),
    d20:ui("library/Dice", /<Art art="die:D20"/, "Проверка и модификатор", 20),
    dieFact:ui("library/Dice", /const art = dieArt\(die\)/, "Свойства · размер кости", 18),
    condition:ui("Effects", /art=\{linked\.length/, "Бой · список состояний", 42),
    conditionInfo:ui("Effects", /art=\{"condition:"\s*\+\s*reading/, "Бой · описание состояния"),
    concentration:ui("library/Mechanics", /<Art art="condition:concentration"/, "Магия · концентрация", 16),
    status:ui("library/StatusGroup", /<Art art=\{art\} size=\{26\}/, "Бой · активное состояние", 26),
    resource:ui("Cost", /return variableResourceArt/, "Цена · поиск владельца запаса"),
    variable:rules("resourcesHistory", /export function variableResourceArt/, "Зависимый от выбора запас"),
    spent:ui("Cost", /<ResourceMarker key=\{i\}/, "Остаток и потраченные деления", 18),
    resourceInfo:ui("Resources", /<MechanicCard kind="resource" mode="edit"/, "Подробности запаса"),
    history:ui("Resources", /<ResourceMarker id=\{change.id\}/, "История расходов", 17),
    slot:ui("Cost", /\(!bank \|\| pact\) && <Art/, "Магия · стоимость ячейки", 18,21),
    sheet:ui("Sheet", /<Art art=\{art\}/, "Заголовок карточки", 64,72),
  };
  const point = (key, meta, acts) => {
    const [type, id] = key.split(/:(.*)/s);
    const use = [];
    const add = (...ids) => use.push(...ids.map(id => route[id]));
    let state = "used";
    switch (type) {
      case "race": add(meta.subrace ? "sub" : "race", "editorRace", "sheet"); break;
      case "background": add("background","editorBackground","sheet"); break;
      case "badge": add(meta.subclass ? "subclass" : "class", "badge","sheet"); break;
      case "spell": add("spell","spellCard","sheet"); break;
      case "beast": add("shape","shapeInfo"); break;
      case "beastact": add("beastAct","beastDamage"); break;
      case "item":
        if (meta.groupOnly) {
          state = "heading";
          add("group");
          break;
        }
        add("catalog","item","itemCard","sheet");
        if (meta.basis) add("baseItem");
        if (meta.weapon) add("weapon");
        break;
      case "condition":
        if (id === "concentration") add("concentration");
        else add("condition","conditionInfo","status","sheet");
        break;
      case "die":
        if (id === "D20") add("d20");
        else {
          add("die");
          if (id.endsWith("_Physical")) add("dieFact");
        }
        break;
      case "damage": add("damage","damageType"); break;
      case "resource":
        if (id === "breath-weapon") {
          state = "indirect";
          add("variable");
        } else if (["spell-slot","pact-magic"].includes(id)) add("slot");
        else {
          add("resource","resourceInfo","history","sheet");
          if (id !== "ki") add("spent");
          if (id.includes("/") || id.startsWith("act:mystic-arcanum-")) add("variable");
        }
        break;
      case "feature": {
        if (id === "unarmed-strike") { add("weapon"); break; }
        if (meta.role === "fold" && !/^metamagic-[23]$/.test(id)) {
          state = "heading";
          add("fold");
          break;
        }
        if (meta.context === "unicorn") {
          assert.equal(meta.owner, "shepherd-spirit-totem");
          use.push(ui("profiles/circles", /art=\{totemArt\(t\)\}/, "Тотем духов · выбор единорога", 36),
            ui("profiles/circles", /totemArt\("Единорог"\)/, "Тотем духов · лечение"),
            ui("profiles/circles", /totemArt\(d\.totem\.type\)/, "Тотем духов · перемещение"));
          break;
        }
        if (meta.context) {
          add(id.startsWith("sneak-attack/") ? "sneak" : id.startsWith("trait:") ? "breath" : "context");
        } else if (meta.variant === undefined && index[key + "#0"]) {
          // A multi-action owner and its actual choices are different keys.
          // Do not report the parent's file as if its first child used it.
          state = "indirect";
          if (meta.classId) add("growth");
          else add(id.startsWith("feat:") ? "feats" : "traits");
          if (["open-hand-technique","deflect-missiles"].includes(id)) add("combined");
        } else if (acts.has(key)) {
          add("act");
          if (["open-hand-technique","deflect-missiles"].includes(meta.owner)) add("variant");
        } else if (meta.classId) {
          add("feature","growth");
          if (meta.role === "option") add("option");
        } else add("feature");
        if (state === "used") add("featureRow","info","sheet");
        if (meta.economy === "action" || meta.economy === "bonus" || meta.economy === "reaction") add("ability");
        break;
      }
      default: throw Error("Unregistered catalog family " + key);
    }
    const literals = direct.get(key) ?? [];
    if (state === "indirect" && literals.length) state = "used";
    assert(use.length && use.every(Boolean), "Missing route " + key);
    return { state, locations:[...literals, ...use] };
  };
  return { point, direct, paths, source };
}
