import type { Manual } from "@garizs/dnd-core/engine/world";
import type { OutsideCard } from "@garizs/dnd-core/engine/heroOutside";
import type { Rest } from "@garizs/dnd-core/resources";
import { createContext, useContext, type ComponentType } from "react";
import type { Character } from "../rules/character";
import type { Sheet } from "../rules/derive";
import { useStore } from "../state/store";
import type { CommitHero } from "../ui/useCommit";

/** A follow-up roll may outlive the render that offered it, so the hero is read anew. */
export const currentActor = (c: Character): Character | undefined => useStore.getState().chars[c.id];

export interface TableCombatProps {
  c: Character;
  sheet: Sheet;
}

export interface TableInvitationProps extends TableCombatProps {
  enter: () => void;
  /** The map or the personal fight has the screen. */
  inCombat: boolean;
}

export interface TableSessionProps extends TableCombatProps {
  close: () => void;
  showMap: () => void;
}

/** The diary and the notes of the hero, kept by the table. */
export type TableTexts = {
  state: "saved" | "saving" | "offline" | "elsewhere" | "taken" | "full";
  /** Earlier records of one text, the newest day first. */
  past(key: string): Promise<{ day: string; at: number; text: string }[]>;
};

/** A hero from a file at the table: the same window as at home, only he goes to the computer of the GM. */
export interface TableFile {
  /** Why nobody is exchanged now. */
  blocked?: string;
  /** The names at the table, for the name of a copy. */
  names: string[];
  /** replace: in the place of the hero the player has now, the same one. copy: one more, and the player goes over to him.
   * saved: when the file was written, 0: unknown. nights: the rests of the table in it. A repeat of the same request makes no second hero.
   * undefined: done. taken: the campaign has this very hero already, and somebody else is on the screen. */
  take(way: "replace" | "copy", hero: Character, saved: number, nights?: string[]): Promise<{ why: string; taken?: true } | undefined>;
}

/** Local UI extension points. Only the host knows the wire protocol and the bound hero. */
export interface TableBridge {
  /** Ход между боями. Команду по номеру из этой выдачи собирает и проверяет стол. */
  manual?: (change: Extract<Manual, { op: "damage" | "heal" | "temp" | "deathSave" | "health" }>) => void;
  outside?: { cards: readonly OutsideCard[]; use: (id: string, done: () => void) => void };
  /** The local game build accepts a file from the independent personal sheet. */
  GameImport?: ComponentType;
  Session?: ComponentType<TableSessionProps>;
  /** Presence of a confirmed battle, retained across a transient disconnect. */
  fighting?: boolean;
  /** The fight has the screen: from the call to it, through the initiative, till its last word is gone. */
  called?: boolean;
  /** The table is calling to a fight now. It tells a new call from the last word of the former fight. */
  gathering?: boolean;
  /** The player has to go to the map and answer the table. It takes the screen as a fight does, and with the answer he is
   * where he was. The number grows with every call: a new question, a touch of its sign. Absent: nobody calls. */
  asked?: number;
  /** The player has gone from the map to the sheet by himself: a question he has not answered does not call him back. */
  leftMap?(): void;
  /** Выбор цели броска. При возврате восстанавливаем открытую карточку. */
  aiming?: { no: number; state: "on" | "back" | "done"; back?(): void };
  status?: "connected" | "offline" | "paused" | "attention";
  /** The GM has closed this place: there is no map any more, and Invitation says why above the sheet. A lost connection is not it. */
  ended?: boolean;
  /** The connection is good, but the hero the table has now does not open here: the sheet shows the one from before. */
  stuck?: boolean;
  Invitation?: ComponentType<TableInvitationProps>;
  /** Only set while the table is collecting this hero's initiative. */
  focusInitiative?: () => void;
  /** The hero on the screen is the one of the table, see seatHero. */
  seated?: boolean;
  /** Stands in the place of the hero until the table has sent him. */
  Waiting?: ComponentType;
  /** The map of the phone, in a fight and between fights. Present while there is a map to show. exit leads to the hit
   * points and the marks, and only between fights. open leads to a page of the sheet itself. */
  Battle?: ComponentType<TableCombatProps & { exit(): void; open?(page: "sheet" | "items"): void }>;
  /** In a fight: a part of the turn has gone for what the player and the GM do by hand. */
  mark?: (cost: "action" | "bonus" | "reaction") => void;
  /** Reports the kept d20 and the total. The table counts one save per turn and answers with new marks. */
  deathSave?: (face: number, total: number) => void;
  /** Why the table takes nothing at this moment: no connection. Empty while it is busy with the last request. */
  stopped?: string;
  /** Who throws the dice of this hero at the table. The table keeps the choice and takes it with the map closed too. */
  DiceMode?: ComponentType;
  /** Everybody rests together. Present: RestDialog gives its place to this screen. */
  Rest?: ComponentType<TableCombatProps & { kind: Rest; onClose(): void }>;
  /** The GM has allowed a new level. Absent in a fight: nothing speaks of it there. open: the usual level-up window. */
  level?: { from: number; to: number; open(): void };
  /** The only door for the edits of the sheet at the table: level, editor, things, spells, name, picture, texts.
   * The edit is a function of the hero and may run again on a fresher one. undefined: the table has taken it, a string: why not. */
  commit?: CommitHero;
  texts?: TableTexts;
  file?: TableFile;
}

const TableContext = createContext<TableBridge | null>(null);
export const TableProvider = TableContext.Provider;
export function useTable() {
  return useContext(TableContext);
}

/** Whether a fight is going. At a table the GM says so, in the personal sheet the roll of initiative and «Закончить бой».
 * Rest and long casting wait for its end. */
export function useFighting(c: Pick<Character, "fight">) {
  const table = useTable();
  return !!table?.fighting || !!c.fight && !(table?.seated && !table.ended);
}

const throwsOwn = ({ physicalDice, seated, currentId }: ReturnType<typeof useStore.getState>) => physicalDice && seated?.id !== currentId;
/** The player throws real dice, away from the table. The setting of the sheet does not reach the hero of a table: there the table decides. */
export const ownDice = () => throwsOwn(useStore.getState());
export const useOwnDice = () => useStore(throwsOwn);
