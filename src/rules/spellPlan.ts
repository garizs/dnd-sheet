import { numeral } from "@garizs/dnd-core/slots";
export { numeral };
export const levelLabel = (level: number) => level ? numeral(level) + " уровень" : "Заговоры";
