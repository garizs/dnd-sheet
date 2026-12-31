import type { Character } from "../character";
import type { Sheet } from "@garizs/dnd-core/derive";
import { grantedChoices, pickedGrants } from "../featureOptions";

/** Regular Magical Secrets occupy known-spell places even when a cantrip was chosen.
 * Additional Magical Secrets of Lore sit outside that limit. */
export function bardSecrets(c:Character, sheet:Sheet) {
  let bonus = 0, known = 0, places = 0;
  for (const {feature,classId} of sheet.features) {
    if (classId !== "bard") continue;
    const extra = feature.id === "additional-magical-secrets";
    if (!extra && !/^magical-secrets-[123]$/.test(feature.id)) continue;
    for (const grant of grantedChoices(feature)) {
      const count = pickedGrants(c,grant).length;
      if (extra) bonus+=count;
      else { known+=count; places+=grant.count; }
    }
  }
  return {bonus,known,places};
}
