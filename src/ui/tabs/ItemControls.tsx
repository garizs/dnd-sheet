import type { InvItem } from "../../rules/character";
import type { EquipmentAction } from "../../rules/itemEquipment";
import { ApplyButton, Facts, MechanicPrice } from "../library/Mechanics";
import "./ItemControls.css";

export function hasItemControls(action: EquipmentAction, requiresAttunement?: boolean): boolean {
  return !!(action.checkbox || requiresAttunement);
}

const manual = { kind: "action", text: "Действие · Вручную" } as const;

// An automatic second attack with a light weapon does not change the saved grip.
export function WeaponGrip({ item, secondAttack, proficient }: {
  item: Pick<InvItem,"equipped"|"twoHanded"|"offHand">; secondAttack?: boolean; proficient: boolean;
}) {
  const grip = !item.equipped ? "В рюкзаке" : item.twoHanded ? "В двух руках" :
    item.offHand ? "Во второй руке" : secondAttack ? "Вторая рука в этой атаке" : "В руке";
  return <Facts items={[
    {kind:"proficiency",text:proficient ? "Есть владение" : "Нет владения"},
    {kind:"grip",text:grip},
  ]}/>;
}

export function SecondHandChoice({ selected, disabled, reason, onSelect }: {
  selected: boolean; disabled?: boolean; reason?: string; onSelect: (selected:boolean) => void;
}) {
  return <>
    <label className="gear-check"><input type="checkbox" disabled={disabled || (!!reason && !selected)}
      checked={selected} onChange={e=>onSelect(e.target.checked)}/>Закрепить во второй руке</label>
    <Facts items={reason ?? ["После атаки первым оружием", {kind:"price", price:{kind:"bonus",text:"Атака вторым оружием"}}]}/>
  </>;
}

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
