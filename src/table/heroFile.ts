import { z } from "zod";
import { heroNow, type HeroNow, restMark, transferId } from "@garizs/dnd-vtt-client/protocol";
import { heroFields } from "../state/heroFields";
import { fileJson, fitsFileJson } from "../state/fileJson";
import { newId, type Character } from "../rules/character";
import { NoBooks } from "./catalogWarnings";
import { withLive } from "./heroLive";
import { applyTableRests, nightsOf, type TableRestMark } from "./tableRest";
import { created, game, gameSize, openedCharacter, playable, written } from "./portable";

// A file is the hero written down, the same one at home and at a table. Whoever opens it takes him whole or adds
// a second one: nothing is compared.

export interface HeroFile {
  kind: "dnd-hero"; version: 1;
  /** Its own number: a table knows a file it has already let in. */
  file: string;
  /** When it was written. */
  saved: number;
  /** The rests at a table he has had, by their numbers. Another table knows none of them. */
  nights?: string[];
  character: Character;
}
/** noTexts: the GM has saved him, and the records of a player are not for the GM. */
export type ReadHero = Pick<HeroFile, "file" | "saved" | "nights"> & { hero: Character; noTexts?: true };

// A property of another build is dropped, it does not close the file.
const heroFile = z.object({
  kind: z.literal("dnd-hero"), version: z.literal(1), file: transferId, saved: z.int().nonnegative(), nights: z.array(transferId).max(16).optional().catch(undefined), character: playable,
  // In the file of the GM the numbers of the table go over the copy it keeps. Another build has written another word here.
  from: z.string().optional(), live: heroNow.optional(),
  rests: z.array(restMark.extend({ undone: z.literal(true).optional() })).optional(),
});

const travels = (name: string) => heroFields[name as keyof Character]?.goes === "file";
const only = (c: object, keep: (name: string) => boolean) => Object.fromEntries(Object.entries(c).filter(([name]) => keep(name)));

/** The hero whole: with the diary, the story, the notes and the names of his things, the picture, and with the books of
 * his next levels. */
export function writeHeroFile(c: Character): string {
  const nights = nightsOf(c);
  const text = fileJson({ kind: "dnd-hero", version: 1, file: newId(), saved: Date.now(), ...(nights.length && { nights }), character: only(written(c), travels) });
  if (!fitsFileJson(text, gameSize)) throw new Error("Герой не помещается в файл: он больше 2 МиБ. Сократите дневник, заметки или описания вещей.");
  // A file nobody can open is worse than a refusal.
  readHeroFile(text);
  return text;
}

export function readHeroFile(text: string): ReadHero {
  try { return read(text); }
  catch (error) {
    // The window still says whose file this is.
    if (error instanceof NoBooks) {
      const { saved, exportedAt, character: { name, classes } } = JSON.parse(text.replace(/^\uFEFF/, ""));
      error.who = { name, level: (classes as Character["classes"]).reduce((sum, row) => sum + row.level, 0), saved: saved ?? exportedAt };
    }
    throw error;
  }
}

function read(text: string): ReadHero {
  if (!fitsFileJson(text, gameSize)) throw new Error("Файл героя больше 2 МиБ.");
  let raw: unknown;
  try { raw = JSON.parse(text.replace(/^\uFEFF/, "")); }
  catch { throw new Error("Не удалось прочитать файл героя."); }
  const { kind, version } = Object(raw) as { kind?: unknown; version?: unknown };
  const wrong = "Файл героя повреждён. Сохраните его заново.";
  // What belongs to the place stays there, even if a file brings it.
  const hero = (character: z.infer<typeof playable>) => openedCharacter(only(character, travels) as typeof character);
  if (kind === "dnd-hero") {
    if (typeof version === "number" && version > 1) throw new Error("Файл записан более новой версией листа. Обновите лист и повторите.");
    const file = heroFile.safeParse(raw);
    if (!file.success) throw new Error(wrong);
    const { file: number, saved, character, live, rests = [], from } = file.data;
    const nights = [...new Set([...file.data.nights ?? nightsOf(character), ...rests.filter(rest => !rest.undone).map(rest => rest.id)])];
    return { file: number, saved, ...(nights.length && { nights }), hero: live ? byTable(character, live, rests) : hero(character), ...(from === "gm" && { noTexts: true }) };
  }
  // The files of earlier builds: «Взять на игру» and a hero created at a table.
  if (kind === "dnd-game") {
    const file = game.safeParse(raw);
    if (!file.success) throw new Error(wrong);
    return { file: file.data.transferId, saved: file.data.exportedAt, hero: hero(file.data.character) };
  }
  if (kind === "dnd-created") {
    const file = created.safeParse(raw);
    if (!file.success) throw new Error(wrong);
    return { file: "created-" + file.data.exportedAt, saved: file.data.exportedAt, hero: hero(file.data.character) };
  }
  if (kind === "dnd-result") {
    throw new Error("Это прежний файл итогов: в нём только числа игры, самого героя нет. Возьмите за столом новый: меню героя, «Сохранить в файл».");
  }
  throw new Error("Это не файл героя.");
}

/** The hero of a file the GM has saved: the copy the table keeps, then the rests it has not taken yet, then the live numbers,
 * as a phone does it. A replaced spell may leave its row in the books: the table has let him in with it. */
function byTable(character: z.infer<typeof playable>, live: HeroNow, rests?: TableRestMark[]): Character {
  const c = withLive(applyTableRests(openedCharacter(character, false), rests), live);
  return only(c, travels) as typeof c;
}
