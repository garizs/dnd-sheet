import { SystemSymbol } from "@garizs/dnd-ui/SystemSymbol";
import type { Character } from "../rules/character";
import { Art } from "@garizs/dnd-ui/Art";

export function Avatar({ c, size = 44 }: { c: Pick<Character, "classes" | "raceId" | "portrait" | "name">; size?: number; ghost?: boolean }) {
  if (c.portrait) {
    return <img src={c.portrait} alt={c.name || "Портрет"} className="avatar" style={{ width: size, height: size }} />;
  }
  const first = c.classes[0];
  return first ? <Art art={"badge:" + (first.subclassId || first.classId)} size={size} /> : <SystemSymbol id="system:user-circle" size={size}/>;
}

/** The same for a picture the hero has already. The table takes only small JPEGs. */
export const fitPortrait = async (url: string) => imageToPortrait(await (await fetch(url)).blob());

/** The table takes no longer a picture. */
const longest = 160_000;
/** Downscale a picked image to a 256px square JPEG data URL (fits comfortably in local storage). Throws when it is no picture. */
export async function imageToPortrait(file: Blob, px = 256): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, fail) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => fail(new Error("Не получилось открыть картинку"));
      i.src = url;
    });
    const side = Math.min(img.width, img.height);
    if (!side) throw new Error("В картинке нет ни одной точки");
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = px;
    const ctx = canvas.getContext("2d")!;
    // centre crop to a square — faces are usually in the middle
    ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, px, px);
    for (const quality of [0.82, 0.6, 0.4]) {
      const small = canvas.toDataURL("image/jpeg", quality);
      if (small.startsWith("data:image/jpeg") && small.length <= longest) return small;
    }
    throw new Error("Не получилось уменьшить картинку");
  } finally {
    URL.revokeObjectURL(url);
  }
}
