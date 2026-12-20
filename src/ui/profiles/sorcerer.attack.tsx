import type { AttackProfile } from "../attackProfiles";

import { SorceryBar, sorceryFirst } from "./sorcerer.profile";

export default {
  classId: "sorcerer",
  Status({c,sheet}) { return sorceryFirst(c) ? <SorceryBar c={c} sheet={sheet}/> : null; },
  start(c) { if (c.profiles?.arcana) delete c.profiles.arcana.wildSpell; },
} satisfies AttackProfile;
