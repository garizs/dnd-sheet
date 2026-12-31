import { no } from "@garizs/dnd-core/refusals";
import { create } from "zustand";
import { expirePaladin } from "../rules/profiles/paladin";
import { normalizeChannelUses, recordResourceChanges } from "../rules/resources";
import { recordVitalChanges } from "../rules/vitals";
import { catalog } from "../data/catalog";
import { blankCharacter, cloneHero, copyName, newId, renumbered, type Character } from "../rules/character";
import type { RollMode } from "../rules/dice";
import type { SpellSet } from "../rules/spellSets";
import { textsOf, withTexts } from "../table/heroTexts";
import { normalizeCharacter, parseCharacterImport, readSavedState, writeSavedState, type QuarantinedSave, type SavedState } from "./saves";

export interface RollPart {
  label: string;
  value: number | string;
}

export interface PhysicalPrompt {
  label: string;
  art?: string;
  formula: string;
  effects?: readonly import("@garizs/dnd-ui/model").EffectPart[];
  face: boolean;
  min: number;
  max: number;
  /** What to enter when it is neither the d20 nor a total: the die of an effect. */
  ask?: string;
  submit: (value: number) => void;
  /** The whole roll at once: every die has its own place, or the player names a ready total. */
  plan?: import("@garizs/dnd-core/mechanic").RollPlan;
  onRoll?: (input: import("@garizs/dnd-core/mechanic").RollInput) => void;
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
  price?: import("@garizs/dnd-ui/model").Price | null | false;
  detail?: import("@garizs/dnd-ui/model").FactList;
  effects?: readonly import("@garizs/dnd-ui/model").EffectPart[];
  criticalEffects?: readonly import("@garizs/dnd-ui/model").EffectPart[];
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
  contextKind?: "check" | "attack" | "save";
  /** Rolled by the hero of a table. It lives as long as the page, like him. */
  atTable?: true;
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
  /** What it is about: said once more or no longer true, it goes away, see forgetNotice. */
  about?: "level";
}

interface State {
  notice: Notice | null;
  pendingUpdate: Notice | null;
  notify: (n: Omit<Notice, "id">) => void;
  dismissNotice: () => void;
  forgetNotice: (about: NonNullable<Notice["about"]>) => void;
  /** With the hero of the table while the phone sits at it, see seatHero. */
  chars: Record<string, Character>;
  /** The hero the table has sent. home: the one of this device with the same number, untouched until the phone leaves. */
  seated: { id: string; home?: Character } | null;
  /** Why the table has not taken an edit, for the button that was pressed. */
  refusal: { id: string; text: string } | null;
  transfers?: SavedState["transfers"];
  quarantined: QuarantinedSave[];
  storageError: string | null;
  storageReadBlocked: boolean;
  retrySave: () => void;
  importFile: (text: string, recover?: boolean) => { imported: number; isolated: number };
  currentId: string | null;
  rollMode: RollMode;
  /** Who rolls away from the table, a setting of this device. Read it through ownDice and useOwnDice: at the table the table decides. */
  physicalDice: boolean;
  /** With real dice: the player adds the bonuses too and enters only the total. */
  ownTotals: boolean;
  physicalPrompt: PhysicalPrompt | null;
  lastRoll: RollResult | null;
  history: RollResult[];
  seenHints: Record<string, boolean>;
  /** dice animation on/off (also skipped when the OS asks for reduced motion) */
  animateDice: boolean;
  setAnimateDice: (v: boolean) => void;

  createCharacter: () => string;
  select: (id: string | null) => void;
  /** At home the hero has changed when it returns. At the table the edit runs later, when its turn has come: what it has
   * decided and whether the table has taken it is known from the promise alone, see runEdit. A refusal is told by itself. */
  update: <T>(id: string, mut: (c: Character) => T, label?: string) => Promise<Outcome<T>>;
  /** Only the texts of the owner are taken from the edit. They go past the table, in a fight and without a connection too. */
  writeTexts: (id: string, mutate: (c: Character) => void) => void;
  writeNotes: (id: string, text: string, itemId?: string) => void;
  writeSpellSets: (id: string, change: (sets: readonly SpellSet[]) => SpellSet[]) => void;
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

/** What has come of an edit. made: what its last run has returned. refusal: why nothing has changed. */
export type Outcome<T> = { made: T; refusal?: undefined } | { made?: undefined; refusal: string };

interface TableSession {
  id: string;
  /** The only door for an edit of the hero at the table. Undefined: accepted, a string: why not. */
  commit(mutate: (c: Character) => void, label?: string): Promise<string | undefined>;
}

// The door never enters the persistent Zustand state.
let tableSession: TableSession | undefined;

export function installTableSession(session: TableSession): () => void {
  // Each mount owns its registration, even if React remounts with the same callbacks.
  const installed = { ...session };
  tableSession = installed;
  return () => {
    if (tableSession === installed) tableSession = undefined;
  };
}

/** Puts the hero the table has sent on the screen, in the memory alone. The hero of this device with the same number
 * stays saved as he is and comes back with leaveTable. */
export function seatHero(hero: Character) {
  const { id } = hero, now = useStore.getState().seated;
  if (now && now.id !== id) leaveTable();
  useStore.setState(s => ({ chars: { ...s.chars, [id]: hero }, seated: s.seated ?? { id, home: s.chars[id] } }));
}

/** The table has everything this device had of the hero. */
export const forgetHome = (id: string) => useStore.setState(s => {
  const { [id]: _record, ...transfers } = s.transfers ?? {};
  if (s.seated?.id !== id) return s;
  return { seated: { id }, ...(s.transfers && { transfers }) };
});

export function leaveTable() {
  useStore.setState(s => s.seated ? { chars: ownHeroes(s), seated: null, currentId: ownCurrent(s) } : s);
}

/** The heroes of this device. The one at the table is not among them. */
export function ownHeroes({ chars, seated }: Pick<State, "chars" | "seated">): Record<string, Character> {
  if (!seated) return chars;
  const { [seated.id]: _seated, ...own } = chars;
  return seated.home ? { ...own, [seated.id]: seated.home } : own;
}
const ownCurrent = ({ currentId, seated }: Pick<State, "currentId" | "seated">) =>
  seated && currentId === seated.id && !seated.home ? null : currentId;

/** What follows from an edit and the journals of the hero. */
export function settleEdit(before: Character, after: Character, label?: string) {
  expirePaladin(after);
  normalizeChannelUses(after);
  recordResourceChanges(before, after, label);
  recordVitalChanges(before, after, label);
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
  forgetNotice: about => set(s => s.notice?.about === about ? { notice: s.pendingUpdate, pendingUpdate: null } : s),
  ...loaded.state,
  seated: null,
  refusal: null,
  storageError: loaded.error,
  storageReadBlocked: loaded.blocked,
  retrySave: () => {
    if (loaded.blocked) return;
    set({ storageError: persist(savedState(get())) });
  },
  importFile: (text, recover) => {
    const parsed = parseCharacterImport(text, recover);
    const taken = new Set(Object.keys(get().chars)), named = [...Object.values(get().chars), ...parsed.characters];
    // A free number stays: then the next file of this hero still finds him.
    const imported = parsed.characters.map((raw) => {
      const c = taken.has(raw.id) ? { ...renumbered(raw), name: copyName(raw.name, named), updatedAt: Date.now() } : { ...raw };
      delete c.transferId;
      taken.add(c.id);
      named.push(c);
      return c;
    });
    set((s) => ({
      chars: { ...s.chars, ...Object.fromEntries(imported.map((c) => [c.id, c])) },
      quarantined: [...s.quarantined, ...parsed.quarantined],
      currentId: imported.length === 1 && parsed.quarantined.length === 0 ? imported[0].id : null,
    }));
    return { imported: imported.length, isolated: parsed.quarantined.length };
  },
  rollMode: "normal",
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
    currentId: id, rollMode: "normal", lastRoll: null, physicalPrompt: null,
    notice: s.notice?.sticky ? s.notice : s.pendingUpdate, pendingUpdate: null,
  })),
  // At the table the texts go there by themselves, see hero-records.ts of the client.
  writeTexts: (id, mutate) => set(s => {
    const hero = s.chars[id];
    if (!hero) return s;
    const draft = cloneHero(hero);
    mutate(draft);
    // A wiped text has no key. A thing the edit has thrown away is still in the hero, and so is its note.
    const things = new Set(draft.inventory.map(item => "item:" + item.uid));
    const wiped = Object.keys(textsOf(hero)).filter(key => !key.startsWith("item:") || things.has(key));
    const next = withTexts(hero, { ...Object.fromEntries(wiped.map(key => [key, ""])), ...textsOf(draft) });
    if (next === hero) return s;
    return { chars: { ...s.chars, [id]: { ...next, updatedAt: Date.now() } } };
  }),
  writeNotes: (id, text, itemId) => get().writeTexts(id, c => {
    const place = itemId === undefined ? c : c.inventory.find(item => item.uid === itemId);
    if (place) place.notes = text;
  }),
  writeSpellSets: (id, change) => get().update(id, c => {
    const next = change(c.spellSets ?? []);
    if (next.length) c.spellSets = next;
    else delete c.spellSets;
  }),
  update: <T>(id: string, mut: (c: Character) => T, label?: string) => new Promise<Outcome<T>>(resolve => { runEdit(id, mut, label, resolve); }),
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
    const c = renumbered(src);
    delete c.transferId;
    // A new hero cannot finish an attack or spell declared by the original.
    delete c.pendingAttack;
    delete c.pendingSpell;
    delete c.ready;
    delete c.fight;
    c.name = copyName(src.name, Object.values(get().chars));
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
    const { seated, currentId } = get(), atTable = !!seated && currentId === seated.id;
    const full: RollResult = { ...r, id: newId(), at: Date.now(), ...(atTable && { atTable }) };
    // The selected mode belongs to the next d20 check, not incidental damage or tray dice.
    set((s) => ({ lastRoll: full, history: [full, ...s.history].slice(0, 100),
      rollMode: r.face === undefined ? s.rollMode : "normal" }));
  },
  clearRoll: () => set({ lastRoll: null }),
  markHint: (id) => set((s) => ({ seenHints: { ...s.seenHints, [id]: true } })),
}));

/** The edit of a window that waits for what has come of it: told at once at home, and with the answer at the table. */
export function runEdit<T>(id: string, mut: (c: Character) => T, label: string | undefined, told: (outcome: Outcome<T>) => void) {
  const { seated, chars: { [id]: cur } } = useStore.getState();
  if (seated?.id === id) {
    let made: T;
    const refuse = (refusal: string) => {
      useStore.setState({ refusal: { id: newId(), text: refusal } });
      return { refusal };
    };
    if (tableSession?.id !== id) return told(refuse(no.wait));
    void tableSession.commit(x => { made = mut(x); }, label)
      .then(problem => problem ? refuse(problem) : { made }, () => refuse("Не удалось сохранить, повторите")).then(told);
    return;
  }
  if (!cur) return told({ refusal: "Герой недоступен." });
  const next = cloneHero(cur), made = mut(next);
  settleEdit(cur, next, label);
  next.updatedAt = Date.now();
  useStore.setState(s => ({ chars: { ...s.chars, [id]: next } }));
  told({ made });
}

function savedState(s: State): SavedState {
  return {
    chars: ownHeroes(s),
    transfers: s.transfers,
    currentId: ownCurrent(s),
    seenHints: s.seenHints,
    animateDice: s.animateDice,
    physicalDice: s.physicalDice,
    ownTotals: s.ownTotals,
    quarantined: s.quarantined,
    history: s.history.filter(r => !r.atTable).map(({ followUp, riders, next, onInfo, onMiss, onDismiss, onAdjust, describe, ...saved }) => saved),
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

/** The record and the hero must survive a reload together. Unlike an ordinary
 * edit, a file that has not been saved must not leave half of itself in memory. */
/** Nothing is written and nothing has changed: the device has no room. */
export class StorageFull extends Error {
  constructor() { super("На устройстве не хватило места. В листе ничего не изменилось."); }
}

export function saveTransfer(hero: Character, receipt: unknown, select = false) {
  const state = useStore.getState();
  if (state.seated?.id === hero.id) throw new Error("Сначала отключите героя от стола.");
  if (state.storageReadBlocked || state.storageError) throw new Error("Сначала восстановите сохранение на устройстве.");
  const patch = {
    chars: { ...state.chars, [hero.id]: hero },
    transfers: { ...state.transfers, [hero.id]: receipt },
    currentId: select ? hero.id : state.currentId,
  };
  const snapshot = savedState({ ...state, ...patch });
  const error = persist(snapshot);
  // Nothing of it is in memory, so there is nothing to rescue: the old save still lies there.
  if (error) throw stale ? new Error(error) : new StorageFull();
  lastSnapshot = JSON.stringify(snapshot);
  useStore.setState(patch);
}
