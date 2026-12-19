import { damageColor } from "./ui/DamageType";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useCurrent, useStore } from "./state/store";
import { derive } from "./rules/derive";
import { AASIMAR } from "./rules/aasimar";
import { catalogFor } from "./data/personal";
import { totalLevel, type Character } from "./rules/character";
import { formatMod, parseDice } from "./rules/dice";
import { Sheet as Modal } from "./ui/common";
import { Appearance, AppearanceButton } from "./ui/Appearance";
import { rollFree } from "./ui/roll";
import { DiceRow, prefersReducedMotion } from "./ui/Dice";
import { Avatar } from "./ui/Avatar";
import { Wizard } from "./ui/Wizard";
import { MainTab } from "./ui/tabs/MainTab";
import { CombatTab } from "./ui/tabs/CombatTab";
import { MagicTab } from "./ui/tabs/MagicTab";
import { ItemsTab } from "./ui/tabs/ItemsTab";
import { FeaturesTab } from "./ui/tabs/FeaturesTab";
import { LoreTab } from "./ui/tabs/LoreTab";
import { NotesTab } from "./ui/tabs/NotesTab";
import { Editor } from "./ui/Editor";
import { LevelUp } from "./ui/LevelUp";
import { IconUser, IconSwords, IconSparkles, IconBackpack, IconMedal, IconBook, IconNotes, type Icon } from "@tabler/icons-react";
import { backupJson } from "./state/saves";
import { exportFile } from "./state/download";
import { useTable } from "./table/bridge";
import { LoadHero, SaveHero } from "./table/PortableHero";
import { TakeToGame } from "./table/GameFiles";

type Tab = "main" | "combat" | "magic" | "items" | "features" | "lore" | "notes";
const TABS: { id: Tab; label: string; ic: Icon }[] = [
  { id: "main", label: "Лист", ic: IconUser },
  { id: "combat", label: "Бой", ic: IconSwords },
  { id: "magic", label: "Магия", ic: IconSparkles },
  { id: "items", label: "Вещи", ic: IconBackpack },
  { id: "features", label: "Умения", ic: IconMedal },
  { id: "lore", label: "Лор", ic: IconBook },
  { id: "notes", label: "Заметки", ic: IconNotes },
];

const connectionTitles = {
  connected: "За столом",
  waiting: "Заявка у мастера",
  offline: "Нет связи со столом",
  paused: "Стол на паузе",
  attention: "Проверьте подключение к столу",
};

export function classLine(c: Character) {
  const catalog = catalogFor(c);
  return c.classes
    .map((e) => {
      const cls = catalog.classes[e.classId];
      const sub = e.subclassId ? catalog.subclasses[e.subclassId] : null;
      return `${cls?.name ?? e.classId} ${e.level}${sub ? ` (${sub.name})` : ""}`;
    })
    .join(" / ");
}

export default function App() {
  const c = useCurrent();
  const [sessionId, setSessionId] = useState<string | null>(null);
  return (
    <Appearance>
      <div className="app">
        <StorageWarning />
        {c ? <CharacterView key={c.id} local={c} openTable={sessionId === c.id} /> : <CharacterList onPick={setSessionId} />}
        <RollToast />
        <NoticeToast />
      </div>
    </Appearance>
  );
}

function exportBackup() {
  const { chars, quarantined } = useStore.getState();
  exportFromList(backupJson(chars, quarantined), `dnd-герои-${new Date().toISOString().slice(0, 10)}.json`);
}

function exportFromList(text: string, filename: string) {
  void exportFile(text, filename).catch((error: Error) => useStore.getState().notify({ text: error.message }));
}

function StorageWarning() {
  const error = useStore((s) => s.storageError);
  const blocked = useStore((s) => s.storageReadBlocked);
  const retry = useStore((s) => s.retrySave);
  if (!error) return null;
  return (
    <div className="bad-box" role="alert" style={{ margin: 8 }}>
      <p>{error}</p>
      <button onClick={exportBackup}>Скачать резервную копию</button>
      {!blocked && <button onClick={retry}>Повторить сохранение</button>}
    </div>
  );
}

/** "Choices reset · Отменить", "New version · Обновить": one line at the top, hides by itself unless sticky */
function NoticeToast() {
  const n = useStore((s) => s.notice);
  const dismiss = useStore((s) => s.dismissNotice);
  useEffect(() => {
    if (!n || n.sticky) return;
    const t = window.setTimeout(() => {
      if (useStore.getState().notice?.id === n.id) dismiss();
    }, 10000);
    return () => window.clearTimeout(t);
  }, [n, dismiss]);
  if (!n) return null;
  return (
    <div className="notice" role="status">
      <div className="notice-box">
        <span className="grow">{n.text}</span>
        {n.action && (
          <button className="small primary" onClick={() => { n.action!.run(); dismiss(); }}>
            {n.action.label}
          </button>
        )}
        <button className="ghost small" aria-label="Скрыть" onClick={dismiss}>✕</button>
      </div>
    </div>
  );
}

function CharacterList({ onPick }: { onPick: (sessionId: string | null) => void }) {
  const table = useTable();
  const chars = useStore((s) => s.chars);
  const create = useStore((s) => s.createCharacter);
  const select = useStore((s) => s.select);
  const quarantined = useStore((s) => s.quarantined);
  const list = Object.values(chars).sort((a, b) => b.updatedAt - a.updatedAt);

  return (
    <>
      <div className="topbar">
        <div className="title"><b>Персонажи</b><span>D&D 5e (2014), SRD 5.1</span></div>
        <AppearanceButton />
      </div>
      <div className="content">
        {table?.GameImport && <table.GameImport />}
        {!table?.GameImport && list.length === 0 && (
          <div className="empty">
            <h2 style={{ marginBottom: 8 }}>Создайте первого персонажа</h2>
            <div>Расы, классы, заклинания и снаряжение уже внутри. Числа считаются сами.</div>
          </div>
        )}
        {list.map((ch) => {
          const pick = (join = false) => {
            onPick(join ? ch.id : null);
            select(ch.id);
          };
          const card = (
            <button key={ch.id} className="card row" style={{ textAlign: "left", gap: 12, minWidth: 0, width: "100%" }} onClick={() => pick()}>
              <Avatar c={ch} size={48} />
              <span className="grow" style={{ minWidth: 0 }}>
                <b>{ch.name || "Без имени"}</b>
                <div className="muted" style={{ fontSize: 13 }}>
                  {ch.created === false && !ch.supplement ? "Создание не закончено — продолжить" : [catalogFor(ch).races[ch.raceId]?.name, classLine(ch), `ур. ${totalLevel(ch)}`].filter(Boolean).join(" · ")}
                </div>
              </span>
            </button>
          );
          if (!table || ch.created === false) return card;
          return (
            <div key={ch.id} className="row">
              {card}
              <button style={{ minHeight: 50, flex: "none" }} aria-label={`За стол · ${ch.name || "Без имени"}`} onClick={() => pick(true)}>За стол</button>
            </div>
          );
        })}
        <button className="primary" onClick={() => create()}>+ Новый персонаж</button>
        <LoadHero />
        <button onClick={exportBackup}>⇩ Резервная копия всех героев</button>
        {quarantined.length > 0 && (
          <div className="bad-box" style={{ overflowWrap: "anywhere" }}>
            <b>Нужна проверка: {quarantined.length}</b>
            <p>Эти записи не открываются, остальные герои доступны. Исходные данные сохранены и включены в резервную копию.</p>
            {quarantined.map((q) => (
              <details key={q.id} style={{ marginTop: 10 }}>
                <summary>{q.name}</summary>
                <p>{q.reason}</p>
                <button onClick={() => exportFromList(typeof q.raw === "string" ? q.raw : JSON.stringify(q.raw, null, 2), `${q.name}-исходник.json`)}>Скачать исходник</button>
              </details>
            ))}
          </div>
        )}
        <div className="faint" style={{ textAlign: "center" }}>
          {table?.GameImport
            ? "Вернитесь к герою по нику из приглашения мастера. Итоги можно забрать в личный лист после игры."
            : "Чтобы взять героя на игру, откройте его меню ⋮ и выберите «Взять на игру». Резервная копия хранит всех героев вместе с заметками."}
        </div>
        <div className="faint" style={{ textAlign: "center", fontSize: 11 }}>
          Включает материалы System Reference Document 5.1 («SRD 5.1») от Wizards of the Coast LLC, доступного по лицензии Creative Commons Attribution 4.0
          (creativecommons.org/licenses/by/4.0). Данные SRD — проект 5e-bits/5e-database (MIT).
          В описаниях доспехов, вместимости контейнеров, отдельных предметов и заклинаний использован{" "}
          <a href="https://github.com/OmnisGM-App/OmnisGM-Rules/tree/269e35d671f9aff0f45aeaab74fbd9fd904bc62d/src/dnd/srd-5.1/ru" target="_blank" rel="noreferrer">
            перевод SRD 5.1 © 2026 Petr Radilov (OmnisGM)
          </a>, CC BY 4.0. Текст сверен с оригиналом и адаптирован.
          <br />{buildLabel()}
        </div>
      </div>
    </>
  );
}

function CharacterView({ local, openTable }: { local: Character; openTable: boolean }) {
  const table = useTable();
  const project = table?.project;
  const c = useMemo(() => project?.(local) ?? local, [project, local]);
  const [tab, setTab] = useState<Tab>("main");
  const [sessionOpen, setSessionOpen] = useState(openTable);
  const [levelUp, setLevelUp] = useState(false);
  const [menu, setMenu] = useState(false);
  const [edit, setEdit] = useState<false | true | "new">(false);
  const [diceOpen, setDiceOpen] = useState(false);
  const select = useStore((s) => s.select);
  const update = useStore((s) => s.update);
  const mode = useStore((s) => s.rollMode);
  const modeLabel = mode === "normal" ? "к20 обычно" : mode === "advantage" ? "▲ Преимущество" : "▼ Помеха";
  const setMode = useStore((s) => s.setRollMode);
  const sheet = useMemo(() => derive(c), [c]);
  const enter = () => {
    setSessionOpen(false);
    if (tab === "combat") window.scrollTo(0, 0);
    else setTab("combat");
  };
  const linked = !!project;
  const fighting = !!table?.fighting;
  const previous = useRef({ linked: false, fighting: false });
  const returnTab = useRef<Tab | undefined>(undefined);
  // Only react to session transitions. A turn update must never take the
  // player away from an intentionally opened sheet or re-open a dismissed form.
  useLayoutEffect(() => {
    const before = previous.current;
    const switching = fighting !== before.fighting;
    function apply() {
      previous.current = { linked, fighting };
      if (before.linked && !linked) setSessionOpen(false);
      if (switching && fighting) {
        if (tab !== "combat") returnTab.current = tab;
        enter();
      } else if (switching) {
        if (tab === "combat" && returnTab.current) setTab(returnTab.current);
        returnTab.current = undefined;
      } else if (linked && !before.linked && sessionOpen) {
        enter();
      }
    }
    // Don't unmount an unfinished spell, item or note editor when the GM
    // changes combat state. Let its owner finish or cancel the dialog first.
    const editing = () => !!document.querySelector('.overlay, dialog[open]:not(.sheet-session-dialog)');
    if (!switching || sessionOpen || !editing()) {
      apply();
      return;
    }
    const observer = new MutationObserver(() => {
      if (editing()) return;
      observer.disconnect();
      apply();
    });
    observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["open"] });
    return () => observer.disconnect();
  }, [linked, fighting, sessionOpen, tab]);

  useEffect(() => { window.scrollTo(0, 0); }, [tab, edit, c.id]);
  if (c.created === false && !edit && !c.supplement)
    return (
      <Wizard
        c={c}
        onDone={() => setTab("main")}
        onExit={() => select(null)}
        onAdvanced={() => { update(c.id, (x) => (x.created = true)); setEdit("new"); }}
      />
    );
  if (edit && !local.supplement) return <Editor c={local} fresh={edit === "new"} onDone={() => setEdit(false)} />;
  const rollMode = (
    <button
      className={`small mode-btn ${mode}`}
      aria-label={modeLabel}
      title="Следующий бросок к20: обычный → с преимуществом → с помехой"
      onClick={() => setMode(mode === "normal" ? "advantage" : mode === "advantage" ? "disadvantage" : "normal")}
    >
      <span className="mode-long">{modeLabel}</span>
      {table && <span className="mode-compact" aria-hidden="true">
        к20{mode === "normal" ? "" : mode === "advantage" ? " ▲" : " ▼"}<br />
        {mode === "normal" ? "обычно" : mode === "advantage" ? "преим." : "помеха"}
      </span>}
    </button>
  );

  return (
    <>
      <div className={table ? "topbar with-table" : "topbar"}>
        <button className="ghost small" onClick={() => select(null)} aria-label="К списку">‹</button>
        {table ? (
          <button className="ghost small open-table" aria-label="Открыть стол" aria-haspopup="dialog"
            data-testid="sheet-open-session" title={table.status ? connectionTitles[table.status] : "Подключиться к столу"}
            data-status={table.status} onClick={() => setSessionOpen(true)}>
            <Avatar c={c} size={24} />
            Стол
            {table.status && <span className="table-status" role="status" aria-label={connectionTitles[table.status]}>
              {table.status === "connected" ? "✓" : table.status === "waiting" ? "…" : table.status === "paused" ? "Ⅱ" : "!"}
            </span>}
          </button>
        ) : <Avatar c={c} size={34} />}
        <div className="title">
          <b>{c.name || "Без имени"}</b>
          <span>{[c.raceId === AASIMAR ? "Аасимар" : catalogFor(c).races[c.raceId]?.name, classLine(c)].filter(Boolean).join(" · ")}</span>
        </div>
        {rollMode}
        <button className="ghost small" onClick={() => setDiceOpen(true)} aria-label="Кубы">🎲</button>
        <button className="ghost small" onClick={() => setMenu(true)} aria-label="Меню">⋮</button>
      </div>
      <div className="content">
        {table?.Invitation && <table.Invitation c={c} sheet={sheet} inCombat={tab === "combat"} enter={enter} />}
        {tab === "main" && <MainTab c={c} sheet={sheet} />}
        {tab === "combat" && <CombatTab c={c} sheet={sheet} controls={{
          sheet: () => setTab(returnTab.current ?? "main"), session: () => setSessionOpen(true),
          dice: () => setDiceOpen(true), mode: rollMode,
        }} />}
        {tab === "magic" && <MagicTab c={c} sheet={sheet} />}
        {tab === "items" && <ItemsTab c={c} sheet={sheet} />}
        {tab === "features" && <FeaturesTab c={c} sheet={sheet} />}
        {tab === "lore" && <LoreTab c={c} />}
        {tab === "notes" && <NotesTab c={local} />}
      </div>
      <nav className="bottomnav">
        <div className="inner">
          {TABS.map((t) => (
            <button key={t.id} className={tab === t.id ? "on" : ""} aria-current={tab === t.id ? "page" : undefined} onClick={() => tab === t.id ? window.scrollTo(0, 0) : setTab(t.id)}>
              <t.ic size={21} stroke={tab === t.id ? 2.3 : 1.75} aria-hidden />
              {t.label}
            </button>
          ))}
        </div>
      </nav>
      {sessionOpen && table?.Session && <table.Session c={c} sheet={sheet} close={() => setSessionOpen(false)} showMap={enter} />}
      {levelUp && !local.supplement && <LevelUp c={local} before={c === local ? sheet : derive(local)} onClose={() => setLevelUp(false)} />}
      <CharacterMenu c={c} open={menu} onLevel={() => { setMenu(false); setLevelUp(true); }} onClose={() => setMenu(false)} onEdit={() => { setMenu(false); setEdit(true); }} />
      <DiceTray open={diceOpen} onClose={() => setDiceOpen(false)} />
    </>
  );
}

function CharacterMenu({ c, open, onClose, onEdit, onLevel }: { onLevel: () => void; c: Character; open: boolean; onClose: () => void; onEdit: () => void }) {
  const table = useTable();
  const remove = useStore((s) => s.remove);
  const duplicate = useStore((s) => s.duplicate);
  const select = useStore((s) => s.select);
  const [confirm, setConfirm] = useState(false);
  return (
    <Modal open={open} onClose={() => { setConfirm(false); onClose(); }} title="Персонаж">
      <div className="list">
        {!table?.GameImport && !table?.project && !c.transferId && <>
          <TakeToGame c={c} />
          <LoadHero targetId={c.id} done={onClose} />
        </>}
        {c.supplement ? (
          <div className="info-box">Изменяйте расу, классы, характеристики и уровень героя в личном листе. Затем снова возьмите его на игру.</div>
        ) : <>
          {totalLevel(c) < 20 && <button className="li tap ghost" onClick={onLevel}>↑ Повысить уровень</button>}
          <button className="li tap ghost" onClick={onEdit}>✎ Редактировать: раса, классы, характеристики, уровень</button>
        </>}
        <SaveHero c={c} />
        <AppearanceButton closeMenu={onClose} />
        <button className="li tap ghost" onClick={exportBackup}>⇩ Резервная копия всех героев</button>
        <button className="li tap ghost" onClick={() => { select(duplicate(c.id)); onClose(); }}>⧉ Создать копию</button>
        {!confirm ? (
          <button className="li tap ghost danger" onClick={() => setConfirm(true)}>✕ Удалить персонажа</button>
        ) : (
          <div className="bad-box row">
            <span className="grow">Удалить «{c.name}» без возможности восстановления?</span>
            <button className="small danger" onClick={() => { remove(c.id); onClose(); }}>Удалить</button>
          </div>
        )}
      </div>
      <div className="faint" style={{ marginTop: 10, textAlign: "center", fontSize: 11 }}>{buildLabel()}</div>
    </Modal>
  );
}

/** "Сборка 923ede6 от 5 дек., 03:04" — which version is on this phone */
export function buildLabel(): string {
  if (__APP_BUILD__ === "dev") return "Локальная сборка (код из рабочей папки)";
  const at = new Date(__APP_BUILT_AT__);
  const when = Number.isNaN(at.getTime()) ? "" : ` от ${at.toLocaleString("ru", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}`;
  return `Сборка ${__APP_BUILD__}${when}`;
}

function DiceTray({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [expr, setExpr] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const history = useStore((s) => s.history);
  const animateDice = useStore((s) => s.animateDice);
  const setAnimateDice = useStore((s) => s.setAnimateDice);
  const roll = (s: string) => {
    try {
      const e = parseDice(s);
      if (!e.dice.length && !e.flat) throw new Error("Введите кубы, например 2к6 + 3");
      if (e.dice.some((t) => t.d < 1 || t.d > 1000)) throw new Error("Такого куба не бывает: грани от 1 до 1000");
      if (e.dice.reduce((n, t) => n + Math.abs(t.n), 0) > 100) throw new Error("Не больше 100 кубов за один бросок");
      rollFree(e);
      setErr(null);
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  return (
    <Modal open={open} onClose={onClose} title="Кубы">
      <div className="grid4" style={{ marginBottom: 10 }}>
        {[4, 6, 8, 10, 12, 20, 100].map((d) => (
          <button key={d} onClick={() => roll(`1d${d}`)}>к{d}</button>
        ))}
        <button onClick={() => roll("4d6")}>4к6</button>
      </div>
      <div className="row">
        <input value={expr} placeholder="2к6 + 3" onChange={(e) => { setExpr(e.target.value); setErr(null); }} onKeyDown={(e) => e.key === "Enter" && roll(expr)} />
        <button className="primary" onClick={() => roll(expr)}>Бросить</button>
      </div>
      {err && <div className="bad-box" style={{ marginTop: 8 }}>{err}</div>}
      <label className="row" style={{ marginTop: 10 }}>
        <input type="checkbox" checked={animateDice} onChange={(e) => setAnimateDice(e.target.checked)} /> Анимация бросков
      </label>
      <h3 style={{ margin: "14px 0 6px" }}>История</h3>
      <div className="list">
        {history.length === 0 && <div className="faint">Пока пусто</div>}
        {history.slice(0, 30).map((r) => (
          <div className="li" key={r.id}>
            <span className="grow">
              {r.label}
              <div className="faint">{r.dice}</div>
            </span>
            <span className="val" style={{ color: r.crit ? "var(--good)" : r.fumble ? "var(--bad)" : undefined }}>{r.total}</span>
          </div>
        ))}
      </div>
    </Modal>
  );
}

function RollToast() {
  const r = useStore((s) => s.lastRoll);
  const clear = useStore((s) => s.clearRoll);
  const animateDice = useStore((s) => s.animateDice);
  const [landedId, setLandedId] = useState<string | null>(null);
  const [picked, setPicked] = useState<{ rid: string | null; ids: string[] }>({ rid: null, ids: [] });
  if (!r) return null;
  const animate = animateDice && !prefersReducedMotion() && Boolean(r.faces?.length);
  const landed = !animate || landedId === r.id;
  const isDamage = /урон|лечение|хиты/i.test(r.label);
  return (
    <div className="roll" onClick={clear}>
      <div className="box" onClick={(e) => e.stopPropagation()} role="status" aria-live="polite">
        <div className="row">
          <div className="grow">
            <b>{r.label}</b>
            <div className="faint">{r.dice}</div>
          </div>
          <div style={r.damageType ? { color: damageColor(r.damageType) } : undefined} className={`total${r.crit ? " crit" : r.fumble ? " fumble" : ""}${landed ? "" : " counting"}`}>{landed ? r.total : "…"}</div>
        </div>
        {r.faces?.length ? (
          <DiceRow key={r.id} faces={r.faces} animate={animate} crit={r.crit && !isDamage} fumble={r.fumble} onLanded={() => setLandedId(r.id)} />
        ) : null}
        {landed && r.crit && (
          <div className="pill good" style={{ marginTop: 4 }}>
            {isDamage ? "Критический урон: кубы удвоены" : r.label.startsWith("Атака") ? "Критическое попадание!" : r.label.startsWith("Спасбросок от смерти") ? "Естественная 20" : "Естественная 20 (у проверок и спасбросков автоуспеха нет)"}
          </div>
        )}
        {landed && r.fumble && <div className="pill bad" style={{ marginTop: 4 }}>Естественная 1</div>}
        <div className="breakdown" style={{ marginTop: 6 }}>
          {r.parts.map((p, i) => (
            <div className="ln" key={i}>
              <span>{p.label}</span>
              <b>{typeof p.value === "number" ? (i === 0 ? p.value : formatMod(p.value)) : p.value}</b>
            </div>
          ))}
        </div>
        {r.note && <div className="faint" style={{ marginTop: 4 }}>{r.note}</div>}
        {r.riders && landed && !r.fumble && (
          <div className="riders">
            <div className="faint">При попадании можно добавить:</div>
            <div className="chips">
              {r.riders.filter((x) => !x.critOnly || r.crit).map((x) => {
                const on = picked.rid === r.id && picked.ids.includes(x.id);
                return (
                  <button
                    key={x.id}
                    type="button"
                    className={`chip rider${on ? " on" : ""}`}
                    disabled={x.disabled}
                    aria-pressed={on}
                    onClick={() => setPicked((p) => {
                      const ids = p.rid === r.id ? p.ids : [];
                      return { rid: r.id, ids: ids.includes(x.id) ? ids.filter((y) => y !== x.id) : [...ids, x.id] };
                    })}
                  >
                    {x.label}{x.sub && <span className="sub"> · {x.sub}</span>}
                  </button>
                );
              })}
            </div>
          </div>
        )}
        <div className="row" style={{ marginTop: 8, justifyContent: "flex-end" }}>
          {r.followUp && landed && (
            <button className="primary small" onClick={() => r.followUp!.run(Boolean(r.crit), picked.rid === r.id ? picked.ids : [])}>
              {r.followUp.label}{r.crit ? " (крит)" : ""}
            </button>
          )}
          <button className="small" onClick={clear}>Закрыть</button>
        </div>
      </div>
    </div>
  );
}
