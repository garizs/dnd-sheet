import type { AbilityProfile } from "../abilityProfiles";
import { turn, TurnUndead } from "./clericActions";

export default {
  classId: "cleric",
  handles: card => card.key === turn,
  Action: TurnUndead,
  row: () => ({ hideInCombat: true }),
} satisfies AbilityProfile;
