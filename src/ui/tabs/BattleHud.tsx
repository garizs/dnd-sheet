import { type ReactNode } from "react";
import {
  IconArrowsMaximize, IconArrowsMinimize, IconBackpack, IconBolt, IconBooks, IconDice5,
  IconDots, IconPlug, IconSparkles, IconStack2, IconSwords, IconWand, IconX,
} from "@tabler/icons-react";
import type { Character } from "../../rules/character";
import type { Sheet } from "../../rules/derive";
import { turnOf } from "../../rules/turn";
import { conditionById } from "../../data/catalog";
import { useTable } from "../../table/bridge";
import { Avatar } from "../Avatar";
import "./BattleHud.css";

const headings = {
  attacks: "Оружие и атаки", abilities: "Умения", spells: "Магия", items: "Предметы",
  turn: "Действия в бою", reactions: "Реакции", hp: "Хиты и состояния", more: "За столом",
};

export type Panel = keyof typeof headings;
export type BattleControls = { sheet: () => void; dice: () => void; session: () => void; mode: ReactNode };
type Hero = { c: Character; sheet: Sheet };

function HeroStatus({ c, hp }: { c: Character; hp: number }) {
  const conditions = c.conditions.map(id => conditionById[id]?.name).filter(Boolean);
  if (c.exhaustion) conditions.push(`Истощение ${c.exhaustion}`);
  if (c.concentration) conditions.push("Концентрация");
  if (c.toggles.rage) conditions.push("Ярость");
  if (hp <= 0) {
    const { ok, fail, stable } = c.deathSaves;
    const status = fail === 3 ? "Погиб" : stable || ok === 3 ? "Стабилен" : "Спасбросок";
    return <span className="hud-status" role="status" title={[`Спасброски от смерти · успехи ${ok}, провалы ${fail}`, ...conditions].join(", ")}>{status}</span>;
  }
  return conditions.length ? <span className="hud-status" role="status" title={conditions.join(", ")}>
    {conditions.length === 1 && conditions[0]!.length <= 10 ? conditions[0] : `Эффекты ${conditions.length}`}
  </span> : null;
}

// One always-visible row for each source of expendable power. The complete
// breakdown and all edits still belong to the sheet's resource dialog.
const shortNames: Record<string, string> = {
  "ki": "Ци", "bardic-inspiration": "Вдохновение", "action-surge": "Всплеск",
  "second-wind": "Второе дыхание", "arcane-recovery": "Восстановление", "lay-on-hands": "Наложение рук",
  "channel-divinity": "Канал", "channel-divinity-paladin": "Канал паладина", "sorcery-points": "Чародейство",
  "wild-shape": "Дикий облик", "breath-weapon": "Оружие дыхания", "divine-sense": "Чувство",
};

function Stock({ c, sheet }: Hero) {
  const slots = sheet.slots.flatMap((max, i) => max > 0 ? [{ level: i + 1, now: Math.max(0, max - (c.slotsUsed[i] ?? 0)), max }] : []);
  if (sheet.pact) slots.push({ level: sheet.pact.level, now: Math.max(0, sheet.pact.count - c.pactUsed), max: sheet.pact.count });
  const finite = sheet.resources.filter(r => !r.unlimited);
  const resource = finite.find(r => r.id === "ki") ?? finite[0];
  const left = resource && Math.max(0, resource.max - resource.used);
  const label = resource && (shortNames[resource.id] ?? (resource.name.length <= 11 ? resource.name : "Ресурс"));
  return <>
    {slots.length > 0 && <span className="hud-slot-label">{!sheet.slots.some(Boolean) && sheet.pact ? "Договор" : "Ячейки"}</span>}
    {slots.length > 0 && <span className="hud-magic" aria-label="Ячейки по уровням">
      {slots.slice(0, slots.length > 3 ? 2 : 3).map((s, i) => <span key={i} data-spent={!s.now}
        title={`Ячейки ${s.level} ур. · ${s.now}/${s.max}`}>{s.level}<b>{s.now}</b></span>)}
      {slots.length > 3 && <span>+{slots.length - 2}</span>}
    </span>}
    {resource && <span className="hud-stock" data-spent={!left} title={resource.name} aria-label={resource.name + " · " + left + "/" + resource.max}>
      <span className="hud-stock-title">{resource.name.length <= 26 ? resource.name : label}</span>
      <span className="hud-stock-brief">{label}</span>
      <b>{left}/{resource.max}</b>{finite.length > 1 && <span> · +{finite.length - 1}</span>}
    </span>}
    {!slots.length && !resource && <><IconStack2 size={20} aria-hidden />Ресурсы</>}
  </>;
}

export function BattleHud({ hp, sheet, c, expanded, toggle, open, controls, onResources }: Hero & {
  hp: number; expanded: boolean; toggle: () => void; open: (value: Panel) => void;
  controls?: BattleControls; onResources?: () => void;
}) {
  const status = useTable()?.status;
  const turn = turnOf(c);
  const actionSpent = !!turn.action && !turn.extraActions;
  const economy = [
    ["Действие", actionSpent, "action"],
    ["Бонусное действие", !!turn.bonus, "bonus"],
    ["Реакция", !!turn.reaction, "reaction"],
  ] as const;
  const fullTitle = expanded ? "Выйти из полного экрана" : "Полный экран";
  const hpTitle = `Хиты ${hp} из ${sheet.hpMax.value}, временные ${c.hp.temp}`;
  return <nav className="battle-hud" aria-label="Быстрый доступ в бою">
    <div className="hud-tools">
      {controls && <button data-testid="hud-sheet" title="Открыть лист" aria-label="Открыть лист" onClick={controls.sheet}>
        <IconBooks aria-hidden />
      </button>}
      <button data-testid="combat-fullscreen" title={fullTitle} aria-label={fullTitle} aria-pressed={expanded} onClick={toggle}>
        {expanded ? <IconArrowsMinimize aria-hidden /> : <IconArrowsMaximize aria-hidden />}
      </button>
    </div>
    <div className="hud-dock">
      <button className="combat-health" data-testid="hud-hp" data-temp={!!c.hp.temp} title={hpTitle} onClick={() => open("hp")}>
        <Avatar c={c} size={42} />
        <span>
          <span className="hud-hero-name">{c.name || "Герой"}</span>
          <HeroStatus c={c} hp={hp} />
          <span aria-label={hpTitle}><b>{hp}</b>/{sheet.hpMax.value}{c.hp.temp > 0 && <em> +{c.hp.temp}</em>}</span>
          <span className="hud-health-track"><i style={{ width: Math.max(0, 100 * hp / Math.max(1, sheet.hpMax.value)) + "%" }} /></span>
        </span>
      </button>
      <button className="hud-economy" data-testid="hud-turn" onClick={() => open("turn")} aria-label="Действия в бою">
        <span className="hud-gems">{economy.map(([name, spent, kind]) => {
          const detail = name + (spent ? " · потрачено" : kind !== "reaction" && turn.outsideTurn ? " · в свой ход" : " · доступно");
          const waiting = kind !== "reaction" && turn.outsideTurn;
          return <span key={kind} aria-label={detail} title={detail} data-kind={kind} data-spent={spent}
            data-wait={waiting}>
            <i aria-hidden>{spent ? "×" : waiting ? "–" : "✓"}</i>
            {kind === "bonus" ? "Бонусное" : name}
            {kind === "action" && !!turn.extraActions && " +" + turn.extraActions}
          </span>;
        })}</span>
      </button>
      {onResources && <button className="hud-resources" data-testid="hud-resources" aria-label="Ресурсы" onClick={onResources}>
        <Stock c={c} sheet={sheet} />
      </button>}
      <div className="hud-types">
        <button data-testid="hud-attacks" onClick={() => open("attacks")}><IconSwords aria-hidden />Атаки</button>
        <button data-testid="hud-abilities" onClick={() => open("abilities")}><IconBolt aria-hidden />Умения</button>
        <button data-testid="hud-spells" onClick={() => open("spells")}><IconWand aria-hidden />Магия</button>
        <button data-testid="hud-items" onClick={() => open("items")}><IconBackpack aria-hidden />Вещи</button>
        <button data-testid="hud-reactions" data-spent={!!turn.reaction} onClick={() => open("reactions")}>
          <IconSparkles aria-hidden />Реакции
        </button>
        <button data-testid="hud-more" title="Кубы, лист и стол" data-status={status} onClick={() => open("more")}>
          <IconDots aria-hidden />Ещё
        </button>
      </div>
    </div>
  </nav>;
}

export function PanelHeader({ panel, close }: { panel: Panel; close: () => void }) {
  return <div className="hud-panel-head">
    <strong id="hud-title">{headings[panel]}</strong>
    <button onClick={close} data-testid="hud-close" aria-label="К карте"><IconX size={19} aria-hidden />К карте</button>
  </div>;
}

export function HudMenu({ controls }: { controls: BattleControls }) {
  return <div className="hud-menu">
    <button data-testid="hud-session" onClick={controls.session}><IconPlug aria-hidden />Открыть стол</button>
    <button data-testid="hud-dice" onClick={controls.dice}><IconDice5 aria-hidden />Кубы</button>
    {controls.mode}
    <button onClick={controls.sheet}><IconBooks aria-hidden />Открыть лист</button>
  </div>;
}
