import { damageTypeById } from "../data/catalog";
import { dieArt } from "../data/art";
import type { RollResult } from "../state/store";
import { Art } from "./Art";
import styles from "./DamageType.module.css";

const colors: Record<string, [string, string]> = {
  acid: ["#397000", "#b8e875"], bludgeoning: ["#74502b", "#ddbc91"], cold: ["#096c88", "#82d5ee"],
  fire: ["#ad350a", "#ffa079"], force: ["#7042aa", "#d0b1ff"], lightning: ["#775c00", "#f3dc74"],
  necrotic: ["#65506f", "#d5b5e5"], piercing: ["#5d586b", "#c6c0d7"], poison: ["#31713f", "#8edb9f"],
  psychic: ["#a23380", "#f5a2dc"], radiant: ["#856000", "#ffe392"], slashing: ["#8d4149", "#edacb3"],
  thunder: ["#3d5da1", "#a9c2ff"],
};

/** One unambiguous damage type, including the grammatical forms used in action text. */
export function damageId(type?: string): string | undefined {
  if (!type) return undefined;
  const normalized = type.toLowerCase().trim();
  if (Object.hasOwn(colors, normalized)) return normalized;
  const stems: Record<string, RegExp> = {
    acid: /кислот/, bludgeoning: /дробящ|дроблен/, cold: /холод/, fire: /огн|огон/,
    force: /силов|силов[а-я]* пол/, lightning: /электр|молни/, necrotic: /некрот/,
    piercing: /колющ/, poison: /(?:^|[\s(])яд[а-яё]*|отрав/, psychic: /психич|психичес/,
    radiant: /излуч|лучист/, slashing: /рубящ|режущ/, thunder: /звук|гром/,
  };
  const found = Object.keys(colors).filter((id) => stems[id].test(normalized) || new RegExp(`\\b${id}\\b`).test(normalized));
  return found.length === 1 ? found[0] : undefined;
}

/** CSS color usable outside the badge; follows the document's color-scheme. */
export function damageColor(id: string): string {
  const [light, dark] = colors[damageId(id) ?? ""] ?? ["#5f5a52", "#b1abbd"];
  return `light-dark(${light}, ${dark})`;
}

export function DamageType({ type, detail }: { type: string; detail?: string }) {
  const id = damageId(type);
  const name = id ? damageTypeById[id]?.name ?? type : type;
  const label = !detail ? name : !id || damageId(detail) === id ? detail : detail + " · " + name;
  return <span className={styles.badge} data-damage-type={id} style={{ color: damageColor(type) }}>
    {id && <Art art={"damage:" + id} size={17} />}{label}
  </span>;
}

export function damageLabel(type: string) {
  const id = damageId(type);
  return id && damageTypeById[id]?.name || type;
}

/** The tray and the current dialog read the same, already rolled groups. */
export function DamageBreakdown({ roll, history = false }: { roll: RollResult; history?: boolean }) {
  const { groups, damageType, faces, parts } = roll;
  if (!groups?.length && !damageId(damageType)) return null;
  let start = 0;
  const rows = groups?.length ? groups : [{
    label: damageLabel(damageType!), type: damageType, count: faces?.length ?? 0, total: roll.total,
  }];
  return <div className={history ? "history-groups" : "result-groups"}>{rows.map((group, i) => {
    const type = group.type ?? group.label;
    const dice = faces?.slice(start, start + group.count) ?? [];
    start += group.count;
    const art = [...new Set(dice.map(f => dieArt(f.d, damageId(type))))].filter(Boolean);
    return <div key={i} className={history ? "history-type" : "damage-group"} style={{ color: damageColor(type) }}>
      <DamageType type={type} detail={group.label} />
      <span className={styles.formula}>
        {art.map(k => <Art key={k} art={k} size={17} />)}
        {groups?.length ? parts[i]?.label.slice(group.label.length).replace(/^\s*·\s*/, "") :
          roll.formula ?? parts.filter(p => /^\d+к\d+/.test(p.label)).map(p => p.label).join(" + ")}
      </span>
      {groups?.length ? <b>{group.total}</b> : null}
    </div>;
  })}</div>;
}
