import { Art } from "../Art";
import { damageColor, damageId, damageLabel } from "./damage";
import styles from "../DamageType.module.css";

const short: Record<string,string> = {
  piercing:"кол.", bludgeoning:"дроб.", slashing:"руб.", psychic:"псих.",
  necrotic:"некрот.", radiant:"излуч.", lightning:"электр.", force:"сил.",
};

export function typeCaption(type:string, detail?:string) {
  const name = damageLabel(type);
  const id = damageId(type);
  return !detail ? name : !id || damageId(detail) === id ? detail : detail + " · " + name;
}

/** An embedded label inherits the colour and damage ID of its effect.
 * The parent keeps a single machine-readable type for each damage amount. */
export function DamageType({ type, detail, mode = "badge" }: {
  type: string; detail?: string; mode?: "badge" | "row" | "compact" | "part";
}) {
  const id = damageId(type);
  const label = typeCaption(type,detail);
  const badge = mode === "badge";
  const row = mode === "row" || mode === "compact";
  const text = mode === "compact" && id && label === damageLabel(id) ? short[id] ?? label : label;
  return <span data-mechanic={id || badge ? "damage-type" : "effect-label"} data-mode={mode}
    className={badge ? styles.badge : "item-dice-type"}
    data-damage-type={badge ? id : undefined} style={badge ? {color:damageColor(type)} : undefined}
    aria-label={mode === "part" ? label : undefined}>
    {id && <Art art={"damage:"+id} size={badge ? 17 : row ? 16 : 18}/>}
    {row ? <span className="play-type-label" aria-label={label}>{text}</span> : label}
  </span>;
}
