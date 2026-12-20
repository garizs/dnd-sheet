import { useState } from "react";
import { itemArtKey } from "../data/art";
import type { InvItem } from "../rules/character";
import { resolveGameArt } from "./library/assets";
import "./Art.css";

export const itemArt = (item: InvItem) => itemArtKey(item.baseId, item.magicId);

export function imageSource(art: string) {
  return resolveGameArt(art)?.src;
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
