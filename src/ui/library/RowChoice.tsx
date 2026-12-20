import { IconCheck, IconPlus } from "@tabler/icons-react";
import styles from "../tabs/Spells.module.css";

interface Props {
  mode:"prepare"|"choose"; title:string; selected:boolean; reason?:string|null; onTap:()=>void;
}
/** The independent trailing target changes the selection, never opens the row. */
export function RowChoice({mode,title,selected,reason,onTap}:Props) {
  const prep=mode==="prepare";
  return <button type="button" className={styles.check} data-mechanic="row-choice" data-mode={mode}
    role={prep?"checkbox":undefined} aria-checked={prep?selected:undefined}
    aria-label={(prep?"Подготовка · ":selected?"Убрать: ":"Выбрать: ")+title}
    aria-pressed={prep?undefined:selected} aria-disabled={!!reason||undefined} title={reason??undefined} onClick={onTap}>
    <i>{selected ? <IconCheck size={prep?18:17} stroke={prep?3:2} aria-hidden/> : !prep && <IconPlus size={17} aria-hidden/>}</i>
  </button>;
}
