import { Button } from "./Button";
import type { InvItem } from "../../rules/character";
import type { EquipmentAction } from "../../rules/itemEquipment";
import type { ammoFor } from "../../rules/itemGear";
import { parseDice } from "../../rules/dice";
import { itemArt } from "../Art";
import { CheckboxField } from "./Fields";
import { ApplyButton, EffectsPreview, Facts, MechanicPrice, MechanicRow, weaponEffects } from "./Mechanics";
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

type GripChoice = {
  selected: boolean; disabled?: boolean; reason?: string; onSelect: (selected:boolean) => void;
};

export function SecondHandChoice({ selected, disabled, reason, onSelect }: GripChoice) {
  // A saved selection can always be cleared, even after the other weapon is gone.
  return <CheckboxField label="Закрепить во второй руке" disabled={disabled}
    checked={selected} onCheckedChange={onSelect} reason={!selected ? reason : undefined}
    help={reason ? (selected ? reason : undefined) :
      <Facts items={["После атаки первым оружием", {kind:"price", price:{kind:"bonus",text:"Атака вторым оружием"}}]}/>}/>;
}

export function TwoHandChoice({ selected, disabled, reason, onSelect, dice, type }: GripChoice & {
  dice: string; type: string | null;
}) {
  const parts = weaponEffects({damage:parseDice(dice), damageType:type, extra:[]});
  return <CheckboxField checked={selected && !reason} disabled={disabled} reason={reason} onCheckedChange={onSelect}
    label={<span>Держать двумя руками <EffectsPreview parts={parts}/></span>}/>;
}

type Ammunition = NonNullable<ReturnType<typeof ammoFor>>;

/** At zero, keep the image of the ammunition required by this weapon. */
export function ammunitionArt(ammo: Ammunition) {
  return ammo.selected ? itemArt(ammo.selected) : `item:${ammo.id}`;
}

export function AmmunitionChoice({ ammo, disabled, onSelect, nameOf }: {
  ammo: Ammunition; disabled?: boolean;
  onSelect: (uid: string) => void; nameOf: (item: InvItem) => string;
}) {
  if (ammo.options.length < 2) return <MechanicRow kind="item" className="gear-ammo"
    art={ammunitionArt(ammo)} size={32}
    title={`${ammo.name} ×${ammo.qty}`}
    reason={!ammo.qty ? "Пополните запас для выстрела" : undefined}/>;
  return <div className="gear-ammo" role="group" aria-label="Боеприпас">
    <h3>Боеприпас</h3>
    {ammo.options.map(i=>{
      const selected = i.uid === ammo.selected?.uid;
      return <MechanicRow key={i.uid} kind="choice" art={itemArt(i)} size={32}
        title={`${nameOf(i)} ×${i.qty}`} selected={selected} disabled={disabled}
        price={selected && {kind:"selected"}} onTap={()=>{if (!selected) onSelect(i.uid);}}/>;
    })}
  </div>;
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

/** A row names the item for screen readers. The editor prints the same state beside its mark. */
export function EquipmentMark({ action, equipped, name, disabled, onToggle }: {
  action: EquipmentAction; equipped:boolean; name?:string; disabled?:boolean; onToggle:(next:boolean)=>void;
}) {
  if (!action.checkbox) return null;
  return <label className={name ? "gear-equipped" : "row"}>
    <CheckboxField checked={equipped} disabled={disabled} title={action.command ?? undefined}
      aria-label={name ? `${action.checkbox} · ${name}` : undefined} onCheckedChange={onToggle}/>
    {!name && action.checkbox}
  </label>;
}

export function ItemControls({ name, action, equipped, attuned = false, requiresAttunement, disabled, onToggle, onBond }: Props) {
  const bond = attuned ? "Настроен" : "Настроить";
  return <>
    {requiresAttunement && <Button type="button" className="gear-bond-button" pressed={attuned} disabled={disabled}
      aria-label={`${bond} · ${name}`} onClick={onBond}>{bond}</Button>}
    <EquipmentMark name={name} action={action} equipped={equipped} disabled={disabled} onToggle={onToggle}/>
  </>;
}
