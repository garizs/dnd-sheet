import type { AttackProfile } from "../attackProfiles";

export default {
  classId: "sorcerer",
  start(c) { if (c.profiles?.arcana) delete c.profiles.arcana.wildSpell; },
} satisfies AttackProfile;
