import { Disclosure, DisclosureSummary } from "@garizs/dnd-ui/Disclosure";
import { MechanicRow } from "@garizs/dnd-ui/Mechanics";
import type { Character } from "../../rules/character";
import { profile } from "../../rules/profiles/powers";
import { fileForArt } from "@garizs/dnd-ui/drawings";
import "./powers.css";

export function Activity({c, keys}: {c: Character; keys: string[]}) {
  const events = profile(c).events?.filter(e => keys.includes(e.key)) ?? [];
  if (!events.length) return null;
  return <Disclosure className="power-events">
    <DisclosureSummary>История эффектов · {events.length}</DisclosureSummary>
    <div className="game-group">{events.map((e,i) => {
      const art = "feature:" + e.key;
      const key = e.at + "/" + i;
      return fileForArt(art)
        ? <MechanicRow key={key} kind="effect" art={art} title={e.title} detail={e.detail} size={32}/>
        : <p key={key}>{e.title} · {e.detail}</p>;
    })}</div>
  </Disclosure>;
}
