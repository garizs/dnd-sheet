import { endBladeSong, gaze } from "../../rules/profiles/wizard";
import type { AttackProfile } from "../attackProfiles";

export default {
  classId: "wizard",
  attempt(c, { a, sheet }) {
    if (c.toggles.bladesong && (a.props.includes("two-handed") || sheet.items.some(x => x.item.uid === a.uid && x.item.twoHanded))) endBladeSong(c);
  },
  start(c) {
    const profile = c.profiles?.arcana;
    if (!profile) return;
    if (profile.deflection === "current") profile.deflection = "next";
    delete profile.aftermath;
  },
  end(c) {
    const profile = c.profiles?.arcana;
    if (!profile) return;
    if (profile.deflection === "next") delete profile.deflection;
    if (profile.gaze && !c.turn?.once?.[gaze]) delete profile.gaze;
  },
} satisfies AttackProfile;
