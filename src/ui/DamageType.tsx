import { damageTypeById } from "../data/catalog";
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
