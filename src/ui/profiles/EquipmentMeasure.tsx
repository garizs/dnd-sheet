import type { ReactNode } from "react";
import { Measure } from "../tabs/SpellGeometry";
import styles from "../tabs/Spells.module.css";

/** Physical sources of an area use the same scale diagram as the spell reader. */
export function EquipmentMeasure({type,title,children}:{type:"cone"|"sphere"|"circle";title:string;children:ReactNode}) {
  return <div className={styles.geometry}>
    <div className={styles.drawing} style={{color:"var(--mobile-gold)"}}><Measure type={type} origin={false}/></div>
    <div className={styles.dimensions}><h3>{title}</h3>{children}</div>
  </div>;
}
