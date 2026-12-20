import type { EquipmentAction } from "../../rules/itemEquipment";
import { ApplyButton, MechanicPrice } from "../library/Mechanics";
import "./ItemControls.css";

export function hasItemControls(action: EquipmentAction, requiresAttunement?: boolean): boolean {
  return !!(action.checkbox || requiresAttunement);
}

const manual = { kind: "action", text: "Действие · Вручную" } as const;

export function EquipmentCondition({action, readOnly}: {action: EquipmentAction; readOnly?: boolean}) {
  return <>
    {action.condition && <p>{action.condition}</p>}
    {action.manualAction && readOnly && <p><MechanicPrice value={manual}/></p>}
  </>;
}

export function EquipmentButton({action, disabled, onClick}: {
  action: EquipmentAction; disabled?: boolean; onClick: () => void;
}) {
  if (!action.command) return null;
  return <ApplyButton disabled={disabled} onClick={onClick}
    className={action.manualAction ? "gear-manual-command" : undefined}
    price={action.manualAction ? manual : undefined}>{action.command}</ApplyButton>;
}

type Props = {
  name: string;
  action: EquipmentAction;
  equipped: boolean;
  attuned?: boolean;
  requiresAttunement?: boolean;
  disabled?: boolean;
  onToggle: () => void;
  onBond: () => void;
};

export function ItemControls({ name, action, equipped, attuned = false, requiresAttunement, disabled, onToggle, onBond }: Props) {
  const bond = attuned ? "Настроен" : "Настроить";
  return <>
    {requiresAttunement && <button type="button" className="gear-bond-button" aria-pressed={attuned} disabled={disabled}
      aria-label={`${bond} · ${name}`} onClick={onBond}>{bond}</button>}
    {action.checkbox && <label className="gear-equipped">
      <input type="checkbox" checked={equipped} disabled={disabled} title={action.command ?? undefined}
        aria-label={`${action.checkbox} · ${name}`} onChange={onToggle}/>
    </label>}
  </>;
}
