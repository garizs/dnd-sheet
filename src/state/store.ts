import { create } from "zustand";
import { expirePaladin } from "../rules/profiles/paladin";
import { normalizeChannelUses, recordResourceChanges } from "../rules/resources";
import { recordVitalChanges } from "../rules/vitals";
import { catalog } from "../data/catalog";
import { blankCharacter, newId, type Character } from "../rules/character";
import type { RollMode } from "../rules/dice";
import { normalizeCharacter, parseCharacterImport, readSavedState, writeSavedState, type QuarantinedSave, type SavedState } from "./saves";

export interface RollPart {
  label: string;
  value: number | string;
}

export interface PhysicalPrompt {
  label: string;
  art?: string;
  formula: string;
  effects?: readonly import("../ui/library/model").EffectPart[];
  face: boolean;
  min: number;
  max: number;
  submit: (value: number) => void;
}

export type RollRider = {
  id: string;
  label: string;
  sub?: string;
  disabled?: boolean;
  critOnly?: boolean;
  art?: string;
  reason?: string;
  choice?: string;
  fullRow?: boolean;
  onInfo?: () => void;
  price?: import("../ui/library/model").Price | null | false;
  detail?: import("../ui/library/model").FactList;
  effects?: readonly import("../ui/library/model").EffectPart[];
  criticalEffects?: readonly import("../ui/library/model").EffectPart[];
  control?: React.ReactNode;
};

export interface DieFace {
  d: number;
  v: number;
  /** the lower/higher d20 that advantage/disadvantage discards */
  dropped?: boolean;
  negative?: boolean;
}

export interface RollResult {
  id: string;
  at: number;
  label: string;
  /** individual dice for the animation */
  faces?: DieFace[];
  /** "к20: 14", "2к6: 3, 5" */
  dice: string;
  /** Full damage expression, including different dice of a single damage type. */
  formula?: string;
  parts: RollPart[];
  total: number;
  damageType?: string;
  effectKind?: "damage" | "heal" | "temp" | "other";
  /** A physical total does not determine the subtotal for either damage type. */
  declared?: {formula:string; type?:string; label:string}[];
  crit?: boolean;
  fumble?: boolean;
  note?: string;
  art?: string;
  subtitle?: string;
  verdict?: string;
  describe?: (total: number) => string;
  onAdjust?: (total: number) => void;
  spellAfter?: import("../rules/spellAction").SpellDraft;
  contextKind?: "check" | "attack" | "save";
  /** A concentration save may end the effect before the result is opened. */
  blessed?: boolean;
  forcedHit?: string;
  purpose?: "concentration" | "initiative" | "death";
  dc?: number;
  ability?: import("../rules/types").Ability;
  face?: number;
  critFrom?: number;
  attackId?: string;
  skillId?: string;
  picked?: string[];
  applied?: string[];
  groups?: { label: string; type?: string; count: number; total: number; flat: number; formula?:string }[];
  onInfo?: () => void;
  onMiss?: () => void | boolean;
  onDismiss?: (r: RollResult, picked: string[]) => void;
  next?: { label: string; run: () => void | boolean };
  /** follow-up roll offered after an attack hit (damage); gets the riders picked in the toast */
  followUp?: { label: string; run: (crit: boolean, riders: string[]) => void | boolean };
  /** "on hit" abilities offered as chips before the damage roll (Stunning Strike, Sneak Attack, Divine Smite) */
  riders?: RollRider[];
}

/** A short message at the bottom of the screen, optionally with one action ("Отменить", "Обновить") */
export interface Notice {
  id: string;
  text: string;
  action?: { label: string; run: () => void };
  /** stays until tapped (an app update), otherwise hides by itself */
  sticky?: boolean;
}

interface State {
  notice: Notice | null;
  pendingUpdate: Notice | null;
  notify: (n: Omit<Notice, "id">) => void;
  dismissNotice: () => void;
  chars: Record<string, Character>;
  transfers?: SavedState["transfers"];
  quarantined: QuarantinedSave[];
  storageError: string | null;
  storageReadBlocked: boolean;
  retrySave: () => void;
  importFile: (text: string, recover?: boolean) => { imported: number; isolated: number };
  currentId: string | null;
  rollMode: RollMode;
  physicalDice: boolean;
  physicalPrompt: PhysicalPrompt | null;
  lastRoll: RollResult | null;
  history: RollResult[];
  seenHints: Record<string, boolean>;
  /** dice animation on/off (also skipped when the OS asks for reduced motion) */
  animateDice: boolean;
  setAnimateDice: (v: boolean) => void;

  createCharacter: () => string;
  select: (id: string | null) => void;
  update: (id: string, mut: (c: Character) => void, label?: string) => void;
  writeNotes: (id: string, text: string, itemId?: string) => void;
  remove: (id: string) => void;
  duplicate: (id: string) => string;
  importCharacter: (c: unknown) => string;
  setRollMode: (m: RollMode) => void;
  pushRoll: (r: Omit<RollResult, "id" | "at">) => void;
  clearRoll: () => void;
  markHint: (id: string) => void;
}

// One snapshot holds every hero. A background tab receiving a table update
// must not overwrite a newer save from another tab or the installed PWA.
let persisted: string | null = null;
let stale = false;
const browserStorage = {
  getItem(key: string) {
    const value = typeof window === "undefined" ? null : window.localStorage.getItem(key);
    persisted = value;
    return value;
  },
  setItem(key: string, value: string) {
    const latest = window.localStorage.getItem(key);
    if (latest !== persisted && latest !== value) {
      stale = true;
      return;
    }
    window.localStorage.setItem(key, value);
    persisted = value;
  },
};
const loaded = readSavedState(browserStorage);

function persist(state: SavedState): string | null {
  stale = false;
  const error = writeSavedState(browserStorage, state);
  return stale ? "Сохранение изменилось в другом окне. Скачайте резервную копию этой версии перед перезагрузкой." : error;
}

interface TableSession {
  id: string;
  read: () => Character;
  change: (before: Character, after: Character) => void;
}

// Session callbacks and server snapshots never enter the persistent Zustand state.
let tableSession: TableSession | undefined;
const updatingAtTable = new Set<string>();

export function installTableSession(session: TableSession): () => void {
  // Each mount owns its registration, even if React remounts with the same callbacks.
  const installed = { ...session };
  tableSession = installed;
  return () => {
    if (tableSession === installed) tableSession = undefined;
  };
}

/** A follow-up roll may outlive the render that offered it. Read without initiating an update. */
export function readTableCharacter(projected: Character): Character {
  const session = tableSession;
  if (!session) return projected;
  if (session.id !== projected.id) throw new Error("За столом выбран другой герой.");
  const current = session.read();
  if (current.id !== projected.id || session !== tableSession) throw new Error("Привязка героя к столу изменилась.");
  return current;
}

// A validated table projection is built on a detached copy of the local hero.
// Persist only its resource fields. In particular, the turn, token, table
// credentials and information about other seats never belong in a save.
function tableResources(c: Character) {
  const { hp, deathSaves, inspiration, slotsUsed, pactUsed, used, conditions, toggles, concentration, concentrationSlot } = c;
  const { inventory, money, xp, exhaustion } = c;
  return { hp, deathSaves, inspiration, slotsUsed, pactUsed, used, conditions, toggles, concentration, concentrationSlot,
    inventory, money, xp, exhaustion };
}

export function sameTableResources(a: Character, b: Character): boolean {
  return JSON.stringify(tableResources(a)) === JSON.stringify(tableResources(b));
}

/** Write a confirmed projection without dispatching a second table action. An
 * old render must never repopulate a deleted hero or overwrite a newer edit. */
export function commitTableResources(local: Character, projected: Character): Character | undefined {
  const { id } = local;
  const state = useStore.getState();
  if (state.currentId !== id || projected.id !== id || tableSession?.id !== id || state.chars[id] !== local) return;
  if (!local.turn && sameTableResources(local, projected)) return local;
  const next = { ...local, ...structuredClone(tableResources(projected)), updatedAt: Date.now() };
  delete next.turn;
  recordResourceChanges(local, next, "Стол");
  if (next.concentrationSlot === undefined) delete next.concentrationSlot;
  useStore.setState({ chars: { ...state.chars, [id]: next } });
  return next;
}

export const useStore = create<State>()((set, get) => ({
  notice: null,
  pendingUpdate: null,
  notify: (n) => set(s => {
    const notice = { ...n, id: newId() };
    // An update waits while a timed action (especially Undo) is available.
    if (n.sticky && s.notice && !s.notice.sticky) return { pendingUpdate: notice };
    return { notice, pendingUpdate: s.notice?.sticky && !n.sticky ? s.notice : s.pendingUpdate };
  }),
  dismissNotice: () => set(s => ({ notice: s.pendingUpdate, pendingUpdate: null })),
  ...loaded.state,
  storageError: loaded.error,
  storageReadBlocked: loaded.blocked,
  retrySave: () => {
    if (loaded.blocked) return;
    set({ storageError: persist(savedState(get())) });
  },
  importFile: (text, recover) => {
    const parsed = parseCharacterImport(text, recover);
    const imported = parsed.characters.map((raw) => ({ ...raw, id: newId(), updatedAt: Date.now() }));
    for (const c of imported) delete c.transferId;
    set((s) => ({
      chars: { ...s.chars, ...Object.fromEntries(imported.map((c) => [c.id, c])) },
      quarantined: [...s.quarantined, ...parsed.quarantined],
      currentId: imported.length === 1 && parsed.quarantined.length === 0 ? imported[0].id : null,
    }));
    return { imported: imported.length, isolated: parsed.quarantined.length };
  },
  rollMode: "normal",
  physicalDice: false,
  physicalPrompt: null,
  lastRoll: null,

  setAnimateDice: (animateDice) => set({ animateDice }),

  createCharacter: () => {
    const c = blankCharacter();
    c.name = "Новый персонаж";
    c.created = false; // opens the step-by-step wizard
    // Keep the fighter's Quick Build when available. A table with only the
    // SRD must also be able to restore its default hero on another device.
    c.backgroundId = catalog.backgrounds.soldier?.id ?? catalog.backgrounds.acolyte?.id ?? null;
    set((s) => ({ chars: { ...s.chars, [c.id]: c }, currentId: c.id }));
    return c.id;
  },
  select: (id) => set(s => ({
    currentId: id, rollMode: "normal", lastRoll: null, physicalPrompt: null, physicalDice: false,
    notice: s.notice?.sticky ? s.notice : s.pendingUpdate, pendingUpdate: null,
  })),
  // Private notes must stay on the device even during a live session.
  writeNotes: (id, text, itemId) => set(s => {
    const hero = s.chars[id];
    if (!hero) return s;
    const change = itemId === undefined ? { notes: text } : {
      inventory: hero.inventory.map(item => item.uid === itemId ? { ...item, notes: text } : item),
    };
    return { chars: { ...s.chars, [id]: { ...hero, ...change, updatedAt: Date.now() } } };
  }),
  update: (id, mut, label) => {
    if (updatingAtTable.has(id)) return;
    const session = tableSession;
    if (session?.id === id) {
      updatingAtTable.add(id);
      try {
        const before = structuredClone(session.read());
        if (before.id !== id) throw new Error("За столом выбран другой герой.");
        const after = structuredClone(before);
        mut(after);
        if (after.id !== id || tableSession !== session) throw new Error("Привязка героя к столу изменилась.");
        session.change(before, after);
      } catch (error) {
        const reason = error instanceof Error ? error.message : typeof error === "string" ? error : "";
        get().notify({ text: `Не удалось передать изменение за стол. ${reason}`.trim() });
      } finally {
        updatingAtTable.delete(id);
      }
      return;
    }
    const cur = get().chars[id];
    if (!cur) return;
    const next = structuredClone(cur);
    mut(next);
    expirePaladin(next);
    normalizeChannelUses(next);
    recordResourceChanges(cur, next, label);
    recordVitalChanges(cur, next, label);
    next.updatedAt = Date.now();
    set((s) => ({ chars: { ...s.chars, [id]: next } }));
  },
  remove: (id) =>
    set((s) => {
      const chars = { ...s.chars };
      delete chars[id];
      const transfers = s.transfers && { ...s.transfers };
      if (transfers) delete transfers[id];
      return { chars, transfers, currentId: s.currentId === id ? null : s.currentId };
    }),
  duplicate: (id) => {
    const src = get().chars[id];
    const c = structuredClone(src);
    delete c.transferId;
    // A new hero cannot finish an attack or spell declared by the original.
    delete c.pendingAttack;
    delete c.pendingSpell;
    delete c.ready;
    c.id = newId();
    c.name = `${src.name} (копия)`;
    c.createdAt = c.updatedAt = Date.now();
    set((s) => ({ chars: { ...s.chars, [c.id]: c } }));
    return c.id;
  },
  importCharacter: (raw) => {
    const c = { ...normalizeCharacter(raw), id: newId(), updatedAt: Date.now() };
    delete c.transferId;
    set((s) => ({ chars: { ...s.chars, [c.id]: c } }));
    return c.id;
  },
  setRollMode: (rollMode) => set({ rollMode }),
  pushRoll: (r) => {
    const full: RollResult = { ...r, id: newId(), at: Date.now() };
    // The selected mode belongs to the next d20 check, not incidental damage or tray dice.
    set((s) => ({ lastRoll: full, history: [full, ...s.history].slice(0, 100),
      rollMode: r.face === undefined ? s.rollMode : "normal" }));
  },
  clearRoll: () => set({ lastRoll: null }),
  markHint: (id) => set((s) => ({ seenHints: { ...s.seenHints, [id]: true } })),
}));

function savedState(s: State): SavedState {
  return {
    chars: s.chars,
    transfers: s.transfers,
    currentId: s.currentId,
    seenHints: s.seenHints,
    animateDice: s.animateDice,
    quarantined: s.quarantined,
    history: s.history.map(({ followUp, riders, next, onInfo, onMiss, onDismiss, onAdjust, describe, spellAfter, ...saved }) => saved),
  };
}
// Startup never rewrites the original snapshot. Keep failed writes in memory and warn visibly.
let lastSnapshot = JSON.stringify(savedState(useStore.getState()));
useStore.subscribe((state) => {
  const snapshot = JSON.stringify(savedState(state));
  if (snapshot === lastSnapshot || loaded.blocked) return;
  lastSnapshot = snapshot;
  const storageError = persist(savedState(state));
  if (useStore.getState().storageError !== storageError) useStore.setState({ storageError });
});

export function useCurrent(): Character | null {
  return useStore((s) => (s.currentId ? s.chars[s.currentId] ?? null : null));
}

/** The receipt and the hero must survive a reload together. Unlike an ordinary
 * edit, a failed export/import must not leave half a transfer in memory. */
export function saveTransfer(hero: Character, receipt: unknown, select = false, handoff?: () => void) {
  const state = useStore.getState();
  if (tableSession?.id === hero.id && hero !== state.chars[hero.id]) throw new Error("Сначала отключите героя от стола.");
  if (state.storageReadBlocked || state.storageError) throw new Error("Сначала восстановите сохранение на устройстве.");
  const patch = {
    chars: { ...state.chars, [hero.id]: hero },
    transfers: { ...state.transfers, [hero.id]: receipt },
    currentId: select ? hero.id : state.currentId,
  };
  const snapshot = savedState({ ...state, ...patch });
  const error = persist(snapshot);
  if (error) {
    useStore.setState({ storageError: error });
    throw new Error(error);
  }
  try {
    handoff?.();
  } catch (error) {
    // Keep the previous receipt when the browser refuses the synchronous download click.
    const restore = persist(savedState(state));
    if (restore) {
      useStore.setState({ storageError: restore });
      throw new Error(restore, { cause: error });
    }
    throw error;
  }
  lastSnapshot = JSON.stringify(snapshot);
  useStore.setState(patch);
}
