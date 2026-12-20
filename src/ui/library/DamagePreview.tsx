import { weaponDamageRange, type WeaponDamage } from "../../rules/weaponDamage";
import { EffectsPreview, weaponEffects } from "./EffectsPreview";
import "./DamagePreview.css";

export function DamagePreview({ attack, name, small }: { attack: WeaponDamage; name?: string; small?: boolean }) {
  const parts = weaponEffects(attack);
  const {low,high} = weaponDamageRange(attack);
  return <div className="item-preview" data-compact={small || undefined}>
    <div className="item-range">
      <strong>{low}{low !== high && `–${high}`}</strong>
      <div><b>{small || !name ? "Урон героя" : `Урон · ${name}`}</b>
        <small>Обычное попадание</small></div>
    </div>
    <div className="item-dice-list"><EffectsPreview mode="card" parts={parts} /></div>
  </div>;
}
