import { heroLevelLimit } from "@garizs/dnd-core/progression";
import { SystemSymbol, symbolText } from "@garizs/dnd-ui/SystemSymbol";
import { Disclosure, DisclosureSummary } from "@garizs/dnd-ui/Disclosure";
import { CheckboxField } from "@garizs/dnd-ui/Fields";
import { Button, IconButton } from "@garizs/dnd-ui/Button";
import { RollDialog } from "./ui/RollDialog";
import { OwnDiceMode } from "./ui/OwnDice";
import { OfflineStatus, Credits, UpdateProgress } from "./ui/OfflineStatus";
import { RollHistoryEntry } from "@garizs/dnd-ui/Outcomes";
import { MechanicCard } from "@garizs/dnd-ui/Mechanics";
import { DiePicker, FormulaRoll, RollModeButton, RollModePicker } from "@garizs/dnd-ui/DiceControls";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ownHeroes, useCurrent, useStore } from "./state/store";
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
import { levelBegun } from "./ui/levelMemory";
import { SystemMessage, Notice } from "@garizs/dnd-ui/Notice";
import { Aside, openWindows, putAside, useAside, useNoWindows } from "@garizs/dnd-ui/Sheet";
import { SurfaceContext } from "@garizs/dnd-ui/surface";
import { SectionNav, SheetTabs } from "@garizs/dnd-ui/Navigation";
import { SHEET_TABS, type SheetTabId as Tab } from "./ui/sheetTabs";
import { backupJson } from "./state/saves";
import { exportFile } from "./state/download";
import { TableProvider, useOwnDice, useTable, type TableBridge } from "./table/bridge";
import { EarlierHeroes, LoadHero, SaveHero } from "./ui/PortableHero";
import { Refusal } from "./ui/Refusal";
import { homeReason, tableReason, wayToTable } from "./table/catalogWarnings";

const NONMAGIC_TABS = SHEET_TABS.filter(t => t.id !== "magic");

const connectionTitles = {
  connected: "За столом",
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
  const c = useCurrent(), Waiting = useTable()?.Waiting;
  const [sessionId, setSessionId] = useState<string | null>(null), [onMap, showMap] = useState(false);
  return (
    <Appearance>
      <div className="app">
        <StorageWarning />
        <UpdateProgress />
        {Waiting ? <Waiting /> : c ? <HeroPages key={c.id} c={c} openTable={sessionId === c.id} onMap={showMap} /> : <CharacterList onPick={setSessionId} />}
        {/* A roll thrown from the map opens over it like every other card of the fight. */}
        <SurfaceContext.Provider value={onMap ? "play" : undefined}><RollDialog /></SurfaceContext.Provider>
        <NoticeToast />
        <Refusal />
      </div>
    </Appearance>
  );
}

function exportBackup() {
  const state = useStore.getState();
  exportFromList(backupJson(ownHeroes(state), state.quarantined), `dnd-герои-${new Date().toISOString().slice(0, 10)}.json`);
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
        {/* On the page of a table the main button is one of the ways in, above. */}
        <Button variant={table?.GameImport ? undefined : "primary"} onClick={() => create()}>{symbolText("system:increase")} Новый персонаж</Button>
        <LoadHero />
        <Button onClick={exportBackup}><SystemSymbol id="system:download"/> Резервная копия всех героев</Button>
        {quarantined.length > 0 && (
          <div className="bad-box" style={{ overflowWrap: "anywhere" }}>
            <b>Нужна проверка: {quarantined.length}</b>
            <p>Эти записи не открываются, остальные герои доступны. Исходные данные сохранены и включены в резервную копию.</p>
            {quarantined.map((q) => (
              <Disclosure key={q.id} style={{ marginTop: 10 }}>
                <DisclosureSummary>{q.name}</DisclosureSummary>
                <p>{(table?.GameImport ? tableReason : homeReason)(q.reason, q.raw)}</p>
                {table?.GameImport && <p>{wayToTable}</p>}
                <Button onClick={() => exportFromList(typeof q.raw === "string" ? q.raw : JSON.stringify(q.raw, null, 2), `${q.name}-исходник.json`)}>Скачать исходник</Button>
              </Disclosure>
            ))}
          </div>
        )}
        <div className="faint" style={{ textAlign: "center" }}>
          {table?.GameImport
            ? "Героя можно забрать домой в любой момент: меню героя, «Сохранить в файл»."
            : `Чтобы взять героя на игру, откройте его меню ${symbolText("system:menu-text")} и выберите «Сохранить в файл». Резервная копия хранит всех героев вместе с заметками.`}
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

/** What has to outlive a fight on the page itself, windows aside: the editor with its draft. The map never leaves the screen. */
type Held = "edit" | "map" | undefined;
/** What a fight or a question of the table has taken off the screen. sheet: the page as it was, unless it was the map.
 * asked: only for a question, so the answer brings it back in the middle of a fight too. */
interface Put { windows: HTMLDialogElement[]; back?: () => void; sheet?: { id: number; c: Character; table: TableBridge | null; y: number }; asked?: boolean }
/** The windows that the map opens for a question itself: the own dice, and the study they belong to. */
const ofMap = ".ui-dice-screen, .ui-study";

/** What the fight is at: 1 the call to it or its last word, 2 a new call while something of the former fight still holds
 * the screen, 3 the turns. */
const stageOf = (table: TableBridge | null) => !table?.called ? 0 : table.fighting ? 3 : table.gathering ? 2 : 1;
/** Takes the screen: each step up, and a call that the phone hears right after the turns of the former fight. */
const comes = (was: number, stage: number) => stage > was || was === 3 && stage === 2;

/** The fight takes the screen at once, whatever is open. An open window or the editor stays as it is, off the screen, and the
 * player goes on with a fresh page. After the fight, when nothing else is open, the former page comes back in its place.
 * A question of the table does the same till it is answered, see TableBridge.asked. */
function HeroPages({ c, openTable, onMap }: { c: Character; openTable: boolean; /** Whether the map has the screen, and not a page of the sheet. */ onMap: (on: boolean) => void }) {
  const table = useTable(), stage = stageOf(table);
  // A page opened in a fight is on the map from the start: whatever window is there already, it is a question of the table.
  const [was, turn] = useState(stage), [live, setLive] = useState(0), [count, add] = useState(1), [put, keep] = useState<Put[]>([]);
  const [held, hold] = useState<Record<number, Held>>({});
  const mapOn = held[live] === "map";
  useLayoutEffect(() => {
    onMap(mapOn);
    return () => onMap(false);
  }, [mapOn]);
  // The page the player has asked for his things on the way from the map.
  const [bag, seek] = useState<number>();
  // A question that is there already when the page opens has the map from the start, like a fight.
  const asked = table?.asked, [heard, hear] = useState(asked ?? 0);
  // Before the fight, as nobody has told the page about it yet.
  const before = useRef({ c, table }), returned = useRef<Put>(undefined), read = useRef<Tab>(undefined);
  // The card that is being aimed on the map waits behind it as it is. mapped: the page opened for that, or for a question.
  const aiming = table?.aiming, [aside, shelve] = useState<Put & { no: number }>(), [mapped, open] = useState<number>();
  const rises = stage !== was && comes(was, stage), calls = !!asked && asked > heard;
  if (stage !== was) turn(stage);
  if (calls) hear(asked);
  if (rises || calls) {
    // A player who is on the map already is not disturbed by the first turn, nor by a question.
    const page = held[live], map = page === "map", takes = rises && !(was && map);
    const windows = takes || calls ? openWindows().filter(one => !map || !one.matches(ofMap)) : [];
    // The fight has begun in the middle of an aim: the card is there again after it, like everything that was being read.
    if (takes && aside) {
      aiming?.back?.();
      keep(all => [...all, aside]);
      shelve(undefined);
    }
    // What a question has put aside waits for the end of the fight too, once a fight has begun.
    if (rises) keep(all => all.map(one => one.asked ? { ...one, asked: false } : one));
    // The window of the table itself has nothing to lose, the page closes it. For a question the page only waits a little, so it is kept whole.
    if (takes ? page === "edit" || windows.some(one => !one.matches(".sheet-session-dialog")) : calls && (!map || windows.length > 0)) {
      const one: Put = { windows, asked: !takes };
      if (map) keep(all => [...all, one]);
      else {
        keep(all => [...all, { ...one, sheet: { id: live, ...before.current, y: window.scrollY } }]);
        open(count);
        setLive(count);
        add(count + 1);
      }
    }
  }
  useLayoutEffect(() => { before.current = { c, table }; });
  useLayoutEffect(() => {
    if (aiming?.state === "on" && aside?.no !== aiming.no) {
      const windows = openWindows(), back = putAside(windows);
      if (held[live] === "map") return shelve({ no: aiming.no, windows, back });
      shelve({ no: aiming.no, windows, back, sheet: { id: live, c, table, y: window.scrollY } });
      open(count);
      setLive(count);
      add(count + 1);
    } else if (aside && aiming?.state !== "on") {
      // Given up: the same card with everything chosen on it. Done: the player stays on the map and sees what comes of it.
      if (aiming?.state === "back") {
        returned.current = aside;
        if (aside.sheet) setLive(aside.sheet.id);
      }
      shelve(undefined);
    }
  }, [aiming?.no, aiming?.state]);

  const bring = (one: Put) => {
    returned.current = one;
    keep(all => all.filter(other => other !== one));
    if (one.sheet) setLive(one.sheet.id);
  };
  useLayoutEffect(() => {
    const last = put.at(-1), one = returned.current;
    if (last) last.back ??= putAside(last.windows);
    if (!one) return;
    returned.current = undefined;
    one.back?.();
    if (one.sheet) window.scrollTo(0, one.sheet.y);
  }, [put, aside]);
  // The last word of a fight is read first, whatever comes back.
  const last = put.at(-1), over = last?.asked ? !asked && (!stage || stage === 3) : !stage;
  const free = useNoWindows(!!last && over) && held[live] !== "edit";
  useLayoutEffect(() => {
    // The page that has just come back may have brought its windows with it.
    if (free && !openWindows().length) bring(put.at(-1)!);
  }, [free, put]);

  // The player goes to the sheet without an answer: it is the same page he has been called from.
  const left = last?.asked && last.sheet && held[live] === "map" ? last : undefined;
  const draft = put.findLast(({ sheet }) => sheet && held[sheet.id] === "edit");
  const pages = [{ id: live, c, table }, ...[...put, ...aside ? [aside] : []].flatMap(({ sheet }) => sheet ?? [])];
  return pages.map(page => <TableProvider key={page.id} value={page.table}>
    <div className="hero-page" data-testid="hero-page" hidden={page.id !== live}>
      <Aside on={page.id !== live}>
        <CharacterView c={page.c} read={read} openTable={openTable && !page.id} onMap={page.id === mapped} hold={what => hold(all => ({ ...all, [page.id]: what }))}
          back={left && page.id === live ? () => bring(left) : undefined} recall={draft && page.id === live ? () => bring(draft) : undefined}
          fetch={left && page.id === live ? () => { bring(left); seek(left.sheet!.id); } : undefined} bag={page.id === bag} fetched={() => seek(undefined)} />
      </Aside>
    </div>
  </TableProvider>);
}

/** hold: what of this page is not a window. read: the tab the player has read last, the fight goes back to it from any page. back: from the map to the page that waits behind it. recall: there is an editor with a draft behind a fight.
 * fetch: the same way as back, for his things. bag: this page is to show them, fetched: it has, or the player has gone elsewhere. */
function CharacterView({ c, openTable, onMap: mapped, read, hold, back, recall, fetch, bag, fetched }: { c: Character; openTable: boolean; /** Opened for an aim or a question, on the map from the start. */ onMap: boolean; read: { current?: Tab }; hold: (what: Held) => void; back?: () => void; recall?: () => void; fetch?: () => void; bag: boolean; fetched: () => void }) {
  const table = useTable(), away = useAside();
  const [tab, setTab] = useState<Tab>(table?.called || table?.asked || mapped ? "combat" : "main");
  const [refill, setRefill] = useState<{ ammoId: string; weaponUid: string }>();
  const [sessionOpen, setSessionOpen] = useState(openTable);
  const [levelUp, setLevelUp] = useState(() => !table?.seated && levelBegun(c));
  const [menu, setMenu] = useState(false);
  const [edit, setEdit] = useState<false | true | "new">(false);
  const [diceOpen, setDiceOpen] = useState(false);
  const select = useStore((s) => s.select);
  const [modeOpen, showMode] = useState(false);
  const physical = useOwnDice();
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
  const [entries, count] = useState(0);
  // An open card of this page would be lost with its tab, so the things wait till it is closed.
  const clear = useNoWindows(bag), aimed = table?.aiming?.state === "on";
  useEffect(() => {
    if (!bag || away) return;
    if (!aimed) {
      // Asked anew: the windows that have just come back are on the screen only now.
      if (openWindows().length) return;
      setRefill(undefined);
      setTab("items");
    }
    fetched();
  }, [bag, clear, away, aimed]);
  const enter = () => {
    if (bag) fetched();
    setSessionOpen(false);
    count(n => n + 1);
    if (tab === "combat") window.scrollTo(0, 0);
    else setTab("combat");
  };
  const linked = !!table?.seated;
  const stage = stageOf(table);
  const [onMap, setOnMap] = useState(false);
  useLayoutEffect(() => hold(edit ? "edit" : onMap ? "map" : undefined), [edit, onMap]);
  // The draft that a fight has put aside comes back from the menu too.
  const open = (how: true | "new") => { if (recall) recall(); else setEdit(how); };
  const previous = useRef({ linked: false, stage: 0 });
  const returnTab = useRef(table?.called || table?.asked || mapped ? read.current : undefined);
  useLayoutEffect(() => { if (tab !== "combat") read.current = tab; }, [tab]);
  // The place is closed: the map gives way to the sheet with the words why, and no window of the table or of the map covers them.
  const ended = !!table?.ended;
  useLayoutEffect(() => {
    if (!ended) return;
    setSessionOpen(false);
    setMenu(false);
    setDiceOpen(false);
    showMode(false);
    if (tab === "combat") setTab(returnTab.current ?? "main");
  }, [ended]);
  // Only react to session transitions. A turn update must never take the
  // player away from an intentionally opened sheet or re-open a dismissed form.
  useLayoutEffect(() => {
    const before = previous.current, rises = comes(before.stage, stage);
    previous.current = { linked, stage };
    if (before.linked && !linked) setSessionOpen(false);
    if (rises) {
      if (tab !== "combat") returnTab.current = tab;
      enter();
    } else if (before.stage && !stage) {
      // The map stays after the fight, also when the page was reloaded in the middle of it.
      // A player who has gone to the sheet stays there. Leaving the table itself takes the map away.
      if (!linked && tab === "combat" && returnTab.current) setTab(returnTab.current);
      returnTab.current = undefined;
    } else if (linked && !before.linked && sessionOpen) {
      // There is no map to open behind a curtain or a picture. The sheet says why and works.
      if (table?.status === "paused") setSessionOpen(false);
      else enter();
    }
  }, [linked, stage, sessionOpen, tab]);

  useEffect(() => { window.scrollTo(0, 0); }, [tab, edit, c.id]);
  if (c.created === false && !edit)
    return (
      <Wizard
        c={c}
        onDone={() => setTab("main")}
        onExit={() => select(null)}
        onAdvanced={() => open("new")}
      />
    );
  // At the table the level is the GM's to give, everything else is the player's.
  if (edit) return <div><Editor c={c} fresh={edit === "new"} onDone={() => setEdit(false)}
    {...(linked && { commit: table?.commit, maxLevel: table?.level?.to ?? totalLevel(c) })} /></div>;
  const rollMode = <RollModeButton mode={mode} special={special} physical={physical} onOpen={()=>showMode(true)}/>;

  // The hero of the table is not one of a list: his name opens his menu.
  const seated = !!table?.seated, leave = () => seated ? setMenu(true) : select(null), raise = table?.level;
  return (
    <>
      <div className="topbar player-bar">
        <IconButton variant="ghost" className="player-badge" data-level={raise ? "" : undefined} onClick={raise ? raise.open : leave}
          aria-label={raise ? `Открыть новый уровень ${raise.from} → ${raise.to}` : seated ? "Открыть меню героя" : "К списку"}>
          <Avatar c={c} size={44} />
          {raise && <i aria-hidden="true"><SystemSymbol id="system:level-up" size={15}/></i>}
        </IconButton>
        <Button variant="ghost" className="title" title={classLine(c)} onClick={leave} aria-label={(seated ? "Меню героя · " : "Сменить героя · ") + c.name}
          aria-description={classLine(c)} data-multiclass={c.classes.length > 1 || undefined}>
          <b><em data-long={c.name.length > 20 || undefined}>{c.name || "Без имени"}</em><SystemSymbol id="system:chevron-down" size={14}/></b>
          <span>{c.classes.map(e => (catalogFor(c).classes[e.classId]?.name ?? e.classId) + " " + e.level).join(" / ")}</span>
        </Button>
        {rollMode}
        <IconButton variant="ghost" className="player-tool" onClick={() => setDiceOpen(true)} aria-label="Кубы"><SystemSymbol id="system:dice-5" size={23}/></IconButton>
        <IconButton variant="ghost" className="player-tool" onClick={() => setMenu(true)} aria-label="Меню"><SystemSymbol id="system:dots-vertical" size={21}/></IconButton>
      </div>
      <div className="content">
        {table?.Invitation && !away && <table.Invitation c={c} sheet={sheet} inCombat={tab === "combat" && (onMap || !linked)} enter={enter} />}
        {tab === "main" && <MainTab c={c} sheet={sheet} onEdit={()=>open(true)} onFeatures={()=>setTab("features")} onMagic={()=>setTab("magic")} />}
        {tab === "combat" && <CombatTab c={c} sheet={sheet} entries={entries} onMap={setOnMap} back={back} toSheet={() => setTab(returnTab.current ?? "main")} onItems={fetch ?? (()=>setTab("items"))}
          onRefill={(ammoId, weaponUid)=>{setRefill({ammoId, weaponUid}); setTab("items");}} />}
        {tab === "magic" && <MagicTab c={c} sheet={sheet} />}
        {tab === "items" && <ItemsTab c={c} sheet={sheet} addAmmo={refill?.ammoId} onAmmoHandled={()=>{
          if (!refill) return;
          combatTarget.current = { weaponUid:refill.weaponUid };
          setRefill(undefined);
          setTab("combat");
        }} />}
        {tab === "features" && <FeaturesTab c={c} sheet={sheet} onCombat={id=>{combatTarget.current={action:id};setTab("combat");}} />}
        {tab === "lore" && <LoreTab c={c} />}
        {tab === "notes" && <NotesTab c={c} />}
      </div>
      <SheetTabs items={tabs} value={tab} onChange={next=>{fetched();setRefill(undefined);setTab(next);}} onReselect={()=>window.scrollTo(0,0)}/>
      {sessionOpen && table?.Session && <table.Session c={c} sheet={sheet} close={() => setSessionOpen(false)} showMap={enter} />}
      {levelUp && <LevelUp c={c} onEdit={()=>open(true)} onFeatures={()=>setTab("features")} before={sheet} onClose={() => setLevelUp(false)} />}
      <MechanicCard kind="roll" mode="choose" open={modeOpen} title="Следующий к20" onClose={()=>showMode(false)}
        footer={<Button variant="primary" onClick={()=>showMode(false)}>Готово</Button>}>
        <RollModePicker mode={mode} special={special} onSelect={key=>{
          if (special) useStore.getState().update(c.id, hero => { if (hero.resourceEffects) delete hero.resourceEffects.pending; });
          setMode(key);
          showMode(false);
        }}/>
        {!linked ? <OwnDiceMode/> : table?.DiceMode && <table.DiceMode/>}
        <div className="faint">Преимущество или помеха действуют до следующего броска к20.</div>

      </MechanicCard>
      <CharacterMenu c={c} open={menu} combat={tab==="combat"} onTable={()=>{setMenu(false);setSessionOpen(true)}} onLevel={() => { setMenu(false); setLevelUp(true); }} onClose={() => setMenu(false)} onEdit={() => { setMenu(false); open(true); }} />
      <DiceTray open={diceOpen} onClose={() => setDiceOpen(false)} />
    </>
  );
}

export function CharacterMenu({ c, open, combat, onTable, onClose, onEdit, onLevel }: { combat:boolean; onTable:()=>void; onLevel: () => void; c: Character; open: boolean; onClose: () => void; onEdit: () => void }) {
  const table = useTable();
  const remove = useStore((s) => s.remove);
  const duplicate = useStore((s) => s.duplicate);
  const select = useStore((s) => s.select);
  const [confirm, setConfirm] = useState(false);
  return (
    <MechanicCard kind="character" mode="choose" open={open} onClose={() => { setConfirm(false); onClose(); }} title="Персонаж">
      <div className="list">
        <div className="row menu-character"><Avatar c={c}/><div className="grow"><b>{c.name}</b><div className="faint">{classLine(c)}</div></div></div>
        {combat && !table?.seated && <SectionNav className="combat-links" label="К разделу боя" onLeave={onClose}
          items={Object.entries({"combat-stats":"Хиты", "combat-attacks":"Атаки","combat-bonus":"Бонус","combat-reactions":"Реакции",
            "battle-spells":"Заклинания","combat-abilities":"Умения"})
            .filter(([id])=>typeof document!=="undefined" && document.getElementById(id))
            .map(([id,label])=>({id,label}))}/>}
        {table && <Button type="button" className="li tap ghost open-table" data-testid="sheet-open-session"
          aria-label="Открыть стол" aria-haspopup="dialog" data-status={table.status} onClick={onTable}>
          Стол {table.status && <span className="faint">{table.stuck ? "Герой со стола не открылся" : connectionTitles[table.status]}</span>}
        </Button>}
        <SaveHero c={c} />
        {(table?.seated || !table?.GameImport) && <LoadHero done={onClose} />}
        {!table?.GameImport && !table?.seated && <EarlierHeroes c={c} done={onClose} />}
        {table?.level && <Button variant="primary" className="li tap" data-part="level" onClick={() => { onClose(); table.level!.open(); }}>
          <SystemSymbol id="system:level-up"/> Повысить уровень · {table.level.from} → {table.level.to}</Button>}
        {!table?.level && totalLevel(c) < heroLevelLimit && (table?.seated ? <div className="li faint">Новый уровень за столом даёт мастер.</div>
          : <Button className="li tap ghost" onClick={onLevel}><SystemSymbol id="system:level-up"/> Повысить уровень</Button>)}
        <Button className="li tap ghost" onClick={onEdit}><SystemSymbol id="system:edit"/> {table?.seated ? "Редактировать: раса, классы, характеристики" : "Редактировать: раса, классы, характеристики, уровень"}</Button>
        <AppearanceButton closeMenu={onClose} />
        {/* The hero of the table is neither copied to this device nor deleted from it: the GM keeps him. */}
        {!table?.seated && <Button className="li tap ghost" onClick={exportBackup}><SystemSymbol id="system:download"/> Резервная копия всех героев</Button>}
        {!table?.seated && <Button className="li tap ghost" onClick={() => { select(duplicate(c.id)); onClose(); }}><SystemSymbol id="system:duplicate"/> Создать копию</Button>}
        {table?.seated ? null : !confirm ? (
          <Button className="li tap ghost danger" onClick={() => setConfirm(true)}><SystemSymbol id="system:close"/> Удалить персонажа</Button>
        ) : (
          <div className="bad-box row">
            <span className="grow">Удалить «{c.name}», уровень {totalLevel(c)}, и его прежние версии без возможности восстановления? Вернуть его сможет только сохранённый файл.</span>
            <Button className="small danger" onClick={() => { remove(c.id); onClose(); }}>Удалить</Button>
          </div>
        )}
      </div>
      <OfflineStatus />
      {!table?.GameImport && <div className="faint" style={{ marginTop: 10, textAlign: "center", fontSize: 11 }}>{buildLabel()}</div>}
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
