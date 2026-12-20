import { RollDialog } from "./ui/RollDialog";
import { OfflineStatus, Credits } from "./ui/OfflineStatus";
import { RollResourceControls } from "./ui/Resources";
import { IconChevronDown, IconDice5, IconDotsVertical } from "@tabler/icons-react";
import { Art } from "./ui/Art";
import { DamageBreakdown } from "./ui/DamageType";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useCurrent, useStore } from "./state/store";
import { derive } from "./rules/derive";

import { catalogFor } from "./data/personal";
import { totalLevel, type Character } from "./rules/character";
import { parseDice } from "./rules/dice";
import { Sheet as Modal } from "./ui/common";
import { Appearance, AppearanceButton } from "./ui/Appearance";
import { rollFree } from "./ui/roll";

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
        <RollDialog />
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
  const bar = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = bar.current;
    if (!node) return;
    // Reserve the actual height, including when the prompt wraps or type is enlarged.
    const fit = () => document.documentElement.style.setProperty("--notice-offset", node.offsetHeight + "px");
    fit();
    const resize = typeof ResizeObserver === "function" ? new ResizeObserver(fit) : undefined;
    resize?.observe(node);
    return () => { resize?.disconnect(); document.documentElement.style.removeProperty("--notice-offset"); };
  }, [n]);
  useEffect(() => {
    if (!n || n.sticky) return;
    const t = window.setTimeout(() => {
      if (useStore.getState().notice?.id === n.id) dismiss();
    }, 10000);
    return () => window.clearTimeout(t);
  }, [n, dismiss]);
  if (!n) return null;
  return (
    <div className="notice" role="status" ref={bar}>
      <div className="notice-box">
        <span className="grow">{n.text}</span>
        {n.action && (
          <button className="small primary" onClick={() => {
            if (useStore.getState().notice?.id !== n.id) return;
            dismiss();
            n.action!.run();
          }}>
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
        <OfflineStatus />
        <div className="faint sheet-credits">
          Включает материалы System Reference Document 5.1 («SRD 5.1») от Wizards of the Coast LLC, доступного по лицензии Creative Commons Attribution 4.0
          (creativecommons.org/licenses/by/4.0). Данные SRD — проект 5e-bits/5e-database (MIT).
          В описаниях доспехов, вместимости контейнеров, отдельных предметов и заклинаний использован{" "}
          <a href="https://github.com/OmnisGM-App/OmnisGM-Rules/tree/269e35d671f9aff0f45aeaab74fbd9fd904bc62d/src/dnd/srd-5.1/ru" target="_blank" rel="noreferrer">
            перевод SRD 5.1 © 2026 Petr Radilov (OmnisGM)
          </a>, CC BY 4.0. Текст сверен с оригиналом и адаптирован.
          <br />{buildLabel()}
        </div>
        <Credits />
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
  const [modeOpen, showMode] = useState(false);
  const physical = useStore(s => s.physicalDice);
  const mode = useStore((s) => s.rollMode);
  const modeLabel = mode === "normal" ? "к20 обычно" : mode === "advantage" ? "▲ Преимущество" : "▼ Помеха";
  const setMode = useStore((s) => s.setRollMode);
  const sheet = useMemo(() => derive(c), [c]);
  const hasMagic = sheet.casting.length > 0 || sheet.racialSpells.length > 0;
  const tabs = hasMagic ? TABS : TABS.filter(t => t.id !== "magic");
  const combatTarget = useRef<string | undefined>(undefined);
  useLayoutEffect(() => {
    if (!hasMagic && tab === "magic") setTab("main");
    const active = document.querySelector<HTMLElement>('.bottomnav [aria-current="page"]');
    if (active && active.parentElement) {
      const nav = active.parentElement;
      const offset = active.offsetLeft - nav.scrollLeft;
      if (offset < 0 || offset + active.offsetWidth > nav.clientWidth) nav.scrollLeft += offset - (nav.clientWidth - active.offsetWidth) / 2;
    }
  }, [hasMagic, tab]);
  useEffect(() => {
    if (tab !== "combat" || !combatTarget.current) return;
    const id=combatTarget.current;
    combatTarget.current=undefined;
    requestAnimationFrame(()=>{
      const el = document.querySelector<HTMLElement>('[data-act="' + CSS.escape(id) + '"]');
      if (!el) return;
      for (let parent=el.parentElement;parent;parent=parent.parentElement) {
        if (parent instanceof HTMLDetailsElement) parent.open=true;
      }
      el.scrollIntoView({block:"center"});
      (el.querySelector<HTMLElement>("button") ?? el).focus({preventScroll:true});
    });
  }, [tab]);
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
        onAdvanced={() => setEdit("new")}
      />
    );
  if (edit && !local.supplement) return <Editor c={local} fresh={edit === "new"} onDone={() => setEdit(false)} />;
  const rollMode = (
    <button
      className={`small mode-btn ${mode}`}
      aria-label={physical && !linked ? "к20 вручную · " + modeLabel : modeLabel}
      aria-haspopup="dialog" onClick={() => showMode(true)}
    >
      {physical && !linked ? "к20 вручную" : modeLabel}
    </button>
  );

  return (
    <>
      <div className="topbar player-bar">
        <button className="ghost player-badge" onClick={() => select(null)} aria-label="К списку">
          <Avatar c={c} size={44} />
        </button>
        <button className="ghost title" title={classLine(c)} onClick={() => select(null)} aria-label={"Сменить героя · " + c.name}
          aria-description={classLine(c)} data-multiclass={c.classes.length > 1 || undefined}>
          <b><em>{c.name || "Без имени"}</em><IconChevronDown size={14} aria-hidden /></b>
          <span>{c.classes.map(e => (catalogFor(c).classes[e.classId]?.name ?? e.classId) + " " + e.level).join(" / ")}</span>
        </button>
        {rollMode}
        <button className="ghost player-tool" onClick={() => setDiceOpen(true)} aria-label="Кубы"><IconDice5 size={23} aria-hidden/></button>
        <button className="ghost player-tool" onClick={() => setMenu(true)} aria-label="Меню"><IconDotsVertical size={21} aria-hidden/></button>
      </div>
      <div className="content">
        {table?.Invitation && <table.Invitation c={c} sheet={sheet} inCombat={tab === "combat"} enter={enter} />}
        {tab === "main" && <MainTab c={c} sheet={sheet} onEdit={()=>setEdit(true)} onFeatures={()=>setTab("features")} onMagic={()=>setTab("magic")} />}
        {tab === "combat" && <CombatTab c={c} sheet={sheet} onItems={()=>setTab("items")} controls={{
          sheet: () => setTab(returnTab.current ?? "main"), session: () => setSessionOpen(true),
          dice: () => setDiceOpen(true), mode: rollMode,
        }} />}
        {tab === "magic" && <MagicTab c={c} sheet={sheet} />}
        {tab === "items" && <ItemsTab c={c} sheet={sheet} />}
        {tab === "features" && <FeaturesTab c={c} sheet={sheet} onCombat={id=>{combatTarget.current=id;setTab("combat");}} />}
        {tab === "lore" && <LoreTab c={c} />}
        {tab === "notes" && <NotesTab c={local} />}
      </div>
      <nav className="bottomnav">
        <div className="inner">
          {tabs.map((t) => (
            <button key={t.id} className={tab === t.id ? "on" : ""} aria-current={tab === t.id ? "page" : undefined} onClick={() => tab === t.id ? window.scrollTo(0, 0) : setTab(t.id)}>
              <t.ic size={21} stroke={tab === t.id ? 2.3 : 1.75} aria-hidden />
              {t.label}
            </button>
          ))}
        </div>
      </nav>
      {sessionOpen && table?.Session && <table.Session c={c} sheet={sheet} close={() => setSessionOpen(false)} showMap={enter} />}
      {levelUp && !local.supplement && <LevelUp c={local} onEdit={()=>setEdit(true)} onFeatures={()=>setTab("features")} before={c === local ? sheet : derive(local)} onClose={() => setLevelUp(false)} />}
      <Modal open={modeOpen} title="Следующий к20" onClose={()=>showMode(false)}
        footer={<button className="primary" onClick={()=>showMode(false)}>Готово</button>}>
        <div className="mode-selection">
          {(["normal","advantage","disadvantage"] as const).map((key,i)=>
            <button key={key} type="button" aria-pressed={mode===key} onClick={()=>{setMode(key);showMode(false)}}>
              {["Обычно","С преимуществом","С помехой"][i]}
            </button>)}
        </div>
        {!linked && <label className="row dice-setting"><input type="checkbox" checked={physical}
          onChange={e=>useStore.setState({physicalDice:e.target.checked})}/>Физические кости</label>}
        <div className="faint">Преимущество или помеха действуют до следующего броска к20.</div>
        <RollResourceControls c={c}/>
      </Modal>
      <CharacterMenu c={c} open={menu} combat={tab==="combat"} onTable={()=>{setMenu(false);setSessionOpen(true)}} onLevel={() => { setMenu(false); setLevelUp(true); }} onClose={() => setMenu(false)} onEdit={() => { setMenu(false); setEdit(true); }} />
      <DiceTray open={diceOpen} onClose={() => setDiceOpen(false)} />
    </>
  );
}

function CharacterMenu({ c, open, combat, onTable, onClose, onEdit, onLevel }: { combat:boolean; onTable:()=>void; onLevel: () => void; c: Character; open: boolean; onClose: () => void; onEdit: () => void }) {
  const table = useTable();
  const remove = useStore((s) => s.remove);
  const duplicate = useStore((s) => s.duplicate);
  const select = useStore((s) => s.select);
  const [confirm, setConfirm] = useState(false);
  return (
    <Modal open={open} onClose={() => { setConfirm(false); onClose(); }} title="Персонаж">
      <div className="list">
        <div className="row menu-character"><Avatar c={c}/><div className="grow"><b>{c.name}</b><div className="faint">{classLine(c)}</div></div></div>
        {combat && !table?.project && <nav className="combat-links" aria-label="К разделу боя">
          {Object.entries({"combat-stats":"Хиты", "combat-attacks":"Атаки","combat-bonus":"Бонус","combat-reactions":"Реакции",
            "battle-spells":"Заклинания","combat-abilities":"Умения"}).map(([id,text])=>
            typeof document!=="undefined" && document.getElementById(id) ?
              <button key={id} onClick={()=>{onClose(); requestAnimationFrame(()=>{
                const el=document.getElementById(id);
                if (!el) return;
                if (!el.hasAttribute("tabindex")) el.tabIndex = -1;
                el.scrollIntoView({block:"start"});
                el.focus({preventScroll:true});
              })}}>{text}</button>:null)}
        </nav>}
        {table && <button type="button" className="li tap ghost open-table" data-testid="sheet-open-session"
          aria-label="Открыть стол" aria-haspopup="dialog" data-status={table.status} onClick={onTable}>
          Стол {table.status && <span className="faint">{connectionTitles[table.status]}</span>}
        </button>}
        {!table?.GameImport && !table?.project && !c.transferId && <>
          <TakeToGame c={c} />
          <LoadHero targetId={c.id} done={onClose} />
        </>}
        {c.supplement || table?.project ? (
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
            <span className="grow">Удалить «{c.name}», уровень {totalLevel(c)}, без возможности восстановления? Связанные файлы больше не смогут вернуть результаты этому герою.</span>
            <button className="small danger" onClick={() => { remove(c.id); onClose(); }}>Удалить</button>
          </div>
        )}
      </div>
      <OfflineStatus />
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
    <Modal open={open} onClose={onClose} title="Кубы" className="dice-tray">
      <div className="grid4" style={{ marginBottom: 10 }}>
        {[4, 6, 8, 10, 12, 20, 100].map((d) => (
          <button key={d} onClick={() => roll(`1d${d}`)}>к{d}</button>
        ))}
        <button onClick={() => roll("4d6")}>4к6</button>
      </div>
      <div className="row dice-formula">
        <input value={expr} aria-label="Формула броска" aria-invalid={!!err} placeholder="2к6 + 3"
          onChange={e => { setExpr(e.target.value); setErr(null); }}
          onKeyDown={e => {
            if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
            // Enter must not also activate the newly focused dialog close button.
            e.preventDefault();
            if (!e.repeat) roll(expr);
          }} />
        <button className="primary" onClick={() => roll(expr)}>Бросить</button>
      </div>
      {err && <div className="bad-box" role="alert" style={{ marginTop: 8 }}>{err}</div>}
      <label className="row dice-animate" style={{ marginTop: 10 }}>
        <input type="checkbox" checked={animateDice} onChange={(e) => setAnimateDice(e.target.checked)} /> Анимация бросков
      </label>
      <h3 style={{ margin: "14px 0 6px" }}>История</h3>
      <div className="list dice-history">
        {history.length === 0 && <div className="faint">Пока пусто</div>}
        {history.slice(0, 30).map((r) => (
          <div className="li" key={r.id}>
            {r.art && <Art art={r.art} size={32}/>}
            <span className="grow">
              {r.label}
              <div className="faint">{r.dice}</div>
              <DamageBreakdown roll={r} history />
              {r.forcedHit && <div className="faint">{r.forcedHit} · попадание</div>}
              {r.verdict && <div className="faint">{r.verdict}</div>}
            </span>
            <span className="val" style={{ color: r.crit ? "var(--good)" : r.fumble ? "var(--bad)" : undefined }}>{r.total}</span>
          </div>
        ))}
      </div>
    </Modal>
  );
}
