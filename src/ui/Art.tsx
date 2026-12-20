import { useState } from "react";
import { fileForArt, itemArtKey } from "../data/art";
import type { InvItem } from "../rules/character";
import { packedName } from "../data/art-url";
import { packedImage } from "../data/packed-image";
import lock from "../data/bg3-lock.json";
import "./Art.css";

const hashes: Readonly<Record<string, string>> = lock;
export const itemArt = (item: InvItem) => itemArtKey(item.baseId, item.magicId);

export function imageSource(art: string) {
  const file = fileForArt(art);
  if (!file || !Object.hasOwn(hashes, file)) return;
  return packedImage(packedName(file, hashes[file]));
}

/** One decorative image per object. On failure keep the hit target and the adjacent text at their original positions. */
export function Art({ art, size = 42, className = "" }: {
  art: string; size?: number; className?: string;
}) {
  const source = imageSource(art);
  const [failed, setFailed] = useState("");
  const status = !source ? "unmapped" : failed === source ? "failed" : undefined;
  return <span className={"game-art " + className} data-art={art} data-art-error={status}
    style={{ width: size, height: size }} aria-hidden="true">
    {!status && <img alt="" src={source} width={size} height={size} draggable={false}
      onError={() => setFailed(source!)} />}
  </span>;
}
