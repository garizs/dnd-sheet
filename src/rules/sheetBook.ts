import { library } from "@garizs/dnd-core/engine/library";

let rules: ReturnType<typeof library> | undefined;
/** Одна книга правил на весь лист. */
export const sheetBook = () => rules ??= library();
