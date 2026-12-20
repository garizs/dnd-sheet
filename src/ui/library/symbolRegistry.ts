/** Artwork that depends on a game value (a die face, a pool, an area) keeps its
 * own renderer. Only fixed decorative marks belong to SystemSymbol. */
const tabler = <K extends string>(component: K, name: string, states: readonly string[] = ["контур"]) =>
  ({ source: "@tabler/icons-react", component, name, states } as const);
const navigation = ["обычная вкладка", "текущая вкладка"] as const;
const lucide = <K extends string>(component: K, name: string) =>
  ({ source: "lucide-react", component, name, states: ["контур"] } as const);
const glyph = (symbol: string, name: string) =>
  ({ source: "Unicode", symbol, name, states: ["текст"] } as const);

export const systemSymbols = {
  "system:alert-triangle": tabler("IconAlertTriangle", "Предупреждение"),
  "system:arrow-right": tabler("IconArrowRight", "Выбрать"),
  "system:arrow-up-right": tabler("IconArrowUpRight", "Перейти к оружию"),
  "system:arrows-horizontal": tabler("IconArrowsHorizontal", "Дистанция"),
  "system:backpack": tabler("IconBackpack", "Снаряжение", navigation),
  "system:book": tabler("IconBook", "Лор и текст книги", [...navigation, "правила"]),
  "system:check": tabler("IconCheck", "Выбрано", ["выбор", "подготовка", "восстановление"]),
  "system:chevron-down": tabler("IconChevronDown", "Развернуть"),
  "system:chevron-right": tabler("IconChevronRight", "Подробнее"),
  "system:chevron-up": tabler("IconChevronUp", "Свернуть"),
  "system:clock": tabler("IconClock", "Время"),
  "system:cloud-check": tabler("IconCloudCheck", "Доступно без сети"),
  "system:cloud-download": tabler("IconCloudDownload", "Сохранение для игры без сети"),
  "system:coffee": tabler("IconCoffee", "Короткий отдых"),
  "system:device-desktop": tabler("IconDeviceDesktop", "Системная тема"),
  "system:dice-5": tabler("IconDice5", "Бросить кость"),
  "system:dots-vertical": tabler("IconDotsVertical", "Меню персонажа"),
  "system:file-check": tabler("IconFileCheck", "Проверить файл героя"),
  "system:file-download": tabler("IconDownload", "Скачать файл героя"),
  "system:focus-2": tabler("IconFocus2", "Цель"),
  "system:hand-stop": tabler("IconHandStop", "Касание или хват"),
  "system:heart": tabler("IconHeart", "Хиты"),
  "system:history": tabler("IconHistory", "История запаса"),
  "system:hourglass": tabler("IconHourglass", "Продолжительность"),
  "system:info-circle": tabler("IconInfoCircle", "Справка"),
  "system:medal": tabler("IconMedal", "Умения", navigation),
  "system:moon": tabler("IconMoon", "Отдых или тёмная тема"),
  "system:notes": tabler("IconNotes", "Заметки", navigation),
  "system:palette": tabler("IconPalette", "Оформление"),
  "system:plus": tabler("IconPlus", "Добавить"),
  "system:scale": tabler("IconScale", "Вес"),
  "system:search": tabler("IconSearch", "Поиск"),
  "system:shield": tabler("IconShield", "Защита"),
  "system:shield-check": tabler("IconShieldCheck", "Владение или броня"),
  "system:sparkles": tabler("IconSparkles", "Магия", navigation),
  "system:sun": tabler("IconSun", "Светлая тема"),
  "system:sword": tabler("IconSword", "Оружие"),
  "system:swords": tabler("IconSwords", "Бой", navigation),
  "system:user": tabler("IconUser", "Персонаж", [...navigation, "цель — сам заклинатель"]),
  "system:user-circle": tabler("IconUserCircle", "Портрет без класса и фото"),
  "system:wind": tabler("IconWind", "Скорость"),
  "system:x": tabler("IconX", "Закрыть или убрать"),
  "system:lucide-languages": lucide("Languages", "Языки"),
  "system:lucide-scale": lucide("Scale", "Мировоззрение"),
  "system:lucide-scroll-text": lucide("ScrollText", "Предыстория"),
  "system:lucide-search": lucide("Search", "Поиск заметок"),
  "system:lucide-shield": lucide("Shield", "Владение доспехами"),
  "system:lucide-swords": lucide("Swords", "Владение оружием"),
  "system:lucide-wrench": lucide("Wrench", "Владение инструментами"),
  "system:lucide-x": lucide("X", "Закрыть поиск"),
} as const;

export const systemGlyphs = {
  "system:close": glyph("✕", "Удалить или закрыть"),
  "system:download": glyph("⇩", "Резервная копия"),
  "system:menu-text": glyph("⋮", "Меню в инструкции"),
  "system:advantage": glyph("▲", "Преимущество"),
  "system:disadvantage": glyph("▼", "Помеха"),
  "system:level-up": glyph("↑", "Повысить уровень"),
  "system:edit": glyph("✎", "Редактировать"),
  "system:duplicate": glyph("⧉", "Создать копию"),
  "system:swap": glyph("⇄", "Поменять местами"),
  "system:fixed": glyph("✓", "Задано происхождением"),
  "system:more": glyph("›", "Перейти дальше"),
  "system:next-turn": glyph("»", "Смена хода"),
  "system:fold": glyph("⌄", "Раскрыть список"),
  "system:remove": glyph("×", "Убрать"),
  "system:increase": glyph("+", "Увеличить"),
  "system:decrease": glyph("−", "Уменьшить"),
  "system:unlimited": glyph("∞", "Без ограничения"),
} as const;

export type SystemGlyphId = keyof typeof systemGlyphs;
export type SystemSymbolId = keyof typeof systemSymbols | SystemGlyphId;

/** For option text, accessible names and prose which cannot contain a component. */
export function symbolText(id: SystemGlyphId) {
  return systemGlyphs[id].symbol;
}

/** No second rendering path. These records point to the components that draw
 * the current character's data, to their live DOM and to the PWA's own files.
 * Kept separate from the lookup used at runtime for dead-code elimination. */
type Drawing = {
  name: string;
  source: string;
  component: string;
  selector: string;
  states: readonly string[];
  css?: string;
};

const face = (sides: number) => ({
  name: "Выпавшая грань к" + sides, source: "src/ui/Dice.tsx", component: "RolledDie",
  selector: '[data-mechanic="rolled-die"][data-sides="' + sides + '"]',
  states: ["бросок", "результат", "отброшена", ...(sides === 20 ? ["критическое попадание", "промах"] : [])],
  css: "src/styles.css",
});
const area = (type: string, name: string) => ({
  name, source: "src/ui/library/Geometry.tsx", component: "Measure",
  selector: '[data-mechanic="geometry"][data-shape="' + type + '"] svg',
  states: ["с точкой отсчёта", "без точки отсчёта"], css: "src/ui/library/Geometry.module.css",
});
const economy = (id: string, name: string, spendable = false) => ({
  name, source: "src/ui/library/Economy.tsx", component: spendable ? "EconomyMark" : "EcoBadge",
  selector: '[data-economy="' + id + '"]', states: spendable ? ["доступно", "потрачено"] : ["обычный", "малый"],
});
const pool = (name: string, component: string, selector: string, states: string[]) => ({
  name, source: "src/ui/Cost.tsx", component, selector, states, css: "src/ui/Cost.css",
});

export const systemDrawings = /* @__PURE__ */ (() => ({
  "system:rolled-2": face(2),
  "system:rolled-4": face(4),
  "system:rolled-6": face(6),
  "system:rolled-8": face(8),
  "system:rolled-10": face(10),
  "system:rolled-12": face(12),
  "system:rolled-20": face(20),
  "system:rolled-100": face(100),
  "system:area-sphere": area("sphere", "Сфера"),
  "system:area-cube": area("cube", "Куб"),
  "system:area-cone": area("cone", "Конус"),
  "system:area-cylinder": area("cylinder", "Цилиндр"),
  "system:area-ring": area("ring", "Кольцо"),
  "system:area-line": area("line", "Линия"),
  "system:area-wall": area("wall", "Стена"),
  "system:area-square": area("square", "Квадрат"),
  "system:area-circle": area("circle", "Круг"),
  "system:economy-action": economy("action", "Действие", true),
  "system:economy-bonus": economy("bonus", "Бонусное действие", true),
  "system:economy-reaction": economy("reaction", "Реакция", true),
  "system:economy-free": economy("free", "Свободное действие"),
  "system:economy-none": economy("none", "Без действия"),
  "system:economy-passive": economy("passive", "Пассивный эффект"),
  "system:ki-drop": pool("Единица ци", "ResourceMarker", ".res-marker svg", ["доступна", "потрачена"]),
  "system:slot-square": pool("Ячейка", "SlotSquare", ".slot-square", ["обычная", "Договор", "доступна", "потрачена", "выбрана"]),
  "system:resource-bands": pool("Деления запаса", "ResourceBands", ".res-bands", ["доступно", "потрачено", "все деления"]),
  "system:resource-gauge": pool("Шкала запаса", "ResourceGauge", ".res-continuous", ["пусто", "частично", "полностью"]),
  "system:proficiency": {
    name: "Степень владения", source: "src/ui/library/StatScore.tsx", component: "ProficiencyMark",
    selector: ".main-dot[data-prof]", states: ["нет", "половина", "владение", "компетентность"], css: "src/ui/library/StatScore.css",
  },
  "system:recovery-meter": {
    name: "Бюджет восстановления", source: "src/ui/RestChoices.tsx", component: "ChooseSlots",
    selector: ".rest-meter", states: ["свободно", "занято"], css: "src/ui/Rest.css",
  },
  "system:health": {
    name: "Оставшиеся хиты", source: "src/ui/Vitals.tsx", component: "Vitals",
    selector: ".vital-bar", states: ["ноль", "часть", "максимум"], css: "src/ui/Vitals.css",
  },
  "system:death-save": {
    name: "Спасброски от смерти", source: "src/ui/Vitals.tsx", component: "DeathPanel",
    selector: ".vital-marks button", states: ["успех", "провал", "не отмечен"], css: "src/ui/Vitals.css",
  },
  "system:portrait": {
    name: "Портрет персонажа", source: "src/ui/Avatar.tsx", component: "Avatar",
    selector: "img.avatar", states: ["фото игрока", "эмблема подкласса или класса", "system:user-circle"],
  },
  "system:art-space": {
    name: "Место иллюстрации", source: "src/ui/Art.tsx", component: "Art", selector: ".game-art[data-art-error]",
    states: ["нет соответствия", "ошибка загрузки"], css: "src/ui/Art.css",
  },
  "system:sheet-divider": {
    name: "Ромб под иллюстрацией", source: "src/ui/Sheet.tsx", component: "LayerDialog",
    selector: ".sheet-title.with-art", states: ["заголовок с иллюстрацией"], css: "src/ui/Sheet.css",
  },
  "system:swatch": {
    name: "Образец цвета", source: "src/ui/Appearance.tsx", component: "Appearance",
    selector: ".appearance-colors button", states: ["обычный", "выбран"],
  },
  "system:pending": {
    name: "Ожидание", source: "src/ui/library/Button.tsx", component: "ButtonControl",
    selector: "button[data-pending]", states: ["вращение", "без движения"], css: "src/ui/library/Button.css",
  },
  "system:disclosure": {
    name: "Раскрытие раздела", source: "src/ui/library/Disclosure.tsx", component: "DisclosureSummary",
    selector: 'details[data-indicator="chevron"] > summary', states: ["закрыто", "открыто"], css: "src/ui/library/Disclosure.css",
  },
  "system:hold": {
    name: "Удержание", source: "src/ui/press.ts", component: "usePress",
    selector: "[data-holding]", states: ["заполнение", "без движения"], css: "src/mobile.css",
  },
} as const satisfies Record<`system:${string}`, Drawing>))();

export const systemFiles = {
  "system:pwa-icon": {name:"Значок страницы", source:"public/icon.svg", consumers:["index.html", "vite.config.ts"]},
  "system:pwa-192": {name:"Значок приложения 192", source:"public/icon-192.png", consumers:["index.html", "vite.config.ts"]},
  "system:pwa-512": {name:"Значок приложения 512 с поддержкой маски", source:"public/icon-512.png", consumers:["vite.config.ts"]},
} as const;
