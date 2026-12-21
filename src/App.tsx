import { SystemSymbol, symbolText } from "./ui/library/SystemSymbol";
import { Disclosure, DisclosureSummary } from "./ui/library/Disclosure";
import { CheckboxField } from "./ui/library/Fields";
import { Button, IconButton } from "./ui/library/Button";
import { RollDialog } from "./ui/RollDialog";
import { OfflineStatus, Credits, UpdateProgress } from "./ui/OfflineStatus";
import { RollResourceControls } from "./ui/Resources";
import { RollHistoryEntry } from "./ui/library/Outcomes";
import { MechanicCard } from "./ui/library/Mechanics";
import { DiePicker, FormulaRoll, RollModeButton, RollModePicker } from "./ui/library/DiceControls";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useCurrent, useStore } from "./state/store";
import { derive } from "./rules/derive";

import { catalogFor } from "./data/personal";
import { totalLevel, type Character } from "./rules/character";
import { parseDice } from "./rules/dice";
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
import { SystemMessage, Notice } from "./ui/library/Notice";
import { SectionNav, SheetTabs, SHEET_TABS, type SheetTabId as Tab } from "./ui/library/Navigation";
import { backupJson } from "./state/saves";
import { exportFile } from "./state/download";
import { useTable } from "./table/bridge";
import { LoadHero, SaveHero } from "./ui/PortableHero";
import { TakeToGame } from "./ui/GameFiles";

const NONMAGIC_TABS = SHEET_TABS.filter(t => t.id !== "magic");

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
        <UpdateProgress />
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
    <SystemMessage className="bad-box" role="alert" style={{ margin: 8 }}>
      <p>{error}</p>
      <Button onClick={exportBackup}>Скачать резервную копию</Button>
      {!blocked && <Button onClick={retry}>Повторить сохранение</Button>}
    </SystemMessage>
  );
}

const noticeCurrent = (id:string)=>useStore.getState().notice?.id===id;

function NoticeToast() {
  const notice = useStore((s) => s.notice);
  const dismiss = useStore((s) => s.dismissNotice);
  return <Notice notice={notice} onDismiss={dismiss} isCurrent={noticeCurrent}/>;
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
            <Button key={ch.id} className="card row" style={{ textAlign: "left", gap: 12, minWidth: 0, width: "100%" }} onClick={() => pick()}>
              <Avatar c={ch} size={48} />
              <span className="grow" style={{ minWidth: 0 }}>
                <b>{ch.name || "Без имени"}</b>
                <div className="muted" style={{ fontSize: 13 }}>
                  {ch.created === false && !ch.supplement ? "Создание не закончено — продолжить" : [catalogFor(ch).races[ch.raceId]?.name, classLine(ch), `ур. ${totalLevel(ch)}`].filter(Boolean).join(" · ")}
                </div>
              </span>
            </Button>
          );
          if (!table || ch.created === false) return card;
          return (
            <div key={ch.id} className="row">
              {card}
              <Button style={{ minHeight: 50, flex: "none" }} aria-label={`За стол · ${ch.name || "Без имени"}`} onClick={() => pick(true)}>За стол</Button>
            </div>
          );
        })}
        <Button variant="primary" onClick={() => create()}>{symbolText("system:increase")} Новый персонаж</Button>
        <LoadHero />
        <Button onClick={exportBackup}><SystemSymbol id="system:download"/> Резервная копия всех героев</Button>
        {quarantined.length > 0 && (
          <div className="bad-box" style={{ overflowWrap: "anywhere" }}>
            <b>Нужна проверка: {quarantined.length}</b>
            <p>Эти записи не открываются, остальные герои доступны. Исходные данные сохранены и включены в резервную копию.</p>
            {quarantined.map((q) => (
              <Disclosure key={q.id} style={{ marginTop: 10 }}>
                <DisclosureSummary>{q.name}</DisclosureSummary>
                <p>{q.reason}</p>
                <Button onClick={() => exportFromList(typeof q.raw === "string" ? q.raw : JSON.stringify(q.raw, null, 2), `${q.name}-исходник.json`)}>Скачать исходник</Button>
              </Disclosure>
            ))}
          </div>
        )}
        <div className="faint" style={{ textAlign: "center" }}>
          {table?.GameImport
            ? "Вернитесь к герою по нику из приглашения мастера. Итоги можно забрать в личный лист после игры."
            : `Чтобы взять героя на игру, откройте его меню ${symbolText("system:menu-text")} и выберите «Взять на игру». Резервная копия хранит всех героев вместе с заметками.`}
        </div>
        <OfflineStatus />
        <div className="faint sheet-credits">
          Включает материалы System Reference Document 5.1 («SRD 5.1») от Wizards of the Coast LLC, доступного по лицензии Creative Commons Attribution 4.0
          (creativecommons.org/licenses/by/4.0). Данные SRD — проект 5e-bits/5e-database (MIT).
          В описаниях доспехов, вместимости контейнеров, отдельных предметов и заклинаний использован перевод SRD 5.1.
          Текст сверен с оригиналом и адаптирован.
          <a href="https://github.com/OmnisGM-App/OmnisGM-Rules/tree/269e35d671f9aff0f45aeaab74fbd9fd904bc62d/src/dnd/srd-5.1/ru" target="_blank" rel="noreferrer">
            Перевод SRD 5.1 © 2026 Petr Radilov (OmnisGM), CC BY 4.0
          </a>
          {buildLabel()}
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
  const [refill, setRefill] = useState<{ ammoId: string; weaponUid: string }>();
  const [sessionOpen, setSessionOpen] = useState(openTable);
  const [levelUp, setLevelUp] = useState(false);
  const [menu, setMenu] = useState(false);
  const [edit, setEdit] = useState<false | true | "new">(false);
  const [diceOpen, setDiceOpen] = useState(false);
  const select = useStore((s) => s.select);
  const [modeOpen, showMode] = useState(false);
  const physical = useStore(s => s.physicalDice);
  const mode = useStore((s) => s.rollMode);
  const special = c.resourceEffects?.pending;
  const setMode = useStore((s) => s.setRollMode);
  const sheet = useMemo(() => derive(c), [c]);
  const hasMagic = sheet.casting.length > 0 || sheet.racialSpells.length > 0;
  const tabs = hasMagic ? SHEET_TABS : NONMAGIC_TABS;
  const combatTarget = useRef<{ action: string } | { weaponUid: string } | undefined>(undefined);
  useLayoutEffect(() => {
    if (!hasMagic && tab === "magic") setTab("main");
  }, [hasMagic, tab]);
  useEffect(() => {
    if (tab !== "combat" || !combatTarget.current) return;
    const target=combatTarget.current;
    combatTarget.current=undefined;
    requestAnimationFrame(()=>{
      const el = document.querySelector<HTMLElement>("action" in target
        ? '[data-act="' + CSS.escape(target.action) + '"]'
        : '[data-attack="' + CSS.escape(target.weaponUid) + '"]');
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
  const rollMode = <RollModeButton mode={mode} special={special} physical={physical && !linked} onOpen={()=>showMode(true)}/>;

  return (
    <>
      <div className="topbar player-bar">
        <IconButton variant="ghost" className="player-badge" onClick={() => select(null)} aria-label="К списку">
          <Avatar c={c} size={44} />
        </IconButton>
        <Button variant="ghost" className="title" title={classLine(c)} onClick={() => select(null)} aria-label={"Сменить героя · " + c.name}
          aria-description={classLine(c)} data-multiclass={c.classes.length > 1 || undefined}>
          <b><em>{c.name || "Без имени"}</em><SystemSymbol id="system:chevron-down" size={14}/></b>
          <span>{c.classes.map(e => (catalogFor(c).classes[e.classId]?.name ?? e.classId) + " " + e.level).join(" / ")}</span>
        </Button>
        {rollMode}
        <IconButton variant="ghost" className="player-tool" onClick={() => setDiceOpen(true)} aria-label="Кубы"><SystemSymbol id="system:dice-5" size={23}/></IconButton>
        <IconButton variant="ghost" className="player-tool" onClick={() => setMenu(true)} aria-label="Меню"><SystemSymbol id="system:dots-vertical" size={21}/></IconButton>
      </div>
      <div className="content">
        {table?.Invitation && <table.Invitation c={c} sheet={sheet} inCombat={tab === "combat"} enter={enter} />}
        {tab === "main" && <MainTab c={c} sheet={sheet} onEdit={()=>setEdit(true)} onFeatures={()=>setTab("features")} onMagic={()=>setTab("magic")} />}
        {tab === "combat" && <CombatTab c={c} sheet={sheet} onItems={()=>setTab("items")}
          onRefill={(ammoId, weaponUid)=>{setRefill({ammoId, weaponUid}); setTab("items");}} controls={{
          sheet: () => setTab(returnTab.current ?? "main"), session: () => setSessionOpen(true),
          dice: () => setDiceOpen(true), mode: rollMode,
        }} />}
        {tab === "magic" && <MagicTab c={c} sheet={sheet} />}
        {tab === "items" && <ItemsTab c={c} sheet={sheet} addAmmo={refill?.ammoId} onAmmoHandled={()=>{
          if (!refill) return;
          combatTarget.current = { weaponUid:refill.weaponUid };
          setRefill(undefined);
          setTab("combat");
        }} />}
        {tab === "features" && <FeaturesTab c={c} sheet={sheet} onCombat={id=>{combatTarget.current={action:id};setTab("combat");}} />}
        {tab === "lore" && <LoreTab c={c} />}
        {tab === "notes" && <NotesTab c={local} />}
      </div>
      <SheetTabs items={tabs} value={tab} onChange={next=>{setRefill(undefined);setTab(next);}} onReselect={()=>window.scrollTo(0,0)}/>
      {sessionOpen && table?.Session && <table.Session c={c} sheet={sheet} close={() => setSessionOpen(false)} showMap={enter} />}
      {levelUp && !local.supplement && <LevelUp c={local} onEdit={()=>setEdit(true)} onFeatures={()=>setTab("features")} before={c === local ? sheet : derive(local)} onClose={() => setLevelUp(false)} />}
      <MechanicCard kind="roll" mode="choose" open={modeOpen} title="Следующий к20" onClose={()=>showMode(false)}
        footer={<Button variant="primary" onClick={()=>showMode(false)}>Готово</Button>}>
        <RollModePicker mode={mode} special={special} onSelect={key=>{
          if (special) useStore.getState().update(c.id, hero => { if (hero.resourceEffects) delete hero.resourceEffects.pending; });
          setMode(key);
          showMode(false);
        }}/>
        {!linked && <label className="row dice-setting"><CheckboxField checked={physical}
          onChange={e=>useStore.setState({physicalDice:e.target.checked})}/>Физические кости</label>}
        <div className="faint">Преимущество или помеха действуют до следующего броска к20.</div>
        <RollResourceControls c={c}/>
      </MechanicCard>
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
    <MechanicCard kind="character" mode="choose" open={open} onClose={() => { setConfirm(false); onClose(); }} title="Персонаж">
      <div className="list">
        <div className="row menu-character"><Avatar c={c}/><div className="grow"><b>{c.name}</b><div className="faint">{classLine(c)}</div></div></div>
        {combat && !table?.project && <SectionNav className="combat-links" label="К разделу боя" onLeave={onClose}
          items={Object.entries({"combat-stats":"Хиты", "combat-attacks":"Атаки","combat-bonus":"Бонус","combat-reactions":"Реакции",
            "battle-spells":"Заклинания","combat-abilities":"Умения"})
            .filter(([id])=>typeof document!=="undefined" && document.getElementById(id))
            .map(([id,label])=>({id,label}))}/>}
        {table && <Button type="button" className="li tap ghost open-table" data-testid="sheet-open-session"
          aria-label="Открыть стол" aria-haspopup="dialog" data-status={table.status} onClick={onTable}>
          Стол {table.status && <span className="faint">{connectionTitles[table.status]}</span>}
        </Button>}
        {!table?.GameImport && !table?.project && !c.transferId && <>
          <TakeToGame c={c} />
          <LoadHero targetId={c.id} done={onClose} />
        </>}
        {c.supplement || table?.project ? (
          <div className="info-box">Изменяйте расу, классы, характеристики и уровень героя в личном листе. Затем снова возьмите его на игру.</div>
        ) : <>
          {totalLevel(c) < 20 && <Button className="li tap ghost" onClick={onLevel}><SystemSymbol id="system:level-up"/> Повысить уровень</Button>}
          <Button className="li tap ghost" onClick={onEdit}><SystemSymbol id="system:edit"/> Редактировать: раса, классы, характеристики, уровень</Button>
        </>}
        <SaveHero c={c} />
        <AppearanceButton closeMenu={onClose} />
        <Button className="li tap ghost" onClick={exportBackup}><SystemSymbol id="system:download"/> Резервная копия всех героев</Button>
        <Button className="li tap ghost" onClick={() => { select(duplicate(c.id)); onClose(); }}><SystemSymbol id="system:duplicate"/> Создать копию</Button>
        {!confirm ? (
          <Button className="li tap ghost danger" onClick={() => setConfirm(true)}><SystemSymbol id="system:close"/> Удалить персонажа</Button>
        ) : (
          <div className="bad-box row">
            <span className="grow">Удалить «{c.name}», уровень {totalLevel(c)}, без возможности восстановления? Связанные файлы больше не смогут вернуть результаты этому герою.</span>
            <Button className="small danger" onClick={() => { remove(c.id); onClose(); }}>Удалить</Button>
          </div>
        )}
      </div>
      <OfflineStatus />
      <div className="faint" style={{ marginTop: 10, textAlign: "center", fontSize: 11 }}>{buildLabel()}</div>
    </MechanicCard>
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
    <MechanicCard mode="apply" kind="roll" open={open} onClose={onClose} title="Кубы" className="dice-tray">
      <DiePicker onRoll={roll}/>
      <FormulaRoll value={expr} error={err} onChange={next=>{setExpr(next);setErr(null)}} onRoll={roll}/>
      <label className="row dice-animate" style={{ marginTop: 10 }}>
        <CheckboxField checked={animateDice} onCheckedChange={setAnimateDice} /> Анимация бросков
      </label>
      <h3 style={{ margin: "14px 0 6px" }}>История</h3>
      <div className="list dice-history">
        {history.length === 0 && <div className="faint">Пока пусто</div>}
        {history.slice(0, 30).map(r => <RollHistoryEntry key={r.id} roll={r}/>)}
      </div>
    </MechanicCard>
  );
}
