import { SystemSymbol } from "./library/SystemSymbol";
import type { Character } from "../rules/character";
import { Art } from "./Art";

export function Avatar({ c, size = 44 }: { c: Pick<Character, "classes" | "raceId" | "portrait" | "name">; size?: number; ghost?: boolean }) {
  if (c.portrait) {
    return <img src={c.portrait} alt={c.name || "Портрет"} className="avatar" style={{ width: size, height: size }} />;
  }
  const first = c.classes[0];
  return first ? <Art art={"badge:" + (first.subclassId || first.classId)} size={size} /> : <SystemSymbol id="system:user-circle" size={size}/>;
}

/** Downscale a picked image to a 256px square JPEG data URL (fits comfortably in local storage). */
export async function imageToPortrait(file: File, px = 256): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, fail) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => fail(new Error("Не получилось открыть картинку"));
      i.src = url;
    });
    const side = Math.min(img.width, img.height);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = px;
    const ctx = canvas.getContext("2d")!;
    // centre crop to a square — faces are usually in the middle
    ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, px, px);
    return canvas.toDataURL("image/jpeg", 0.82);
  } finally {
    URL.revokeObjectURL(url);
  }
}
