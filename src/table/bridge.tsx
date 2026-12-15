import { createContext, useContext, type ComponentType } from "react";
import type { Character } from "../rules/character";
import type { Sheet } from "../rules/derive";
import type { SpellResult } from "../rules/spellcalc";
import type { SlotSource, SpellAccess } from "../rules/spellcasting";

export interface TableCombatProps {
  c: Character;
  sheet: Sheet;
}

export interface TableInvitationProps extends TableCombatProps {
  enter: () => void;
  inCombat: boolean;
}

export interface TableSpellProps extends TableCombatProps {
  access: SpellAccess;
  /** Undefined for cantrips, special uses and ritual-only spells. */
  source: SlotSource | undefined;
  result: SpellResult;
  blocked: string | null;
  ritual: { result: SpellResult; blocked: string | null } | null;
  onClose: () => void;
}

/** Local UI extension points. Only the host knows the wire protocol and the bound hero. */
export interface TableBridge {
  Combat: ComponentType<TableCombatProps>;
  Invitation?: ComponentType<TableInvitationProps>;
  /** Overlay confirmed resources without changing the saved character. */
  project?: (local: Character) => Character;
  Turn?: ComponentType<TableCombatProps>;
  /** Replaces local spending. Keep mounted while disconnected to avoid offline spending. */
  Spell?: ComponentType<TableSpellProps>;
}

const TableContext = createContext<TableBridge | null>(null);
export const TableProvider = TableContext.Provider;
export function useTable() {
  return useContext(TableContext);
}
