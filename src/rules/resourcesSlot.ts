export { slotKey, slotName, slotSource } from "@garizs/dnd-core/slots";
/** The kind of a slot by its key in the resource history. */
export function slotGroup(id: string) {
  if (id === "pact") return "pact" as const;
  if (id.startsWith("slot:")) return "ordinary" as const;
  if (id.startsWith("created:")) return "created" as const;
}

export const slotArt = (id: string) => id === "pact" ? "resource:pact-magic" : "resource:spell-slot";

