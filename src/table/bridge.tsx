import type { ActRequest } from "@garizs/dnd-vtt-client/protocol";
import { createContext, useContext, type ComponentType } from "react";
import type { Character } from "../rules/character";
import type { Sheet } from "../rules/derive";
import type { SpellResult } from "../rules/spellcalc";
import type { SlotSource, SpellAccess } from "../rules/spellcasting";
import { readTableCharacter, useStore } from "../state/store";

// pick opens a local draft. Only the confirmed wire request goes to VTT.
export type TableActRequest = Extract<ActRequest, { kind: "attack" }>
  | (Extract<ActRequest, { kind: "abilities" }> & { pick?: true });
export type TableActResult = { from?: "action" | "pool"; n?: number };
type SendAct = (request: TableActRequest, confirmed: (result: TableActResult) => void) => void;

let active: SendAct | undefined;

function actError(error: unknown) {
  const reason = error instanceof Error ? error.message : "Проверьте подключение к столу.";
  useStore.getState().notify({ text: `Не удалось обработать действие. ${reason}` });
}

/** One registration per connected hero, retained during reconnects. A rejection never falls
 * through to offline spending. A late reply may not open a roll in a different session. */
export function installTableActs(send: SendAct): () => void {
  const installed: SendAct = (request, confirmed) => {
    if (active !== installed) return;
    let settled = false;
    try {
      send(request, (result) => {
        if (settled || active !== installed) return;
        settled = true;
        try {
          confirmed(result);
        } catch (error) {
          actError(error);
        }
      });
    } catch (error) {
      if (!settled) actError(error);
      settled = true;
    }
  };
  active = installed;
  return () => {
    if (active === installed) active = undefined;
  };
}

/** The attack and its follow-up must belong to the same registration. */
export const tableActs = () => active;

export function currentActor(c: Character): Character | undefined {
  if (!active) return useStore.getState().chars[c.id];
  try {
    return readTableCharacter(c);
  } catch (error) {
    actError(error);
  }
}

export interface TableCombatProps {
  c: Character;
  sheet: Sheet;
}

export interface TableInvitationProps extends TableCombatProps {
  enter: () => void;
  inCombat: boolean;
}

export interface TableSessionProps extends TableCombatProps {
  close: () => void;
  showMap: () => void;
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
  /** The local game build accepts a file from the independent personal sheet. */
  GameImport?: ComponentType;
  Session?: ComponentType<TableSessionProps>;
  /** Presence of a confirmed battle, retained across a transient disconnect. */
  fighting?: boolean;
  status?: "waiting" | "connected" | "offline" | "paused" | "attention";
  Invitation?: ComponentType<TableInvitationProps>;
  /** Only set while the table is collecting this hero's initiative. */
  focusInitiative?: () => void;
  /** Overlay confirmed resources without changing the saved character. */
  project?: (local: Character) => Character;
  Turn?: ComponentType<TableCombatProps & { interactionOnly?: boolean }>;
  /** Replaces local spending. Keep mounted while disconnected to avoid offline spending. */
  Spell?: ComponentType<TableSpellProps>;
}

const TableContext = createContext<TableBridge | null>(null);
export const TableProvider = TableContext.Provider;
export function useTable() {
  return useContext(TableContext);
}
