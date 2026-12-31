import { SystemSymbol } from "@garizs/dnd-ui/SystemSymbol";
import { useTable } from "../../table/bridge";
import "./BattleScreen.css";

/** The map of the table needs the width of the phone. */
export function RotateHint({ toSheet }: { toSheet?: () => void }) {
  // The fight and a question take the screen by themselves: the player has to know why his sheet is gone.
  const table = useTable(), reason = table?.asked ? "Вопрос стола" : table?.fighting ? "Идёт бой" : table?.gathering && "Мастер собирает инициативу";
  return <div className="rotate-map" data-tone="dark" role="status">
    <SystemSymbol id="system:device-rotated" size={76} stroke={1.3}/>
    <strong>{reason || "Карта"}</strong>
    <span>Поверните телефон</span>
    {toSheet && <button onClick={toSheet}>Открыть лист</button>}
  </div>;
}
