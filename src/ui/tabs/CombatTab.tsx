import { useEffect, useLayoutEffect, useState } from "react";
import { Button } from "@garizs/dnd-ui/Button";
import type { Character } from "../../rules/character";
import type { Sheet } from "../../rules/derive";
import { useTable } from "../../table/bridge";
import { Effects } from "../Effects";
import { ResourcePanel } from "../Resources";
import { Vitals } from "../Vitals";
import { RotateHint } from "./BattleScreen";
import { PersonalCombat } from "./PersonalCombat";
import "./CombatTab.css";

interface CombatProps {
  c: Character;
  sheet: Sheet;
  /** Where the sheet goes from the map of the table. */
  toSheet?: () => void;
  /** The same, while a page of the sheet waits behind the map: to that page. */
  back?: () => void;
  onItems?: () => void;
  onRefill?: (ammoId: string, weaponUid: string) => void;
  /** Whether the map of the table has the screen now, and not this tab. */
  onMap?: (on: boolean) => void;
  /** Counts the ways into the map: each of them opens it, whatever this tab shows. */
  entries?: number;
}

/** Home: the personal fight. At the table: its map, and there is no other screen in a fight. */
export function CombatTab({ toSheet: leaveMap, back, onMap, entries = 0, ...props }: CombatProps) {
  const table = useTable(), Battle = table?.Battle;
  const [left, leave] = useState(false);
  // From an aim the way to the sheet is the way back to the card that is being aimed.
  const toSheet = leaveMap && (() => {
    if (table?.aiming?.state === "on" && table.aiming.back) return table.aiming.back();
    table?.leftMap?.();
    (back ?? leaveMap)();
  });
  const shown = !!Battle, called = !!table?.called;
  // A fight never leaves its screen for the marks, and the calm after it begins on the map again.
  const map = shown && (called || !left);
  useEffect(() => leave(false), [shown, called, entries]);
  useLayoutEffect(() => {
    onMap?.(map);
    return () => onMap?.(false);
  }, [map]);
  if (Battle && map) return <div className="combat-battle">
    <Battle c={props.c} sheet={props.sheet} exit={() => {
        if ((called || back) && toSheet) return toSheet();
        table?.leftMap?.();
        leave(true);
      }}
      open={toSheet && (page => {
        if (page !== "items" || !props.onItems) return toSheet();
        table?.leftMap?.();
        props.onItems();
      })} />
    <RotateHint toSheet={toSheet} />
  </div>;
  // A closed place has no table any more.
  return !table?.ended && (table?.seated || table?.fighting) ? <HeroMarks c={props.c} sheet={props.sheet} onBattle={Battle && (() => leave(false))} />
    : <PersonalCombat key={props.c.id} {...props} />;
}

/** Between fights and while there is no map: the hit points and everything that is marked by hand. */
function HeroMarks({ c, sheet, onBattle }: Pick<CombatProps, "c" | "sheet"> & { onBattle?: () => void }) {
  const resources = !!sheet.pact || sheet.slots.some(count => count > 0) || sheet.resources.length > 0;
  return <div className="hero-marks" data-testid="hero-marks">
    {onBattle && <Button variant="secondary" className="hero-marks-map" data-part="to-battle" onClick={onBattle}>На карту</Button>}
    <Vitals c={c} sheet={sheet} />
    <Effects c={c} sheet={sheet} concentration />
    <Effects c={c} sheet={sheet} />
    {resources && <>
      <h2 className="game-heading">Запасы</h2>
      <ResourcePanel c={c} sheet={sheet} />
    </>}
  </div>;
}
